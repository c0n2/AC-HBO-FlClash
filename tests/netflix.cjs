'use strict';
// Synthetic data only. All possible network callbacks are traps.
const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),vm=require('node:vm');
const script=fs.readFileSync(__dirname+'/../AC-NF-iOS-R4.js','utf8');
const url='https://mock.edge.oca.nflxvideo.net/?o=1&v=2&e=3&t=PRIVATE_FIXTURE';
const ns='AC.NFiOS.D4.',key=ns+'track';
const str=(en,i)=>en?'This is the blue boat and we can see it '+i:'这是我们的蓝色小船，在这里 '+i;
function tt(l,n=105,step=4400){
 return '<tt xml:lang="'+l+'"><body><div>'+Array.from({length:n},(_,i)=>
 '<p begin="'+step*i+'ms" end="'+(step*i+2100)+'ms"><span>'+str(l.startsWith('en'),i)+'</span></p>').join('')+'</div></body></tt>';
}
function vtt(l,n=105,nl='\r\n',header=true){
 const stamp=m=>new Date(m).toISOString().slice(11,23);
 return ['WEBVTT'+(header?nl+'Language: '+l:''),'STYLE'+nl+'::cue { color: lime }','NOTE test',
 ...Array.from({length:n},(_,i)=>i+nl+stamp(4400*i)+' --> '+stamp(4400*i+2100)+' align:start'+nl+'<i>'+str(l==='en',i)+'</i>')].join(nl+nl)+nl;
}
function player(app='Loon',limits={}){
 const db={},notices=[],logs=[],outputs=[];let network=0,now=500000;
 const stop=()=>{network++;throw Error('no network')};
 const run=(body,opt={})=>{
  const outs=[];
  vm.runInNewContext(script,{
   ...(app==='Loon'?{$loon:'test'}:app==='Stash'?{$environment:{'stash-version':'test'}}:{$rocket:'test'}),$request:{url:opt.url??url,headers:{Cookie:'SYNTHETIC_ONLY'}},
   $response:{body,headers:opt.headers??{},[app==='Shadowrocket'?'statusCode':'status']:opt.status??200},
   Date:{now:()=>now},$persistentStore:{
    read:k=>db[k]??null,
    write:(v,k)=>{if(limits.noWrite||(limits.retryFailure&&k===key&&v.includes('"retry":')))return false;if(limits.fail&&k===key)return false;if(limits.truncate&&k===key&&v.length>4)v=v.slice(0,22);db[k]=v;return true}},
   $httpClient:{get:stop,post:stop},fetch:stop,$task:{fetch:stop},
   $notification:{post:(...a)=>{if(limits.deny)throw Error('denied');notices.push(a.join(' '))}},
   console:{log:m=>logs.push(m)},$done:o=>outs.push(o)
  },{timeout:1700});
  assert.equal(outs.length,1);assert.equal(network,0);
  assert.doesNotMatch(JSON.stringify([notices,logs]),/PRIVATE_FIXTURE|SYNTHETIC_ONLY|nflxvideo|blue boat|小船|Apple|https?:\/\//i);
  outputs.push(outs[0]);return outs[0].body??body;
 };
 return {db,run,notices,logs,outputs,tick:ms=>now+=ms};
}
const e=tt('en'),z=tt('zh-Hant');
for(const app of ['Loon','Shadowrocket','Stash']){
 for(const lang of ['zh-Hans','zh-Hant','zh','zh_CN','cmn-Hans']){
  test(app+' TTML both directions '+lang,()=>{
   const cn=tt(lang);
   for(const [a,b] of [[e,cn],[cn,e]]){
    const p=player(app);assert.equal(p.run(a),a);assert.match(p.logs.at(-1),/WAIT/);
    const out=p.run(b);assert.equal((out.match(/<br\/>/g)||[]).length,105);
    assert(out.indexOf('blue boat')<out.indexOf('小船'));assert.match(p.logs.at(-1),/OK/);
    assert(JSON.parse(p.db[key]).retry);p.tick(15000);p.run('');assert.equal(p.db[key],'0');assert.doesNotMatch(JSON.stringify(p.db),/boat|小船|PRIVATE_FIXTURE/);
   }
  });
 }
 test(app+' intervening empty, short, third-language and partial responses keep first track',()=>{
  const p=player(app);p.run(e);const orig=p.db[key];
  for(const [body,options] of [['',{}],[tt('zh',5),{}],[tt('es'),{}],['<tt invalid>',{}],[z,{status:206}],[z,{status:304}],['<?xml version="1.0"?><html/>',{}]]){
   assert.equal(p.run(body,options),body);assert.equal(p.db[key],orig);
  }
  assert.match(p.run(z),/<br\/>/);
 });
 for(const labeled of [true,false])test(app+' VTT '+(labeled?'declared':'unlabelled')+' timing, style and line endings',()=>{
  const a=vtt('en',105,'\n',labeled),b=vtt('zh',105,'\r\n',labeled);
  for(const [x,y,nl] of [[a,b,'\r\n'],[b,a,'\n']]){
   const p=player(app);p.run(x);const out=p.run(y);
   assert.match(out,/NOTE test/);assert.match(out,/::cue/);assert(out.includes('align:start'+nl));
   assert(out.includes('blue boat and we can see it 0'+nl+'这是我们的蓝色小船'));
   assert.equal((out.match(/-->/g)||[]).length,105);assert.match(p.logs.at(-1),/OK/);
  }
 });
 test(app+' duplicate and expired tracks cannot combine',()=>{
  const p=player(app);p.run(e);assert.equal(p.run(e),e);p.tick(120001);assert.equal(p.run(z),z);
  assert.match(p.logs.at(-1),/WAIT/);assert.match(p.run(e),/<br\/>/);
 });
 test(app+' mismatched episodes and VTT timestamp maps never combine',()=>{
  const p=player(app);p.run(e);const other=tt('zh',105,9200);assert.equal(p.run(other),other);assert.match(p.logs.at(-1),/TIME/);
  const q=player(app),m=(l,n)=>vtt(l).replace('WEBVTT','WEBVTT\r\nX-TIMESTAMP-MAP=MPEGTS:'+n+',LOCAL:00:00:00.000');
  q.run(m('en',0));assert.equal(q.run(m('zh',5000)),m('zh',5000));
 });
}
test('denied notifications never break pairing',()=>{
 const p=player('Loon',{deny:true});p.run(e);assert.match(p.run(z),/<br\/>/);assert.equal(p.notices.length,0);
});
test('failed or truncated store signals STORE and returns original track',()=>{
 for(const limits of [{fail:true},{truncate:true}]){
  const p=player('Shadowrocket',limits);assert.equal(p.run(e),e);assert.match(p.logs.at(-1),/STORE/);
  assert.equal(p.run(z),z);assert.notEqual(p.db[key]?.length,22);
 }
});
test('unexpected URL never touches local storage or UI',()=>{
 const p=player();for(const u of [url.replace('.net/','.net.example/'),url.replace('/?','/video?'),url.replace('o=','q='),url.replace('https://','https://example.org/?'),url.replace('?o=1','?o=BAD')])assert.equal(p.run(e,{url:u}),e);
 assert.deepEqual(p.db,{});assert.equal(p.logs.length+p.notices.length,0);
});
test('ambiguous language stays untouched and malformed TTML cannot replace a valid track',()=>{
 const p=player();p.run(e);const a=p.db[key];
 for(const body of [tt('fr'),tt('ja'),z.replace('zh-Hant','und').replaceAll('这是我们的蓝色小船，在这里','x'),z.replace('<tt ','<!DOCTYPE x><tt '),z.replace('<div>','<div begin="1s">'),z.replace('2100ms','-1s')]){
  assert.equal(p.run(body),body);assert.equal(p.db[key],a)
 }
});
test('full 206 only, declared base language in header, order and XML escaping',()=>{
 const p=player(),en=e.replace(' xml:lang="en"','').replace('blue','blue &amp; gold');
 p.run(en,{status:'HTTP/1.1 206 Partial Content',headers:{'Content-Range':'bytes 0-'+(en.length-1)+'/'+en.length,'Content-Language':'en'}});
 assert.match(p.run(z),/blue &amp; gold/);
});
test('large illustrated episode, duplicate English, capped notifications',()=>{
 const p=player(),en=tt('en',750),cn=tt('zh',750);
 for(let i=0;i<5;i++)p.run(en);
 assert(p.notices.length<=2);assert.equal((p.run(cn).match(/<br\/>/g)||[]).length,750);assert.match(p.notices.at(-1),/OK/);
});
test('configuration covers the ordinary HTTPS menu endpoint and recognized alternate client forms',()=>{
 for(const u of [url.replace('https:','http:'),url.replace('mock.edge.','demo.test.edge.'),url.replace('.net/','.net:443/')]){
  const p=player();p.run(e,{url:u});assert.match(p.logs.at(-1),/WAIT/);assert.match(p.run(z,{url:u}),/<br\/>/);
 }
});
test('matching times with only weak cue overlaps must not force a bilingual response',()=>{
 const p=player();p.run(e);
 const drift=z.replace(/(\d+)ms/g,(_,n)=>(Number(n)+1000)+'ms');
 assert.equal(p.run(drift),drift);assert.match(p.logs.at(-1),/ALIGN/);
});
test('reject incomplete ranges even if their text looks like a complete document',()=>{
 const p=player();p.run(z);
 for(const range of ['bytes 1-10/11','bytes 0-0/1','bytes 0-200/*']) {
  assert.equal(p.run(e,{status:206,headers:{'content-range':range}}),e);
  assert.match(p.logs.at(-1),/SLICE TT TAIL|SIZE TT|NOHDR TT/);
 }
 assert.match(p.run(e),/<br\/>/);
});
test('preserve TTML namespaces, ticks, line breaks and byte order mark',()=>{
 const file=language=>'\uFEFF'+tt(language).replace('<tt ','<tt:tt xmlns:tt="http://www.w3.org/ns/ttml" tickRate="1000" ').replace('</tt>','</tt:tt>').replaceAll('ms"','t"').replaceAll('<p ','<tt:p ').replaceAll('</p>','</tt:p>').replaceAll('blue boat','blue<br/>boat');
 const p=player();p.run(file('en'));const result=p.run(file('zh-TW'));
 assert(result.startsWith('\uFEFF<tt:tt '));assert.match(result,/<tt:span>.+blue boat.+<\/tt:span><tt:br\/><tt:span>这是/);
});
test('unknown format, empty content and missing track labels have distinct codes',()=>{
 const p=player();
 for(const [body,code] of [['','SKIP EMPTY'],['#EXTM3U','SKIP OTHER'],[vtt('es'),'LANG'],[tt('en',8),'SHORT'],[tt('en').replace('2100ms','bad'),'PARSE']]){
  assert.equal(p.run(body),body);assert(p.logs.at(-1).startsWith('AC-N4 '+code));
 }
 assert.equal(p.db[key],undefined);
});
test('late stale track is retired even on a partial response',()=>{
 const p=player();p.run(e);p.tick(120001);
 p.run(z,{status:206});assert.equal(p.db[key],'0');
});

const span=(n,more={})=>({status:206,headers:{'cOntent-rAnge':'bytes 0-'+(n-1)+'/'+n,'content-LENGTH':String(n),...more}});
const part=(s,more={})=>({status:206,headers:{'Content-Range':s,...more}});
for(const app of ['Loon','Shadowrocket','Stash']){
 test(app+' 60 non-subtitle partials never cause a banner, rewrite or lost first track',()=>{
  const p=player(app);p.run(e);const first=p.db[key];
  const media=[['abcd','video/mp4'],['WEBVTT','audio/mp4'],['\0\0\0\x18moof','application/octet-stream'],
   ['binary\0\0','',''],['',''],['abcdef','application/octet-stream'],['abcd','image/png'],['--abc','multipart/byteranges'],[new Uint8Array([0,2]),'']];
  for(let i=0;i<60;i++){
   const [body,type]=media[i%media.length];
   p.run(body,part('bytes 0-3/80000',{'Content-Type':type}));
   assert.equal(Object.keys(p.outputs.at(-1)).length,0);p.tick(1000)
  }
  assert.equal(p.notices.length,1);assert.equal(p.db[key],first);
  assert(p.logs.length<=6);assert.doesNotMatch(p.logs.join(' '),/PART|SLICE/);
  assert.match(p.run(z),/<br\/>/);assert.match(p.notices.at(-1),/OK/);
 });
 test(app+' genuine slices have a location, cannot be spliced and share one warning',()=>{
  const p=player(app);p.run(e);const keep=p.db[key];
  const n=Buffer.byteLength(z),l=z.indexOf('<p '),r=z.indexOf('</p>')+4;
  const m=Buffer.byteLength(z.slice(0,l)),end=Buffer.byteLength(z.slice(0,r));
  for(const [raw,range,pos] of [[z.slice(0,l),'0-'+(m-1),'HEAD'],[z.slice(l,r),m+'-'+(end-1),'MID'],[z.slice(l),m+'-'+(n-1),'TAIL']]){
   p.tick(13000);assert.equal(p.run(raw,part('bytes '+range+'/'+n)),raw);
   assert.equal(p.logs.at(-1),'AC-N4 SLICE TT '+pos);
   assert.equal(p.db[key],keep);assert.equal(Object.keys(p.outputs.at(-1)).length,0)
  }
  p.run(vtt('en'),{status:206});
  assert.match(p.logs.at(-1),/NOHDR VTT/);
  assert.equal(p.notices.length,2);assert.match(p.run(z),/<br\/>/);assert.match(p.notices.at(-1),/OK/);
 });
 test(app+' decoded whole gzip TTML and full UTF-8 range with corrected length, BOM and emoji',()=>{
  const p=player(app),gzip=require('node:zlib').gzipSync;
  const a=e.replace('boat','boat 🚤'),b='\uFEFF'+z;
  p.run(a,span(gzip(a).length,{'Content-Encoding':'gzip','Content-Type':'application/ttml+xml'}));
  assert.match(p.logs.at(-1),/WAIT TT EN 105 DECODED/);
  const n=Buffer.byteLength(b),o=span(n,{'ETag':'DUMMY','Last-Modified':'STALE','Content-Type':'application/ttml+xml','Content-Encoding':'identity','Transfer-Encoding':'chunked'});
  o.headers['cOntent-rAnge']='Bytes 0 - '+(n-1)+' / '+n;
  const result=p.run(b,o),h=p.outputs.at(-1).headers,size=Buffer.byteLength(result);
  assert.match(result,/🚤/);assert(result.startsWith('\uFEFF'));assert.equal((result.match(/<br\/>/g)||[]).length,105);
  assert.equal(h['Content-Range'],'bytes 0-'+(size-1)+'/'+size);assert.equal(h['Content-Length'],String(size));
  assert.deepEqual(Object.keys(h).sort(),['Content-Length','Content-Range','Content-Type']);
  assert(JSON.parse(p.db[key]).retry);assert.match(p.logs.at(-1),/OK TT ZT 105 105 FULL/);
 });
 test(app+' full decoded WebVTT returns uncompressed text with current byte range',()=>{
  const p=player(app),a=vtt('en'),b=vtt('zh'),n=require('node:zlib').brotliCompressSync(b).length;
  p.run(a,span(Buffer.byteLength(a)));const out=p.run(b,span(n,{'Content-Encoding':'br','Content-Type':'text/vtt'}));
  assert.match(out,/blue boat/);assert.match(out,/小船/);
  const h=p.outputs.at(-1).headers;assert(!('Content-Encoding' in h));assert.equal(h['Content-Length'],String(Buffer.byteLength(out)));
  assert.match(p.logs.at(-1),/OK VTT ZH 105 105 DECODED/);
 });
}
test('no trust in missing, invalid or conflicting bounds, corrupted text, or unsupported encoding',()=>{
 const p=player(),n=Buffer.byteLength(z);p.run(e);const first=p.db[key];
 for(const [opts,reason,body=z] of [[part('bytes 0-5/*'),'NOHDR'],[part('bytes 9-5/20'),'SIZE'],[part('bytes 0-19/19'),'SIZE'],
 [part('bytes 0-999/1000',{'content-encoding':'gzip'}),'ENC'],[span(n+3,{'content-type':'application/ttml+xml'}),'SIZE'],
 [span(n,{'content-LENGTH':'1'}),'SIZE'],[span(n,{'content-encoding':'xyz'}),'ENC'],[span(n,{'content-encoding':'br'}),'ENC',z.slice(0,-5)],
 [span(n),'ENC',z.replace('小','\uFFFD')],[{...part('bytes 1-20/30'),status:200},'NOHDR'],[span(n,{'Content-Type':'text/vtt'}),'FORMAT']]){
  assert.equal(p.run(body,opts),body);assert.equal(p.db[key],first);assert(p.logs.at(-1).startsWith('AC-N4 '+reason+' '),p.logs.at(-1));
  assert.deepEqual(Object.keys(p.outputs.at(-1)),[]);
 }
 assert.equal(p.notices.length,2);
});
test('alerts for changing track sizes and alternating problems are bounded even across 120s expiry',()=>{
 const p=player();
 for(let i=0;i<10;i++){
  p.run(tt('en',100+i));p.run(z,part('bytes 0-10/22'));p.run(vtt('zh'),{status:206});p.tick(28000);
 }
 assert.equal(p.notices.length,2);p.tick(20001);p.run(tt('en',123));assert.equal(p.notices.length,3);
 p.run('abcd',part('bytes 2-5/8',{'content-type':'text/vtt'}));assert.equal(p.notices.length,4);
 p.tick(120001);p.run('abc',part('bytes 2-4/9',{'content-type':'audio/mp4'}));assert.equal(p.db[key],'0');
});
test('no notification loop with unwritable storage',()=>{
 const p=player('Loon',{noWrite:true});
 for(let i=0;i<15;i++){p.run(z,{status:206});p.run(e)}
 assert.equal(p.notices.length,0);assert.match(p.logs.at(-1),/STORE/);assert.deepEqual(p.db,{});
});
test('reject incomplete XML, nested documents and non-UTF-8 declarations',()=>{
 const p=player();p.run(e);const first=p.db[key];
 for(const bad of [z.replace('</body>',''),z.replace('</tt>','</x:tt>'),z+z,vtt('zh')+vtt('zh'),'<?xml version="1.0" encoding="UTF-16"?>'+z]){
  p.run(bad,span(Buffer.byteLength(bad)));assert.equal(p.db[key],first);assert.deepEqual(Object.keys(p.outputs.at(-1)),[]);
  assert.match(p.logs.at(-1),/PARSE|ENC/);
 }
 p.run(z,span(Buffer.byteLength(z),{'Content-Type':'application/ttml+xml; charset=utf-16'}));assert.match(p.logs.at(-1),/ENC/);
 assert.match(p.run(z,span(Buffer.byteLength(z),{'Content-Type':'application/ttml+xml; charset="utf-8"'})),/<br\/>/);
});
test('at precisely 120 seconds the first track expires, and no N1 state is consumed',()=>{
 const p=player();p.db['AC.NFiOS.D1.track']='OLD';p.run(e);p.tick(120000);
 assert.equal(p.run(z),z);assert.match(p.logs.at(-1),/WAIT TT ZT/);assert.equal(p.db['AC.NFiOS.D1.track'],'OLD');
});
// N4: a replay may carry different transfer headers, but not a different document.
const whole=(s,status)=>status===206?span(Buffer.byteLength(s)):{status:200};
for(const app of ['Loon','Shadowrocket','Stash'])for(const make of [tt,vtt])for(const status of [200,206])for(const [la,lb] of [['en','zh'],['zh','en']]){
 test([app,make.name,status,la,'repeated target and hard expiry'].join(' '),()=>{
  const a=make(la),b=make(lb),p=player(app,{deny:true});
  const go=s=>p.run(s,whole(s,status));
  go(a);p.tick(1000);go(make(lb,4));p.tick(27000);
  const good=go(b);
  assert(good.includes('blue boat')&&good.includes('小船'));assert.match(p.logs.at(-1),/ OK /);
  const kept=p.db[key];assert(!kept.includes(lb==='en'?'blue boat':'小船'));
  p.tick(400);const again=go(b);assert.equal(again,good);assert.equal(kept,p.db[key]);
  assert.match(p.logs.at(-1),/REPLAY/);assert.equal(p.notices.length,0);
  p.tick(14000);assert.equal(p.run(b,whole(b,status===206?200:206)),good);
  assert.equal(p.db[key],kept);assert.match(p.db.ac4,/WAIT[\s\S]*SHORT[\s\S]*OK[\s\S]*REPLAY/);
  assert.doesNotMatch(p.db.ac4,/blue boat|小船|https?:|PRIVATE_FIXTURE|SYNTHETIC/);
  p.tick(600);assert.equal(go(b),b);assert.match(p.logs.at(-1),/WAIT/);
 });
}
test('duplicate first track does not extend 120 s or break a retry window',()=>{
 const p=player();p.run(e);p.tick(119000);p.run(e);p.tick(100);
 const out=p.run(z);assert.match(out,/<br\/>/);p.tick(500);assert.equal(p.run(e),e);
 assert.equal(p.run(z),out);p.tick(400);p.run('m',{headers:{'Content-Type':'audio/mp4'}});assert.equal(p.db[key],'0');
});
test('different content at identical times is never treated as a replay',()=>{
 for(const alt of [z.replace('小船','花园'),z.replace('zh-Hant','zh-Hans'),tt('zh',110,4200),vtt('zh')]){
  const p=player();p.run(e);p.run(z);p.tick(40);assert.equal(p.run(alt),alt);assert.match(p.logs.at(-1),/WAIT/);
 }
});
test('late or malformed data and incomplete ranges do not consume a valid replay',()=>{
 const p=player();p.run(e);const good=p.run(z),kept=p.db[key];
 for(const [body,options] of [[z,part('bytes 0-10/999')],[z,{status:206}],[tt('fr'),{}],['<tt bad>',{}],[tt('zh',3),{}]]){
  assert.equal(p.run(body,options),body);assert.equal(p.db[key],kept);
 }
 assert.equal(p.run(z),good);
});
test('failure to retain the first track still returns the initial merge and retires the slot',()=>{
 const p=player('Loon',{retryFailure:true});p.run(e);assert.match(p.run(z),/<br\/>/);
 assert.equal(p.db[key],'0');assert.match(p.db.ac4,/NOKEEP/);assert.equal(p.run(z),z);
});
test('invalid expiry, rollback and damaged replay state cannot authorize a replay',()=>{
 for(const damage of [v=>v.retry.until+=1,v=>v.retry.at+=20000,v=>v.retry.tag='wrong',v=>v.retry=null,v=>v.at+=999999]){
  const p=player();p.run(e);p.run(z);const v=JSON.parse(p.db[key]);damage(v);p.db[key]=JSON.stringify(v);
  assert.equal(p.run(z),z);
 }
 const p=player();p.run(e);p.tick(1000);p.run(z);p.tick(-100);assert.equal(p.run(z),z);
});
test('bounded diagnostic history, no duplicate alerts, cannot touch earlier releases',()=>{
 const p=player();p.db['AC.NFiOS.D2.track']='OLD';p.run(e);const out=p.run(z);
 for(let i=0;i<25;i++){p.tick(30);assert.equal(p.run(z),out)}
 assert.equal(p.notices.length,2);assert.equal(p.db['AC.NFiOS.D2.track'],'OLD');
 assert(p.db.ac4.length<750);assert(p.db.ac4.split('\n').length<=10);assert.match(p.db.ac4,/REPLAY/);
 p.tick(16000);p.run('abc');assert.doesNotMatch(JSON.stringify(p.db),/blue boat|小船|PRIVATE_FIXTURE|SYNTHETIC/);
});
// N4: synthetic 206 windows, including complete cues inside a partial file.
function windowBody(lang,offset=0,n=23,style=true,head=false){
 const stamp=m=>new Date(m).toISOString().slice(11,23);
 const setting=style?' position:50.00%,middle align:middle size:80.00% line:84.67%':'';
 return (head?'WEBVTT\n\n':'cut edge\n\n')+Array.from({length:n},(_,i)=>
   i+'\n'+stamp(offset+2400*i)+' --> '+stamp(offset+2400*i+2100)+setting+'\n'+str(lang==='en',i)+'\n\n').join('')+(head?'':'partial tail');
}
function bytes(s,start=600,h={}){
 const size=Buffer.byteLength(s);
 return part('bytes '+start+'-'+(start+size-1)+'/'+(start+size+900),{'Content-Length':String(size),'Content-Type':'text/vtt',...h});
}
for(const app of ['Loon','Shadowrocket','Stash'])for(const headed of [true,false])for(const first of ['en','zh']){
 test([app,'byte-stable VTT',headed,first].join(' '),()=>{
  const p=player(app),a=windowBody(first,300000,23,true,headed),b=windowBody(first==='en'?'zh':'en',300000,23,true,headed);
  assert.equal(p.run(a,bytes(a)),a);assert.match(p.logs.at(-1),/WAIT VTT/);
  const out=p.run(b,bytes(b));assert.match(p.logs.at(-1),/OK VTT/);
  assert.equal(Buffer.byteLength(out),Buffer.byteLength(b));
  assert.equal(p.outputs.at(-1).headers['Content-Range'],bytes(b).headers['Content-Range']);
  if(!headed){assert(out.startsWith('cut edge\n\n'));assert(out.endsWith('partial tail'))}
  assert.equal((out.match(/-->/g)||[]).length,23);
  assert.equal((out.match(/blue boat/g)||[]).length,23);
  assert.equal((out.match(/小船/g)||[]).length,23);assert(out.indexOf('blue boat')<out.indexOf('小船'));
  p.tick(14999);assert.equal(p.run(b,bytes(b)),out);assert.match(p.logs.at(-1),/REPLAY/);
  p.tick(1);p.run('x');assert.equal(p.db[key],'0');
  assert.doesNotMatch(JSON.stringify(p.db),/blue boat|小船|https?:|PRIVATE_FIXTURE|cut edge/);
 });
}
test('no range inflation, no truncated, misaligned or third-language text',()=>{
 const a=windowBody('en'),b=windowBody('zh'),p=player();p.run(a,bytes(a));const keep=p.db[key];
 for(const bad of [b.replace('小船','\uFFFD'),windowBody('zh',0,4),b.replace(/小船/g,'それ'),b.replace(/小船/g,'\0'),b.replace('00:00:02.400','bad'),b.replace('0\n','0\nWEBVTT\n')]){
  assert.equal(p.run(bad,bytes(bad)),bad);assert.equal(p.db[key],keep);
 }
 for(const extra of [{'content-encoding':'gzip'},{'Content-Length':'8'},{'Content-Type':'text/vtt;charset=iso-8859-1'},{'Content-Language':'ja'}]){
  assert.equal(p.run(b,bytes(b,600,extra)),b);assert.equal(p.db[key],keep);
 }
 const compact=windowBody('zh',0,23,false);
 assert.equal(p.run(compact,bytes(compact)),compact);assert.match(p.logs.at(-1),/SPACE/);
 const late=windowBody('zh',60000);assert.equal(p.run(late,bytes(late)),late);assert.match(p.logs.at(-1),/TIME/);
});
test('self-contained VTT units keep internal byte offsets and timestamp maps',()=>{
 const p=player(),pair=l=>[0,45000].map(t=>windowBody(l,t,15,true,true).replace('WEBVTT','WEBVTT\nX-TIMESTAMP-MAP=LOCAL:00:00:00.000,MPEGTS:900000'));
 const a=pair('en').join(''),b=pair('zh').join('');p.run(a,bytes(a));
 const out=p.run(b,bytes(b));
 assert.match(p.logs.at(-1),/OK VTT/);assert.match(out,/blue boat/);
 assert.deepEqual(out.split('WEBVTT').map(s=>Buffer.byteLength(s)),b.split('WEBVTT').map(s=>Buffer.byteLength(s)));
 const q=player();q.run(a,bytes(a));const shifted=b.replaceAll('900000','900001');assert.equal(q.run(shifted,bytes(shifted)),shifted);
});
test('uneven windows merge only the shared interval, preserve clocks and outer cues',()=>{
 const a=windowBody('en',24000,23),b=windowBody('zh',0,23),p=player();
 p.run(a,bytes(a));const out=p.run(b,bytes(b));
 assert.match(p.logs.at(-1),/OK VTT/);assert.equal((out.match(/blue boat/g)||[]).length,13);
 assert.equal((out.match(/小船/g)||[]).length,23);assert.equal(Buffer.byteLength(out),Buffer.byteLength(b));
 assert(out.startsWith(b.split('00:00:24.000')[0]));
});

// N4: two consecutive windows may arrive ahead of the parallel track.
// Each synthetic track uses disjoint byte intervals and its own total.
function series(lang,i=0,options={}){
 const english=lang==='en';
 const body=windowBody(english?'en':'zh',i*55200+(options.offset||0),options.n||23,true,true)
   .replace('WEBVTT','WEBVTT\nLanguage: '+lang)
   .replaceAll('小船',lang==='zh-Hant'?'綠船':'绿船');
 const start=100+i*6000;
 const end=start+Buffer.byteLength(body)-1;
 const range='bytes '+start+'-'+end+'/'+(options.total||(english?70000:60000));
 return [body,part(range,{'Content-Type':'text/vtt'})];
}
const hits=(s,term)=>s.split(term).length-1;
for(const app of ['Loon','Shadowrocket','Stash']){
 for(const zh of ['zh-Hans','zh-Hant'])for(const first of ['en',zh]){
  const second=first==='en'?zh:'en', cn=zh==='zh-Hans'?'绿船':'綠船';
  test([app,first,second,'prefetch in order, targets reversed, two replays'].join(' '),()=>{
   const p=player(app);p.db['AC.NFiOS.D3.track']='BASE';p.db.ac3='OLD';
   const get=(lang,i)=>p.run(...series(lang,i));
   get(first,0);p.tick(1500);get(first,1);
   for(const i of [1,0,1,0]){
    p.tick(900);const merged=get(second,i);
    assert.equal(hits(merged,cn),23);assert.equal(hits(merged,'blue boat'),23);
    assert(merged.indexOf('blue boat')<merged.indexOf(cn));
    assert.equal(Buffer.byteLength(merged),Buffer.byteLength(series(second,i)[0]));
   }
   assert.match(p.logs.at(-1),/REPLAY/);assert.equal(p.db.ac3,'OLD');
   assert.equal(p.db['AC.NFiOS.D3.track'],'BASE');
   assert(!p.db[key].includes(first==='en'?cn:'blue boat'));p.tick(15000);
   p.run('x');assert.equal(p.db[key],'0');
  });
 }
 test(app+' split windows survive distinct deadlines and a repeated first track',()=>{
  const p=player(app);p.run(...series('en',0));p.tick(108000);
  p.run(...series('en',1));p.tick(1000);p.run(...series('en',0));
  assert.match(p.run(...series('zh-Hans',0)),/blue boat/);
  p.tick(11000);p.run('x');
  assert.equal(hits(p.db[key],'blue boat'),23);
  assert.match(p.run(...series('zh-Hans',1)),/blue boat/);
  p.tick(15000);p.run('x');assert.equal(p.db[key],'0');
 });
 test(app+' one target covering the end of one segment and start of another',()=>{
  const p=player(app);p.run(...series('zh-Hant',0));p.run(...series('zh-Hant',1));
  const target=series('en',0,{offset:24000,n:26});
  const result=p.run(...target);assert.equal(hits(result,'綠船'),26);
  assert.equal(Buffer.byteLength(result),Buffer.byteLength(target[0]));
  assert.equal(p.run(...target),result);assert.match(p.logs.at(-1),/REPLAY/);
 });
 test(app+' no extrapolation when the next target arrives alone',()=>{
  const p=player(app);p.run(...series('zh-Hans',0));p.run(...series('en',0));
  const b=series('en',1);assert.equal(p.run(...b),b[0]);
  assert.match(p.logs.at(-1),/NEED/);
  assert.match(p.run(...series('zh-Hans',1)),/blue boat/);
 });
}
test('different Chinese tracks cannot share windows, seek back to the start replaces tail',()=>{
 const p=player();p.run(...series('zh-Hans',0));p.run(...series('zh-Hant',1));
 assert.doesNotMatch(p.db[key],/绿船/);assert.match(p.db[key],/綠船/);
 p.run(...series('zh-Hans',6));p.run(...series('zh-Hans',0));
 assert.equal(hits(p.db[key],'绿船'),23);
 const other=series('en',6);assert.equal(p.run(...other),other[0]);
});
test('a new source total or mismatched clocks break adjacency, max two consecutive windows',()=>{
 const p=player();for(const i of [0,1,2])p.run(...series('en',i));
 assert.equal(hits(p.db[key],'blue boat'),46);
 p.run(...series('en',3,{total:80000}));assert.equal(hits(p.db[key],'blue boat'),23);
 p.run(...series('en',4,{total:80000,offset:200000}));assert.equal(hits(p.db[key],'blue boat'),23);
});
test('same timing with different content is not a replay, other languages stay untouched',()=>{
 const p=player();p.run(...series('en',0));p.run(...series('zh-Hans',0));
 const b=series('zh-Hans',0);b[0]=b[0].replaceAll('绿船','紫花');
 assert.equal(p.run(...b),b[0]);assert.doesNotMatch(p.logs.at(-1),/REPLAY/);
});
for(const app of ['Loon','Shadowrocket','Stash']){
 test(app+' two target chunks in one source use the original 15s horizon',()=>{
  const p=player(app),a=series('zh-Hans',0,{n:46}),b=series('en',0),c=series('en',1);
  p.run(...a);const r1=p.run(...b);assert.equal(hits(r1,'绿船'),23);
  const expiry=JSON.parse(p.db[key]).until;p.tick(12000);
  const r2=p.run(...c);assert.equal(hits(r2,'绿船'),23);assert.match(p.logs.at(-1),/SPLIT/);
  assert.equal(JSON.parse(p.db[key]).until,expiry);p.tick(2999);
  assert.equal(p.run(...b),r1);assert.equal(p.run(...c),r2);
  assert.match(p.logs.at(-1),/REPLAY/);p.tick(1);
  assert.equal(p.run(...c),c[0]);assert.doesNotMatch(p.db[key],/绿船/);
 });
 test(app+' a different total or mismatched order cannot authorize a split target',()=>{
  for(const opts of [{total:79000},{offset:-12000}]){
   const p=player(app);p.run(...series('zh-Hans',0,{n:46}));p.run(...series('en',0));
   const c=series('en',1,opts);assert.equal(p.run(...c),c[0]);assert.doesNotMatch(p.logs.at(-1),/SPLIT|REPLAY/);
  }
 });
}
test('a cross-window response never coalesces targets from different resources',()=>{
 const p=player();p.run(...series('en',0));p.run(...series('en',1));
 p.run(...series('zh-Hant',0));
 const next=series('zh-Hant',1,{total:69000});
 assert.equal(p.run(...next),next[0]);assert.doesNotMatch(p.logs.at(-1),/OK|REPLAY/);
});
test('host storage races preserve concurrent writes and pass the unmodified target',()=>{
 const p=player();p.run(...series('en',0));const v=p.db[key];
 let reads=0;Object.defineProperty(p.db,key,{get:()=>++reads<2?v:'CONCURRENT',set:()=>{throw Error('collision')}});
 const b=series('zh-Hant',0);assert.equal(p.run(...b),b[0]);assert.match(p.logs.at(-1),/RACE/);assert.equal(p.db[key],'CONCURRENT');
});
// Two independent script calls with a controlled storage interleaving.
function interruptSlot(p,initial,{atRead,atWrite,other}){
 let value=initial,reads=0,writes=0;
 Object.defineProperty(p.db,key,{
  get(){if(++reads===atRead)value=other;return value},
  set(raw){value=++writes===atWrite?other:raw}
 });
 return ()=>writes;
}
for(const app of ['Loon','Shadowrocket','Stash']){
 for(const when of [{atRead:2},{atWrite:1}]){
  test(app+' neighboring first-track request between read and commit '+JSON.stringify(when),()=>{
   const p=player(app),peer=player(app);peer.run(...series('zh-Hant',1));p.tick(15);
   const writes=interruptSlot(p,'0',{...when,other:peer.db[key]});
   const first=series('zh-Hant',0);assert.equal(p.run(...first),first[0]);
   assert(writes()<=2);assert.match(p.logs.at(-1),/NEXT/);
   assert.equal(JSON.parse(p.db[key]).pair.length,2);
   assert.equal(JSON.parse(p.db[key]).until,620000);
   for(const i of [1,0])assert.equal(hits(p.run(...series('en',i)),'綠船'),23);
  });
  test(app+' concurrent expiry removes an old slot '+JSON.stringify(when),()=>{
   const p=player(app),peer=player(app);peer.run(...series('en',5));p.tick(125000);
   interruptSlot(p,peer.db[key],{...when,other:'0'});
   p.run(...series('zh-Hans',1));assert.match(p.logs.at(-1),/WAIT/);
   assert.match(p.run(...series('en',1)),/绿船/);
  });
  test(app+' duplicate first track keeps peer expiry '+JSON.stringify(when),()=>{
   const p=player(app),peer=player(app);peer.run(...series('en',0));p.tick(110000);
   interruptSlot(p,'0',{...when,other:peer.db[key]});p.run(...series('en',0));
   assert.equal(p.db[key],peer.db[key]);assert.match(p.logs.at(-1),/SAME/);
   p.tick(10000);p.run('x');assert.equal(p.db[key],'0');
  });
 }
 for(const incoming of [series('zh-Hans',0),series('en',6),series('en',1,{total:99999})]){
  test(app+' concurrent unrelated write must survive '+incoming[0].slice(0,28).replace(/\s/g,' ')+' '+incoming[1].headers['Content-Range'],()=>{
   const p=player(app),peer=player(app);peer.run(...incoming);
   const writes=interruptSlot(p,'0',{atRead:2,other:peer.db[key]});
   const cur=series('en',0);assert.equal(p.run(...cur),cur[0]);
   assert.equal(writes(),0);assert.equal(p.db[key],peer.db[key]);assert.match(p.logs.at(-1),/RACE/);
  });
 }
 test(app+' adjacent target pair with different source end reports need for peer',()=>{
  const p=player(app);p.run(...series('en',0,{n:25}));p.run(...series('zh-Hans',0));
  assert.match(p.logs.at(-1),/OK/);
  p.run(...series('zh-Hans',1));assert.match(p.logs.at(-1),/NEED/);
  assert.match(p.run(...series('en',1)),/绿船/);
 });
}
for(const app of ['Loon','Shadowrocket','Stash']){
 test(app+' a cleanup landing after successful staging is reconciled once',()=>{
  const p=player(app),writes=interruptSlot(p,'0',{atWrite:1,other:'0'});
  const a=series('en',1);assert.equal(p.run(...a),a[0]);assert.equal(writes(),2);
  assert.match(p.logs.at(-1),/WAIT/);assert.match(p.run(...series('zh-Hant',1)),/blue boat/);
 });
 test(app+' no more than one second attempt for an unstable slot',()=>{
  const p=player(app);let writes=0;Object.defineProperty(p.db,key,{get:()=>'0',set:()=>{writes++}});
  const a=series('en',1);assert.equal(p.run(...a),a[0]);assert.equal(writes,2);
  assert.match(p.logs.at(-1),/STORE/);
 });
}

// Prefetch matrix with a small timing offset, retries and independently bounded lifetimes.
for(const app of ['Loon','Stash','Shadowrocket'])for(const lang of ['zh-Hant','zh-Hans'])
for(const src of ['en',lang])for(const order of [[0,1],[1,0]])for(const out of [[0,1],[1,0]])for(const delay of [3000,62000,116000]){
 const title=[app,lang,src,'source',order.join(''),'target',out.join(''),'delay',delay].join(' ');
 test(title,()=>{
  const p=player(app);const dst=src==='en'?lang:'en';
  for(const i of order){p.run(...series(src,i));p.tick(100)}
  p.tick(delay);
  for(const i of [...out,...out]){
   const target=series(dst,i,{offset:175});
   const v=p.run(...target);assert.match(v,/blue boat/);assert.match(v,lang==='zh-Hant'?/綠船/:/绿船/);
   assert.equal(Buffer.byteLength(v),Buffer.byteLength(target[0]));
   assert.equal(p.outputs.at(-1).headers['Content-Range'],target[1].headers['Content-Range']);
   assert.match(p.logs.at(-1),/OK|REPLAY/);
   p.tick(250);
  }
  p.tick(15001);p.run('x');assert.equal(p.db[key],'0');
 });
}

// A second representation can arrive just after a native player's range.
function syntheticFull(lang, count=7){
 const tracks=Array.from({length:count},(_,i)=>series(lang,i)[0]);
 return tracks[0]+tracks.slice(1).map(s=>s.slice(s.indexOf('\n\n')+2)).join('');
}
for(const app of ['Loon','Shadowrocket','Stash']){
 for(const first of ['zh-Hans','zh-Hant','en']){
  const other=first==='en'?'zh-Hant':'en';
  test(app+' '+first+' whole duplicate preserves two original ranges and clocks',()=>{
   const p=player(app),full=syntheticFull(first);
   p.run(...series(first,3));p.tick(1100);p.run(...series(first,2));
   const before=p.db[key];p.tick(700);assert.equal(p.run(full),full);
   assert.equal(p.db[key]===before,true,'pending windows replaced by whole file');
   assert.match(p.db.ac4,/KEEP/);p.tick(24000);
   const target=series(other,2);
   const merged=p.run(...target);
   assert.equal(hits(merged,'blue boat'),23);assert.equal(Buffer.byteLength(merged),Buffer.byteLength(target[0]));
   assert.match(p.logs.at(-1),/ OK /);
   const retry=p.db[key];p.tick(5000);p.run(full);assert.equal(p.db[key]===retry,true);
   p.tick(9999);assert.equal(p.run(...target),merged);assert.match(p.logs.at(-1),/REPLAY/);
   p.tick(1);p.run('');assert.equal(JSON.parse(p.db[key]).lo,165);
   p.tick(79199);p.run('');assert.equal(JSON.parse(p.db[key]).until,620000);
   p.tick(1);p.run('');assert.equal(p.db[key],'0');
  });
 }
 test(app+' unlabelled duplicate never extends the original deadline',()=>{
  const p=player(app),body=windowBody('zh',0,150,true,true),a=windowBody('zh',0,54);
  p.run(a,bytes(a));const early=p.db[key];p.tick(119900);p.run(body);
  assert.equal(early===p.db[key],true);p.tick(100);p.run('');assert.equal(p.db[key],'0');
 });
 test(app+' changed text, clocks, script variant or a missing window cannot count as a duplicate',()=>{
  const full=syntheticFull('zh-Hant');
  for(const b of [full.replace('綠船','小船'),full.replace('00:00:02.100','00:00:02.120'),
   full.replace('WEBVTT','WEBVTT\nX-TIMESTAMP-MAP=LOCAL:00:00:00.000,MPEGTS:91000'),
   full.replace('zh-Hant','zh-Hans'),full.replace('00:01:02.400','00:01:02.402'), syntheticFull('en')]){
   const p=player(app);p.run(...series('zh-Hant',0));p.run(...series('zh-Hant',1));
   assert.equal(p.run(b),b);assert.equal(JSON.parse(p.db[key]).window,false);
   assert.doesNotMatch(p.db.ac4,/KEEP/);
  }
 });
}
test('declared media skips body getter and still expires the cache',()=>{
 const p=player();p.run(...series('en',0));
 for(const mime of ['video/mp4','audio/aac','application/mp4','image/png','multipart/byteranges']){
  let count=0,touched=false;
  vm.runInNewContext(script,{$request:{url},$response:{status:206,headers:{'Content-Type':mime},get body(){touched=true;throw Error()}},
   Date:{now:()=>630000},$persistentStore:{read:k=>p.db[k],write:(v,k)=>(p.db[k]=v,true)},$done:o=>{assert.equal(Object.keys(o).length,0);count++}});
  assert.equal(touched,false);assert.equal(p.db[key],'0');assert.equal(count,1);
 }
});
