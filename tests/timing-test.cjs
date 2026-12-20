// Deterministic timing fixtures independent of the streaming service.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const script=new vm.Script(fs.readFileSync(path.join(__dirname,'..','AC-HBO-FlClash.js'),'utf8'));
const db=new Map(),base='https://fixture.e.hbo/',N=2400;
let calls=0,reqs=0;
function run(file,body,peer){
 let out,c=0;
 const env={$request:{url:base+file},$response:{body},$persistentStore:{read:k=>db.get(k),write:(v,k)=>{db.set(k,v);return true}},
  $httpClient:{get:(opts,cb)=>{reqs++;cb(null,{status:200},peer)}},$done:r=>{c++;out=r.body}};
 script.runInNewContext(env,{timeout:3000});assert.equal(c,1);calls++;
 return out;
}
function ts(n){return new Date(n).toISOString().slice(11,23)}
function track(l){return '<AdaptationSet lang="'+l+'" mimeType="text/vtt"><Representation><BaseURL>'+l+'.vtt</BaseURL></Representation></AdaptationSet>'}
run('test.mpd','<MPD><Period>'+track('en')+track('zh-Hans')+'</Period></MPD>');
for(const nl of ['\n','\r\n']){
 let en=[],zh=[],rows=[];
 for(let i=0;i<N;i++){
  const t=5000*i+500,delta=i%9*75-300;
  const frame=(at,until,id)=>[id,ts(at)+' --> '+ts(until)+' position:50% align:center'];
  en.push([...frame(t,t+2000,'e'+i),'<i>English '+i+'</i>']);
  zh.push([...frame(t+delta,t+2000+delta,'z'+i),'中文'+i]);
  rows.push(['<i>English '+i+'</i>','中文'+i]);
 }
 const v=items=>['WEBVTT','NOTE synthetic fixture',...items.map(row=>row.join(nl))].join(nl+nl)+nl;
 const target=items=>v(items.map(([id,time],i)=>[id,time,...rows[i]]));
 assert.equal(run('en.vtt',v(en),v(zh)),target(en));
 assert.equal(run('zh-Hans.vtt',v(zh),v(en)),target(zh));
 const tiny=v(en.slice(0,1));
 assert.equal(run('en.vtt',tiny,'not WebVTT'),undefined);
 assert.equal(run('en.vtt',tiny,'WEBVTT'+nl+nl+'NOTE empty'),undefined);
 assert.equal(run('en.vtt',tiny,v(zh.slice(1,5))),undefined);
 assert.equal(run('en.vtt',tiny,v([['z','00:00:01.801 --> 00:00:03.801','太短']])),undefined);
 assert.equal(run('en.vtt',tiny,v([['z','00:00:01.800 --> 00:00:03.800','边界']])),tiny.replace('</i>','</i>'+nl+'边界'));
}
assert(!/English |中文|https:/.test(JSON.stringify([...db])));
console.log({calls,reqs,verifiedTimestamps:4*N,checks:'clock offsets, LF/CRLF, IDs, settings, formatting, threshold PASS'});
