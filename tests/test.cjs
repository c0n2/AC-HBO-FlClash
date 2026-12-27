const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),test=require('node:test');
const js=fs.readFileSync(__dirname+'/../Local/AC-M1-Netflix.js','utf8');
const config=fs.readFileSync(__dirname+'/../Local/AC-M1-Netflix.plugin','utf8');
const url='https://mock.a.oca.nflxvideo.net/?o=15&v=3&e=2&t=TEST';
const en='<tt xml:lang="en-US"><body><div><p begin="1s" end="3s">The train is late.</p><p begin="4s" end="6s">The train is late.</p><p begin="7s" end="8s">Open &amp; close</p></div></body></tt>';
function run(body,opt={}){
 const calls=[],stats=[],posts=[],out=[];
 let later=null;
 const request=(o,cb)=>{
  calls.push(o);
  if(opt.live){
   const req=require('node:http').request(o.url,{headers:o.headers,method:o.body?'POST':'GET'},r=>{
    let data='';r.setEncoding('utf8');r.on('data',s=>data+=s);r.on('end',()=>cb(null,{status:r.statusCode},data));
   });req.on('error',e=>cb(e));req.end(o.body);return;
  }
  if(opt.reject)throw Error();
  if(opt.hang)return;
  if(opt.err)return cb('error');
  if(!o.body)return cb(null,{status:200},JSON.stringify({ac:opt.ready??'M1-local-en-zh'}));
  const payload=JSON.parse(o.body);posts.push(payload);
  const reply=()=>cb(null,{status:opt.code||200},JSON.stringify({id:opt.id??payload.id,lines:opt.lines||['火车晚点了','开 & <关>']}));
  reply();if(opt.twice)reply();
 };
 vm.runInNewContext(js,{$request:{url:opt.url||url,headers:{Cookie:'TEST_PRIVATE'}},$response:{body,status:opt.status||200},
 $persistentStore:{write:(v,k)=>{assert.equal(k,'AC.NF.M1.status');stats.push(JSON.parse(v))}},
 $httpClient:{get:request,post:request},$done:v=>{out.push(v);if(opt.finish)opt.finish(v)},setTimeout:f=>{later=f;return 1},clearTimeout:()=>{}},{timeout:1500});
 if(!opt.live){if(later)later();assert.equal(out.length,1)}
 assert.ok(stats.every(a=>a.length===5&&a.every(Number.isInteger)));
 return {calls,posts,body:out[0]?.body,stats};
}
test('only one rule, only Netflix, only literal loopback',()=>{
 assert.equal(config.match(/^http-/gm).length,1);assert.equal(config.split('hostname = ')[1].trim(),'*.oca.nflxvideo.net');
 assert.equal(config.match(/http-response (\S+)/)[1],js.match(/const route=\/(.*)\/;/)[1]);
 assert.doesNotMatch(js,/console\.|\$persistentStore\.read|\$request\.headers/);
});
test('preserves XML timing and repetitions, no credentials or request URL, no redirect',()=>{
 const {calls,posts,body,stats}=run(en,{twice:true});
 assert.deepEqual(calls.map(o=>o.url),['http://127.0.0.1:49172/ready','http://127.0.0.1:49172/translate']);
 assert.ok(calls.every(o=>o['auto-redirect']===false&&o['auto-cookie']===false));
 assert.doesNotMatch(JSON.stringify(calls),/TEST|mock|begin=/);
 assert.deepEqual(posts[0].lines,['The train is late.','Open & close']);assert.equal(stats.at(-1)[3],3);
 assert.equal((body.match(/火车晚点了/g)||[]).length,2);
 assert.match(body,/<span>Open &amp; close<\/span><br\/><span>开 &amp; &lt;关&gt;<\/span>/);
 assert.deepEqual(body.match(/<p [^>]*>/g),en.match(/<p [^>]*>/g));
});
for(const [k,b,opt={}] of [
 ['Chinese',en.replace('en-US','zh-Hans')],['French',en.replace('en-US','fr')],['bad XML',en.slice(0,-5)],['no text',''],
 ['entity','<!DOCTYPE test>'+en],['large','a'.repeat(1500001)],['partial',en,{status:206}],
 ['bad url',en,{url:url.replace('.net/','.net.invalid/')}],['not TLS',en,{url:url.replace('https','http')}],
 ['other path',en,{url:url.replace('/?','/x?')}],['no words',en.replace(/>[^<>]*<\/p>/g,'>... </p>')]])test('bypass '+k,()=>{let r=run(b,opt);assert.equal(r.calls.length,0);assert.equal(r.body,undefined)});
