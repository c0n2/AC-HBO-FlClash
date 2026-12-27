// AC Universal 2.1.0. Netflix, one active player. No subrequests, logging or URL storage.
(function () {
'use strict';
const route=/^https:\/\/[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)?\.oca\.nflxvideo\.net(?::443)?\/\?o=\d+&v=\d+&e=\d+&t=[^#\s]+$/;
const TTL=120000, MAX_MS=18000, LIMIT=160000;
const slot="AC.Universal.NF.V210.track", stats="AC.Universal.NF.V210.counts";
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
    edits.push([c.i,c.j,line(en)+'<'+p+'br/>'+line(zh)]);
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
function run(){
  if(typeof $request.url!=='string'||$request.url.length>16384||!route.test($request.url))return;
  const read=k=>$persistentStore.read(k)||'';
  const write=(k,v)=>$persistentStore.write(v,k)!==false&&read(k)===v;
  const record=(code,x,res)=>{
    const row=[code,x?x.l:0,x?x.n:0,x?x.cues.length:0,res?res.matched:0,res?res.anchors:0,res?res.multi:0];
    if(res)row.push(...res.thirds,...res.exact,...res.missed,res.first,res.last,res.recovered,res.annotations,res.noOverlap,res.weakOverlap);
    write(stats,JSON.stringify(row));
  };
  const finish=()=>write(slot,'0');
  const saved=read(slot);
  const old=saved==='0'?'':saved;
  const now=Date.now();
  if(old&&!finish()){record(9);return}
  const body=$response.body;
  const status=String($response.status||$response.statusCode||'200');
  if(!/^(?:HTTP\/\S+\s+)?200(?:\s|$)/.test(status)){record(8);return}
  let x;
  try{x=parse(body)}catch(_){record(7);return}
  if(!allowed(x)){record(x?6:7,x);return}
  function stage(){
    if(read(slot)!==(old?'0':saved))return;
    const raw=JSON.stringify({l:x.l,n:x.n,lo:x.lo,hi:x.hi,at:now,cues:x.cues.map(c=>({a:c.a,b:c.b,t:c.t}))});
    if(raw.length>LIMIT||!write(slot,raw)){finish();record(9,x);return}
    record(1,x);return;
  }
  if(!old)return stage();
  if(typeof old!=='string'||old.length>LIMIT){record(5,x);return}
  let prev;
  try{prev=JSON.parse(old)}catch(_){record(5,x);return}
  if(!allowed(prev)||!Number.isSafeInteger(prev.at)||now<prev.at||
     !prev.cues.every(c=>valid(c)&&c.a>=prev.lo*1000&&c.b<=prev.hi*1000)){
    record(5,x);return;
  }
  if(now-prev.at>TTL||(prev.l===1)===(x.l===1))return stage();
  if(!compatible(x,prev)){record(4,x);return}
  const res=combine(body,x,prev.cues);
  if(!res.body){record(4,x,res);return}
  if(read(slot)!=='0')return;
  record(2,x,res);
  return {body:res.body};
}
let output;
try{output=run()}catch(_){
  try{if(route.test($request.url))$persistentStore.write('0',slot)}catch(ignore){}
}
$done(output||{});
})();
