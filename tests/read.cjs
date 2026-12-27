const fs=require('fs'),os=require('os'),path=require('path');
try{
 const state=JSON.parse(fs.readFileSync(path.join(os.homedir(),'Library/Application Support/com.follow.clash/mitm/store.json'),'utf8'));
 const a=Object.keys(state).filter(k=>k.endsWith('AC.NF.M1.status'));
 if(!a.length)console.log('unused');
 else {
  const row=JSON.parse(state[a[0]]);
  if(a.length!==1||!Array.isArray(row)||row.length!==5||!row.every(n=>Number.isInteger(n)&&n>=0&&n<100000))throw Error();
  const [code,n,unique,merged,ms]=row;
  console.log({code,n,unique,merged,ms});
 }
}catch(_){console.log('status unavailable')}
