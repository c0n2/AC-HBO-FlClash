const vm=require('vm'),fs=require('fs'),assert=require('assert');
let program=fs.readFileSync('Local/AC-M1-Netflix.js','utf8'), count=0;
const text=Array.from({length:28},(_,i)=>'<p begin="'+(1000*i)+'ms" end="'+(1000*i+990)+'ms">This is seat number '+(i+1)+'.</p>').join('');
function http(o,cb){
 const req=require('http').request(o.url,{headers:o.headers,method:o.body?'POST':'GET'},r=>{
 let data='';r.setEncoding('utf8');r.on('data',s=>data+=s);r.on('end',()=>cb(null,{status:r.statusCode},data));
 });req.on('error',e=>cb(e));req.end(o.body);
}
vm.runInNewContext(program,{$request:{url:'https://mock.oca.nflxvideo.net/?o=1&v=2&e=3&t=TEST'},$response:{body:'<tt xml:lang="en"><body><div>'+text+'</div></body></tt>'},$persistentStore:{write:v=>console.log(JSON.parse(v))},$httpClient:{get:http,post:http},$done:({body})=>{
assert(body);const parser=require('child_process').spawnSync('/usr/bin/xmllint',['--nonet','--xpath','count(//p[span[1] and br and span[2]])','-'],{input:body,encoding:'utf8'});assert.equal(parser.status,0);assert.equal(+parser.stdout,28);console.log('Apple to XML: 28/28');
},setTimeout,clearTimeout});
