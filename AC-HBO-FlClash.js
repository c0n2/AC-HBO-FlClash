// AC HBO Dual Subs for FlClash 1.0.0-rc.1 · T8
// Official English and Simplified Chinese WebVTT. Local module, one active DASH manifest.
(function(){
"use strict";
const ns="AC.FC.HBO.rc1.",url=$request.url,body=$response.body;
let finished=false,timer;
function done(obj){if(finished)return;finished=true;if(timer&&typeof clearTimeout==="function")clearTimeout(timer);$done(obj||{});}
const put=(k,v=1)=>$persistentStore.write(String(v),ns+k)!==false;
const get=k=>$persistentStore.read(ns+k)||"";
function inc(k){put(k,(Number(get(k))||0)%999999+1);}
const idle=3600000,maxAge=4*idle;
function current(raw,state,now){
 if(!Number.isSafeInteger(state.at)||now<state.at||now-state.at>maxAge)return false;
 if(now-state.at<=idle)return true;
 let lease;try{lease=JSON.parse(get("lease"));}catch(_){return false;}
 return lease&&lease.key===id(raw)&&Number.isSafeInteger(lease.at)&&lease.at>=state.at&&now>=lease.at&&now-lease.at<=idle;
}
function stop(k){try{put(k);}finally{done();}}
function id(s){
 let a=2166136261,b=5381;
 for(let i=0;i<s.length;i++){a=Math.imul(a^s.charCodeAt(i),16777619);b=Math.imul(b,33)^s.charCodeAt(i);}
 return (a>>>0).toString(36)+"."+(b>>>0).toString(36);
}
const origin=/^https:\/\/[a-z0-9.-]+\.e\.hbo(?::443)?\//i;
const valid=s=>origin.test(s)&&!/[\s\\#\x00-\x1f]/.test(s)&&/\.(?:web)?vtt$/i.test(s.split("?")[0]);
function resolve(base,part){
 if(!part||!base||/[\s\\#\x00-\x1f]/.test(part))return "";
 if(/^https:\/\//i.test(part))return origin.test(part)?part:"";
 if(/^\/\/|^[a-z][a-z0-9+.-]*:/i.test(part))return "";
 const host=base.match(origin);if(!host)return "";
 const raw=part[0]==="/"?part.slice(1):base.slice(host[0].length).split("?")[0].replace(/[^/]*$/,"")+part;
 const i=raw.indexOf("?"),path=i<0?raw:raw.slice(0,i),parts=[];
 for(const seg of path.split("/")){if(seg===".."){if(!parts.length)return "";parts.pop();}else if(seg!==".")parts.push(seg);}
 return host[0]+parts.join("/")+(i<0?"":raw.slice(i));
}
function unxml(s){return s.replace(/&(?:amp|lt|gt|quot|apos|#\d+|#x[\da-fA-F]+);/g,x=>{
 const a={amp:"&",lt:"<",gt:">",quot:'"',apos:"'"},k=x.slice(1,-1);
 return a[k]||String.fromCodePoint(k.startsWith("#x")?parseInt(k.slice(2),16):+k.slice(1));
});}
function attrs(s){const a=Object.create(null);s.replace(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g,(_,k,x,y)=>{a[k.toLowerCase()]=unxml(x===undefined?y:x);return _;});return a;}
function tracks(xml){
 if(typeof xml!=="string"||xml.length>4000000||/<!DOCTYPE|<!ENTITY/i.test(xml))return [];
 const clean=xml.replace(/<!--[\s\S]*?-->/g,"").replace(/<\!\[CDATA\[([^<]*?)\]\]>/g,"$1");
 if(!/<(?:\w+:)?MPD\b/i.test(clean))return [];
 const stack=[],all=[];let period=0;
 const tokens=/<(\/?)(?:[\w.-]+:)?(MPD|Period|AdaptationSet|Representation|BaseURL|Role|Label|Accessibility|SegmentTemplate|SegmentList|SegmentBase|ContentProtection|S)\b([^>]*)>/gi;
 let m;
 while((m=tokens.exec(clean))){
  const tag=m[2].toLowerCase(),closing=m[1],parent=stack[stack.length-1];
  if(closing){
   if(!/^(mpd|period|adaptationset|representation)$/.test(tag))continue;
   if(!parent||parent.tag!==tag)return [];
   stack.pop();continue;
  }
  const a=attrs(m[3]);
  if(/^(mpd|period|adaptationset|representation)$/.test(tag)){
   if(tag==="period")period++;
   if(stack.length>16||all.length>10000)return [];
   const node={tag,a,parent,period,bases:[],flags:[],seg:false,protected:false,children:0};
   if(parent)parent.children++;
   if(tag==="representation"||tag==="adaptationset")all.push(node);
   if(!/\/\s*$/.test(m[3]))stack.push(node);
  }else if(parent){
   if(tag==="baseurl"||tag==="label"){
    const t=unxml(clean.slice(tokens.lastIndex,clean.indexOf("<",tokens.lastIndex)).trim());
    if(tag==="baseurl")parent.bases.push(t);else parent.flags.push(t);
   }else if(tag==="role"||tag==="accessibility")parent.flags.push(a.value||"");
   else if(tag==="contentprotection")parent.protected=true;
   else if(tag.startsWith("segment")){parent.seg=tag;parent.media=a.media||"";parent.template=a;parent.times=[];}
   else if(tag==="s"&&parent.times)parent.times.push([a.t||"",a.d||"",a.r||"0"]);
  }
 }
 if(stack.length)return [];
 const out=[];
 for(const item of all){
  if(item.tag==="adaptationset"&&item.children)continue;
  const chain=[];for(let p=item;p;p=p.parent)chain.unshift(p);
  const att=Object.assign(Object.create(null),...chain.map(n=>n.a));
  const flags=chain.map(n=>n.flags.join(" ")).join(" ");
  const lang=(att.lang||att["xml:lang"]||"").toLowerCase().replace(/_/g,"-");
  if(!/^(en|eng|zh|zho|chi|cmn)(-|$)/.test(lang))continue;
  if(/(?:audio|video)/i.test((att.contenttype||"")+" "+(att.mimetype||"")))continue;

  const seg=chain.filter(n=>n.seg).pop();
  if(chain.some(n=>n.protected)||seg&&seg.seg==="segmentlist")continue;
  if(!seg&&!item.bases.length&&!chain.some(n=>n.tag==="adaptationset"&&n.bases.length))continue;
  let bases=[url];
  for(const n of chain){
   if(!n.bases.length)continue;
   if(n.bases.length>16){bases=[];break;}
   const next=new Set();
   for(const root of bases.length?bases:["https://invalid.invalid/"]) for(const entry of n.bases){
    const u=resolve(root,entry);if(u&&origin.test(u))next.add(u);
   }
   bases=Array.from(next).slice(0,24);
  }
  let base=bases[0]||"";

  let clock="",slot=null;
  if(seg&&seg.seg==="segmenttemplate"){
   const templates=chain.filter(n=>n.template);
   const spec=Object.assign(Object.create(null),...templates.map(n=>n.template));
   const times=templates.map(n=>n.times).filter(a=>a.length).pop()||[];
   let media=spec.media||"";
   if(!media||media.includes("__ACT6IDX__")){continue;}
   if(/\$RepresentationID\$/.test(media)&&!/^[a-z0-9_.%-]{1,180}$/i.test(item.a.id||"")){continue;}
   if(/\$Bandwidth\$/.test(media)&&!/^\d+$/.test(att.bandwidth||""))continue;
   media=media.replace(/\$RepresentationID\$/g,()=>item.a.id).replace(/\$Bandwidth\$/g,()=>att.bandwidth);
   let multiple=false;
   media=media.replace(/\$(Number|Time)(?:%0(\d{1,2})d)?\$/g,(_,type,width)=>{
    if(slot)multiple=true;slot={type,width:+width||0};return "__ACT6IDX__";
   });
   if(multiple||media.includes("$")||media.split("?").slice(1).join("?").includes("__ACT6IDX__")){continue;}
   if(/^https:\/\//i.test(media))bases=[media];
   else bases=bases.map(b=>resolve(b,media));
   bases=Array.from(new Set(bases.filter(valid)));
   base=bases[0]||"";
   if(slot){
    if(!times.length&&!Number(spec.duration)){continue;}
    slot.start=Number(spec.startnumber||1);
    clock=id(JSON.stringify([slot.type,spec.timescale||"1",spec.presentationtimeoffset||"0",spec.duration||"",slot.start,times]));
   }
  }
  if(!valid(base)){continue;}
  if(out.length>500)return [];
  if(/forced|foreign|强制/i.test(flags)||/^(true|1)$/i.test(att.forced||""))continue;
  let kind=/^en/.test(lang)?"E":/hant|-(tw|hk|mo)\b|traditional|繁[体體]/i.test(lang+" "+flags)?"-":/hans|-(cn|sg)\b|simplified|简体|簡體/i.test(lang+" "+flags)?"Z":"U";
  if(kind!=="-")for(const variant of bases.filter(valid))out.push({kind,base:variant,clock,slot,period:item.period,cc:/caption|\bcc\b|transcribes-spoken-dialog/i.test(flags)});
 }
 put("en",out.filter(t=>t.kind==="E").length);put("zh",out.filter(t=>t.kind==="Z").length);
 return out;
}
// Store only differing path components and local identities. Require identical query and origin.
function pairing(src,dst){
 if(src.clock!==dst.clock)return null;
 const a=src.base.split("?")[0].split("/"),b=dst.base.split("?")[0].split("/");
 if(src.base.slice(a.join("/").length)!==dst.base.slice(b.join("/").length)||a.length!==b.length||a[2]!==b[2])return null;
 const diff=[];
 for(let i=3;i<a.length;i++)if(a[i]!==b[i]){
  if(!/^[A-Za-z0-9._%-]{1,160}$/.test(b[i])||b[i]===".."||b[i]==="."||/%2f|%5c/i.test(b[i]))return null;
  diff.push([i,b[i]]);
 }
 if(!diff.length||diff.length>6)return null;
 const sa=a.join("/"),sb=b.join("/");
 const query=src.base.slice(sa.length+1);
 const fields=query?query.split("&").map(id):[];
 if(fields.length>40)return null;
 return {fields,route:id(sa),self:id(src.base),other:id(dst.base),kind:src.kind,diff,at:src.slot?src.base.indexOf("__ACT6IDX__"):-1,width:dst.slot?dst.slot.width:0,tail:src.slot?sa.length-sa.indexOf("__ACT6IDX__")-"__ACT6IDX__".length:0};
}
function master(){
 if(!put("pairs","")||get("pairs"))return done();
 put("lease","");put("statsE","");put("statsZ","");inc("sessions");
 const all=tracks(body),pairs=[];
 for(const src of all){
  if(src.kind==="U")continue;
  let choices=all.filter(t=>t.base.split("/")[2]===src.base.split("/")[2]&&t.period===src.period&&t.kind===(src.kind==="E"?"Z":"E")&&t.base!==src.base);
  if(choices.length>1){const aligned=choices.filter(t=>t.clock===src.clock);if(aligned.length)choices=aligned;}
  if(src.kind==="Z"&&choices.some(t=>t.cc))choices=choices.filter(t=>t.cc);
  if(new Set(choices.map(t=>t.base)).size!==1)continue;
  const p=pairing(src,choices[0]);
  if(p&&!pairs.some(v=>v.self===p.self&&v.other===p.other&&v.kind===p.kind))pairs.push(p);
 }
 put("count",pairs.length);
 if(pairs.length&&pairs.length<=80){
  const state=JSON.stringify({at:Date.now(),pairs});
  if(put("pairs",state)&&get("pairs")===state)put("saved");
 }
 done();
}
function parse(s){
 if(typeof s!=="string"||!/^\s*WEBVTT\b/.test(s)||s.length>1200000)return null;
 const blocks=s.split(/((?:\r?\n)[ \t]*(?:\r?\n)(?:\r?\n)*)/),cues=[];
 const ms=x=>Math.round(x.replace(",",".").split(":").reduce((v,t)=>v*60+Number(t),0)*1000);
 for(let i=2;i<blocks.length;i+=2){
  const block=blocks[i];if(/^(NOTE|STYLE|REGION)(?:\s|$)/.test(block))continue;
  const m=/^((?:\d+:)?\d\d:\d\d[.,]\d{3})[ \t]+-->[ \t]+((?:\d+:)?\d\d:\d\d[.,]\d{3})[^\r\n]*\r?\n/m.exec(block);
  if(!m)continue;
  const pos=m.index+m[0].length,txt=block.slice(pos).trimEnd(),a=ms(m[1]),b=ms(m[2]);
  if(txt.length>8192||!Number.isSafeInteger(a)||!Number.isSafeInteger(b))return null;
  if(txt&&a<b)cues.push({i,pos,txt,a,b});
 }
 if(!cues.length||cues.length>12000)return null;
 return {map:(s.match(/^X-TIMESTAMP-MAP[^\r\n]*/im)||[""])[0],blocks,cues:cues.sort((a,b)=>a.a-b.a),nl:s.includes("\r\n")?"\r\n":"\n"};
}
// Probe the same pairs as R4. Keep every original cue, including CC and unmatched text.
function plain(s){return s.replace(/<[^<>\r\n]*>/g,"").replace(/\s+/g," ").trim();}
function ccOnly(s){
 if(s.length>800)return false;
 const x=plain(s);
 return /[♪♫♬【[(]/.test(x)&&!x.replace(/\[[^\]]{1,160}\]|\([^)]{1,160}\)|【[^】]{1,160}】|[♪♫♬]/g,"").replace(/[-–—\s]/g,"");
}
function merge(own,other,kind){
 const peers=other.cues,rows=[],uses=new Map(),owners=new Map();
 const d={total:own.cues.length,peer:peers.length,matched:0,same:0,weak:0,none:0,
   ccNone:0,ccWeak:0,ccMatched:0,grouped:0,usedBefore:0,usedAfter:0,reused:0};
 let j=0;
 for(const c of own.cues){
  while(j<peers.length&&peers[j].b<=c.a)j++;
  let best=null,score=0,over=false;
  const eligible=[];
  for(let k=j;k<peers.length&&peers[k].a<c.b&&k<j+80;k++){
   const p=peers[k],span=Math.min(p.b,c.b)-Math.max(p.a,c.a);
   if(span<=0)continue;
   over=true;
   if(span<0.35*Math.min(p.b-p.a,c.b-c.a))continue;
   const old=owners.get(p);
   if(!old||span>old.span)owners.set(p,{cue:c,span});
   else if(span===old.span)old.cue=null;
   eligible.push(p);
   if(span>score){best=p;score=span;}
  }
  if(!best){
   if(over){d.weak++;if(ccOnly(c.txt))d.ccWeak++;}
   else{d.none++;if(ccOnly(c.txt))d.ccNone++;}
   continue;
  }
  if(best.txt===c.txt){d.same++;continue;}
  if(ccOnly(c.txt))d.ccMatched++;
  if(uses.has(best))d.reused++;
  uses.set(best,true);
  rows.push({c,best,eligible});
 }
 d.usedBefore=uses.size;
 for(const {c,best,eligible} of rows){
  let second=best.txt;
  // A previously omitted line must prefer this cue, and be visibly sequential.
  if(eligible.length===2&&c.b-c.a<=6500&&!ccOnly(c.txt)){
   const [a,b]=eligible,gap=b.a-a.b,extra=best===a?b:a;
   const span=p=>Math.min(p.b,c.b)-Math.max(p.a,c.a);
   const fits=p=>p.b-p.a>=350&&span(p)>=0.55*(p.b-p.a)&&!ccOnly(p.txt)&&
      plain(p.txt)&&plain(p.txt)!==plain(c.txt)&&!/<\d+:/.test(p.txt);
   if(!uses.has(extra)&&owners.get(extra).cue===c&&gap>=0&&gap<=450&&
      fits(a)&&fits(b)&&span(a)+span(b)>=0.65*(c.b-c.a)&&
      plain(a.txt)!==plain(b.txt)&&plain(a.txt+" "+b.txt).length<=(kind==="E"?32:68)){
    second=a.txt+" "+b.txt;
    uses.set(extra,true);d.grouped++;
   }
  }
  const block=own.blocks[c.i],a=c.txt.replace(/\r?\n/g," "),b=second.replace(/\r?\n/g," ");
  own.blocks[c.i]=block.slice(0,c.pos)+(kind==="E"?a+own.nl+b:b+own.nl+a)+block.slice(c.pos+c.txt.length);
 }
 d.matched=rows.length;d.usedAfter=uses.size;
 put("stats"+kind,JSON.stringify(d));
 return rows.length?own.blocks.join(""):null;
}
function subtitle(){
 if(Object.entries($request.headers||{}).some(([k,v])=>k.toLowerCase()==="x-ac-subrequest"&&v==="1"))return done();
 const raw=get("pairs");if(!raw)return stop("noPair");
 const state=JSON.parse(raw),now=Date.now();
 if(!current(raw,state,now))return stop("stale");
 const candidates=[];
 const requestPath=url.split("?")[0],query=url.slice(requestPath.length+1);
 const actualFields=query?query.split("&"):[];
 if(actualFields.length>80)return stop("excess");
 for(const t of state.pairs){
  let normalized=requestPath,digits="";
  if(t.at>=0){
   digits=requestPath.slice(t.at,requestPath.length-t.tail);
   if(!/^\d{1,18}$/.test(digits))continue;
   normalized=requestPath.slice(0,t.at)+"__ACT6IDX__"+requestPath.slice(requestPath.length-t.tail);
  }
  if(id(normalized)!==t.route)continue;
  const fields=t.fields.map(k=>actualFields.find(x=>id(x)===k));
  if(fields.includes(undefined)){put("missingField");continue;}
  const suffix=fields.length?"?"+fields.join("&"):"";
  if(id(normalized+suffix)===t.self)candidates.push({...t,normalized,digits,suffix});
 }
 if(candidates.length!==1){put("hits",candidates.length);return stop("miss");}
 const hit=candidates[0],parts=hit.normalized.split("/");
 for(const [i,s] of hit.diff){if(!Number.isInteger(i)||i<3||i>=parts.length)return stop("invalid");parts[i]=s;}
 const reconstructed=parts.join("/")+hit.suffix;
 const target=reconstructed.replace("__ACT6IDX__",hit.digits.replace(/^0+(?=\d)/,"").padStart(hit.width,"0"));
 if(!valid(target)||target===url||target.split("/")[2]!==url.split("/")[2]||id(reconstructed)!==hit.other)return stop("invalid");
 const own=parse(body);if(!own)return stop("badOwn");
 const busy="busy."+String(parseInt(id(target).split(".")[0],36)%256);
 if(Number(get(busy))>now)return stop("busyHit");
 if(!put(busy,now+6500))return stop("lockFail");
 const finish=(k,obj)=>{if(finished)return;try{put(busy,0);put(k);}finally{done(obj);}};
 function reply(err,res,data){
  if(finished)return;
  try{
   if(err)return finish("network");
   const status=parseInt(String(res?.status??res?.statusCode??"").replace(/^HTTP\/\S+\s+/i,""),10);
   if(status!==200){if(status>=100&&status<600)put("status",status);return finish("httpFail");}
   if(get("pairs")!==raw||!current(raw,state,Date.now()))return finish("changed");
   const other=parse(data);if(!other)return finish("badPeer");
   if(own.map!==other.map)return finish("mapDiff");
   const merged=merge(own,other,hit.kind);
   if(!merged)return finish("unaligned");
   if(get("pairs")!==raw)return finish("changed");
   put("lease",JSON.stringify({key:id(raw),at:Date.now()}));inc("merges");
   return finish("merged",{body:merged});
  }catch(_){finish("replyError");}
 }
 if(typeof setTimeout==="function")timer=setTimeout(()=>finish("timeout"),5500);
 try{$httpClient.get({url:target,headers:{"X-AC-Subrequest":"1"},timeout:4,"auto-redirect":false,"auto-cookie":false},reply);}catch(_){finish("clientError");}
}
try{
 if(typeof url!=="string"||url.length>16384||!origin.test(url)||/[\s\\#\x00-\x1f]/.test(url))return done();
 if(/\.mpd$/i.test(url.split("?")[0]))return master();
 if(valid(url))return subtitle();
 done();
}catch(_){stop("exception");}
})();
