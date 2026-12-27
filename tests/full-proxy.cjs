// Mac-only M1 integration test. Uses fictional subtitles; makes no request to a streaming service.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),http=require('node:http'),os=require('node:os'),path=require('node:path');
const conf=fs.readFileSync(path.join(os.homedir(),'Library/Application Support/com.follow.clash/config.yaml'),'utf8');
const port=Array.from(conf.matchAll(/^(?:mixed-port|port): *(\d+)/gm),m=>+m[1]).find(p=>p>0&&p<65536);
assert.ok(port);
const script=fs.readFileSync(path.join(__dirname,'../Local/AC-M1-Netflix.js'),'utf8');
const samples=['I baked some bread for the trip.','The tractor is in the field.','We counted the yellow flowers.','The museum is closed today.','Are you bringing a camera?','I am meeting my sister.','Did the train arrive on time?','The kettle is on the stove.'];
const body='<tt xmlns="http://www.w3.org/ns/ttml" xml:lang="en-US"><body><div>'+Array.from({length:808},(_,i)=>{
 const k=i%787;return '<p begin="'+(3000*i)+'ms" end="'+(3000*i+2800)+'ms">'+samples[k%samples.length]+' ('+k+')</p>';
}).join('')+'</div></body></tt>';
function send(opts,cb){
 const endpoint='http://127.0.0.1:49172/'+(opts.body?'translate':'ready');
 assert.equal(opts.url,endpoint);
 const req=http.request({hostname:'127.0.0.1',port,path:endpoint,method:opts.body?'POST':'GET',headers:{...opts.headers,Host:'127.0.0.1:49172',Connection:'close'}},resp=>{
  let data='';resp.setEncoding('utf8');resp.on('data',part=>data+=part);resp.on('end',()=>cb(null,{status:resp.statusCode},data));
 });
 req.setTimeout(12000,()=>req.destroy());req.on('error',()=>cb('err'));req.end(opts.body);
}
function attempt(){return new Promise((resolve,reject)=>{
 let status;
 vm.runInNewContext(script,{$request:{url:'https://mock.oca.nflxvideo.net/?o=1&v=2&e=3&t=TEST'},$response:{body},$persistentStore:{write:(v)=>status=JSON.parse(v)},$httpClient:{get:send,post:send},setTimeout,clearTimeout,$done:out=>resolve({status,out})},{timeout:1500});
})}
(async()=>{
 const t=Date.now();
 for(let i=0;i<55;i++){
  const {status,out}=await attempt();
  console.log('elapsed',Math.round((Date.now()-t)/1000),'status',status);
  assert.equal(status[1],808);assert.equal(status[2],787);
  if(status[0]===4){assert.equal(out.body,undefined);await new Promise(r=>setTimeout(r,4500));continue}
  assert.equal(status[0],2);assert.ok(status[3]>=795);
  const check=require('node:child_process').spawnSync('/usr/bin/xmllint',['--nonet','--xpath','count(//*[local-name()="p"][*[1][local-name()="span"]][*[2][local-name()="br"]][*[3][local-name()="span"]])','-'],{input:out.body,encoding:'utf8'});
  assert.equal(check.status,0);assert.equal(+check.stdout,status[3]);assert.deepEqual(out.body.match(/<p [^>]*>/g),body.match(/<p [^>]*>/g));
  console.log('Repeated input, cue times and XML PASS');return;
 }
 throw Error('Local translation not ready in test window');
})().catch(e=>{console.error(e.message.slice(0,180));process.exitCode=1})
