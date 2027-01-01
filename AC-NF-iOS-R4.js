// AC Netflix iOS diagnostic R4c. Official bilingual pairing only.
// Local 120 s cache for one track or up to two adjacent WebVTT windows. No remote lookups, titles or URLs.
// Only fixed diagnostics, format, language and cue counts go to the local UI.
(function(){
'use strict';
const route=/^https?:\/\/[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.oca\.nflxvideo\.net(?::(?:80|443))?\/\?o=\d+&v=\d+&e=\d+&t=[^\s#]+$/;
const ns='AC.NFiOS.D4.',slot=ns+'track',notice=ns+'notice';
const TTL=120000,RETRY=15000,MAX_MS=18000,LIMIT=160000;
const read=k=>$persistentStore.read(k)||'';
const put=(k,v)=>$persistentStore.write(v,k)!==false&&read(k)===v;
// A changing format, count, language or slice position cannot restart a timer.
// With no reliable persistence, skip banners entirely rather than flood iOS.
function permit(group){
 try{
  const now=Date.now(),key=notice+'.'+group,at=read(key);
  if(at&&now-Number(at)>=0&&now-Number(at)<300000)return false;
  return put(key,String(now));
 }catch(_){return false}
}
// Small local history for the Loon "read specified data" dialog. No input text,
// URLs or headers. Times are seconds since the top of the UTC hour.
function record(line){
 try{
  if(!/^[A-Z0-9* ]{1,60}$/.test(line))return;
  const rows=read('ac4').slice(-740).split('\n').filter(s=>/^\d{1,4} [A-Z0-9* ]{1,60}$/.test(s));
  rows.push(Math.floor(Date.now()/1000)%3600+' '+line);
  put('ac4',rows.slice(-10).join('\n'));
 }catch(_){}
}
// A cheap discriminator for non-adversarial repeated subtitle payloads. This is
// never used for security. The same language, format and timing checks still apply.
function signature(s,x){
 let a=0,b=0;
 for(let i=0;i<s.length;i++){
  const k=s.charCodeAt(i);
  a=(Math.imul(a,31)+k)>>>0;
  b=(Math.imul(b,65599)+k)>>>0;
 }
 return [x.fmt,x.l,s.length,a,b].join(':');
}
function skip(kind){
 if(permit('skip.'+kind)){
  record('SKIP '+kind);
  try{console.log('AC-N4 SKIP '+kind)}catch(_){}
 }
}
function report(code,x,detail){
 const info=[];
 if(x&&x.fmt)info.push(x.fmt);
 if(x&&x.n)info.push((['UN','EN','ZT','ZS','ZH'][x.l]||'UN')+(x.guessed?'*':''),x.n);
 if(detail!==undefined)info.push(detail);
 const group=code==='WAIT'||code==='OK'?code:'issue';
 try{console.log(('AC-N4 '+code+' '+info.join(' ')).trim())}catch(_){}
 record((code+' '+info.join(' ')).trim());
 if(code==='NEXT'||code==='REPLAY'||code==='SAME'||!permit(group))return;
 const msg={
  NEED:x&&x.l===1?'本段只有英文，请切换一次官方中文':'本段只有中文，请切换一次英语 CC',
  WAIT:x&&x.l===1?'已收到英文，两分钟内切一次中文':'已收到中文，两分钟内切一次英语或英语 CC',
  OK:'已返回英上中下双字幕，请核对画面',
  SPACE:'原分段没有足够空间，保留原字幕', EDGE:'无法确认分段边界，保留原字幕',
  SLICE:'收到疑似字幕分段，保留原内容', NOHDR:'没有完整的字节范围信息', SIZE:'范围和实际长度不一致',
  ENC:'无法确认明文编码或完整性', FORMAT:'有字幕类型标记，未识别出完整文字',
  STORE:'首轨存储或回读失败', TIME:'两轨时间范围或格式不一致', ALIGN:'两轨对齐不足，保留原字幕',
  LANG:'无法确认英文或中文', SHORT:'轨道太短或分段，已保留原字幕',
  PARSE:'时间码或文件结构不支持', BIG:'字幕超过本地处理上限',
  RACE:'字幕请求重叠，请等首轨显示后再切换', ERROR:'未能处理，已保留原字幕'
 };
 try{$notification.post('AC-N4 '+code,info.join(' '),msg[code]||'已保留原字幕')}catch(_){}
}
function header(name){
 const hs=$response.headers||{};
 for(const k of Object.keys(hs))if(k.toLowerCase()===name)return String(hs[k]).trim();
 return '';
}
function language(v){
 const tag=String(v||'').toLowerCase().trim().replace(/_/g,'-');
 if(!tag||tag==='und')return 0;
 if(/^(?:en|eng)(?:-|$)/.test(tag))return 1;
 if(!/^(?:zh|cmn|zho|chi)(?:-|$)/.test(tag))return -1;
 if(/-(?:hant|tw|hk|mo)(?:-|$)/.test(tag))return 2;
 if(/-(?:hans|cn|sg)(?:-|$)/.test(tag))return 3;
 return 4;
}
// Unlabelled tracks must have consistent evidence throughout a long episode.
// Never override a declared third language. An asterisk identifies a guess.
function infer(cues,window){
 if(cues.length<(window?8:60))return 0;
 let latin=0,han=0,ec=0,zc=0;
 const en=new Set(),zh=new Set();
 for(const c of cues){
  const s=c.t;
  if(/[\u3040-\u30ff\uac00-\ud7af]/.test(s))return 0;
  if(/[a-z]{2}/i.test(s))latin++;
  if(/[\u3400-\u9fff]/.test(s))han++;
  const a=s.toLowerCase().match(/\b(?:the|that|this|what|where|would|could|is|are|you|your|they|there|and|have|for|with|from|was|were|how|why|can|will|about|just|not|but|know|don't|we|it's|i'm)\b/g);
  const b=s.match(/[的了我你他她们們这這是不吗嗎没沒有在就说說很还還要个個都么麼]/g);
  if(a){ec++;a.forEach(v=>en.add(v))}
  if(b){zc++;b.forEach(v=>zh.add(v))}
 }
 const n=cues.length;
 if(latin>=0.78*n&&han<=0.02*n&&ec>=0.33*n&&en.size>=(window?4:6))return 1;
 if(han>=0.78*n&&latin<=0.15*n&&zc>=0.33*n&&zh.size>=(window?4:5))return 4;
 return 0;
}
function attr(s,n){
  const m=new RegExp('(?:^|\\s)(?:[\\w.-]+:)?'+n+'\\s*=\\s*("[^"]{1,64}"|\\x27[^\\x27]{1,64}\\x27)').exec(s);
  return m?m[1].slice(1,-1):'';
}
function ms(s,r){
  let m=/^(\d{1,3}):([0-5]\d):([0-5]\d(?:\.\d+)?)$/.exec(s);
  if(m)return Math.round((+m[1]*3600+ +m[2]*60+ +m[3])*1000);
  m=/^(\d{1,15}(?:\.\d{1,9})?)(ms|s|t)$/.exec(s);
  return m?Math.round(+m[1]*(m[2]==='ms'?1:m[2]==='s'?1000:r>0?1000/r:NaN)):NaN;
}
function escape(s){return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}
function plain(s){
  if(s.length>4000||/<(?:\w+:)?span\b[^>]*\s(?:begin|end|dur)\s*=/.test(s))return '';
  s=s.replace(/<(?:\w+:)?br\s*\/>/g,' ').replace(/<\/?(?:\w+:)?span(?:\s[^<>]*)?>/g,'');
  if(/[<>]|&(?!(?:amp|lt|gt|quot|apos|#\d{1,7}|#x[\da-fA-F]{1,6});)/.test(s))return '';
  const named={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"};
  s=s.replace(/&([^;]+);/g,(_,k)=>k[0]==='#'?String.fromCodePoint(k[1]==='x'?parseInt(k.slice(2),16):Number(k.slice(1))):named[k]);
  s=s.replace(/\s+/g,' ').trim();
  return s.length<=280&&!/[\x00-\x1f\ufffe\uffff]/.test(s)?s:'';
}
function parseTTML(body){
  if(typeof body!=='string'||body.length>1500000||!body.length||/<!DOCTYPE|<!ENTITY|<!\[CDATA\[|<!--/i.test(body))return;
  const tt=/^\s*(?:<\?xml[^>]*\?>\s*)?<((?:\w+:)?)tt(?:\s([^<>]{0,3900}))?>/.exec(body.slice(0,4096));
  if(!tt||/<(?:\w+:)?(?:body|div)\b[^<>]*\s(?:begin|end|dur|timeContainer)\s*=/.test(body))return;
  const endTag=/<\/((?:\w+:)?)tt>\s*$/.exec(body);
  if(!endTag||endTag[1]!==tt[1]||(body.match(/<(?:\w+:)?tt(?:\s|>)/g)||[]).length!==1)return;
  if((body.match(/<(?:\w+:)?body(?:\s|>)/g)||[]).length!==1||!/<\/(?:\w+:)?body\s*>/.test(body))return;
  const primary=attr(tt[2]||'','lang');
  const nested=/<(?:\w+:)?body\b([^<>]{0,1600})>/.exec(body);
  const l=language(primary||(nested&&attr(nested[1],'lang'))||header('content-language'));
  const rate=Number(attr(tt[2]||'','tickRate')), cues=[];
  const tags=/<((?:\w+:)?)p\s([^<>]{1,1800})>([\s\S]*?)<\/\1p\s*>/g;
  let n=0,lo=Infinity,hi=0,m;
  while((m=tags.exec(body))){
    if(++n>5000||/<(?:\w+:)?p\b/.test(m[3]))return;
    const a=ms(attr(m[2],'begin'),rate),end=attr(m[2],'end');
    const b=end?ms(end,rate):a+ms(attr(m[2],'dur'),rate);
    if(!(a>=0&&b>a&&b<=86400000))return;
    lo=Math.min(lo,a);hi=Math.max(hi,b);
    if(b-a>MAX_MS)continue;
    const t=plain(m[3]);
    if(!t)continue;
    const i=m.index+m[0].indexOf('>')+1;
    cues.push({a,b,t,i,j:i+m[3].length,p:m[1]});
    if(cues.length>2500)return;
  }
  if(!n||n!==(body.match(/<(?:\w+:)?p\s/g)||[]).length)return;
  return {l,n,lo:Math.floor(lo/1000),hi:Math.ceil(hi/1000),fmt:"TT",map:"",cues};
}
// Only reasonably complete long-form tracks. No title-specific constants.
function allowed(x){
  return x&&[1,2,3,4].includes(x.l)&&Number.isInteger(x.lo)&&Number.isInteger(x.hi)&&
    x.lo>=0&&x.hi<=14400&&x.hi-x.lo>=(x.window?14:300)&&Number.isInteger(x.n)&&x.n>=(x.window?8:60)&&x.n<=2500&&
    Array.isArray(x.cues)&&x.cues.length>=x.n*0.80&&x.cues.length<=x.n;
}
function valid(c){
  return c&&Number.isInteger(c.a)&&Number.isInteger(c.b)&&c.a>=0&&c.b<=14400000&&c.a<c.b&&c.b-c.a<=MAX_MS&&
    typeof c.t==='string'&&c.t.length>0&&c.t.length<=280&&!/[\x00-\x1f\ufffe\uffff]/.test(c.t);
}
// A timing match is a heuristic, not a provider title identifier.
function compatible(x,y){
  const span=Math.max(x.hi-x.lo,y.hi-y.lo);
  return Math.abs(x.lo-y.lo)<=Math.min(90,span*0.10)&&
    Math.abs(x.hi-y.hi)<=Math.min(150,span*0.10)&&
    Math.min(x.n,y.n)>=Math.max(x.n,y.n)*0.60;
}
function combine(body,x,peer){
  peer.sort((a,b)=>a.a-b.a);
  const thirds=[0,0,0], exact=[0,0,0], missed=[0,0,0,0];
  let first=Infinity,last=0;
  const edits=[];
  let anchors=0, multi=0;
  // Original strong matches decide whether two timelines belong together.
  // Recovery never contributes to the admission thresholds or creates new anchors.
  const annotation=t=>/^(?:\s*(?:\[[^\]]+\]|【[^】]+】|\([^()]+\)|（[^（）]+）|[♪♫♬….-]+)\s*)+$/.test(t);
  const ordered=x.cues.slice().sort((u,v)=>u.a-v.a);
  const use=new Map(), candidates=new Map();
  const rows=ordered.map(c=>{
    let low=0,high=peer.length;
    while(low<high){const k=(low+high)>>1;if(peer[k].a<=c.a-MAX_MS)low=k+1;else high=k}
    const hits=[];
    let weak=null,overlaps=0;
    for(let k=low;k<peer.length&&peer[k].a<c.b;k++){
      const d=peer[k],common=Math.min(d.b,c.b)-Math.max(d.a,c.a);
      if(common<=0)continue;
      overlaps++;
      const short=Math.min(c.b-c.a,d.b-d.a);
      if(common>=180&&common>=short*0.54&&common>=0.19*(c.b-c.a)){
        hits.push(d);
        use.set(d,(use.get(d)||0)+1);
        if(hits.length>2)break;
      }else if(common>=160&&common>=short*0.35&&common>=Math.max(c.b-c.a,d.b-d.a)*0.25){
        weak=d;
        candidates.set(d,(candidates.get(d)||0)+1);
      }
    }
    return {c,hits,weak,overlaps};
  });
  let recovered=0,annotations=0,noOverlap=0,weakOverlap=0;
  function add(row,hits,recover){
    const c=row.c;
    const third=Math.min(2,Math.floor(3*(c.a-1000*x.lo)/(1000*(x.hi-x.lo))));
    if(hits.length>2||(hits.length===2&&hits[0].b>hits[1].a+200)){missed[1]++;return false}
    const extra=hits.map(h=>h.t).join(' ');
    if(extra===c.t||extra.length>190||c.t.length>190){missed[2]++;return false}
    const en=x.l===1?c.t:extra,zh=x.l===1?extra:c.t;
    if(!/[a-zA-Z]{2}/.test(en)||!/[\u3400-\u9fff]/.test(zh)){missed[3]++;return false}
    if(!recover&&hits.some(d=>Math.abs(d.a-c.a)<=350&&Math.abs(d.b-c.b)<=600)){anchors++;exact[third]++;if(hits.length===1)row.anchor=hits[0]}
    thirds[third]++;first=Math.min(first,c.a);last=Math.max(last,c.b);
    if(hits.length>1)multi++;
    const p=c.p;
    const line=t=>'<'+p+'span>'+escape(t)+'</'+p+'span>';
    const text=x.fmt==='VTT'?escape(en)+x.nl+escape(zh):line(en)+'<'+p+'br/>'+line(zh);
    edits.push([c.i,c.j,text]);
    return true;
  }
  for(const row of rows)if(row.hits.length)add(row,row.hits,false);
  const accepted=x.window?exact.every(n=>n>=1)&&anchors>=Math.max(5,Math.ceil(x.n*0.4))&&edits.length>=x.n*0.65:exact.every(n=>n>=Math.min(12,Math.ceil(x.n*0.04)))&&
    anchors>=Math.ceil(x.n*0.22)&&edits.length>=x.n*0.60;
  // Require a unique unused peer between two adjacent, unique 1:1 anchors.
  // Compensate for their measured local lead or lag, never bridge silence.
  const index=new Map(peer.map((d,i)=>[d,i]));
  function safe(i,c,d){
    if(!d||use.has(d)||candidates.get(d)!==1||annotation(d.t))return false;
    const left=rows[i-1],right=rows[i+1],k=index.get(d);
    if(!left||!right||!left.anchor||!right.anchor||
       left.anchor!==peer[k-1]||right.anchor!==peer[k+1]||
       use.get(left.anchor)!==1||use.get(right.anchor)!==1)return false;
    if(left.c.b>c.a||right.c.a<c.b||left.anchor.b>d.a||right.anchor.a<d.b||
       c.a-left.c.b>15000||right.c.a-c.b>15000)return false;
    const delta=row=>(row.anchor.a-row.c.a+row.anchor.b-row.c.b)/2;
    const u=delta(left),v=delta(right),drift=(u+v)/2;
    return Math.abs(u-v)<=300&&Math.abs((d.a-c.a+d.b-c.b)/2-drift)<=480&&
      Math.max(Math.abs(d.a-c.a-drift),Math.abs(d.b-c.b-drift))<=680;
  }
  for(let i=0;i<rows.length;i++){
    const row=rows[i],{c,hits,weak,overlaps}=row;
    if(hits.length)continue;
    if(annotation(c.t))annotations++;
    else if(!overlaps)noOverlap++;
    else if(accepted&&overlaps===1&&safe(i,c,weak)){
      if(add(row,[weak],true))recovered++;
      continue;
    }else weakOverlap++;
    missed[0]++;
  }
  edits.sort((u,v)=>u[0]-v[0]);
  const result={recovered,annotations,noOverlap,weakOverlap,matched:edits.length,anchors,multi,thirds,exact,missed,first:Number.isFinite(first)?Math.floor(first/1000):0,last:Math.ceil(last/1000)};
  if(!accepted)return result;
  let out='',k=0;
  for(const [i,j,s] of edits){out+=body.slice(k,i)+s;k=j}
  result.body=out+body.slice(k);if(x.window)result.edits=edits;
  return result;
}
function parseVtt(body){
 if(/\n\ufeff?WEBVTT(?:\s|$)/.test(body))return;
 const nl=body.includes('\r\n')?'\r\n':'\n';
 const head=body.slice(0,4096).split(/\r?\n[ \t]*\r?\n/)[0];
 const m=/^Language:[ \t]*([a-z0-9_-]+)[ \t]*\r?$/im.exec(head);
 const map=(/^X-TIMESTAMP-MAP=[^\r\n]*/im.exec(head)||[''])[0].replace(/[ \t]/g,'');
 if(map&&!/^X-TIMESTAMP-MAP=(?:LOCAL:[0-9:.]+,MPEGTS:\d+|MPEGTS:\d+,LOCAL:[0-9:.]+)$/i.test(map))return;
 const l=language(m?m[1]:header('content-language'));
 const sep=/\r?\n[ \t]*\r?\n(?:[ \t]*\r?\n)*/g, cues=[];
 let n=0,lo=Infinity,hi=0,offset=0,first=true;
 function time(s){return ms(s.split(':').length===2?'00:'+s:s,0)}
 while(offset<body.length){
  const end=sep.exec(body);
  const block=body.slice(offset,end?end.index:body.length).replace(/(?:\r?\n)+$/,'');
  const start=offset;
  offset=end?sep.lastIndex:body.length;
  if(first){first=false;if(block.includes('-->'))return;continue}
  if(!block||/^(?:NOTE|STYLE|REGION)(?:\s|$)/.test(block))continue;
  const hit=/^(?:[^\r\n]{1,256}\r?\n)?[ \t]*([0-9:.]+)[ \t]+-->[ \t]+([0-9:.]+)(?:[ \t]+[^\r\n]*)?\r?\n/.exec(block);
  if(!hit){if(block.includes('-->'))return;continue}
  const a=time(hit[1]),b=time(hit[2]);
  if(++n>2500||!(a>=0&&b>a&&b<=86400000))return;
  lo=Math.min(lo,a);hi=Math.max(hi,b);
  const payload=block.slice(hit[0].length);
  if(payload.includes('-->'))return;
  if(b-a>MAX_MS||payload.length>4000)continue;
  const t=plain(payload.replace(/<\/?(?:i|b|u|c|v|lang)(?:[. \t][^<>\r\n]*)?>/gi,''));
  if(t)cues.push({a,b,t,i:start+hit[0].length,j:start+block.length,p:''});
 }
 return n?{l,n,lo:Math.floor(lo/1000),hi:Math.ceil(hi/1000),fmt:'VTT',nl,map,cues}:undefined;
}
// A byte range is not a full document. Keep torn edges untouched. Standalone
// headers delimit subunits whose individual lengths must also remain constant.
function windowVtt(input){
 const marks=Array.from(input.matchAll(/^(?:\uFEFF)?WEBVTT(?:[ \t][^\r\n]*)?\r?$/gm),m=>m.index);
 if(marks.length>100)return;
 const nl=input.includes('\r\n')?'\r\n':'\n';
 const loClip=/\r?\n[ \t]*\r?\n/.exec(input);
 if(!loClip)return;
 const first=marks[0]===0?0:loClip.index+loClip[0].length;
 const last=input.lastIndexOf(nl+nl);
 if(last<first||marks.some(i=>i&&(i<first||input.slice(i-2*nl.length,i)!==nl+nl)))return;
 const stop=last+2*nl.length;
 if(marks.length&&marks[marks.length-1]>=stop)return;
 const units=[],cues=[];let n=0,lo=Infinity,hi=0,decl=0,clock=null;
 const starts=Array.from(new Set([first,...marks,stop]));
 for(let k=1;k<starts.length;k++){
  const start=starts[k-1],end=starts[k],raw=input.slice(start,end);
  const prefix=marks.includes(start)?'':'WEBVTT'+nl+nl;
  if(prefix&&/X-TIMESTAMP-MAP|WEBVTT/.test(raw))return;
  if(!raw.includes('-->'))continue;
  const x=parseVtt(prefix+raw);
  if(!x||x.l<0||x.l&&decl&&x.l!==decl||clock!==null&&clock!==x.map)return;
  if(x.l)decl=x.l;
  clock=x.map;
  n+=x.n;lo=Math.min(lo,x.lo);hi=Math.max(hi,x.hi);
  for(const c of x.cues){
   if(cues.length&&c.a<cues[cues.length-1].a)return;
   c.i+=start-prefix.length;c.j+=start-prefix.length;cues.push(c);
  }
  units.push({start,end});
 }
 if(!n)return;
 return {l:decl,n,lo,hi,fmt:'VTT',nl,map:clock,cues,units,window:true};
}
// Never enlarge a byte range. Recover room from optional placement only,
// retaining every timestamp, cue identifier and the untouched outer edges.
// If the whole unit cannot fit, keep that unit intact, including its styles.
function fitWindow(input,x,res){
 let cursor=0,k=0,out='',count=0;
 for(const unit of x.units){
  const raw=input.slice(unit.start,unit.end),edits=[];
  while(k<res.edits.length&&res.edits[k][0]<unit.end)edits.push(res.edits[k++]);
  out+=input.slice(cursor,unit.start);cursor=unit.end;
  if(!edits.length){out+=raw;continue}
  let pos=unit.start,short='',normal='';
  for(const [i,j,s] of edits){
   if(i<pos||j>unit.end)return;
   const before=input.slice(pos,i);
   const compact=before.replace(/(^|\n)([0-9:.]+[ \t]+-->[ \t]+[0-9:.]+)(?:[ \t]+(?:position|align|size|line):[^ \t\r\n]+)+[ \t]*(\r?\n)$/, '$1$2$3');
   normal+=before+s;short+=compact+s;pos=j;
  }
  const rest=input.slice(pos,unit.end);
  normal+=rest;short+=rest;
  const budget=byteCount(raw);
  const text=byteCount(normal)<=budget?normal:short;
  const spare=budget-byteCount(text);
  if(spare<0||spare>200000){out+=raw;continue}
  out+=text+'\n'.repeat(spare);count+=edits.length;
 }
 out+=input.slice(cursor);
 if(count>=x.n*0.60&&byteCount(out)===byteCount(input))return {body:out,count};
}
function windowResult(body){
 const headers={'Content-Range':header('content-range'),'Content-Length':String(byteCount(body)),'Cache-Control':'no-store'};
 for(const k of Object.keys($response.headers||{})){
  if(!/^(?:content-length|content-range|content-encoding|transfer-encoding|etag|last-modified|content-md5|content-digest|repr-digest|digest|trailer|cache-control|__proto__)$/i.test(k))headers[k]=$response.headers[k];
 }
 return {headers,body};
}
function unpack(raw,now){
 if(!raw||raw==='0'||raw.length>LIMIT)return;
 try{
  const data=JSON.parse(raw);
  if(!data||!['VTT','TT'].includes(data.fmt)||!Array.isArray(data.cues)||data.cues.length>2500)return;
  if(!Number.isSafeInteger(data.at)||now<data.at||now-data.at>=TTL)return;
  const isTag=t=>typeof t==='string'&&/^(?:VTT|TT):[1-4]:\d{1,7}:\d{1,10}:\d{1,10}$/.test(t);
  if(typeof data.window!=='boolean'||(data.window&&(data.fmt!=='VTT'||!geometry(data.span)||
      data.retry&&!geometry(data.retry.span))))return;
  if(!isTag(data.first)||!Number.isSafeInteger(data.until)||now>=data.until)return;
  if(data.retry!==undefined){
   const r=data.retry;
   if(data.window){
    const piece=v=>v&&geometry(v.span)&&isTag(v.tag)&&[1,2,3,4].includes(v.lang)&&
       (v.lang===1)!==(data.l===1)&&Number.isInteger(v.lo)&&Number.isInteger(v.hi)&&
       v.lo>=0&&v.hi<=14400&&v.hi-v.lo>=14;
    if(!piece(r)||(r.second!==undefined&&(!piece(r.second)||!separate(r,r.second))))return;
   }
   if(!r||!isTag(r.tag)||!Number.isSafeInteger(r.at)||r.at<data.at||r.at>now||
      r.until!==Math.min(r.at+RETRY,data.at+TTL)||data.until!==r.until)return;
  }else if(data.until!==data.at+TTL)return;
  data.cues=data.cues.map(c=>({a:c[0],b:c[1],t:c[2]}));
  if(allowed(data)&&data.cues.every(c=>valid(c)&&c.a>=data.lo*1000&&c.b<=data.hi*1000))return data;
 }catch(_){}
}
// One bounded local write for one track. Retain only two neighboring windows
// from the same language, time-map and representation length. No URLs.
function geometry(span){
 return Array.isArray(span)&&span.length===3&&span.every(Number.isSafeInteger)&&
         span[0]>=0&&span[0]<=span[1]&&span[1]<span[2]&&span[2]<=999999999999;
}
function separate(a,b){
 if(a.lang!==b.lang||a.span[2]!==b.span[2])return false;
 if(a.lo>b.lo)[a,b]=[b,a];
 return a.span[1]<b.span[0]&&a.hi<=b.lo+1&&b.lo-a.hi<=90;
}
function neighbors(a,b){
 if(!a.window||!b.window||a.l!==b.l||a.map!==b.map||a.span[2]!==b.span[2])return false;
 if(a.lo>b.lo)[a,b]=[b,a];
 return a.span[1]<b.span[0]&&b.lo>=a.hi-1&&b.lo-a.hi<=90&&a.cues[a.cues.length-1].b<=b.cues[0].a;
}
function encodeRows(rows){
 const data=rows.map(r=>({...r,cues:r.cues.map(c=>[c.a,c.b,c.t])}));
 if(!data.length)return '0';
 if(data.length===1)return JSON.stringify(data[0]);
 return JSON.stringify({at:Math.min(...data.map(r=>r.at)),until:Math.min(...data.map(r=>r.until)),pair:data});
}
function loadRows(raw,now){
 if(!raw||raw==='0'||raw.length>LIMIT)return [];
 try{
  const data=JSON.parse(raw);
  const items=data.pair===undefined?[data]:data.pair;
  if(!Array.isArray(items)||items.length<1||items.length>2)return [];
  const rows=items.map(d=>unpack(JSON.stringify(d),now)).filter(Boolean);
  if(rows.length===2&&!neighbors(...rows))return [];
  return rows;
 }catch(_){return []}
}
function segment(input,x,span,rows,saved,now){
 const tag=signature(input,x);
 const fresh={at:now,until:now+TTL,first:tag,window:true,l:x.l,n:x.n,lo:x.lo,hi:x.hi,
              fmt:x.fmt,map:x.map,span,cues:x.cues};
 const onDisk=()=>read(slot)===saved;
 // One local reconciliation only. Never reprocess a target or renew a
 // deadline. A different language, file or unknown state wins untouched.
 function reconcile(latest){
  const at=Date.now();
  if(at<now||at>=fresh.until)return report('RACE',x);
  const live=loadRows(latest,at);
  if(!live.length||encodeRows(live)!==latest)return report('RACE',x);
  if(live.some(r=>r.first===tag))return report('SAME',x,'WINDOW');
  if(live.length!==1||!neighbors(live[0],fresh))return report('RACE',x);
  const raw=encodeRows([live[0],fresh]);
  if(raw.length>LIMIT||read(slot)!==latest)return report('RACE',x);
  try{if(put(slot,raw))return report('NEXT',x,'WINDOW')}catch(_){}
  return report('STORE',x);
 }
 function stage(reason,keep){
  const next=keep?[keep,fresh]:[fresh];
  let raw=encodeRows(next);
  if(raw.length>LIMIT&&keep){raw=encodeRows([fresh]);reason='WAIT'}
  if(raw.length>LIMIT)return report('BIG',x);
  const before=read(slot);
  if(before!==saved)return reconcile(before);
  let written=false;
  try{
   written=$persistentStore.write(raw,slot)!==false;
   if(!written||read(slot)!==raw)throw Error();
  }catch(_){
   const bad=read(slot);
   // A late expiry cleanup can land between a successful write and the
   // verification read. Only restage this single fresh input, never a peer.
   if(written&&bad==='0'&&!keep&&Date.now()<fresh.until&&read(slot)==='0'){
    if(put(slot,raw))return report(reason,x,'WINDOW');
   }
   if(bad!==saved&&bad&&bad!=='0'&&!raw.startsWith(bad))return reconcile(bad);
   if(bad&&bad!==saved&&bad!==raw&&raw.startsWith(bad)&&read(slot)===bad){
    try{put(slot,'0')}catch(_){}
   }
   return report('STORE',x);
  }
  report(reason,x,'WINDOW');
 }
 if(!rows.length||!rows[0].window)return stage('WAIT');
 const sameSpan=(a,b)=>a.every((n,i)=>n===b[i]);
 if(rows.some(r=>r.first===tag))return report('SAME',x,'WINDOW');
 if((rows[0].l===1)===(x.l===1)){
  const keep=rows.find(r=>neighbors(r,fresh));
  return stage(keep?'NEXT':'WAIT',keep);
 }
 // A changed target at the same times is not a retry. Disjoint target
 // ranges may, however, consume separate pending windows out of order.
 const target={tag,span,lang:x.l,lo:x.lo,hi:x.hi};
 const matches=v=>v&&v.tag===tag&&sameSpan(v.span,span);
 const used=[],edits=[],split=new Set();let attempted=0,seen=0;
 if(rows.some(r=>r.retry&&(r.retry.lang!==x.l||r.retry.span[2]!==span[2])))return stage('WAIT');
 for(const r of rows){
  if(r.map!==x.map)continue;
  const start=Math.max(x.lo,r.lo),stop=Math.min(x.hi,r.hi);
  if(stop-start<14)continue;
  if(r.retry&&!matches(r.retry)&&!matches(r.retry.second)){
   if(r.retry.second||!separate(r.retry,target))return stage('WAIT');
   split.add(r);
  }
  const inView=c=>c.a>=start*1000&&c.b<=stop*1000;
  const selected=x.cues.filter(inView),peer=r.cues.filter(inView);
  if(Math.min(selected.length,peer.length)<8||
     Math.min(selected.length,peer.length)<Math.max(selected.length,peer.length)*0.60)continue;
  attempted++;
  const part={...x,cues:selected,n:selected.length,lo:start,hi:stop};
  const res=combine(input,part,peer.slice());
  if(!res.body)continue;
  edits.push(...res.edits);seen+=selected.length;used.push(r);
 }
 if(!used.length){
  const next=rows.some(r=>r.retry&&r.map===x.map&&
   (separate(r.retry,target)||x.lo>=r.hi-2&&x.lo-r.hi<=90));
  return stage(attempted?'ALIGN':next?'NEED':'TIME');
 }
 edits.sort((a,b)=>a[0]-b[0]);
 if(edits.some((e,i)=>i&&edits[i-1][1]>e[0]))return report('ALIGN',x);
 const view={...x,n:seen};
 const fit=fitWindow(input,view,{edits});
 if(!fit)return report('SPACE',view,edits.length);
 const response=windowResult(fit.body),end=Date.now();
 if(!onDisk()||end<now||used.some(r=>end>=r.until))return report('RACE',x);
 const replay=used.every(r=>r.retry&&!split.has(r));
 if(!replay){
  for(const r of used){
   if(split.has(r))r.retry.second=target;
   if(r.retry)continue;
   r.until=Math.min(r.until,end+RETRY);r.retry={at:end,until:r.until,...target};
  }
  const raw=encodeRows(rows.filter(r=>r.until>end));
  if(!onDisk())return report('RACE',x);
  let ok=false;
  try{ok=raw.length<=LIMIT&&put(slot,raw)}catch(_){}
  if(!ok){
   try{const v=read(slot);if(v===saved||(v&&raw.startsWith(v)))put(slot,'0')}catch(_){}
   record('NOKEEP');
  }
 }
 report(replay?'REPLAY':'OK',view,fit.count+' WINDOW'+(used.length===2?' CROSS':'')+(used.some(r=>split.has(r))?' SPLIT':''));
 return response;
}
function byteCount(body){
 let bytes=0;
 for(const c of body){
  const cp=c.codePointAt(0);
  if((cp>=0xd800&&cp<=0xdfff)||cp===0xfffd)return -1;
  bytes+=cp<128?1:cp<2048?2:cp<65536?3:4;
 }
 return bytes;
}
function identify(input,mime){
 const declared=mime==='text/vtt'?'VTT':/^(?:application\/ttml\+xml|application\/dfxp\+xml)$/.test(mime)?'TT':'';
 if(typeof input!=='string'||!input.length)return declared?report('FORMAT',{fmt:declared}):skip('EMPTY');
 const head=input.slice(0,4096).replace(/^\uFEFF/,'');
 if(/^[\s\S]{4}(?:ftyp|moov|moof|mdat|styp|sidx|free|mfra)/.test(head)&&!/^\s*</.test(head))return skip('MEDIA');
 const root=/^WEBVTT(?:\s|$)/.test(head)?'VTT':/^\s*(?:<\?xml[^>]*\?>\s*)?<(?:(?:\w+):)?tt(?:\s|>)/.test(head)?'TT':'';
 if(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffd]/.test(head))return root||declared?report('ENC',{fmt:root||declared}):skip('DATA');
 if(root&&declared&&root!==declared)return report('FORMAT',{fmt:declared});
 // Mid-file cues identify possible fragments for diagnostics only.
 const hint=root||declared||(/<(?:\w+:)?p\s[^<>]{0,600}\bbegin\s*=\s*["']\d/.test(head)?'TT':
    /\d{2}:\d{2}\.\d{3}[ \t]+-->[ \t]+(?:\d{2}:)?\d{2}:\d{2}\.\d{3}/.test(head)?'VTT':'');
 if(!hint)return skip('OTHER');
 return {fmt:hint,root};
}
// Never fill in missing ranges. A full range covers every byte of one representation.
function checkRange(input,meta){
 const h=header('content-range'),m=/^bytes[ \t]+(\d{1,12})[ \t]*-[ \t]*(\d{1,12})[ \t]*\/[ \t]*(\d{1,12}|\*)$/i.exec(h);
 if(!m||m[3]==='*')return report('NOHDR',meta);
 const start=+m[1],end=+m[2],total=+m[3];
 if(start>end||end>=total||!total)return report('SIZE',meta);
 if(start||end+1!==total){
  const pos=!start?'HEAD':end+1===total?'TAIL':'MID';
  if(meta.fmt!=='VTT')return report('SLICE',meta,pos);
  const length=end-start+1,cl=header('content-length'),enc=header('content-encoding').toLowerCase();
  const detail=pos+' '+(input.match(/-->/g)||[]).length+' '+(input.match(/WEBVTT/g)||[]).length;
  if(!input.includes('-->'))return report('SLICE',meta,detail);
  if(enc&&enc!=='identity')return report('ENC',meta,detail);
  if(length>1500000||cl&&(!/^\d+$/.test(cl)||+cl!==length)||byteCount(input)!==length)return report('SIZE',meta,detail);
  meta.detail=detail;meta.span=[start,end,total];
  return 'WINDOW';
 }
 if(total>6000000)return report('BIG',meta);
 const cl=header('content-length'),enc=header('content-encoding').toLowerCase();
 if(cl&&(!/^\d{1,12}$/.test(cl)||+cl!==total))return report('SIZE',meta);
 const actual=byteCount(input);
 if(actual<0)return report('ENC',meta);
 if(enc&&enc!=='identity'){
  // A proxy may expose decoded text while retaining the compressed wire headers.
  // Require independent length confirmation, a document signature and a clear ending.
  const closed=meta.root==='TT'?/<\/(?:\w+:)?tt>\s*$/.test(input):meta.root==='VTT'&&/\n$/.test(input);
  if(!/^(?:gzip|br|deflate)$/.test(enc)||!cl||!closed)return report('ENC',meta);
  return 'DECODED';
 }
 if(actual===total)return 'FULL';
 return report('SIZE',meta);
}
function fullResult(body){
 const headers={},size=byteCount(body);
 if(size<1)return;
 const replace=/^(?:content-length|content-range|content-encoding|transfer-encoding|etag|last-modified|content-md5|content-digest|repr-digest|digest|trailer)$/i;
 for(const k of Object.keys($response.headers||{})){
  if(!replace.test(k)&&k.toLowerCase()!=='__proto__')headers[k]=$response.headers[k];
 }
 headers['Content-Length']=String(size);
 headers['Content-Range']='bytes 0-'+(size-1)+'/'+size;
 return {headers,body};
}
// Preserve only an already cached representation. The extra whole response
// must contain each pending range's entire sequence of normalized cues,
// with no added, reordered or edited cues in its interval. Do not mix formats.
function containsRanges(x,rows){
 if(!rows.length||x.fmt!=='VTT'||x.n!==x.cues.length)return false;
 for(let i=1;i<x.cues.length;i++)if(x.cues[i].a<x.cues[i-1].a)return false;
 return rows.every(r=>{
  if(!r.window||r.fmt!==x.fmt||r.l!==x.l||r.map!==x.map||r.cues.length!==r.n)return false;
  const first=r.cues[0].a,last=r.cues[r.cues.length-1].a;
  let i=0;
  for(const c of x.cues){
   if(c.a<first)continue;
   if(c.a>last)break;
   const v=r.cues[i++];
   if(!v||c.a!==v.a||c.b!==v.b||c.t!==v.t)return false;
  }
  return i===r.cues.length;
 });
}
function run(){
 const now=Date.now();
 const code=/^(?:HTTP\/\S+\s+)?(\d{3})(?:\s|$)/i.exec(String($response.status||$response.statusCode||200));
 const mime=header('content-type').split(';')[0].trim().toLowerCase();
 // Some clients lazily bridge response bodies. Do not ask for a known
 // media body. The client itself may have buffered it before this script.
 let input,candidate;
 if(!code||!['200','206'].includes(code[1]))skip('STATUS');
 else if(/^(?:video|audio|image|multipart)\//.test(mime)||mime==='application/mp4')skip('MEDIA');
 else{input=$response.body;candidate=identify(input,mime)}
 // Expire the first track on the next matching response, even if that is media.
 // Do not parse the cached cue list for every video or audio chunk.
 let saved;
 try{saved=read(slot)}catch(_){if(candidate)return report('STORE');return}
 const stamp=saved&&/^\{"at":(\d{1,16}),"until":(\d{1,16}),/.exec(saved.slice(0,64));
 if(!candidate&&(!saved||saved==='0'||(stamp&&now>=+stamp[1]&&now<+stamp[2]&&+stamp[2]<=Number(stamp[1])+TTL)))return;
 const rows=loadRows(saved,now);
 const cleaned=encodeRows(rows);
 if(saved&&saved!==cleaned){
  // Two workers can observe the same expired cache. Accept only the
  // exact same cleanup result. Never overwrite another worker's data.
  const current=read(slot);
  if(current!==cleaned){
   if(current!==saved)return candidate?report('RACE'):undefined;
   if(!put(slot,cleaned)&&read(slot)!==cleaned)return candidate?report('STORE'):undefined;
  }
  saved=cleaned;
 }
 const prev=rows[0];
 if(!candidate)return;
 if(input.length>1500000)return report('BIG',candidate);
 const ranged=code[1]==='206';
 if(!ranged&&header('content-range'))return report('NOHDR',candidate);
 const mode=ranged?checkRange(input,candidate):'TEXT';
 if(!mode)return;
 const win=mode==='WINDOW';
 if(!candidate.root&&!win)return report('FORMAT',candidate);
 const charset=/\bcharset\s*=\s*["']?([a-z0-9_-]+)/i.exec(header('content-type'));
 const xml=/^\uFEFF?\s*<\?xml\b[^>]*?\bencoding\s*=\s*["']([^"']+)/i.exec(input.slice(0,512));
 if([charset,xml].some(m=>m&&!/^utf-?8$/i.test(m[1])))return report('ENC',candidate);
 if(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffd]/.test(input))return report('ENC',candidate);
 const body=win?input:input.replace(/^\uFEFF/,''),fmt=win?'VTT':candidate.root;
 let x;
 try{x=win?windowVtt(body):fmt==='TT'?parseTTML(body):parseVtt(body)}catch(_){}
 if(!x)return win?report('EDGE',{fmt},candidate.detail):report('PARSE',{fmt});
 if(x.n<(win?8:60)||x.hi-x.lo<(win?14:300))return report('SHORT',x,win?candidate.detail:undefined);
 if(x.l===0){x.l=infer(x.cues,win);x.guessed=!!x.l}
 if(x.l<=0)return report('LANG',{fmt},x.n+' '+mode);
 if(win)record('WIN '+x.n+' '+x.lo+' '+x.hi+' '+x.units.length);
 if(!allowed(x))return report('PARSE',x);
 if(win)return segment(input,x,candidate.span,rows,saved,now);
 const tag=signature(input,x);
 function stage(reason){
  const raw=JSON.stringify({at:now,until:now+TTL,first:tag,window:win,l:x.l,n:x.n,lo:x.lo,hi:x.hi,fmt:x.fmt,map:x.map,cues:x.cues.map(c=>[c.a,c.b,c.t])});
  if(raw.length>LIMIT)return report('BIG',x);
  if(read(slot)!==saved)return report('RACE',x);
  let ok=false;
  try{ok=put(slot,raw)}catch(_){}
  if(!ok){
   try{const onDisk=read(slot);if(onDisk&&raw.startsWith(onDisk))put(slot,'0')}catch(_){}
   return report('STORE',x);
  }
  report(reason,x,mode);
 }
 if(prev&&prev.window){
  if(!containsRanges(x,rows))return stage('WAIT');
  if(read(slot)!==saved)return report('RACE',x);
  record('KEEP '+rows.length+' '+x.n);
  return;
 }
 if(prev&&prev.first===tag)return report('SAME',x,mode);
 if(!prev||(prev.l===1)===(x.l===1))return stage('WAIT');
 // A different target must start a fresh pair, even with an identical timeline.
 if(prev.retry&&prev.retry.tag!==tag)return stage('WAIT');
 if(prev.fmt!==x.fmt||prev.map!==x.map)return stage('TIME');
 if(!compatible(x,prev))return stage('TIME');
 const res=combine(body,x,prev.cues);
 if(!res.body)return stage('ALIGN');
 const merged=(input.length!==body.length?'\uFEFF':'')+res.body;
 const response=ranged?fullResult(merged):{body:merged};
 if(!response)return report('ENC',x);
 if(read(slot)!==saved)return report('RACE',x);
 const end=Date.now();
 if(end<now||end>=prev.until){
  if(read(slot)===saved)put(slot,'0');
  return report('RACE',x);
 }
 if(!prev.retry){
  const first=JSON.parse(saved);
  first.until=Math.min(first.at+TTL,end+RETRY);
  first.retry={at:end,until:first.until,tag};
  const raw=JSON.stringify(first);
  if(read(slot)!==saved)return report('RACE',x);
  let kept=false;
  try{kept=raw.length<=LIMIT&&put(slot,raw)}catch(_){}
  if(!kept){
   // The first response is still useful when the optional retry slot is full.
   try{
    const cur=read(slot);
    if(cur===saved||(cur&&raw.startsWith(cur)))put(slot,'0');
   }catch(_){}
   record('NOKEEP');
  }
 }
 report(prev.retry?'REPLAY':'OK',x,res.matched+' '+mode);
 return response;
}
let output;
try{
 if(typeof $request.url==='string'&&$request.url.length<=16384&&route.test($request.url))output=run();
}catch(_){report('ERROR')}
$done(output||{});
})();
