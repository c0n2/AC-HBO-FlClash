import SwiftUI
import Translation
import Foundation
import AppKit

let english = Locale.Language(identifier:"en-US")
let chinese = Locale.Language(identifier:"zh-Hans")
@main struct ACTranslate: App {
    var body: some Scene {
        Window("AC Local Translate", id: "main") { Panel() }
            .windowResizability(.contentSize)
    }
}
struct Panel: View {
    @State private var status = "准备语言包…"
    @State private var last = "本机翻译 · 不写入字幕文件"
    @State private var engine = Engine()
    var body: some View {
        VStack(alignment:.leading,spacing:16) {
            Label("AC  双字幕    /    2.2.0 M1",systemImage:"captions.bubble.fill")
                .font(.headline).foregroundStyle(.teal)
            Text("英语  →  简体中文").font(.title.bold())
            Text(status).font(.body).textSelection(.enabled)
            Text(last).foregroundStyle(.secondary).font(.callout).monospacedDigit()
            Divider()
            HStack {
                Text("仅限此 Mac  ·  127.0.0.1").font(.caption)
                Spacer()
                Button("停止并退出") { NSApplication.shared.terminate(nil) }
            }
        }.padding(24).frame(width:450,alignment:.leading)
        .onDisappear { NSApplication.shared.terminate(nil) }
        .translationTask(source:english,target:chinese) { session in
            do {
                try await session.prepareTranslation()
                status = "正在验证本机译文…"
                let resp = try await session.translate("The train will arrive at the station tomorrow.")
                guard resp.targetText.range(of:"[一-鿿]",options:.regularExpression) != nil else {status="未得到中文译文";return}
                last = "自检通过 · "+resp.targetText
                status = "已就绪 · 请选择英语或英语 CC"
                try await engine.run(session){ msg in last=msg }
            } catch { status="翻译未就绪 · \((error as NSError).domain) \((error as NSError).code)" }
        }
    }
}
