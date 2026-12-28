// iOS Manual RC1 for Loon. $httpClient timeout is in milliseconds.
// AC Universal Manual RC1. Opt-in Netflix English to Simplified Chinese using Google.
(function () {
'use strict';
const route=/^https:\/\/[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)?\.oca\.nflxvideo\.net(?::443)?\/\?o=\d+&v=\d+&e=\d+&t=[^#\s]+$/;
const TTL=180000, MAX_MS=18000, LIMIT=160000;
const ns="AC.Manual.RC1.nf.";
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
function parse(body){
  if(typeof body!=='string'||body.length>1500000||!body.length||/<!DOCTYPE|<!ENTITY|<!\[CDATA\[|<!--/i.test(body))return;
  const tt=/^\s*(?:<\?xml[^>]*\?>\s*)?<((?:\w+:)?)tt\s([^<>]{1,3900})>/.exec(body.slice(0,4096));
  if(!tt||!/<\/(?:\w+:)?tt>\s*$/.test(body)||/<(?:\w+:)?(?:body|div)\b[^<>]*\s(?:begin|end|dur|timeContainer)\s*=/.test(body))return;
  const lang=attr(tt[2],'lang').toLowerCase(),l=/^en(-|$)/.test(lang)?1:/^zh-(hant|tw|hk|mo)(-|$)/.test(lang)?2:/^zh-(hans|cn|sg)(-|$)/.test(lang)?3:0;
  if(!l)return;
  const rate=Number(attr(tt[2],'tickRate')), cues=[];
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
  return {l,n,lo:Math.floor(lo/1000),hi:Math.ceil(hi/1000),cues};
}
// Only reasonably complete long-form tracks. No title-specific constants.
function allowed(x){
  return x&&[1,2,3].includes(x.l)&&Number.isInteger(x.lo)&&Number.isInteger(x.hi)&&
    x.lo>=0&&x.hi<=14400&&x.hi-x.lo>=300&&Number.isInteger(x.n)&&x.n>=60&&x.n<=2500&&
    Array.isArray(x.cues)&&x.cues.length>=x.n*0.80&&x.cues.length<=x.n;
}
// No cookies, request headers, titles, timing data or URLs in the request body.
// Mark each row explicitly and reject missing or reordered markers.
function englishRows(cues) {
  const lines=[], index=new Map(), targets=[];
  for(const c of cues){
    const s=c.t;
    if(!/[a-z]{2}/i.test(s)||s.length>220||/[\u3400-\u9fff]|(?:[a-z]+:)?\/\/|www\.|@|\b(?:bearer|cookie|authorization)\b|[\[［【]\s*[0-9０-９]{4}\s*[\]］】]|[a-z0-9_-]{40,}/i.test(s))continue;
    if(!index.has(s)){index.set(s,lines.length);lines.push(s)}
    targets.push([c,index.get(s)]);
  }
  return {lines,targets};
}
function batches(lines){
  const groups=[];
  for(let i=0;i<lines.length;i++){
    const row='['+('000'+i).slice(-4)+'] '+lines[i];
    let g=groups[groups.length-1];
    if(!g||g.size>=96||g.text.length+1+row.length>3500){
      g={start:i,size:0,text:''};groups.push(g);
    }
    g.text+=(g.size?'\n':'')+row;g.size++;
  }
  return groups;
}
function decodeGroup(g,raw){
  if(typeof raw!=='string'||raw.length>600000)return;
  const data=JSON.parse(raw)[0];
  if(!Array.isArray(data)||data.length>1500||!data.every(v=>Array.isArray(v)&&typeof v[0]==='string'&&typeof v[1]==='string'))return;
  const norm=s=>s.replace(/\s+/g,'');
  if(norm(data.map(v=>v[1]).join(''))!==norm(g.text))return;
  const result=data.map(v=>v[0]).join('');
  const re=/[\[［【]\s*([0-9０-９]{4})\s*[\]］】]/g,marks=[];
  let m;
  while((m=re.exec(result))){
    const n=Number(m[1].replace(/[０-９]/g,d=>String.fromCharCode(d.charCodeAt(0)-65248)));
    if(n!==g.start+marks.length)return;
    marks.push([m.index,re.lastIndex]);
  }
  if(marks.length!==g.size||result.slice(0,marks[0][0]).trim())return;
  return marks.map((a,i)=>result.slice(a[1],i+1<g.size?marks[i+1][0]:result.length).replace(/\s+/g,' ').trim());
}
function google(rows,stillCurrent,finish,progress){
  const groups=batches(rows.lines), translations=[];
  const endpoint='https://translate.googleapis.com/translate_a/single?client=gtx&dt=t&sl=en&tl=zh-CN';
  let next=0,pending=0,closed=false,reason=0,timer,success=0;
  const start=Date.now();
  function report(){progress(next,success,reason,Date.now()-start)}
  function close(){
    if(closed)return;
    closed=true;
    if(timer&&typeof clearTimeout==='function')clearTimeout(timer);
    report();finish(translations,reason);
  }
  function pump(){
    if(closed)return;
    if(!stillCurrent()){reason=9;return close()}
    if(Date.now()-start>21000)reason=7;
    if((reason||next>=groups.length)&&!pending)return close();
    while(!closed&&!reason&&pending<3&&next<groups.length){
      const g=groups[next++];pending++;report();
      let used=false;
      function cb(err,res,raw){
        if(used||closed)return;
        used=true;pending--;
        try{
          const status=parseInt(String(res&&(res.status||res.statusCode)||'').replace(/^HTTP\/\S+\s+/i,''),10);
          if(err||status!==200)reason=status===429?429:(status>=300&&status<=599?status:5);
          else {
            const values=decodeGroup(g,raw);
            if(!values)reason=6;
            else {success++;values.forEach((s,j)=>translations[g.start+j]=s)}
          }
        }catch(_){reason=6}
        pump();
      }
      try{
        $httpClient.post({url:endpoint,timeout:9000,'auto-redirect':false,'auto-cookie':false,
          headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8','Cache-Control':'no-store'},
          body:'q='+encodeURIComponent(g.text)},cb);
      }catch(_){cb(true)}
    }
  }
  if(!groups.length||groups.length>30){reason=8;return close()}
  if(typeof setTimeout==='function')timer=setTimeout(()=>{reason=7;close()},21500);
  pump();
}
function cleanTranslation(t){
  return typeof t==='string'&&t.length<=260&&/[\u3400-\u9fff]/.test(t)&&!/[\x00-\x1f\ufffe\uffff\ud800-\udfff]/.test(t);
}
function mark(x){
 if(!allowed(x))return [0,0,0,0,0,0,0,0];
 const s=JSON.stringify([x.l,x.n,x.cues.map(c=>[c.a,c.b,c.t])]);
 let a=2166136261,b=5381,c=13,d=31;
 for(let i=0;i<s.length;i++){
   const u=s.charCodeAt(i);
   a=Math.imul(a^u,16777619);b=Math.imul(b,33)^u;
   c=Math.imul(c,65599)+u|0;d=Math.imul(d^s.charCodeAt(s.length-1-i),16777619);
 }
 return [a,b,c,d].reduce((r,n)=>r.concat(n>>>16,n&65535),[]);
}
 function paint(rows,tr){
  let out='',i=0,count=0;
  for(const [c,k] of rows.targets){
    if(!cleanTranslation(tr[k]))continue;
    const span=s=>'<'+c.p+'span>'+escape(s)+'</'+c.p+'span>';
    out+=$response.body.slice(i,c.i)+span(c.t)+'<'+c.p+'br/>'+span(tr[k]);i=c.j;count++;
  }
  return {count,result:count?{body:out+$response.body.slice(i)}:undefined};
 }
// One player. A new track supersedes outstanding work. Store only the replay
// translations, a track fingerprint, a short lease and aggregate counts.
const read=k=>$persistentStore.read(ns+k)||'';
const put=(k,v)=>$persistentStore.write(v,ns+k)!==false&&read(k)===v;
let ended=false;
function done(obj){if(!ended){ended=true;$done(obj||{})}}
function note(code,n=0){put('outcome',JSON.stringify([code,n]))}
function run(){
 if(typeof $request.url!=='string'||$request.url.length>16384||!route.test($request.url))return done();
 const now=Date.now(),raw=read('lock');
 let last;
 try{last=JSON.parse(raw)}catch(_){}
 const live=last&&Number.isSafeInteger(last.at)&&last.at<=now&&now-last.at<TTL;
 if(!live&&read('cache')&&!put('cache','0'))return done();
 if(read('track')&&read('track')!=='0'&&!put('track','0'))return done();
 if(!/^(?:HTTP\/\S+\s+)?200(?:\s|$)/.test(String($response.status||$response.statusCode||200)))return done();
 const x=parse($response.body);
 if(!allowed(x))return done();
 if(x.l!==1){put('cache','0');put('lock','0');return done()}
 const fingerprint=mark(x).join('.');
 const rows=englishRows(x.cues);
 if(!rows.lines.length)return done();
 if(live&&last.key===fingerprint){
   function retry(){
    try{
      if(ended||read('lock')!==raw||Date.now()-last.at>=TTL)return done();
      const entry=read('cache');
      if(entry==='1'&&typeof setTimeout==='function'&&Date.now()-now<20000){
        return setTimeout(retry,200);
      }
      if(!entry||entry==='0'||entry==='1'){note(5);return done()}
      if(!put('cache','0')||entry.length>LIMIT)return done();
      const cached=JSON.parse(entry);
      if(cached.token!==raw||!Array.isArray(cached.tr)||cached.tr.length!==rows.lines.length||
       !cached.tr.every(t=>t===null||cleanTranslation(t)))return done();
      const out=paint(rows,cached.tr);note(3,out.count);done(out.result);
    }catch(_){done()}
   }
   return retry();
 }
 if(Number(read('pause'))>now)return done();
 const token=JSON.stringify({at:now,key:fingerprint});
 const current=()=>{try{return read('lock')===token&&Date.now()>=now&&Date.now()-now<26000}catch(_){return false}};
 if(!put('cache','0')||!put('lock',token)||!put('cache','1')||!current())return done();
 const stats=[1,x.n,rows.lines.length,0,0,0,0,0];
 function progress(sent,ok,reason,elapsed){
  stats.splice(4,4,sent,ok,reason,elapsed);
  try{if(current())put('online',JSON.stringify(stats))}catch(_){}
 }
 google(rows,current,(tr,reason)=>{
  try{
   if(reason===429)put('pause',String(Date.now()+300000));
   if(!current())return done();
   const safe=rows.lines.map((_,i)=>cleanTranslation(tr[i])?tr[i]:null);
   const out=paint(rows,safe);
   const entry=JSON.stringify({token,tr:safe});
   if(!out.count||entry.length>LIMIT||!put('cache',entry))put('cache','0');
   stats[0]=2;stats[3]=out.count;
   put('online',JSON.stringify(stats));note(2,out.count);
   done(out.result);
  }catch(_){done()}
 },progress);
}
try{run()}catch(_){done()}
})();
