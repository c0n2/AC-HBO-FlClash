const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const pre='AC.Manual.RC1.',extra='gcp.prd.media.h264.io',js=fs.readFileSync(__dirname+'/../AC-Manual-HBO.js','utf8');
const hbo='https://mock.e.hbo/a/';
const sandbox=(db,url,body,env={})=>new Promise((resolve,reject)=>{
 const calls=env.calls||[];
 const post=(o,cb)=>{
   assert.equal(o.url,'https://translate.googleapis.com/translate_a/single?client=gtx&dt=t&sl=en&tl=zh-CN');
   const q=decodeURIComponent(o.body.slice(2));assert.ok(!q.includes('://'));calls.push(q);
   if(env.fail)return cb('network');
   cb(null,{status:200},JSON.stringify([q.split('\n').map(s=>[s.slice(0,6)+'好啊。',s])]));
 };
 const ctx={$loon:'mock',$script:{startTime:Date.now()},$request:{url,method:'GET',headers:{"User-Agent":"Mozilla/5.0 Chrome/130.0.0.0"}},
 $persistentStore:{read:k=>db[k]??null,write:(v,k)=>(db[k]=v,true)},
 $httpClient:{get:(o,cb)=>{const target=typeof o==='string'?o:o.url;const fixture=env.fixtures?.[target];if(!fixture)return reject(Error('unlisted subrequest'));cb(null,{status:200,statusCode:200,headers:{'Content-Type':target.includes('.m3u8')?'application/vnd.apple.mpegurl':'text/vtt'}},fixture)},post},
 $done:o=>resolve(o?.body)};
 if(env.now)ctx.Date={now:()=>env.now};
 if(body!==undefined)ctx.$response={body,status:200,headers:{'Content-Type':url.includes('.m3u8')?'application/vnd.apple.mpegurl':'text/vtt'}};
 vm.runInNewContext(js,ctx,{timeout:3000});
});
const cue=s=>'WEBVTT\n\n00:00:01.000 --> 00:00:03.000\n'+s+'\n';
const en=cue('Hello'),zh=cue('你好');
const dash=langs=>'<MPD><Period>'+langs.map(l=>'<AdaptationSet lang="'+l+'" mimeType="text/vtt"><Representation id="r"><BaseURL>'+l+'.vtt</BaseURL></Representation></AdaptationSet>').join('')+'</Period></MPD>';
const db={},calls=[],fixtures={[hbo+'zh-Hans.vtt']:zh};
const go=(url,s,extra={})=>sandbox(db,url,s,{calls,fixtures,...extra});
const timeout=setTimeout(()=>{console.error('FAIL incomplete script');process.exit(1)},8000);
(async()=>{
 const both=t=>assert.match(t,/Hello\r?\n你好/);
 await go(hbo+'list.mpd',dash(['en','zh-Hans']));both(await go(hbo+'en.vtt',en));
 assert.equal(calls.length,0);
 await go(hbo+'list.mpd',dash(['en']));assert.match(await go(hbo+'en.vtt',en),/Hello\n好啊/);
 assert.equal(calls.length,1);
   const otherdb={},traffic=[],base='https://'+extra+'/a/';
   const alt=(path,body)=>sandbox(otherdb,base+path,body,{calls:traffic,fixtures:{[base+'zh-Hans.vtt']:zh}});
   await alt('x.mpd',dash(['en','zh-Hans']));
   both(await alt('en.vtt',en));assert.equal(traffic.length,0);
   await alt('x.mpd',dash(['en','es']));
   assert.match(await alt('en.vtt',en),/Hello\n好啊/);assert.equal(traffic.length,1);
   for(const [ok,addon] of [
    [true,'<AdaptationSet contentType="image"><Representation mimeType="image/jpeg"/></AdaptationSet>'],
    [true,'<AdaptationSet><Representation mimeType="audio/mp4"/></AdaptationSet>'],
    [false,'<AdaptationSet mimeType="image/jpeg" lang="zh-Hant"></AdaptationSet>'],
    [false,'<AdaptationSet mimeType="text/vtt"></AdaptationSet>'],
    [false,'<AdaptationSet contentType="image"><Representation mimeType="text/vtt"/></AdaptationSet>'],
    [false,'<AdaptationSet mimeType="application/ttml+xml" lang="zh-TW"></AdaptationSet>'],
    [false,'<AdaptationSet mimeType="application/mp4" lang="und"></AdaptationSet>'],
    [false,'<AdaptationSet xlink:href="other.xml"></AdaptationSet>'],
    [false,'<AdaptationSet mimeType="novel"></AdaptationSet>'],
    [false,'<AdaptationSet><Representation/></AdaptationSet>']
   ]){
    const data={},log=[];
    const one=(p,b)=>sandbox(data,'https://'+extra+'/tests/'+p,b,{calls:log});
    await one('x.mpd',dash(['en','es-419']).replace('</Period>',addon+'</Period>'));await one('en.vtt',en);
    assert.equal(log.length,Number(ok),addon);
   }
   console.log('10 DASH classification checks PASS');
   const fixtureType=(t,n)=>('<AdaptationSet contentType="'+t+'"><Representation mimeType="'+t+'/'+(t==='image'?'jpeg':'mp4')+'"/></AdaptationSet>').repeat(n);
   const main=dash(['en','es-419']).replace('</Period>',fixtureType('video',10)+fixtureType('audio',5)+fixtureType('image',3)+'<AdaptationSet lang="en" mimeType="application/mp4"></AdaptationSet>'.repeat(2)+'</Period>');
   const origin='https://'+extra+'/demo/', mdb={},posts=[];
   const play=(suffix,body,flags={})=>sandbox(mdb,origin+suffix,body,{calls:posts,...flags});
   await play('list.mpd',main);
   assert.deepEqual(JSON.parse(mdb[pre+'hb.diag']),[0,15,3,0,0,0,0,0,3,1]);
   assert.equal(await play('other.vtt',en),undefined);assert.equal(posts.length,0);
   assert.match(await play('en.vtt',en),/Hello\n好啊/);
   await play('en.vtt',en,{now:Date.now()+7201000});
 assert.equal(posts.length,1);
 console.log('HBO DASH and WebVTT PASS');
 clearTimeout(timeout);
})().catch(e=>{console.error(e);process.exit(1)});
