const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const js=fs.readFileSync(path.join(__dirname,'..','AC-HBO-FlClash.js'),'utf8');
const base='https://test.e.hbo/movie/',E='en.vtt',Z='cn.vtt',M='main.mpd';
const track=(lang,file,extra='')=>'<AdaptationSet lang="'+lang+'" mimeType="text/vtt">'+extra+'<Representation id="r"><BaseURL>'+file+'</BaseURL></Representation></AdaptationSet>';
const mpd=(a,b)=>'<MPD><Period>'+a+b+'</Period></MPD>',eng=track('en',E,'<Role value="caption"/>'),zh=track('zh-Hans',Z);
const original=mpd(eng,zh+track('zh-Hant','tw.vtt')+track('zh-Hans','force.vtt','<Role value="forced-subtitle"/>'));
const cue=(t,start=1)=>'WEBVTT\r\n\r\n1\r\n00:00:0'+start+'.000 --> 00:00:0'+(start+1)+'.000 align:start\r\n'+t+'\r\n';
let bag={},requests=0,cases=0;
function run(file,body,peer,expected,mode){
 let calls=0,out,timer;
 const sandbox={$request:{url:base+file,headers:{Cookie:'NEVER',Authorization:'NEVER'}},$response:{body},
 $persistentStore:{read:k=>bag[k]||'',write:(v,k)=>(bag[k]=v,true)},$done:o=>{calls++;out=o.body},
 setTimeout:f=>(timer=f,1),clearTimeout:()=>{},$httpClient:{get:(req,cb)=>{
  ++requests;assert.equal(req.url,base+expected);assert.equal(req['auto-cookie'],false);assert.equal(req['auto-redirect'],false);assert.deepEqual(Object.keys(req.headers),['X-AC-Subrequest']);
  if(mode==='timeout')timer();if(mode==='change')bag['AC.FC.HBO.rc1.pairs']='';
  cb(null,{status:mode==='http'?403:200},peer);cb(null,{status:200},peer);
 }}};
 vm.runInNewContext(js,sandbox,{timeout:1500});assert.equal(calls,1);assert(!JSON.stringify(bag).includes('NEVER'));assert(!JSON.stringify(bag).includes('https://'));cases++;
 return out;
}
assert.equal(run(M,original),undefined);assert.equal(run(E,cue('Hello'),cue('你好'),Z),cue('Hello\r\n你好'));assert.equal(run(Z,cue('你好'),cue('Hello'),E),cue('Hello\r\n你好'));
assert.equal(run(E,cue('Hello'),cue('你好',5),Z),undefined);
for(const mode of ['http','timeout','change']){run(M,original);assert.equal(run(E,cue('Hello'),cue('你好'),Z,mode),undefined);}
for(const invalid of [mpd(eng,track('zh-Hant',Z)),mpd(eng,track('zh-Hans',Z,'<Role value="forced-subtitle"/>')),mpd(eng,track('zh-Hans','https://other.e.hbo/test.vtt')),mpd(eng,track('zh-Hans','https://example.com/test.vtt')),mpd(eng,track('zh-Hans',Z,'<SegmentTemplate/>')),mpd(eng,track('zh-Hans',Z,'<ContentProtection/>')),mpd(eng,track('zh-Hans','cn.vtt?token=NEVER')),mpd(eng,zh+track('zh-CN','c2.vtt')),mpd(eng,'</Period><Period>'+zh),'<bad>']){
 const n=requests;run(M,invalid);assert.equal(run(E,cue('Hello')),undefined);assert.equal(requests,n);
}
assert.equal(requests,6);run(M,mpd(eng,track('zh-Hans',Z,'<SegmentBase/>')));assert.equal(run(E,cue('Hello'),cue('你好'),Z),cue('Hello\r\n你好'));console.log(cases,'script invocations PASS, mock HTTP only',requests);

const tmpl=(lang,rep,media,d=5)=>'<AdaptationSet lang="'+lang+'" mimeType="text/vtt"><SegmentTemplate timescale="1" media="'+media+'" duration="'+d+'"/><Representation id="'+rep+'"/></AdaptationSet>';
for(const token of ['$Number$','$Time$','$Number%05d$']){
 let t='$RepresentationID$/sub-'+token+'.vtt';
 let num=token.includes('%')?'00010':'10';
 run(M,mpd(tmpl('en','e',t),tmpl('zh-Hans','z',t)));
 assert.equal(run('e/sub-'+num+'.vtt',cue('Hello'),cue('你好'),'z/sub-'+num+'.vtt'),cue('Hello\r\n你好'));
}
const t='$RepresentationID$-$Number$.vtt';
run(M,mpd(tmpl('en','e',t),tmpl('zh-Hans','z',t,6)));
assert.equal(run('e-5.vtt',cue('Hello')),undefined);
run(M,mpd(tmpl('en','e',t),tmpl('zh-Hans','z',t)));
assert.equal(run('e-5.vtt',cue('Hello'),cue('你好'),'z-5.vtt'),cue('Hello\r\n你好'));
assert.equal(requests,11);console.log('Template match, unequal clock rejection and padding PASS',cases);

