// Exercises the exact deployed module with a virtual clock, no real HTTP or sleeps.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const plugin=fs.readFileSync(path.join(__dirname,'..','AC-HBO-FlClash.plugin'),'utf8');
const script=new vm.Script(fs.readFileSync(path.join(__dirname,'..','AC-HBO-FlClash.js'),'utf8'));
const rules=plugin.split('\n').filter(s=>s.startsWith('http-response '));
assert.equal(rules.length,2);
for(const rule of rules)assert(rule.includes('script-path=AC-HBO-FlClash.js,'));
const patterns=rules.map(r=>new RegExp(r.split(' ')[1],'i'));
const host='https://test.e.hbo/',ns='AC.FC.HBO.rc1.',store=new Map();
let now=1750000000000,calls=0,requests=0,completed=0;
function start(file,body,headers={}){
 let callbacks=0,out,reply,req,timer;
 const env={$request:{url:host+file,headers},$response:{body},Date:{now:()=>now},$persistentStore:{write:(v,k)=>{store.set(k,v);return true},read:k=>store.get(k)},
  $httpClient:{get:(options,cb)=>{requests++;reply=cb;req=options}},
  $done:r=>{callbacks++;completed++;out=r.body},setTimeout:f=>(timer=f,1),clearTimeout:()=>{}};
 script.runInNewContext(env,{timeout:2000});calls++;
 return {req,reply,timer,check:expected=>{assert.equal(callbacks,1);assert.equal(out,expected)}};
}
function master(dir){
 const rep=(id,lang)=>'<AdaptationSet lang="'+lang+'" mimeType="text/vtt"><SegmentTemplate timescale="1000" duration="600000" media="'+dir+'/$RepresentationID$-$Number$.vtt"/><Representation id="'+id+'"/></AdaptationSet>';
 start(dir+'.mpd','<MPD><Period>'+rep('en','en')+rep('zh','zh-Hans')+'</Period></MPD>').check(undefined);
}
const src='WEBVTT\nX-TIMESTAMP-MAP=LOCAL:00:00:00.000,MPEGTS:0\n\nNOTE keep\n\n42\n00:00:03.500 --> 00:00:06.700 line:80%\nFixture_EN\n';
const peer=src.replace('Fixture_EN','测试样例');
const dual=src.replace('Fixture_EN','Fixture_EN\n测试样例');
const tick=min=>{now+=min*60000;};
function get(dir,n){
 let url=dir+'/en-'+n+'.vtt';
 const pending=start(url,src,{Authorization:'PRIVATE',Cookie:'PRIVATE'});
 assert.equal(pending.req.url,host+dir+'/zh-'+n+'.vtt');
 assert.equal(JSON.stringify(pending.req.headers),'{"X-AC-Subrequest":"1"}');
 assert(!pending.req['auto-cookie']&&!pending.req['auto-redirect']);
 return pending;
}
function ok(dir,n){const p=get(dir,n);p.reply(null,{status:200},peer);p.check(dual);}
function skip(file,headers){const q=start(file,src,headers);assert.equal(q.req,undefined);q.check(undefined);}
for(const p of ['main.mpd','x/a.vtt?demo=1','z.webvtt'])assert.equal(patterns.filter(r=>r.test(host+p)).length,1);
for(const p of ['https://example.org/a.vtt',host+'a.mp4',host+'x.m3u8',host+'login?next=foo.vtt',host+'a.vtt.exe'])assert(!patterns.some(r=>r.test(p)));
master('a');ok('a',1);
for(let i=2;i<=25;i++){tick(10);ok('a',i);}
tick(1);skip('a/en-26.vtt');
master('b');ok('b',1);tick(59);skip('b/en-2.vtt',{'X-AC-Subrequest':'1'});
let p=get('b',2);p.reply(null,{status:403},peer);p.check(undefined);tick(2);skip('b/en-3.vtt');
master('c');p=get('c',1);master('d');ok('d',1);p.reply(null,{status:200},peer);p.check(undefined);skip('c/en-2.vtt');
p=get('d',2);skip('d/en-2.vtt');p.timer();p.reply(null,{status:200},peer);p.check(undefined);ok('d',2);
p=get('d',3);p.reply(null,{status:200},peer.replace('MPEGTS:0','MPEGTS:45000'));p.check(undefined);
tick(-1);skip('d/en-5.vtt');tick(1);
master('e');p=get('e',1);p.reply(new Error('offline'));p.check(undefined);
for(let i=0;i<30;i++){
 const dir='ep'+i;master(dir);if(i)skip('ep'+(i-1)+'/en-1.vtt');
 for(let n=1;n<=6;n++){tick(10);ok(dir,n);}
}
assert.equal(calls,completed);assert(!/https:|PRIVATE|Fixture_EN|测试样例/.test(JSON.stringify([...store])));
console.log({calls,completed,requests,checks:'virtual clock, episode rollover, races, errors, unchanged timestamps, privacy PASS'});
