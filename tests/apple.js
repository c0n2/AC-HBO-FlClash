// Run with Apple JavaScriptCore's jsc command in the project root.
// No HTTP implementation is provided. All text and responses are synthetic.
(function(){
 const requireThat=(ok,msg)=>{if(!ok)throw new Error(msg)};
 const source=f=>read((f==='AC-Netflix-Google-Loon.js'?'Loon/':'dev/deps/')+f);
 const compile=s=>Function('$request','$response','$persistentStore','$httpClient','$done','setTimeout','clearTimeout',s);
 const names=Object.keys(JSON.parse(read('tests/deps.json')));
 for(const f of names)compile(source(f));
 print('JavaScriptCore syntax: '+names.length+' files PASS');
 function session(file){
  const db={},calls=[],pending=[],fn=compile(source(file));
  const network={post:(o,cb)=>{
   calls.push(o.timeout);
   const lines=decodeURIComponent(o.body.slice(2)).split('\n');
   pending.push(()=>cb(null,{statusCode:200},JSON.stringify([lines.map(l=>[l.slice(0,6)+'蓝海',l])])));
  }};
  const store={read:k=>db[k]??null,write:(v,k)=>{db[k]=v;return true}};
  function play(body){
   const result=[];
   fn({url:'https://mock.oca.nflxvideo.net/?o=1&v=2&e=3&t=MOCK'}, {body,statusCode:200},store,network,v=>result.push(v),undefined,undefined);
   let cap=50;
   while(pending.length&&cap-->0)pending.pop()();
   requireThat(result.length===1&&!pending.length,'missing or duplicate completion');
   return result[0].body||body;
  }
  return {play,db,calls};
 }
 const tt=(l,n=800)=>'<tt xml:lang="'+l+'"><body><div>'+Array.from({length:n},(_,i)=>'<p begin="'+(i*3500)+'ms" end="'+(i*3500+2500)+'ms">'+(l==='en'?'Blue ocean ':'蓝海 ')+i+'</p>').join('')+'</div></body></tt>';
 const en=tt('en'),zh=tt('zh-Hant'),o=session('AC-Manual-Official.js');
 for(const pair of [[en,zh],[zh,en],[en,tt('zh-Hans')]]){
  const [a,b]=pair;
  requireThat(o.play(a)===a&&o.play(a)===a,'first/duplicate');
  const both=o.play(b);
  requireThat((both.match(/<br\/>/g)||[]).length===800&&both.indexOf('Blue ocean')<both.indexOf('蓝海'),'pairing');
 }
 requireThat(o.calls.length===0&&o.db['AC.Manual.RC1.nf.track']==='0','official storage');
 print('JavaScriptCore Netflix official + first-track expiry on merge PASS');
 for(const [file,unit] of [['AC-Netflix-Google-Loon.js',9000],['AC-Manual-Google.js',9]]){
  const t=session(file);
  requireThat(t.play(zh)===zh&&!t.calls.length,'translated Chinese');
  const both=t.play(en),n=t.calls.length;
  requireThat(n>=3&&t.calls.every(ms=>ms===unit),'timeout units');
  requireThat((both.match(/蓝海/g)||[]).length===800,'reordered batch');
  requireThat(t.play(en)===both&&t.calls.length===n&&t.db['AC.Manual.RC1.nf.cache']==='0','replay');
  print('JavaScriptCore '+file+' out-of-order replies and replay PASS');
 }
})();
