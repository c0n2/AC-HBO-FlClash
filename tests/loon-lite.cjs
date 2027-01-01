'use strict';
// Exercise the actual patterns. A simulator cannot verify the Loon parser.
const assert=require('node:assert/strict'),fs=require('node:fs');
const read=n=>fs.readFileSync(__dirname+'/../Loon/AC-NF-Diagnostic-R4'+n+'.plugin','utf8');
const base=read(''),lite=read('-Lite');
const [front,host]=lite.split('[MITM]');
assert.equal(host,base.split('[MITM]')[1]);
const rule=front.split('[Script]')[1].trim();
const pat=base.match(/http-response (\S+) /)[1],script=base.match(/script-path=([^,]+)/)[1];
const pieces=[];
const shape=rule.replace(/ ~= \/(.*?)(?<!\\)\/(i?)(?=[ )])/g,(_,re,flags)=>{
 pieces.push(new RegExp(re,flags));return ' ~= #'+pieces.length;
});
const field=name=>"$"+"{response.header['"+name+"']}";
const url='$'+'{url}',status='$'+'{response.status}',mime=field('Content-Type'),size=field('Content-Length'),range=field('Content-Range');
assert.equal(shape,'response if '+url+' ~= #1 && ('+mime+' ~= #2 || '+mime+' == null) && (('+
 status+' == 206 && '+range+' ~= #3 && ('+size+' == null || '+size+' ~= #4)) || ('+
 status+' == 200 && '+size+' ~= #5 && '+range+' == null)) then script("'+script+'") with tag="AC-N4c-Lite", timeout=15, requires_body=true');
const [urlRx,mimeRx,rangeRx,chunkRx,fileRx]=pieces;
assert.equal(urlRx.source,pat);assert.equal(urlRx.flags,'');assert.equal(chunkRx.source,fileRx.source);
const site='https://mock.oca.nflxvideo.net/?o=9&v=1&e=2&t=TEST';
function accepts(url,type,code,length,span){
 return urlRx.test(url)&&(type===null||mimeRx.test(type))&&(
  (code===206&&rangeRx.test(span)&&(length===null||chunkRx.test(length)))||
  (code===200&&fileRx.test(length)&&span===null));
}
const small='bytes 500-4999/80000';
for(const t of ['text/vtt; charset=utf-8','text/plain','application/ttml+xml','application/dfxp+xml','application/octet-stream',null,'TEXT/VTT','binary/octet-stream']){
 assert(accepts(site,t,206,'4500',small));assert(accepts(site,t,206,null,small));
 assert(accepts(site,t,200,'999999',null));
 for(const [status,len,span] of [[200,null,null],[200,'1000000',null],[200,'0',null],[200,'2',small],[206,null,'bytes 0-6000/9000000'],[206,'33',null],[206,'1000000',small],[206,'25','bytes 2-26/*'],[503,'3000',null]])assert(!accepts(site,t,status,len,span));
}
for(const t of ['video/mp4','audio/mp4','IMAGE/JPEG','application/mp4','multipart/mixed','text/vtt.bad','text/html','application/json']){
 assert(!accepts(site,t,206,'4500',small));assert(!accepts(site,t,200,'9000',null));
}
for(const bad of [site.replace('oca.',''),site.replace('/?','/media?'),site.replace('t=TEST','t='),site.replace('.net/','.net.invalid/')])assert(!accepts(bad,'text/vtt',206,'4500',small));
console.log('PASS Loon Lite host, URL guard, script pin, header patterns and size boundaries (simulation)');