const queryT='$RepresentationID$-$Number$.vtt?sample=demo&amp;prefix=1';
run(M,mpd(tmpl('en','e',queryT),tmpl('zh-Hans','z',queryT)));
assert.equal(run('e-42.vtt?extra=NEVER&prefix=1&sample=demo',cue('Hi'),cue('嗨'),'z-42.vtt?sample=demo&prefix=1'),cue('Hi\r\n嗨'));
assert.equal(run('e-42.vtt?prefix=1',cue('Hi')),undefined);
assert.equal(run('e-42.vtt?sample=other&prefix=1',cue('Hi')),undefined);
const alts='<BaseURL>https://else.invalid/</BaseURL><BaseURL>https://test.e.hbo/movie/</BaseURL>';
run(M,mpd(alts+tmpl('en','e',t),tmpl('zh-Hans','z',t)));
assert.equal(run('e-42.vtt',cue('Hi'),cue('嗨'),'z-42.vtt'),cue('Hi\r\n嗨'));
assert.equal(requests,13);console.log('MPD-only query reconstruction, mismatched field rejection, alternate base PASS',cases);
const block=(a,b,t)=>'00:00:0'+a+' --> 00:00:0'+b+'\n'+t;
const v=(...a)=>'WEBVTT\n\n'+a.join('\n\n')+'\n';
const long=v(block('1.000','4.000','Open it. Now.'));
const split=(a='打开',b='现在',end='2.400',start='2.500')=>v(block('1.000',end,a),block(start,'4.000',b));
const stats=(l='E')=>JSON.parse(bag['AC.FC.HBO.rc1.stats'+l]);
run(M,original);
assert.equal(run(E,long,split(),Z),long.replace('Now.','Now.\n打开 现在'));
assert.equal(stats().grouped,1);assert.equal(stats().usedBefore,1);assert.equal(stats().usedAfter,2);
assert.equal(run(Z,split(),long,E),split('Open it. Now.\n打开','Open it. Now.\n现在'));
assert.equal(stats('Z').reused,1);
assert.equal(run(Z,v(block('1.000','4.000','现在打开')),split('Open it.','Now.'),E),v(block('1.000','4.000','Open it. Now.\n现在打开')));
for(const peer of [split('打开','现在','2.700','2.500'),split('打开','现在','1.800','2.500'),split('打开','打开'),split('[music]'),split('一'.repeat(33)),split('打开','现在','1.100','1.110')]){
 run(E,long,peer,Z);assert.equal(stats().grouped,0);
}
run(E,split('One','Two','2.000','2.100'),split(),Z);assert.equal(stats().grouped,0);
const gaps=v(block('1.000','2.000','[music]'),block('2.000','3.000','A'),block('4.000','5.000','Same'),block('6.000','7.000','B'));
const ref=v(block('2.900','3.900','甲'),block('4.000','5.000','Same'),block('6.000','7.000','乙'));
assert.equal(run(E,gaps,ref,Z),gaps.replace('B\n','B\n乙\n'));
assert.deepEqual(stats(),{total:4,peer:3,matched:1,same:1,weak:1,none:1,ccNone:1,ccWeak:0,ccMatched:0,grouped:0,usedBefore:1,usedAfter:1,reused:0});
assert(!JSON.stringify(bag).includes('music'));
run('next.mpd',mpd(track('en','nextE.vtt'),track('zh-CN','nextZ.vtt')));
assert.equal(bag['AC.FC.HBO.rc1.statsE'],'');const prev=requests;
assert.equal(run(E,long),undefined);assert.equal(requests,prev);
assert.equal(run('nextE.vtt',long,split(),'nextZ.vtt'),long.replace('Now.','Now.\n打开 现在'));
const key='AC.FC.HBO.rc1.pairs',state=JSON.parse(bag[key]);state.at-=3600001;bag[key]=JSON.stringify(state);
assert.equal(run('nextE.vtt',long),undefined);assert.equal(requests,prev+1);
console.log('Grouping, exclusions, counters, episode isolation and expiry PASS',cases);
run(M,original);
const offset=v(block('0.600','2.000','打开'),block('2.100','4.200','现在'));
assert.equal(run(E,long,offset,Z),long.replace('Now.','Now.\n打开 现在'));
assert.equal(stats().grouped,1);
const nearby=v(block('0.000','1.000','Wait.'),block('1.000','4.000','Open it. Now.'));
assert.equal(run(E,nearby,offset,Z),v(block('0.000','1.000','Wait.\n打开'),block('1.000','4.000','Open it. Now.\n现在')));
assert.equal(stats().grouped,0);
const displaced=v(block('0.000','1.900','打开'),block('2.000','4.000','现在'));
assert.equal(run(E,long,displaced,Z),long.replace('Now.','Now.\n现在'));
assert.equal(stats().grouped,0);
console.log('Omitted peers, modest boundary shift and adjacent-use exclusion PASS',cases);
