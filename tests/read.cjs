// Only disclose the lab's own enumerated state and validated integer counts.
const path=require('node:path'),fs=require('node:fs'),os=require('node:os');
const ns='AC.Universal.NF.V210.';
function read(data) {
 const find=s=>Object.keys(data).filter(k=>k.endsWith(ns+s));
 const keys=find('track'), counts=find('counts');
 if(keys.length>1||counts.length>1)throw Error();
 const v=keys.length?data[keys[0]]:undefined;
 const status=v===undefined?'unused':v==='0'?'cleared':'pending';
 if(!counts.length)return {status};
 const row=JSON.parse(data[counts[0]]);
 if(!Array.isArray(row)||![7,23].includes(row.length)||!row.every(x=>Number.isInteger(x)&&x>=0&&x<=14400))throw Error();
 const [code,l,n,eligible,matched,anchors,multi]=row;
 return {status,code,language:['?','en','zh-Hant','zh-Hans'][l],n,eligible,matched,anchors,multi,
  thirds:row.slice(7,10),anchorsPerThird:row.slice(10,13),missed:row.slice(13,17),rangeSec:row.slice(17,19),recovered:row[19],annotations:row[20],noOverlap:row[21],weakOverlap:row[22]};
}
module.exports=read;
if(require.main===module)try{
 const file=path.join(os.homedir(),'Library/Application Support/com.follow.clash/mitm/store.json');
 console.log(JSON.stringify(read(JSON.parse(fs.readFileSync(file,'utf8')))));
}catch(_){console.log('NF_210_UNREADABLE');process.exitCode=1}
