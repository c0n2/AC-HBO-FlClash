import Foundation
import Translation
import Network

private let port: UInt16 = 49172
private let addr = "127.0.0.1:\(port)"
private let boundary = Data("\r\n\r\n".utf8)
private let limit = 300000
private struct Work: Codable {
    let id:String
    let lines:[String]
}

// Loopback only. Reject web requests, unexpected framing, oversized bodies and concurrent work.
@MainActor final class Engine {
    private var listener:NWListener?
    private var clients=0
    private var busy=false
    private var session:TranslationSession?
    private var report:((String)->Void)?
    private var held: (input:[String],output:[String],expires:Date)?
    private var clearTask:Task<Void,Never>?
    private var active:[String]=[]
    private var waiter:(( [String]? )->Void)?
    private var serial=0
    private var requestNumber=0

    func run(_ translator:TranslationSession, update:@escaping(String)->Void) async throws {
        let params=NWParameters.tcp
        params.requiredLocalEndpoint = .hostPort(host:"127.0.0.1",port:NWEndpoint.Port(rawValue:port)!)
        let server=try NWListener(using:params)
        listener=server
        session=translator
        report=update
        let (states,events)=AsyncStream<NWListener.State>.makeStream()
        server.stateUpdateHandler={ s in events.yield(s) }
        server.newConnectionHandler={ [weak self] conn in
            Task { @MainActor in self?.accept(conn) }
        }
        server.start(queue:.main)
        defer {
            server.cancel();session=nil;listener=nil;clearTask?.cancel()
            held=nil;active=[];waiter=nil
        }
        for await state in states {
            switch state {
            case .ready: update("正在监听本机 · 等待英文字幕")
            case .failed(let error): throw error
            case .cancelled: return
            default: break
            }
        }
    }
    private func accept(_ conn:NWConnection){
        guard case let .hostPort(h,_) = conn.endpoint, h == NWEndpoint.Host("127.0.0.1"), clients<6 else {conn.cancel();return}
        clients+=1
        conn.stateUpdateHandler={ [weak self] state in
            if case .cancelled = state {Task { @MainActor in self?.clients -= 1 }}
        }
        conn.start(queue:.main)
        DispatchQueue.main.asyncAfter(deadline:.now()+22){conn.cancel()}
        read(conn,Data())
    }
    private func send(_ conn:NWConnection,_ code:Int,_ data:Data=Data()){
        let msg="HTTP/1.1 \(code) \(code == 200 ? "OK" : "Unavailable")\r\nContent-Type: application/json; charset=utf-8\r\nCache-Control: no-store\r\nContent-Length: \(data.count)\r\nConnection: close\r\n\r\n"
        conn.send(content:Data(msg.utf8)+data,completion:.contentProcessed{_ in conn.cancel()})
    }
    private func read(_ conn:NWConnection,_ previous:Data){
        conn.receive(minimumIncompleteLength:1,maximumLength:65536){ [weak self] part,_,done,error in
            Task { @MainActor in
                guard let self,let part,error==nil,!part.isEmpty else {conn.cancel();return}
                let data=previous+part
                guard data.count <= limit+8192 else {self.send(conn,413);return}
                guard let br=data.range(of:boundary) else {
                    if done || data.count>8192 {conn.cancel()} else {self.read(conn,data)}
                    return
                }
                guard br.lowerBound<=8192,let raw=String(data:data.prefix(br.lowerBound),encoding:.utf8) else {conn.cancel();return}
                let lines=raw.components(separatedBy:"\r\n")
                var headers=[String:String]()
                for line in lines.dropFirst(){
                    let kv=line.split(separator:":",maxSplits:1)
                    guard kv.count==2 else {self.send(conn,400);return}
                    let name=kv[0].lowercased()
                    guard headers[name]==nil else {self.send(conn,400);return}
                    headers[name]=kv[1].trimmingCharacters(in:.whitespaces)
                }
                guard headers["host"]==addr,headers["origin"]==nil,headers["referer"]==nil,
                      headers["transfer-encoding"]==nil,headers["x-ac-local"]=="m1",
                      headers["cookie"]==nil,headers["authorization"]==nil else {self.send(conn,403);return}
                if lines[0]=="GET /ready HTTP/1.1" {
                    self.send(conn,200,Data("{\"ac\":\"M1-local-en-zh\"}".utf8));return
                }
                guard lines[0]=="POST /translate HTTP/1.1",
                      headers["content-type"]?.lowercased().hasPrefix("application/json")==true,
                      let n=Int(headers["content-length"] ?? ""),n>0,n<=limit else {self.send(conn,400);return}
                let body=data.suffix(from:br.upperBound)
                if body.count<n && !done {self.read(conn,data);return}
                guard body.count==n,let req=try? JSONDecoder().decode(Work.self,from:body),
                      !req.id.isEmpty,req.id.utf8.count<=64,!req.lines.isEmpty,req.lines.count<=2500,
                      req.lines.allSatisfy({!$0.isEmpty && $0.utf16.count<=280}) else {self.send(conn,422);return}
                self.submit(req,conn)
            }
        }
    }
    private func submit(_ req:Work,_ conn:NWConnection){
        let id=req.id
        let respond:([String]?)->Void={ [weak self] lines in
            guard let lines, let data=try? JSONEncoder().encode(Work(id:id,lines:lines)) else {self?.send(conn,503);return}
            self?.send(conn,200,data)
        }
        if let c=held,c.expires>Date(),c.input==req.lines {
            respond(c.output);report?("已返回本机结果 · \(c.input.count) 句");return
        }
        if busy {
            if active==req.lines {waiter?(nil);waiter=respond;deadline()}
            else {send(conn,409)}
            return
        }
        guard let translator=session else {send(conn,503);return}
        clearTask?.cancel();held=nil
        busy=true;active=req.lines;waiter=respond;serial+=1
        deadline()
        Task { @MainActor in
            let start=Date(),source=req.lines
            let activity=ProcessInfo.processInfo.beginActivity(options:.userInitiatedAllowingIdleSystemSleep,reason:"Translate English subtitles on this Mac")
            defer { ProcessInfo.processInfo.endActivity(activity) }
            var result=[String](repeating:"",count:source.count)
            defer {self.active=[]; self.busy=false;self.waiter=nil}
            do {
                for base in stride(from:0,to:source.count,by:64) {
                    if Task.isCancelled || self.session==nil || -start.timeIntervalSinceNow>300 {throw CancellationError()}
                    let end=min(base+64,source.count)
                    self.report?("翻译中 · \(base) / \(source.count)")
                    let batch=(base..<end).map{TranslationSession.Request(sourceText:source[$0],clientIdentifier:String($0))}
                    let translated=try await translator.translations(from:batch)
                    for r in translated {
                        if let key=r.clientIdentifier,let i=Int(key),i>=base,i<end,source[i]==r.sourceText {
                            result[i]=r.targetText
                        }
                    }
                }
                let elapsed=Int(-start.timeIntervalSinceNow*1000)
                let count=result.filter{!$0.isEmpty}.count
                let delayed=self.waiter==nil
                self.waiter?(result)
                self.report?("\(count) / \(source.count) 句 · \(elapsed) ms · "+(delayed ? "请在 120 秒内刷新同一集" : "翻译完成"))
                // One exact input for a retry, in RAM only. Clear even if no further requests arrive.
                self.held=(source,result,Date().addingTimeInterval(120))
                self.clearTask=Task { @MainActor [weak self] in
                    do { try await Task.sleep(for:.seconds(120));self?.held=nil;self?.report?("临时译文已清空 · 等待英文字幕") } catch {}
                }
            } catch {self.waiter?(nil);self.report?("本次未完成 · 保留英文")}
        }
    }
    private func deadline() {
        requestNumber+=1
        let id=requestNumber, number=serial
        let seconds=active.count>80 ? 2 : 9
        Task { @MainActor [weak self] in
            try? await Task.sleep(for:.seconds(seconds))
            guard let self, self.serial==number,self.requestNumber==id,self.busy else {return}
            self.waiter?(nil);self.waiter=nil
        }
    }
}
