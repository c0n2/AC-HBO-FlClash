'use strict';
// Synthetic data only. All possible network callbacks are traps.
const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),vm=require('node:vm');
const script=fs.readFileSync(__dirname+'/../AC-NF-iOS-R1.js','utf8');
const url='https://mock.edge.oca.nflxvideo.net/?o=1&v=2&e=3&t=PRIVATE_FIXTURE';
const ns='AC.NFiOS.D1.',key=ns+'track';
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
 const db={},notices=[],logs=[];let network=0,now=500000;
 const stop=()=>{network++;throw Error('no network')};
 const run=(body,opt={})=>{
  const outs=[];
  vm.runInNewContext(script,{
   ...(app==='Loon'?{$loon:'test'}:{$rocket:'test'}),$request:{url:opt.url??url,headers:{Cookie:'SYNTHETIC_ONLY'}},
   $response:{body,headers:opt.headers??{},[app==='Loon'?'status':'statusCode']:opt.status??200},
   Date:{now:()=>now},$persistentStore:{
    read:k=>db[k]??null,
    write:(v,k)=>{if(limits.fail&&k===key)return false;if(limits.truncate&&k===key&&v.length>4)v=v.slice(0,22);db[k]=v;return true}},
   $httpClient:{get:stop,post:stop},fetch:stop,$task:{fetch:stop},
   $notification:{post:(...a)=>{if(limits.deny)throw Error('denied');notices.push(a.join(' '))}},
   console:{log:m=>logs.push(m)},$done:o=>outs.push(o)
  },{timeout:1700});
  assert.equal(outs.length,1);assert.equal(network,0);
  assert.doesNotMatch(JSON.stringify([notices,logs]),/PRIVATE_FIXTURE|SYNTHETIC_ONLY|nflxvideo|blue boat|小船|Apple|https?:\/\//i);
  return outs[0].body??body;
 };
 return {db,run,notices,logs,tick:ms=>now+=ms};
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
  assert.match(p.logs.at(-1),/PART/);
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
 for(const [body,code] of [['','EMPTY'],['#EXTM3U','FORMAT'],[vtt('es'),'LANG'],[tt('en',8),'SHORT'],[tt('en').replace('2100ms','bad'),'PARSE']]){
  assert.equal(p.run(body),body);assert(p.logs.at(-1).startsWith('AC-N1 '+code));
 }
 assert.equal(p.db[key],undefined);
});
test('late stale track is retired even on a partial response',()=>{
 const p=player();p.run(e);p.tick(120001);
 p.run(z,{status:206});assert.equal(p.db[key],'0');
});