for(const [k,o] of Object.entries({unreachable:{err:true},exception:{reject:true},hung:{hang:true},wrong:{ready:'other'},stale:{id:'x'},delayed:{code:503},busy:{code:409},invalid:{lines:[]},noHan:{lines:['ABC','XXX']}}))test('keep English '+k,()=>{let r=run(en,o);assert.equal(r.body,undefined);if(o.ready)assert.equal(r.calls.length,1)});
test('partial success has no shift',()=>{let r=run(en,{lines:['','开关']});assert.match(r.body,/The train is late\.<\/p>/);assert.equal(r.stats.at(-1)[3],1)});
test('synthetic 900',()=>{let r=run(en.replace(/<p .*<\/p>/,Array.from({length:900},(_,i)=>'<p begin="'+(i*3)+'s" end="'+(i*3+2)+'s">Rain '+i+'</p>').join('')),{lines:Array.from({length:900},(_,i)=>'下雨 '+i)});assert.equal(r.stats.at(-1)[3],900);assert.match(r.body,/Rain 899<\/span><br\/><span>下雨 899/)});
if(process.env.AC_LIVE)test('synthetic English -> Apple -> TTML',async()=>{
 const res=await new Promise(resolve=>run(en,{live:true,finish:resolve}));assert.match(res.body,/The train is late\.<\/span><br\/><span>[^<]*[一-鿿]/);
 console.log(res.body.slice(0,160));
});
test('only local TCP helper is direct',()=>{
 assert.equal(config.split('[Rule]')[1].split('[Script]')[0].trim(),'AND,((NETWORK,TCP),(DST-PORT,49172),(IP-CIDR,127.0.0.1/32,no-resolve)),DIRECT');
 assert.equal(config.match(/\[Rule\]/g).length,1);
});
test('partial translation never creates markup',()=>{
 const r=run(en,{lines:['A 中文 <img/>','\u0000非法']});
 assert.doesNotMatch(r.body,/<img|非法/);assert.match(r.body,/&lt;img\/&gt;/);
 assert.equal(r.stats.at(-1)[3],2);
});
test('never retranslates existing bilingual or URL cues',()=>{
 for(const a of ['Good morning 早上好','https://example.invalid/']) {
  const r=run(en.replace(/>[^<>]*<\/p>/g,'>'+a+'</p>'));
  assert.equal(r.calls.length,0);
 }
});
test('unsupported spans kept intact, no translation sent for skipped cues',()=>{
 const r=run(en.replace('The train is late.','<span begin="1s">Keep this</span>'));
 assert.match(r.body,/span begin="1s">Keep this/);
 assert.deepEqual(r.posts[0].lines,['The train is late.','Open & close']);
});
test('namespace prefix preserved in bilingual span',()=>{
 const r=run(en.replaceAll('<p ','<tt:p ').replaceAll('</p>','</tt:p>').replace('<tt ','<tt xmlns:tt="http://www.w3.org/ns/ttml" '));
 assert.match(r.body,/<tt:span>火车晚点了<\/tt:span>/);
});
test('late POST is ignored after timeout',()=>{
 let answer,timeout,output=[];
 vm.runInNewContext(js,{$request:{url},$response:{body:en},$persistentStore:{write(){}},
 $httpClient:{get:(o,f)=>f(null,{status:200},'{"ac":"M1-local-en-zh"}'),post:(o,f)=>{answer=()=>f(null,{status:200},JSON.stringify({id:JSON.parse(o.body).id,lines:['测试一','测试二']}))}},
 setTimeout:f=>{timeout=f;return 1},clearTimeout(){},$done:r=>output.push(r)});
 timeout();answer();assert.equal(output.length,1);assert.equal(output[0].body,undefined);
});
