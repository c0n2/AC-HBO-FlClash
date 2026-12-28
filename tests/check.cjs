// Offline only. Node.js 20+, Ruby with Psych. Optional first argument is a verified script directory.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const spec=require('./targets.json'),digests=require('./deps.json');
const root=path.resolve(__dirname,'..'),dep=process.argv[2],scripts={};
if(dep)for(const [file,hash] of Object.entries(digests)){
 const js=fs.readFileSync(path.join(file==='AC-Netflix-Google-Loon.js'?path.join(root,'Loon'):dep,file),'utf8');
 assert.equal(require('node:crypto').createHash('sha256').update(js).digest('hex'),hash,file);scripts[file]=js;
}
const nf='https://mock.edge.oca.nflxvideo.net/?o=2&v=1&e=4&t=MOCK';
const h='https://edge.e.hbo/sample/',d='https://vod.media.dssott.com/a/ps01/disney/01234567-0000-0000-0000-abcdef123456/';
const master=d+'cbcs-all-main.m3u8';
function parse(client,ext,mode){
 const data=fs.readFileSync(path.join(root,client,'AC-iOS-'+mode+'.'+ext),'utf8');
 assert(!/latest\/download|Users\/|localhost|\/watch\/|^#!openUrl|force-http-engine|skip-cert|^ca[-= ]/im.test(data));
 let hosts=[],list=[];
 if(client==='Stash'){
  const doc=JSON.parse(execFileSync('ruby',['-ryaml','-rjson','-e','puts JSON.generate(YAML.safe_load(STDIN.read))'],{input:data,encoding:'utf8'}));
  hosts=doc.http.mitm;
  assert.equal(Object.keys(doc['script-providers']).length,doc.http.script.length);
  for(const r of doc.http.script)list.push({name:r.name,kind:r.type,match:r.match,body:r['require-body'],limit:r['max-size'],timeout:r.timeout,url:doc['script-providers'][r.name].url});
 }else{
  const loon=client==='Loon';
  const raw=data.match(/^hostname = (.+)$/m)[1];
  assert.equal(raw.startsWith('%APPEND% '),!loon);
  hosts=raw.replace('%APPEND% ','').split(', ');
  for(const l of data.split('[Script]\n')[1].split('\n[MITM]')[0].trim().split('\n')){
   const a=loon?l.match(/^http-(request|response) (\S+) (.+)$/):l.match(/^(\S+) = type=http-(request|response), pattern=(\S+), (.+)$/);
   assert(a,l);
   const fields=Object.fromEntries(a.at(-1).split(', ').map(s=>[s.slice(0,s.indexOf('=')),s.slice(s.indexOf('=')+1)]));
   list.push({name:loon?fields.tag:a[1],kind:loon?a[1]:a[2],match:loon?a[2]:a[3],body:fields['requires-body']==='1',limit:Number(fields['max-size']),timeout:+fields.timeout,url:fields['script-path']});
  }
 }
 assert.deepEqual(hosts,spec.hosts);assert.equal(list.length,8);assert.equal(new Set(list.map(r=>r.name)).size,list.length);
 list.forEach((r,i)=>{
  const design=spec.rules[i];
  assert.equal(r.name,'ACiOS-'+mode+'-'+design.name);
  assert.equal(r.kind,design.kind);assert.equal(r.body,r.kind==='response');assert.equal(r.match,design.match);
  if(client!=='Loon'&&r.body)assert.equal(r.limit,design.limit);
  let url=design.url;
  if(url==='HBO')url=spec.HBO+(client==='Loon'?'loon':'compat')+'.js';
  if(url==='Netflix'){
   if(client==='Loon'&&mode==='Google'){
    url='https://raw.githubusercontent.com/c0n2/AC-HBO-FlClash/71e11936a4e083e4b27a9b0c07c927816aa050be/Loon/AC-Netflix-Google-Loon.js';
   }else url=spec.Netflix+'AC-Manual-'+mode+'.js';
  }
  assert.equal(r.url,url);assert.equal(r.timeout,design.name==='Netflix'&&mode==='Official'?12:design.timeout);
  r.file=r.url.split('/').pop();assert(digests[r.file]);r.re=new RegExp(r.match);
 });
 const hit=(url,kind='response')=>list.filter(r=>r.kind===kind&&r.re.test(url));
 for(const u of [nf,nf.replace('mock.edge','mock'),h+'x.m3u8',h+'en0.vtt?a=1',h+'cc.webvtt',master,d+'r/0.vtt?subtype=Translate',d+'r/en/subtitles.m3u8?subtype=Official','https://gcp.prd.media.h264.io/a.m3u8'])assert.equal(hit(u).length,1,u);
 for(const u of ['https://netflix.com/watch/1',nf.replace('.net/','.net.other/'),nf.replace('?o','?id'),nf.replace('https','http'),h+'part.mp4',h+'part.m4s',h+'part.mpd',h+'license?x='+nf,master.replace('dssott.com','dssott.com.other'),d+'r/en/0.vtt?subtype=TranslateX',d+'r/en/0.vtt',h+'mix.m3u8/1.mp4','https://example.org/play.vtt']){
  assert.equal(hit(u).length,0,u);assert.equal(hit(u,'request').length,0,u);
 }
 assert.equal(hit(master,'request').length,1);assert.equal(hit(nf,'request').length,0);
 return hit;
}
const lang=(l,n=100,span=4800)=>'<tt xml:lang="'+l+'"><body><div>'+Array.from({length:n},(_,i)=>'<p begin="'+i*span+'ms" end="'+(i*span+2500)+'ms">'+(l==='en'?'Paper boat ':'纸船 ')+(i%117)+'</p>').join('')+'</div></body></tt>';
const cue=t=>'WEBVTT\n\n00:00:01.000 --> 00:00:03.000\n'+t+'\n';
const hcue=t=>'WEBVTT\r\nX-TIMESTAMP-MAP=MPEGTS:0,LOCAL:00:00:00.000\r\n\r\n1\r\n00:00:00.000 --> 00:00:02.000 align:start\r\n'+t+'\r\n\r\n';
const hlist=l=>'#EXTM3U\n#EXTINF:600,\n'+l+'0.vtt\n#EXTINF:600,\n'+l+'1.vtt\n#EXT-X-ENDLIST\n';
const hmaster=zh=>'#EXTM3U\n#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="s",NAME="English CC",LANGUAGE="en-001",URI="en.m3u8?x=1"\n'+(zh?'#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="s",LANGUAGE="zh-Hans",NAME="Chinese (Simplified)",URI="zh.m3u8?x=2"\n':'')+'#EXT-X-STREAM-INF:SUBTITLES="s",BANDWIDTH=500\nvideo.m3u8\n';
const dlist=l=>'#EXTM3U\n#EXT-X-TARGETDURATION:5\n#EXTINF:5,\n'+d+'r/'+l+'/001.vtt\n#EXT-X-ENDLIST\n';
const dmaster=['#EXTM3U','#EXT-X-VERSION:6',...['en','zh-Hans'].map(l=>'#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="subs",NAME="'+l+'",LANGUAGE="'+l+'",AUTOSELECT=YES,DEFAULT=NO,FORCED=NO,URI="r/'+l+'/subtitles.m3u8"'),'#EXT-X-STREAM-INF:BANDWIDTH=500,SUBTITLES="subs"','video.m3u8',''].join('\n');
const fixtures=new Map([[h+'en.m3u8?x=1',hlist('en')],[h+'zh.m3u8?x=2',hlist('zh')],[h+'zh0.vtt',hcue('你好')]]);
for(const l of ['en','zh-Hans']){
 fixtures.set(d+'r/'+l+'/subtitles.m3u8',dlist(l));
 fixtures.set(d+'r/'+l+'/001.vtt',cue(l==='en'?'Hello':'你好'));
}
async function verify(client,mode,hit){
 const flags=client==='Loon'?{$loon:'mock'}:client==='Stash'?{$environment:{'stash-version':'3.4.1'}}:{$rocket:'mock'};
 const db={},posts=[],gets=[],issues=[];
 async function run(url,body,kind='response',code=200){
  const selected=hit(url,kind);
  assert.equal(selected.length,1,url);
  const {file}=selected[0],mime=url.includes('.m3u8')?'application/vnd.apple.mpegurl':'text/vtt';
  let out,calls=0;
  const ok={status:200,statusCode:200,headers:{'Content-Type':mime}};
  const ctx={...flags,$script:{startTime:Date.now()},setTimeout,clearTimeout,
   $request:{url,method:'GET',headers:{'User-Agent':'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1'}},
   $persistentStore:{read:k=>db[k]??null,write:(v,k)=>(db[k]=v,true)},
   console:{log(){},warn(){},error:(...e)=>issues.push(String(e).slice(0,140))},
   $done:o=>{calls++;out=o?.body},$httpClient:{
    get:(o,cb)=>{
     const target=typeof o==='string'?o:o.url;
     if(fixtures.has(target))return cb(null,ok,fixtures.get(target));
     gets.push(target);
     const u=new URL(target);
     if(!['translate.googleapis.com','clients5.google.com','translate.google.com'].includes(u.hostname))return issues.push('unexpected request');
     const q=u.searchParams.get('q');
     if(file.startsWith('HBO')){
      if(o.timeout!==(client==='Loon'?5800:6))issues.push('HBO timeout');
      return cb(null,ok,JSON.stringify([[[q.replace('Hello','你好')]]]));
     }
     cb(null,ok,JSON.stringify(u.hostname.startsWith('clients5')?['你好']:[[['你好',q]],null,'en']));
    },
    post:(o,cb)=>{
     if(o.timeout!==(client==='Loon'?9000:9))issues.push('Netflix timeout');
     if(o.url!=='https://translate.googleapis.com/translate_a/single?client=gtx&dt=t&sl=en&tl=zh-CN'||o['auto-redirect']!==false||o['auto-cookie']!==false||/MOCK|nflxvideo/.test(o.body))issues.push('unexpected outbound payload');
     const q=decodeURIComponent(o.body.slice(2));posts.push(q);
     cb(null,{status:code,statusCode:code},JSON.stringify([q.split('\n').map(s=>[s.slice(0,6)+'小纸船',s])]));
    }
   }};
  if(kind==='response')ctx.$response={...ok,body};
  await vm.runInNewContext(scripts[file],ctx,{timeout:3500,filename:file});
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(issues,[]);assert.equal(calls,1,file);return out??body;
 }
 const en=lang('en',800);
 if(mode==='Official'){
  for(const l of ['zh-Hant','zh-Hans']){
   const zh=lang(l,800);
   for(const [a,b] of [[en,zh],[zh,en]]){
    assert.equal(await run(nf,a),a);assert.equal(await run(nf,a),a);
    const out=await run(nf,b);
    assert.equal((out.match(/<br\/>/g)||[]).length,800);
    assert(out.indexOf('Paper boat')<out.indexOf('纸船'));
    assert.equal(db['AC.Manual.RC1.nf.track'],'0');
   }
  }
  assert.equal(posts.length+gets.length,0);
 }else{
  const cn=lang('zh-Hant',800);assert.equal(await run(nf,cn),cn);
  assert.equal(await run(nf,'<tt/>'),'<tt/>');assert.equal(posts.length+gets.length,0);
  const result=await run(nf,en),n=posts.length;
  assert.equal(posts.join('\n').split('\n').length,117);
  assert.equal((result.match(/小纸船/g)||[]).length,800);
  assert.equal(await run(nf,en),result);assert.equal(posts.length,n);
  assert.equal(db['AC.Manual.RC1.nf.cache'],'0');
  const different=lang('en',301);
  assert.equal(await run(nf,different,'response',429),different);
  assert.equal(posts.length,n+1);
 }
 await run(h+'master.m3u8',hmaster(true));await run(h+'en.m3u8?x=1',hlist('en'));
 assert.match(await run(h+'en0.vtt',hcue('Hello')),/Hello\r?\n你好/);assert.equal(gets.length,0);
 await run(h+'master.m3u8',hmaster(false));await run(h+'en.m3u8?x=1',hlist('en'));
 assert.match(await run(h+'en0.vtt',hcue('Hello')),/Hello\r?\n你好/);assert.equal(gets.length,1);
 await run(master,undefined,'request');
 const top=await run(master,dmaster);
 for(const type of ['Official','Translate']){
  const uri=top.match(new RegExp('URI="([^"]+subtype='+type+'[^"]*)"'));
  assert(uri,'missing Disney '+type);
  const sub=await run(new URL(uri[1],master).href,dlist('en'));
  const segment=new URL(sub.split(/\r?\n/).find(l=>l.includes('.vtt')),master).href;
  assert.match(await run(segment,cue('Hello')),/Hello\r?\n你好/);
  assert.equal(gets.length,type==='Official'?1:2);
 }
}
(async()=>{
 for(const [client,ext] of [['Loon','plugin'],['Stash','stoverride'],['Shadowrocket','srmodule']])for(const mode of ['Official','Google']){
  const hit=parse(client,ext,mode);
  if(dep)await verify(client,mode,hit);
  console.log(client,mode,dep?'formats, routes, Netflix, HBO HLS, Disney+ PASS':'formats and routes PASS');
 }
})().catch(e=>{console.error(e.stack.slice(-850));process.exitCode=1});
