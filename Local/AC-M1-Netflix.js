// AC 2.2.0 M1. Explicit English-only MT mode. Numeric status, no stored subtitles.
(function () {
'use strict';
const route=/^https:\/\/[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)?\.oca\.nflxvideo\.net(?::443)?\/\?o=\d+&v=\d+&e=\d+&t=[^#\s]+$/;
const MAX_MS=18000;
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
const url='http://127.0.0.1:49172',key='AC.NF.M1.status';
let finished=false,timer=null,start=Date.now(),n=0,unique=0;
function note(code,count=0){
  try{$persistentStore.write(JSON.stringify([code,n,unique,count,Date.now()-start]),key)}catch(_){}
}
function done(code,count,body){
  if(finished)return;
  finished=true;
  if(timer&&typeof clearTimeout==='function')clearTimeout(timer);
  if(code)note(code,count);
  $done(body?{body}:{});
}
function post(lines,apply){
  const id=String(Date.now())+'-'+String(Math.floor(Math.random()*1000000000));
  const payload=JSON.stringify({lines,id});
  if(payload.length>185000)return done(8);
  function request(method,path,data,cb){
    const options={url:url+path,headers:{'X-AC-Local':'m1','Cache-Control':'no-store'},timeout:data?11:2,
      'auto-redirect':false,'auto-cookie':false};
    if(data){options.body=data;options.headers['Content-Type']='application/json'}
    try{
      $httpClient[method](options,(err,res,body)=>{
        if(finished)return;
        try{
          if(err)return done(data?5:3);
          const status=parseInt(String(res.status||res.statusCode||'').replace(/^HTTP\/\S+\s+/i,''),10);
          if(status===503||status===409)return done(4);
          if(status!==200||typeof body!=='string'||body.length>1000000)return done(6);
          cb(JSON.parse(body));
        }catch(_){done(6)}
      });
    }catch(_){done(data?5:3)}
  }
  request('get','/ready',null,ready=>{
    if(!ready||ready.ac!=='M1-local-en-zh')return done(3);
    request('post','/translate',payload,response=>{
      if(response.id!==id||!Array.isArray(response.lines)||response.lines.length!==lines.length)return done(6);
      apply(response.lines);
    });
  });
}
function run(){
  if(typeof $request.url!=='string'||$request.url.length>16384||!route.test($request.url))return done();
  const body=$response.body;
  if(!/^(?:HTTP\/\S+\s+)?200(?:\s|$)/.test(String($response.status||$response.statusCode||'200')))return done();
  const x=parse(body);
  if(!x||x.l!==1||x.n>2500||x.hi>14400||x.cues.length<1)return done();
  const index=new Map(),texts=[],targets=[];
  n=x.n;
  for(const c of x.cues){
    if(!/[a-zA-Z]{2}/.test(c.t)||/[\u3400-\u9fff]|https?:\/\//i.test(c.t)||c.t.length>220)continue;
    if(!index.has(c.t)){index.set(c.t,texts.length);texts.push(c.t)}
    targets.push([c,index.get(c.t)]);
  }
  unique=texts.length;if(!unique)return done();
  note(1);
  if(typeof setTimeout==='function')timer=setTimeout(()=>done(7),11500);
  post(texts,translations=>{
    let out='',i=0,count=0;
    for(const [c,k] of targets){
      const t=translations[k];
      if(typeof t!=='string'||t.length>220||!/[\u3400-\u9fff]/.test(t)||/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff\ud800-\udfff]/.test(t))continue;
      const p=c.p,span=s=>'<'+p+'span>'+escape(s)+'</'+p+'span>';
      out+=body.slice(i,c.i)+span(c.t)+'<'+p+'br/>'+span(t.replace(/\s+/g,' ').trim());
      i=c.j;count++;
    }
    if(!count)return done(6);
    done(2,count,out+body.slice(i));
  });
}
try{run()}catch(_){done(8)}
})();
