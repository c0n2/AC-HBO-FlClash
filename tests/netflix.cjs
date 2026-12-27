'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),test=require('node:test'),read=require('./read.cjs');
const src=fs.readFileSync(__dirname+'/../AC-Netflix-TTML.js','utf8');
const config=fs.readFileSync(__dirname+'/../AC-Universal-FlClash.plugin','utf8');
const url='https://mock.x.oca.nflxvideo.net/?o=1&v=2&e=3&t=TEST_ONLY';
const key='AC.Universal.NF.V210.track';
function exec(db,body,opt={}){
 let result,calls=0;
 vm.runInNewContext(src,{$request:{url:opt.url||url},$response:{body,status:opt.status||200},
  $persistentStore:{read:k=>db[k],write:(v,k)=>opt.fail?false:(db[k]=v,true)},
  Date:{now:()=>opt.now??100000},$done:r=>{result=r;calls++}},{timeout:800});
 assert.equal(calls,1);
 if(!result.body)assert.deepEqual(Object.keys(result),[]);
 return result.body;
}
function sample(en,offset=0,split=false){
 const n=en?712:679;
 let s='<?xml version="1.0"?><tt xmlns="http://www.w3.org/ns/ttml" xmlns:ttp="http://www.w3.org/ns/ttml#parameter" xml:lang="'+(en?'en':'zh-Hant')+'" ttp:tickRate="10000000"><body><div>';
 const fmt=t=>en?t*10000+'t':t+'ms';
 const para=(a,b,text)=>'<p region="r1" begin="'+fmt(a)+'" end="'+fmt(b)+'"><span>'+text+'</span></p>';
 for(let j=0;j<678;j++){
   const a=6000+j*4080+(j?offset:0);
   if(j===1&&split)s+=para(a,a+1200,'Part A')+para(a+1200,a+2500,'Part B');
   else s+=para(a,a+2500,(en?'Leaf &amp; &lt;rain&gt; ':'樹葉&#x96e8; ')+j);
 }
 for(let i=0;i<n-679-(split?1:0);i++)s+=para(2784500+i*310,2784700+i*310,'outside');
 return s+para(en?2795300:2781000,en?2797000:2784000,'outside')+'</div></body></tt>';
}
const en=sample(true),zh=sample(false);
for(const reverse of [false,true])test('official profiles using synthetic content / reverse='+reverse,()=>{
 const db={};const [one,two]=reverse?[zh,en]:[en,zh];
 assert.equal(exec(db,one),undefined);assert.equal(read(db).status,'pending');
 assert.doesNotMatch(JSON.stringify(db),/TEST_ONLY|mock|https|<span/);
 const out=exec(db,two);
 assert.match(out,/<span>Leaf &amp; &lt;rain&gt; 0<\/span><br\/><span>樹葉雨 0<\/span>/);
 assert.equal(read(db).matched,678);
 assert.equal(read(db).status,'cleared');assert.doesNotMatch(JSON.stringify(db),/樹葉|Leaf/);
 assert.deepEqual(out.match(/<p [^>]+>/g),two.match(/<p [^>]+>/g));
 assert.equal(exec(db,one),undefined);assert.equal(read(db).status,'pending');assert.ok(exec(db,two));assert.equal(read(db).status,'cleared');
});
test('two to one',()=>{const db={};exec(db,sample(true,0,true));assert.match(exec(db,zh),/>Part A Part B</);assert.equal(read(db).multi,1)});
test('one to two',()=>{const db={};exec(db,zh);exec(db,sample(true,0,true));assert.equal(read(db).matched,679)});
test('missing cue and unknown markup survive unchanged',()=>{
 let db={};exec(db,en);const out=exec(db,zh.replace('樹葉&#x96e8; 2','<ruby>opaque</ruby>').replace('18240ms','16900ms').replace('20740ms','17000ms'));
 assert.match(out,/<ruby>opaque<\/ruby>/);assert.match(out,/<span>樹葉&#x96e8; 3<\/span>/);assert.equal(read(db).matched,676);
});
test('namespace prefix preserved',()=>{let db={};exec(db,en);const pref=zh.replace('<tt ','<tt xmlns:q="http://www.w3.org/ns/ttml" ').replaceAll('<p ','<q:p ').replaceAll('</p>','</q:p>');assert.match(exec(db,pref),/<q:br\/>/)});
test('duration + clock',()=>{let db={};exec(db,en);const out=exec(db,zh.replace('begin="6000ms" end="8500ms"','begin="00:00:06.000" dur="2.5s"'));assert.equal(read(db).matched,678);assert.match(out,/dur="2.5s"/)});
for(const [name,b,opt] of [
 ['different language',zh.replace('zh-Hant','de')],['different span',zh.replace('2784000ms','27840000ms')],
 ['same profile but unrelated timeline',sample(false,2800)],['no rate',en.replace('10000000"','0"')],
 ['malformed times',zh.replace('6000ms','bad')],['unsafe XML','<!DOCTYPE x>'+zh],['truncated',zh.slice(0,-10)],
 ['bad status',zh,{status:403}],['partial',zh,{status:206}],['empty',undefined],['large','X'.repeat(1500001)],
 ['different runtime',zh.replace('2781000ms','3301000ms').replace('2784000ms','3304000ms')],['clock reset',zh,{now:99999}],['unsupported parent',zh.replace('<div>','<div begin="4s">')],['unknown language',zh.replace('zh-Hant','zh')]
])test('pass and clear / '+name,()=>{const db={};exec(db,en);assert.equal(exec(db,b,opt),undefined);assert.equal(read(db).status,'cleared')});
test('refuse failed storage',()=>{let db={};assert.equal(exec(db,en,{fail:true}),undefined);assert.deepEqual(db,{})});
test('malformed cache cleared',()=>{let db={[key]:'bad'};assert.equal(exec(db,zh),undefined);assert.equal(read(db).status,'cleared')});
test('reader never emits payload',()=>{assert.deepEqual(read({[key]:'secret',other:'unrelated'}),{status:'pending'});assert.throws(()=>read({[key.replace('track','counts')]:'["bad"]'}))});
test('no subrequests, one rule, synthetic endpoint scope',()=>{
 assert.doesNotMatch(src,/httpClient|fetch\(|console\.|\.headers|\.cookie/i);
 assert.equal(config.match(/^http-response/gm).length,7);
 const route=new RegExp(config.match(/^http-response (\S+) .*script-path=AC-Netflix-TTML\.js,/m)[1]);assert.ok(route.test(url));
 for(const bad of [url.replace('https','http'),url.replace('.net/','.net.evil/'),url.replace('.x.','.x.y.'),url.replace('o=','foo='),'https://example.e.hbo/']){
   assert.equal(route.test(bad),false);const db={};exec(db,en,{url:bad});assert.deepEqual(db,{});
 }
});
test('changes only paired content and keeps structural markup intact',()=>{
 const db={};exec(db,en);
 const out=exec(db,zh),strip=x=>x.replace(/<p [^>]*>[\s\S]*?<\/p>/g,p=>p.includes('outside')?p:p.slice(0,p.indexOf('>')+1)+'</p>');
 assert.equal(strip(out),strip(zh));assert.equal((out.match(/<br\/>/g)||[]).length,678);
});
test('malicious stored text must not create XML nodes',()=>{
 const db={};exec(db,en);const slot=JSON.parse(db[key]);slot.cues[2].t='A <tag/> & B';db[key]=JSON.stringify(slot);
 const out=exec(db,zh);assert.doesNotMatch(out,/<tag/);assert.match(out,/A &lt;tag\/&gt; &amp; B/);
});
test('failed deletion never returns altered response',()=>{
 const db={};exec(db,en);assert.equal(exec(db,zh,{fail:true}),undefined);assert.equal(read(db).status,'pending');
 assert.equal(exec(db,undefined,{now:220001}),undefined);assert.equal(read(db).status,'cleared');
});
test('excessive sample text is skipped, valid lines are paired',()=>{
 const db={};exec(db,en.replace('Leaf','Z'.repeat(500)));
 exec(db,zh);assert.equal(read(db).matched,677);
});
test('simplified target with a known English source',()=>{
 const db={};exec(db,en);const out=exec(db,zh.replace('zh-Hant','zh-Hans').replaceAll('樹葉','树叶'));
 assert.match(out,/<br\/><span>树叶雨 677/);
 assert.equal(read(db).language,'zh-Hans');
});
test('simplified is never treated as English',()=>{
 const db={};exec(db,zh);assert.equal(exec(db,zh.replace('zh-Hant','zh-Hans')),undefined);assert.equal(read(db).status,'pending');assert.ok(exec(db,en))
});
test('no caching unknown language',()=>{
 const db={};exec(db,zh.replace('zh-Hant','fr'));assert.equal(read(db).status,'unused');
});
test('distributed time checks reject a different last third even if total coverage passes',()=>{
 const db={};exec(db,en);
 const changed=zh.replace(/(begin|end)="(\d+)ms"/g,(m,k,t)=>t>1870000&&t<2781000?k+'="'+(+t+1700)+'ms"':m);
 assert.equal(exec(db,changed),undefined);const r=read(db);assert.ok(r.matched>410);assert.equal(r.code,4);assert.ok(r.anchorsPerThird[2]<12);
});
test('malformed prior profile rejected',()=>{
 const db={};exec(db,en);const o=JSON.parse(db[key]);o.hi=2780;db[key]=JSON.stringify(o);assert.equal(exec(db,zh),undefined);assert.equal(read(db).status,'cleared')
});
test('aggregate counts account for every eligible target',()=>{
 const db={};exec(db,en);exec(db,zh);let r=read(db);const sum=v=>v.reduce((a,b)=>a+b,0);
 assert.equal(sum(r.thirds),r.matched);assert.equal(sum(r.anchorsPerThird),r.anchors);
 assert.equal(sum(r.missed)+r.matched,r.eligible);assert.deepEqual(r.rangeSec,[6,Math.ceil((6000+677*4080+2500)/1000)]);
});
test('cache size cap',()=>{
 const db={};exec(db,en.replaceAll('Leaf','x'.repeat(210)));assert.equal(read(db).status,'cleared');assert.equal(read(db).code,9);
});
test('English and Chinese order verified independently via macOS XML parser',{skip:!fs.existsSync('/usr/bin/xmllint')},()=>{
 for(const [src,target] of [[en,zh],[zh,en]]){
   const db={};exec(db,src);const xml=exec(db,target);
   const args=['--nonet','--xpath','count(//*[local-name()="p"][*[1][local-name()="span" and contains(.,"Leaf")]][*[2][local-name()="br"]][*[3][local-name()="span" and contains(.,"樹葉")]])','-'];
   const r=require('node:child_process').spawnSync('/usr/bin/xmllint',args,{input:xml,encoding:'utf8'});
   assert.equal(r.status,0);assert.equal(Number(r.stdout),678);
 }
});
test('scattered close matches cannot be extrapolated to the entire episode',()=>{
 const db={};exec(db,en);
 const z=zh.replace(/(begin|end)="(\d+)ms"/g,(m,k,t)=>t>15000&&t<2770000&&Math.floor(t/30000)%2?k+'="'+(+t+1800)+'ms"':m);
 assert.equal(exec(db,z),undefined);assert.equal(read(db).code,4);
});
test('preserve original segments that contain unexpected timing or style markup',()=>{
 let db={};exec(db,en);const value='<span begin="6s">X</span>';
 const mod=zh.replace('<span>樹葉&#x96e8; 0</span>',value);
 const result=exec(db,mod);assert.ok(result.includes(value));assert.equal(read(db).eligible,678);
});
function series(language,n,gap,start=26000,word='North'){
 const text=language==='en'?word:language==='zh-Hans'?'蓝天':'藍天';
 return '<tt xml:lang="'+language+'"><body><div>'+Array.from({length:n},(_,k)=>{
   const a=start+k*gap;return '<p begin="'+a+'ms" end="'+(a+1800)+'ms">'+text+' '+k+'</p>';
 }).join('')+'</div></body></tt>';
}
for(const [n,step] of [[86,5100],[510,3400],[1350,3900],[2000,4700]]){
 for(const language of ['zh-Hans','zh-Hant'])test('dynamic episode '+n+' '+language,()=>{
   const db={},english=series('en',n,step),chinese=series(language,n,step,26100);
   exec(db,chinese);const out=exec(db,english);
   assert.equal(read(db).matched,n);assert.equal(read(db).status,'cleared');assert.match(out,/>North 0<\/span><br\/>/);
   exec(db,english);assert.ok(exec(db,chinese));assert.equal(read(db).matched,n);
 });
}
test('same language replaces stale source, never emits the earlier words',()=>{
 const db={};exec(db,en);exec(db,series('en',120,4500));assert.doesNotMatch(db[key],/Leaf/);
 assert.match(exec(db,series('zh-Hans',120,4500)),/North/);
});
test('expired track cannot pair and is replaced',()=>{
 const db={};exec(db,en);assert.equal(exec(db,zh,{now:220001}),undefined);assert.doesNotMatch(db[key],/Leaf/);
 assert.ok(exec(db,en,{now:220010}));assert.equal(read(db).status,'cleared');
});
test('consecutive episodes use separate first tracks',()=>{
 const db={};exec(db,en);assert.ok(exec(db,zh));exec(db,series('en',235,4100));
 assert.doesNotMatch(exec(db,series('zh-Hant',235,4100)),/Leaf/);assert.equal(read(db).status,'cleared');
});
test('reject similar length but different timing',()=>{
 const db={};exec(db,series('en',200,5400));assert.equal(exec(db,series('zh-Hans',200,5400,28200)),undefined);
 assert.equal(read(db).status,'cleared');assert.equal(read(db).code,4);
});
test('sparse tracks and short fragments cannot arm pairing',()=>{
 for(const text of [series('en',35,14000),series('en',80,3000)]){const db={};exec(db,text);assert.equal(read(db).status,'unused')}
});

// Synthetic 90-cue episodes. Only cue 30 and its immediate surroundings vary.
function isolated(reverse,custom={}){
 const db={},render=en=>'<tt xml:lang="'+(en?'en':'zh-Hans')+'"><body><div>'+
 Array.from({length:90},(_,i)=>{
   const a=5000*i+6000, t=en?'Example '+i:'例子 '+i;
   const para=(d=0,len=1800,text=t)=>'<p begin="'+(a+d)+'ms" end="'+(a+d+len)+'ms">'+text+'</p>';
   return (en?custom.eng:custom.chi)?.(i,para)??para();
 }).join('')+'</div></body></tt>';
 const first=render(!reverse),second=render(reverse);
 exec(db,first);const out=exec(db,second);return {out,r:read(db),second};
}
for(const rev of [false,true])test('isolated offset with two unambiguous neighbours '+rev,()=>{
 const {r,out}=isolated(rev,{eng:(i,p)=>i===30?p(510,900):i===29||i===31?p(130):p(),chi:(i,p)=>i===30?p(0,900):p()});
 assert.equal(r.recovered,1);assert.equal(r.matched,90);assert.equal(r.anchors,89);
 assert.match(out,/<span>Example 30<\/span><br\/><span>例子 30<\/span>/);
 assert.deepEqual(r.missed,[0,0,0,0]);assert.equal(r.status,'cleared');
});
for(const [name,eng,chi,reason] of [
 ['SDH only',(i,p)=>i===30?p(0,1800,'[door closes]'):p(),(i,p)=>i===30?'':p(),'annotations'],
 ['no counterpart',null,(i,p)=>i===30?'':p(),'noOverlap'],
 ['no shared time',null,(i,p)=>i===30?p(1820):p(),'noOverlap'],
 ['conflicting nearby options',null,(i,p)=>i===30?p(1100)+p(1200):p(),'weakOverlap'],
 ['weak with distant centres',null,(i,p)=>i===30?p(1050):p(),'weakOverlap'],
 ['unrelated sound does not receive a translation',(i,p)=>i===30?p(0,900,'[phone rings]'):p(),(i,p)=>i===30?p(480,900):p(),'annotations'],
 ['anchor missing on left',(i,p)=>i===30?p(0,900):p(),(i,p)=>i===29?'':i===30?p(480,900):p(),'weakOverlap'],
 ['music only',(i,p)=>i===30?p(0,900,'♪ ♪'):p(),(i,p)=>i===30?'':p(),'annotations']
])test('no forced pairing / '+name,()=>{
 const {r,out}=isolated(true,{eng,chi});assert.equal(r.recovered,0);assert.ok(r[reason]>=1);
 assert.ok(!out.includes('>例子 30<'));assert.equal(r.missed[0],r.annotations+r.noOverlap+r.weakOverlap);
});

test('no recovery if the peer already serves another dialogue',()=>{
 const {r}=isolated(true,{eng:(i,p)=>i===30?p(0,900)+p(480,900):p(),chi:(i,p)=>i===30?p(480,900):p()});
 assert.equal(r.recovered,0);assert.equal(r.weakOverlap,1);assert.equal(r.matched,90);
});
test('no recovery by crossing non-overlapping cues or extrapolating chapter edges',()=>{
 const {r}=isolated(true,{eng:(i,p)=>i===0||i===89?p(0,900):p(),chi:(i,p)=>i===0||i===89?p(460,900):p()});
 assert.equal(r.recovered,0);assert.equal(r.weakOverlap,2);
});
test('a first pass below 60 percent cannot be made to pass by adding weak pairs',()=>{
 const {r,out}=isolated(true,{eng:(i,p)=>i%2?p(0,900):p(),chi:(i,p)=>i%2?p(460,900):p()});
 assert.equal(r.code,4);assert.equal(r.matched,45);assert.equal(r.recovered,0);assert.equal(out,undefined);
});
test('out-of-order XML stays in document order after recovering a timed pair',()=>{
 const single=(t,a)=>'<p begin="'+a+'ms" end="'+(a+900)+'ms">'+t+'</p>';
 const eng=series('en',100,5000),chi=series('zh-Hans',100,5000);
 const swap=(s,t,shift)=>s.replace(/<p begin="171000ms".*?<\/p><p begin="176000ms".*?<\/p>/,m=>single(t,176000+shift)+m.split('</p>')[0]+'</p>');
 const db={};exec(db,swap(eng,'April',460));const out=exec(db,swap(chi,'四月',0));
 assert.equal(read(db).recovered,1);assert.match(out,/>April<\/span><br\/><span>四月<\/span><\/p><p begin="171000ms"/);
});
test('preview cache remains isolated from release keyspace',()=>{
 const prev='AC.Universal.NF.P2.track',db={[prev]:'unchanged'};
 exec(db,en);exec(db,zh);assert.equal(db[prev],'unchanged');assert.equal(read(db).status,'cleared');
});
