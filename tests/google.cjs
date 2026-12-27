'use strict';
const test=require('node:test'),vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const js=fs.readFileSync(__dirname+'/../AC-Manual-Google.js','utf8'),ns='AC.Manual.RC1.nf.';
const url='https://mock.edge.oca.nflxvideo.net/?o=1&v=3&e=4&t=TEST_ONLY';
const track=(lang='en',n=199,word='Cloud')=>'<tt xml:lang="'+lang+'"><body><div>'+Array.from({length:n},(_,i)=>'<p begin="'+i*5000+'ms" end="'+(i*5000+1800)+'ms">'+word+' '+(i%151)+'</p>').join('')+'</div></body></tt>';
function env(){
 const db={},posts=[];
 function run(body,opts={}){
  let done=0,out;
  vm.runInNewContext(js,{$request:{url:opts.url||url,headers:{Cookie:'TEST_ONLY'}},$response:{body,status:opts.status||200},
   Date:{now:()=>opts.time||1000000},$persistentStore:{read:k=>db[k],write:(v,k)=>opts.fail?false:(db[k]=v,true)},
   $httpClient:{post:(o,cb)=>{
    posts.push(o);
    const q=decodeURIComponent(o.body.slice(2));
    if(opts.defer)return opts.defer.push(()=>reply());
    function reply(){cb(null,{status:opts.code||200},JSON.stringify([q.split('\n').map(s=>[(opts.bad?'':s.slice(0,6))+'白云 & 晴天',s])]))}
    reply();
   }},$done:o=>{done++;out=o.body}},{timeout:1500});
  if(opts.defer)return ()=>[done,out];
  assert.equal(done,1);return out;
 }
 return {db,posts,run};
}
test('deduplicated POST, XML escaping, same-track replay then erase and suppress extra send',()=>{
 const {db,posts,run}=env(),en=track(),a=run(en);
 assert.equal(a.match(/<br\/>/g).length,199);assert.match(a,/Cloud 0<\/span><br\/><span>白云 &amp; 晴天/);
 assert.equal(posts.flatMap(p=>decodeURIComponent(p.body).split('\n')).length,151);
 for(const p of posts){
  assert.equal(p.url,'https://translate.googleapis.com/translate_a/single?client=gtx&dt=t&sl=en&tl=zh-CN');
  assert.equal(p['auto-cookie'],false);assert.equal(p['auto-redirect'],false);
  assert.doesNotMatch(JSON.stringify(p),/TEST_ONLY|nflxvideo|begin=|headers.*Cookie/);
 }
 const calls=posts.length;assert.equal(run(en),a);assert.equal(db[ns+'cache'],'0');
 assert.equal(run(en),undefined);assert.equal(posts.length,calls);
 assert.doesNotMatch(JSON.stringify(db),/白云|Cloud|TEST_ONLY/);
});
test('ignore Chinese, previews, URLs, unsupported endpoints, invalid TTML and failed writes',()=>{
 const {posts,run}=env();
 for(const t of [track('zh-Hans'),track('zh-Hant'),track('fr'),track('en',17),track('en',120,'https://example.org/'),'<tt/>',track()+'x'])assert.equal(run(t),undefined);
 for(const o of [{url:url.replace('.net/','.net.invalid/')},{status:206},{fail:true}])assert.equal(run(track(),o),undefined);
 assert.equal(posts.length,0);
});
test('expiry and different episode cannot reuse old translation',()=>{
 const {run,posts}=env();run(track());const n=posts.length;
 assert.match(run(track('en',199,'River')),/River 0/);assert.equal(posts.length,2*n);
 run(track('en',199,'River'),{time:1180001});assert.equal(posts.length,3*n);
});
test('malformed reply and 429 preserve original, rate limit pauses other tracks',()=>{
 for(const opts of [{bad:true},{code:429}]){
  const {run,posts}=env();assert.equal(run(track(),opts),undefined);
  if(opts.code){run(track('en',199,'Forest'));assert.equal(posts.length,1)}
 }
});
test('late response cannot overwrite another episode',()=>{
 const {run}=env(),defer=[];const finish=run(track(),{defer});
 const other=track('en',199,'Rain'),out=run(other);
 defer.forEach(f=>f());assert.deepEqual(finish(),[1,undefined]);assert.equal(run(other),out);
});
