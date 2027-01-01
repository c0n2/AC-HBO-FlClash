// Apple JavaScriptCore command-line replay. Purely synthetic, no networking.
(function(){
 const code=read('AC-NF-iOS-R4.js');
 function check(test,label){if(!test)throw Error(label)}
 const format=(ch,vtt,short=false)=>{
  let out=vtt?'WEBVTT\nLanguage: '+(ch?'zh':'en')+'\n\n':'<tt xml:lang="'+(ch?'zh':'en')+'"><body><div>';
  const stamp=x=>new Date(x).toISOString().slice(11,23);
  for(let i=0;i<(short?5:800);i++){
   const a=i*4000,b=a+2200,t=(ch?'这是一艘小船':'This is the blue boat')+i;
   out+=vtt?stamp(a)+' --> '+stamp(b)+'\n'+t+'\n\n':'<p begin="'+a+'ms" end="'+b+'ms">'+t+'</p>';
  }
  return out+(vtt?'':'</div></body></tt>');
 };
 for(const vtt of [false,true])for(const startCN of [false,true]){
  const db={},logs=[],n=[];
  const store={read:k=>db[k]??null,write:(v,k)=>(db[k]=v,true)};
  let now=500000;const fun=Function('Date','$request','$response','$persistentStore','console','$notification','$done',code);
  function run(body,status,headers){
   const out=[];
   fun({now:()=>now},{url:'https://demo.oca.nflxvideo.net/?o=8&v=2&e=9&t=TEST'}, {statusCode:status||200,body,headers},
    store,{log:v=>logs.push(v)},{post:(a,b,c)=>n.push([a,b,c])},o=>out.push(o.body));
   check(out.length===1,'callback');return out[0];
  }
  check(!run(format(startCN,vtt)),'first');
  check(!run(format(!startCN,vtt,true)),'short');
  check(!run('',206),'partial');
  for(let i=0;i<15;i++)check(!run('abcd',206,{'Content-Type':'video/mp4','Content-Range':'bytes 0-3/999'}),'media');
  const raw=format(!startCN,vtt);
  const bytes=encodeURIComponent(raw).replace(/%[A-F0-9]{2}/g,'x').length;
  const result=run(raw,206,{'Content-Range':'bytes 0-'+(bytes-1)+'/'+bytes});
  check(n.length===3,'bounded notifications');
  check(result&&(result.match(/小船/g)||[]).length===800&&result.indexOf('boat')<result.indexOf('小船'),'pair');
  now+=500;
  check(run(raw)===result&&logs.at(-1).includes('REPLAY'),'repeat');
  now+=14500;
  run('audio',206,{'Content-Type':'audio/mp4'});
  check(db['AC.NFiOS.D4.track']==='0','cleanup');
  check(!/小船|boat|nflxvideo|TEST/.test(JSON.stringify([n,logs,db])),'privacy');
  check(n[0][0].includes('WAIT')&&n.at(-1)[0].includes('OK'),'status');
  print('PASS '+(vtt?'VTT':'TTML')+' '+(startCN?'ZH-EN':'EN-ZH')+' 800');
 }
})();
(function(){
 const script=Function('$request','$response','$persistentStore','console','$notification','$done',read('AC-NF-iOS-R4.js'));
 const make=zh=>'edge\n\n'+Array.from({length:48},(_,i)=>{
  const stamp=s=>new Date(s).toISOString().slice(11,23);
  return stamp(3000*i)+' --> '+stamp(3000*i+2150)+' position:50.00%,middle align:middle size:80.00% line:84.67%\n'+
    (zh?'这就是我们的小船':'This is the boat we know')+'\n\n';
 }).join('')+'edge';
 const len=s=>encodeURIComponent(s).replace(/%[A-F0-9]{2}/g,'x').length;
 const db={},logs=[];
 function run(body){
  let result;
  script({url:'https://demo.oca.nflxvideo.net/?o=8&v=2&e=9&t=TEST'},{status:206,body,headers:{'Content-Range':'bytes 100-'+(99+len(body))+'/50000'}},
    {read:k=>db[k],write:(v,k)=>(db[k]=v,true)},{log:v=>logs.push(v)},{post:()=>{}},o=>result=o.body);
  return result;
 }
 const zh=make(true);
 run(make(false));const result=run(zh);
 if(!result||len(result)!==len(zh)||!result.includes('boat')||!result.includes('小船')||run(zh)!==result||!logs.at(-1).includes('REPLAY'))throw Error(logs.join(','));
 print('PASS VTT byte window and repeat');
})();
(function(){
 const script=Function('Date','$request','$response','$persistentStore','console','$notification','$done',read('AC-NF-iOS-R4.js'));
 const len=s=>encodeURIComponent(s).replace(/%[A-F0-9]{2}/g,'x').length;
 const stamp=t=>new Date(t).toISOString().slice(11,23);
 for(const lang of ['zh-Hans','zh-Hant']){
  let now=400000;const db={},logs=[];
  function run(zh,start,n,full=false){
   const text=zh?(lang==='zh-Hans'?'这是我们的小船':'這是我們的小船'):'Here is the boat';
   let body='WEBVTT\nLanguage: '+(zh?lang:'en')+'\n\n';
   for(let i=start;i<start+n;i++){
    const t=i*3000;
    body+=stamp(t)+' --> '+stamp(t+2400)+' position:50.00%,middle align:middle size:80.00% line:84.67%\n'+text+'\n\n';
   }
   const o=100+start*200,range='bytes '+o+'-'+(o+len(body)-1)+'/'+(zh?800000:850000);
   let out;
   script({now:()=>now},{url:'https://demo.oca.nflxvideo.net/?o=1&v=2&e=3&t=TEST'},{status:full?200:206,body,headers:full?{}:{'Content-Range':range}},
    {read:k=>db[k],write:(v,k)=>(db[k]=v,true)},{log:v=>logs.push(v)},{post:()=>{}},o=>out=o);
   if(out.body&&(len(out.body)!==len(body)||out.headers['Content-Range']!==range))throw Error('range');
   return out.body;
  }
  run(true,0,180);run(true,180,180);now+=2500;
  const cache=db['AC.NFiOS.D4.track'];
  if(run(true,0,600,true)||db['AC.NFiOS.D4.track']!==cache||!db.ac4.includes('KEEP 2 600'))throw Error('KEEP');
  print('PASS matching full WebVTT keeps two original windows '+lang);
  const both=run(false,90,180);
  if(!both||!logs.at(-1).includes('CROSS')||(both.match(/小船/g)||[]).length!==180)throw Error('CROSS');
  now+=14999;
  if(run(false,90,180)!==both||!logs.at(-1).includes('REPLAY'))throw Error('REPLAY');
  now+=1;if(run(false,90,180)||JSON.stringify(db).includes('小船'))throw Error('expiry');
  print('PASS two source segments, crossing, replay and expiry '+lang);
 }
})();
