// AC Netflix iOS diagnostic R1. Official bilingual pairing only.
// Local 120 s cache for one complete track. No remote lookups, titles or URLs.
// Only the result code, format, language and cue counts go to the local UI.
(function(){
'use strict';
const route=/^https?:\/\/[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.oca\.nflxvideo\.net(?::(?:80|443))?\/\?o=\d+&v=\d+&e=\d+&t=[^\s#]+$/;
const ns='AC.NFiOS.D1.',slot=ns+'track',notice=ns+'notice';
const TTL=120000,MAX_MS=18000,LIMIT=160000;
const read=k=>$persistentStore.read(k)||'';
const put=(k,v)=>$persistentStore.write(v,k)!==false&&read(k)===v;
function report(code,x,detail){
 const lang=['?','EN','ZT','ZS','ZH'][x&&x.l]||'?';
 const info=x?[x.fmt||'?',lang+(x.guessed?'*':''),x.n||0]:[];
 if(detail!==undefined)info.push(detail);
 const short=code+' '+info.join(' ');
 try{console.log('AC-N1 '+short.trim())}catch(_){}
 try{
  const now=Date.now();
  let prev={};try{prev=JSON.parse(read(notice))||{}}catch(_){}
  const dt=now-prev.at;
  if(dt>=0&&dt<12000&&prev.id===short)return;
  if(dt>=0&&dt<6000&&!['OK','WAIT','STORE','TIME','ALIGN'].includes(code))return;
  try{put(notice,JSON.stringify({at:now,id:short}))}catch(_){}
  const msg={
   WAIT: x&&x.l===1?'已收到英文，请切简中或繁中':'已收到中文，请切英语或英语 CC',
   OK:'已返回英上中下双字幕，请核对画面',
   STORE:'首轨存储或回读失败', TIME:'两轨时间范围或格式不一致', ALIGN:'两轨对齐不足，保留原字幕',
   LANG:'无法确认英文或中文', SHORT:'轨道太短或分段，已保留原字幕', PART:'仅收到部分内容',
   EMPTY:'响应为空或无法按文字读取', FORMAT:'未识别为整轨 TTML 或 WebVTT',
   PARSE:'时间码或文件结构不支持', BIG:'字幕超过本地处理上限', STATUS:'响应状态暂不支持',
   RACE:'字幕请求重叠，请等首轨显示后再切换', ERROR:'未能处理，已保留原字幕'
  };
  $notification.post('AC-N1 '+code,info.join(' '),msg[code]||'已保留原字幕');
 }catch(_){}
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
function infer(cues){
 if(cues.length<60)return 0;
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
 if(latin>=0.78*n&&han<=0.02*n&&ec>=0.33*n&&en.size>=6)return 1;
 if(han>=0.78*n&&latin<=0.15*n&&zc>=0.33*n&&zh.size>=5)return 4;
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
  if(!tt||!/<\/(?:\w+:)?tt>\s*$/.test(body)||/<(?:\w+:)?(?:body|div)\b[^<>]*\s(?:begin|end|dur|timeContainer)\s*=/.test(body))return;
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
    x.lo>=0&&x.hi<=14400&&x.hi-x.lo>=300&&Number.isInteger(x.n)&&x.n>=60&&x.n<=2500&&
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
  const accepted=exact.every(n=>n>=Math.min(12,Math.ceil(x.n*0.04)))&&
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
  result.body=out+body.slice(k);
  return result;
}
function parseVtt(body){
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
function unpack(raw,now){
 if(!raw||raw==='0'||raw.length>LIMIT)return;
 try{
  const data=JSON.parse(raw);
  if(!data||!['VTT','TT'].includes(data.fmt)||!Array.isArray(data.cues)||data.cues.length>2500)return;
  if(!Number.isSafeInteger(data.at)||now<data.at||now-data.at>TTL)return;
  data.cues=data.cues.map(c=>({a:c[0],b:c[1],t:c[2]}));
  if(allowed(data)&&data.cues.every(c=>valid(c)&&c.a>=data.lo*1000&&c.b<=data.hi*1000))return data;
 }catch(_){}
}
function full206(body){
 const m=/^bytes\s+0-(\d+)\/(\d+)$/i.exec(header('content-range'));
 if(!m||+m[1]+1!==+m[2]||+m[2]>6000000||header('content-encoding')&&!/^identity$/i.test(header('content-encoding')))return false;
 let bytes=0;
 for(const c of body){const cp=c.codePointAt(0);bytes+=cp<128?1:cp<2048?2:cp<65536?3:4}
 return bytes===+m[2];
}
function run(){
 const now=Date.now(),input=$response.body;
 // Only expire stale data here. An irrelevant response must not consume a valid first track.
 let saved;
 try{saved=read(slot)}catch(_){return report('STORE')}
 const prev=unpack(saved,now);
 if(!prev&&saved&&saved!=='0'){
  if(read(slot)!==saved)return report('RACE');
  if(!put(slot,'0'))return report('STORE');
  saved='0';
 }
 const code=/^(?:HTTP\/\S+\s+)?(\d{3})(?:\s|$)/i.exec(String($response.status||$response.statusCode||200));
 if(!code||!['200','206'].includes(code[1]))return report('STATUS',null,code?+code[1]:0);
 if(typeof input!=='string'||!input.length)return report('EMPTY');
 if(input.length>1500000)return report('BIG');
 if(code[1]==='206'&&!full206(input))return report('PART');
 const body=input.replace(/^\uFEFF/,'');
 const fmt=/^WEBVTT(?:\s|$)/.test(body)?'VTT':/^\s*(?:<\?xml[^>]*\?>\s*)?<(?:(?:\w+):)?tt(?:\s|>)/.test(body.slice(0,4096))?'TT':'';
 if(!fmt)return report('FORMAT');
 let x;
 try{x=fmt==='TT'?parseTTML(body):parseVtt(body)}catch(_){}
 if(!x)return report('PARSE',{fmt});
 if(x.n<60||x.hi-x.lo<300)return report('SHORT',x);
 if(x.l===0){x.l=infer(x.cues);x.guessed=!!x.l}
 if(x.l<=0)return report('LANG',x);
 if(!allowed(x))return report('PARSE',x);
 function stage(reason){
  const raw=JSON.stringify({l:x.l,n:x.n,lo:x.lo,hi:x.hi,fmt:x.fmt,map:x.map,at:now,cues:x.cues.map(c=>[c.a,c.b,c.t])});
  if(raw.length>LIMIT)return report('BIG',x);
  if(read(slot)!==saved)return report('RACE',x);
  let ok=false;
  try{ok=put(slot,raw)}catch(_){}
  if(!ok){
   try{const onDisk=read(slot);if(onDisk&&raw.startsWith(onDisk))put(slot,'0')}catch(_){}
   return report('STORE',x);
  }
  report(reason,x);
 }
 if(!prev||(prev.l===1)===(x.l===1))return stage('WAIT');
 if(prev.fmt!==x.fmt||prev.map!==x.map||!compatible(x,prev))return stage('TIME');
 const res=combine(body,x,prev.cues);
 if(!res.body)return stage('ALIGN');
 if(read(slot)!==saved)return report('RACE',x);
 if(!put(slot,'0'))return report('STORE',x);
 report('OK',x,res.matched);
 return {body:(input.length!==body.length?'\uFEFF':'')+res.body};
}
let output;
try{
 if(typeof $request.url==='string'&&$request.url.length<=16384&&route.test($request.url))output=run();
}catch(_){report('ERROR')}
$done(output||{});
})();
