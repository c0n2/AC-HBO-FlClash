'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const script=read('AC-Manual-Official.js');
function track(language,n,step=4800){
 return '<tt xml:lang="'+language+'"><body><div>'+Array.from({length:n},(_,i)=>
 '<p begin="'+(step*i)+'ms" end="'+(step*i+1600)+'ms">'+(language==='en'?'My little paper boat ':'小小纸船 ')+i+'</p>').join('')+'</div></body></tt>';
}
function run(db,body,now=1000000){
 let value,finished=0,egress=0;
 const spy=()=>egress++;
 vm.runInNewContext(script,{$request:{url:'https://test.oca.nflxvideo.net/?o=1&v=1&e=1&t=LOCAL_TEST'},$response:{body,status:200},
   Date:{now:()=>now},$httpClient:{get:spy,post:spy},$task:{fetch:spy},$persistentStore:{read:k=>db[k],write:(v,k)=>(db[k]=v,true)},
   $done:r=>{finished++;value=r.body}},{timeout:1000});
 assert.equal(egress,0);assert.equal(finished,1);return value;
}
const en=track('en',100),zh=track('zh-Hant',100),cn=track('zh-Hans',100),key='AC.Manual.RC1.nf.track';
test('repeated English never translated',()=>{
 const db={};for(const t of [1500,1600,7000,90000,190000])assert.equal(run(db,en,t),undefined)
});
for(const peer of [zh,cn])for(const [first,last] of [[en,peer],[peer,en]]){
 test('English precedes Chinese in both directions '+(peer===zh?'Traditional':'Simplified')+' '+(first===en?'EN first':'ZH first'),()=>{
  const db={};assert.equal(run(db,first),undefined);
  const out=run(db,last,1001500);assert(out.indexOf('paper boat')>=0&&out.indexOf('小小纸船')>out.indexOf('paper boat'));assert.equal(db[key],'0');
 });
}
test('reject mismatched timing span',()=>{
 const db={};run(db,en);assert.equal(run(db,track('zh-Hant',100,9600)),undefined);assert.equal(db[key],'0');
});
test('short preview never used for pairing',()=>{
 const db={};run(db,en);assert.equal(run(db,track('zh-Hant',23)),undefined);assert.equal(db[key],'0');
});
test('expired first track not merged',()=>{
 const db={};run(db,en);assert.equal(run(db,zh,1120001),undefined);
});
