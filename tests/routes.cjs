'use strict';
// Run in Node 20+ with optional verified dependency directory. All player URLs are synthetic.
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm'), assert=require('node:assert/strict');

const profile=process.argv[2];
assert(['Official','Google'].includes(profile));
const dir=path.join(__dirname,'..');
const hboName='AC-Manual-HBO.js';
const nfName='AC-Manual-'+profile+'.js', nfUrl='https://mock.edge.oca.nflxvideo.net/?o=1&v=2&e=3&t=TEST_ONLY';
async function load(name,url,expected,dir){
 const raw=fs.readFileSync(path.join(dir,name));
 assert.equal(require('node:crypto').createHash('sha256').update(raw).digest('hex'),expected,name);
 return raw.toString('utf8');
}
function nfBody(en){
 return '<tt xml:lang="'+(en?'en':'zh-Hans')+'"><body><div>'+Array.from({length:150},(_,i)=>{
  const a=9300+4300*i;return '<p begin="'+a+'ms" end="'+(a+2000)+'ms">'+(en?'Blue sky':'蓝天')+' '+i+'</p>';
 }).join('')+'</div></body></tt>';
}

const config=fs.readFileSync(path.join(dir,'AC-Manual-'+profile+'.plugin'),'utf8');
const digests={
  'loon-enforce-forward.js':'1a7efcd451153ba87da8e63fed3dab7bc2f50223d6c9092bfc8e797a0721a846',
  'Manifest.response.bundle.js':'708b655f39b89a4bb469731aeba20d77f7972c66598a83ac6cb3e06b44479971',
  'Composite.Subtitles.response.bundle.js':'a9b73b7d51d8feb025bf96192b99da4ba926d6f336c6cde37499d8280055686f',
  'Translate.response.bundle.js':'3289e75916b05b4700a0394b3dd03f458a68e3806adc3ab3526f45d59d85ba4b',

};
const rules=config.split('\n').filter(l=>l.startsWith('http-')).map(l=>{
 const [kind,p]=l.split(' '),src=l.match(/script-path=([^, ]+)/)[1],name=src.split('/').pop();
 assert(src.startsWith("https://"));assert(name===hboName||name===nfName||digests[name]);
 if(kind==='http-response') assert(l.includes('requires-body=1,'));
 return {kind,src,name,re:new RegExp(p),tag:l.match(/tag=([^,]+)/)[1]};
});
const local=rules.filter(r=>r.name===nfName||r.name===hboName);
assert.equal(local.length,3);
for(const r of local){
 const prefix='https://raw.githubusercontent.com/c0n2/AC-HBO-FlClash/';
 assert(r.src.startsWith(prefix)&&r.src.endsWith('/'+r.name));
 assert.match(r.src.slice(prefix.length).split('/')[0],/^[a-f0-9]{40}$/);
}
assert.equal(new Set(local.map(r=>r.src.split('/').at(-2))).size,1);
assert.equal(rules.length,8);assert.equal(new Set(rules.map(r=>r.tag)).size,8);
assert.equal(config.split('[MITM]')[1].trim(),'hostname = *.e.hbo, gcp.prd.media.h264.io, *.media.dssott.com, *.media.starott.com, *.prod.dssedge.com, *.oca.nflxvideo.net');
assert(!config.includes('HBO.Google')&&!config.includes('G3-Playlist'));
const urls=new Map(rules.filter(r=>r.name!==nfName).map(r=>[r.name,r.src]));
assert.equal(urls.size,5);assert.equal(new Set(rules.map(r=>r.src)).size,6);
const id='12345678-abcd-4321-9876-123456789abc';
const disney='https://vod.media.dssott.com/title/ps01/disney/'+id+'/';
const master=disney+'ctr-all-main.m3u8';
const hbo='https://mock.e.hbo/video/';
function hits(url,kind='http-response'){return rules.filter(r=>r.kind===kind&&r.re.test(url))}
let checks=0;
function route(url,expected,kind){
 assert.deepEqual(hits(url,kind).map(r=>r.name),expected?[expected]:[],url);checks++;
}
for(const host of ['vod.media.dssott.com','abc.media.starott.com','cdn.prod.dssedge.com']){
 const root=disney.replace('vod.media.dssott.com',host);
 for(const code of ['cbcs','ctr','unenc','una-cbcs','una-ctr']){
  const m=root+code+'-all-main.m3u8?key=test';
  route(m,'loon-enforce-forward.js','http-request');route(m,'Manifest.response.bundle.js');
 }
 route(root+'r/en/subtitles.m3u8?subtype=Official','Manifest.response.bundle.js');
 route(root+'r/subtitles_zh.m3u8?a=1&subtype=Official','Manifest.response.bundle.js');
 route(root+'r/en/01.vtt?subtype=Official&lang=EN','Composite.Subtitles.response.bundle.js');
 route(root+'r/en/01.vtt?a=test&subtype=Translate','Translate.response.bundle.js');
 for(const p of ['r/01.vtt','r/01.vtt?subtype=OfficialX','r/01.vtt?xsubtype=Translate','ctr-all-main.m3u8.js','r/01.mp4','main.mpd'])route(root+p);
}
for(const p of ['main.mpd','en.vtt?x=a','zh.webvtt'])route(hbo+p,hboName);
for(const u of [hbo+'main.m3u8',hbo+'part.mp4?q='+master,master.replace('vod.media','fake.e.hbo/q.media'),master.replace('dssott.com','dssott.com.demo.com'),master.replace('disney','other'),master.replace('vod.media.dssott.com','example.com'),hbo+'play?target=a.vtt','https://x.e.hbo.invalid/test.mpd'])route(u);
route(nfUrl,nfName);route(nfUrl.replace('mock.edge.','mock.'),nfName);
route(nfUrl,undefined,'http-request');
for(const bad of [nfUrl.replace('.net/','.net.other/'),nfUrl.replace('?o=','?x='),nfUrl.replace('https','http'),nfUrl.replace('/?','/video?'),hbo+'foo?url='+nfUrl])route(bad);
console.log('Route checks',checks,'PASS');
const store={},scripts={},httpCalls=[];
const cue=t=>'WEBVTT\n\n00:00:01.000 --> 00:00:03.000\n'+t+'\n';
const en=cue('Hello'),zh=cue('你好');
let count=1;
const playlist=lang=>'#EXTM3U\n#EXT-X-TARGETDURATION:5\n#EXTINF:5,\n'+disney+'r/'+lang+'/001.vtt\n'+(count===2?'#EXTINF:5,\n'+disney+'r/'+lang+'/002.vtt\n':'')+'#EXT-X-ENDLIST\n';
const masterBody=['#EXTM3U','#EXT-X-VERSION:6',
 ...['en','zh-Hans'].map(lang=>'#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="subs",NAME="'+lang+'",LANGUAGE="'+lang+'",AUTOSELECT=YES,DEFAULT=NO,FORCED=NO,URI="r/'+lang+'/subtitles.m3u8"'),
 '#EXT-X-STREAM-INF:BANDWIDTH=1200000,SUBTITLES="subs"','video.m3u8',''].join('\n');
