'use strict';
// Synthetic data only. All possible network callbacks are traps.
const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),vm=require('node:vm');
const script=fs.readFileSync(__dirname+'/../AC-NF-iOS-R2.js','utf8');
const url='https://mock.edge.oca.nflxvideo.net/?o=1&v=2&e=3&t=PRIVATE_FIXTURE';
const ns='AC.NFiOS.D2.',key=ns+'track';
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
   ...(app==='Loon'?{$loon:'test'}:{$rocket:'test'}),$request:{url:opt.url??url,headers:{Cookie:'SYNTHETIC_ONLY'}},
   $response:{body,headers:opt.headers??{},[app==='Loon'?'status':'statusCode']:opt.status??200},
   Date:{now:()=>now},$persistentStore:{
    read:k=>db[k]??null,
    write:(v,k)=>{if(limits.noWrite)return false;if(limits.fail&&k===key)return false;if(limits.truncate&&k===key&&v.length>4)v=v.slice(0,22);db[k]=v;return true}},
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
for(const app of ['Loon','Shadowrocket']){
 for(const lang of ['zh-Hans','zh-Hant','zh','zh_CN','cmn-Hans']){
  test(app+' TTML both directions '+lang,()=>{
   const cn=tt(lang);
   for(const [a,b] of [[e,cn],[cn,e]]){
    const p=player(app);assert.equal(p.run(a),a);assert.match(p.logs.at(-1),/WAIT/);
    const out=p.run(b);assert.equal((out.match(/<br\/>/g)||[]).length,105);
    assert(out.indexOf('blue boat')<out.indexOf('小船'));assert.match(p.logs.at(-1),/OK/);
    assert.equal(p.db[key],'0');assert.doesNotMatch(JSON.stringify(p.db),/boat|小船|PRIVATE_FIXTURE/);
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
  assert.equal(p.run(body),body);assert(p.logs.at(-1).startsWith('AC-N2 '+code));
 }
 assert.equal(p.db[key],undefined);
});
test('late stale track is retired even on a partial response',()=>{
 const p=player();p.run(e);p.tick(120001);
 p.run(z,{status:206});assert.equal(p.db[key],'0');
});

const span=(n,more={})=>({status:206,headers:{'cOntent-rAnge':'bytes 0-'+(n-1)+'/'+n,'content-LENGTH':String(n),...more}});
const part=(s,more={})=>({status:206,headers:{'Content-Range':s,...more}});
for(const app of ['Loon','Shadowrocket']){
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
   assert.equal(p.logs.at(-1),'AC-N2 SLICE TT '+pos);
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
  assert.equal(p.db[key],'0');assert.match(p.logs.at(-1),/OK TT ZT 105 105 FULL/);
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
  assert.equal(p.run(body,opts),body);assert.equal(p.db[key],first);assert(p.logs.at(-1).startsWith('AC-N2 '+reason+' '),p.logs.at(-1));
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