const dash='<MPD><Period>'+['en','zh-Hans'].map(lang=>'<AdaptationSet lang="'+lang+'" mimeType="text/vtt"><Representation id="r"><BaseURL>'+lang+'.vtt</BaseURL></Representation></AdaptationSet>').join('')+'</Period></MPD>';
async function run(url,body,kind='http-response'){
 const matched=hits(url,kind);assert.equal(matched.length,1,url);
 const {name}=matched[0]; const log=[],errors=[];
 const mime=url.includes('.m3u8')?'application/vnd.apple.mpegurl':url.includes('.mpd')?'application/dash+xml':'text/vtt';
 let out,done=0;
 const sandbox={setTimeout,clearTimeout,$loon:'mock',$script:{startTime:Date.now()},$request:{url,method:'GET',headers:{'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0'}},
 $response:{status:200,headers:{'Content-Type':mime},body},$persistentStore:{read:k=>store[k]??null,write:(v,k)=>(store[k]=v,true)},
 console:{log:(...a)=>log.push(a.join(' ')),warn:(...a)=>log.push(a.join(' ')),error:(...a)=>errors.push(a.join(' '))},
 $httpClient:{get:(req,cb)=>{
   const target=typeof req==='string'?req:req.url;httpCalls.push(target);
   const fixture=new Map([[hbo+'en.vtt',en],[hbo+'zh-Hans.vtt',zh]]);
   for(const [lang,text] of [['en',en],['zh-Hans',zh]]){
     fixture.set(disney+'r/'+lang+'/subtitles.m3u8',playlist(lang));
     fixture.set(disney+'r/'+lang+'/001.vtt',text);
   }
   if(target.startsWith('https://clients5.google.com/translate_a/')){
     return cb(null,{status:200,statusCode:200,headers:{'Content-Type':'application/json'}},JSON.stringify(['你好']));
   }
   if(target.startsWith('https://translate.google.com/translate_a/')){
     return cb(null,{status:200,statusCode:200,headers:{'Content-Type':'application/json'}},JSON.stringify({sentences:[{trans:'你好',orig:'Hello'}]}));
   }
   if(target.startsWith('https://translate.googleapis.com/translate_a/')){
     const q=new URL(target).searchParams.get('q');
     return cb(null,{status:200,statusCode:200,headers:{'Content-Type':'application/json'}},JSON.stringify([[['你好',q]],null,'en']));
   }
   if(!fixture.has(target)){errors.push('unexpected '+target);return cb('blocked',{},'')}
   cb(null,{status:200,statusCode:200,headers:{'Content-Type':target.includes('m3u8')?'application/vnd.apple.mpegurl':'text/vtt'}},fixture.get(target));
 },post:(o,cb)=>{errors.push("unexpected post");cb("unexpected post")}},$done:o=>{done++;out=o?.body}};
 if(count===2&&name.endsWith('.bundle.js'))sandbox.$argument=config.match(/argument=(.+)/)[1];
 const result=vm.runInNewContext(scripts[name],sandbox,{timeout:1800,filename:name});
 await result; await new Promise(resolve=>setImmediate(resolve));

 assert.deepEqual(errors,[]);assert.deepEqual(log.filter(s=>s.includes("❌")),[]);assert.equal(done,1,name);
 return out;
}
async function test(){
 scripts[nfName]=fs.readFileSync(path.join(dir,nfName),'utf8');
 await Promise.all([...urls].map(async ([n,u])=>scripts[n]=n===hboName?fs.readFileSync(path.join(dir,n),'utf8'):await load(n,u,digests[n],process.argv[3])));
 console.log('Verified 4 Disney+ dependencies and loaded Manual HBO module');
 for(count of [1,2]){
   for(const k of Object.keys(store))delete store[k];
   httpCalls.length=0;
   await run(hbo+'main.mpd',dash);
   const other=()=>JSON.stringify(Object.entries(store).filter(([k])=>!k.startsWith('AC.Manual.RC1.nf.')));
   let saved; if(profile==='Official'){const beforeNF=other();
   assert.equal(await run(nfUrl,nfBody(count===1)),undefined);assert.equal(beforeNF,other());
   saved=store['AC.Manual.RC1.nf.track'];assert.ok(saved&&saved.length>500);}
   await run(master,undefined,'http-request');
   assert.equal(JSON.parse(store.DualSubs).Composite.Settings.Position,'Forward');
   const output=await run(master,masterBody);
   assert.match(output,/subtype=Official/);
   assert.match(output,/subtype=Translate/);
   const uri=output.match(/URI="([^"]+subtype=Official[^"]*)"/)[1];
   const subUrl=new URL(uri,master).href;
   const subList=await run(subUrl,playlist('en'));
   const segment=subList.split(/\r?\n/).find(l=>l.includes('.vtt'));
   assert.match(segment,/subtype=Official/);
   const segmentUrl=new URL(segment,subUrl).href;
   const both=text=>{assert.match(text,/Hello\r?\n你好/);assert.equal(text.match(/你好/g).length,1);assert.equal(text.match(/Hello/g).length,1)};
   const disneyStore=store.DualSubs;
   both(await run(hbo+'en.vtt',en));
   assert.equal(store.DualSubs,disneyStore);
   const hboState=()=>JSON.stringify(Object.entries(store).filter(([k])=>k.startsWith('AC.Manual.RC1.hb.')));
   const hboBefore=hboState();
   both(await run(segmentUrl,en));
   assert.equal(hboBefore,hboState());
   if(profile==='Official'){assert.equal(store['AC.Manual.RC1.nf.track'],saved);
   const afterDisney=other(),callCount=httpCalls.length;
   const result=await run(nfUrl,nfBody(count!==1));
   assert.equal((result.match(/<br\/>/g)||[]).length,150);
   assert.ok(result.includes('<span>Blue sky 0</span><br/><span>蓝天 0</span>'));
   assert.equal(afterDisney,other());assert.equal(callCount,httpCalls.length);assert.equal(store['AC.Manual.RC1.nf.track'],'0');
   }
   both(await run(hbo+'zh-Hans.vtt',zh));
   assert(httpCalls.includes(disney+'r/zh-Hans/001.vtt'));
   assert(httpCalls.includes(hbo+'zh-Hans.vtt')&&httpCalls.includes(hbo+'en.vtt'));
   const online=new URL(output.match(/URI="([^"]+subtype=Translate[^"]*)"/)[1],master).href;
   const nextList=await run(online,playlist('en'));
   const nextUrl=new URL(nextList.split(/\r?\n/).find(line=>line.includes('.vtt')),online).href;
   const translated=await run(nextUrl,en);
   both(translated);
   console.log(count,'segment(s) PASS: Disney+ master/list/official + translated VTT, HBO en + zh-Hans, English first, interleaved storage.');
 }
}
if(process.argv[3])test().catch(e=>{console.error(e.stack.slice(-1200)); process.exitCode=1});
