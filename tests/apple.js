// Apple JavaScriptCore command-line replay. Purely synthetic, no networking.
(function(){
 const code=read('AC-NF-iOS-R1.js');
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
  const fun=Function('$request','$response','$persistentStore','console','$notification','$done',code);
  function run(body,status){
   const out=[];
   fun({url:'https://demo.oca.nflxvideo.net/?o=8&v=2&e=9&t=TEST'}, {statusCode:status||200,body},
    store,{log:v=>logs.push(v)},{post:(a,b,c)=>n.push([a,b,c])},o=>out.push(o.body));
   check(out.length===1,'callback');return out[0];
  }
  check(!run(format(startCN,vtt)),'first');
  check(!run(format(!startCN,vtt,true)),'short');
  check(!run('',206),'partial');
  const result=run(format(!startCN,vtt));
  check(result&&(result.match(/小船/g)||[]).length===800&&result.indexOf('boat')<result.indexOf('小船'),'pair');
  check(!/小船|boat|nflxvideo|TEST/.test(JSON.stringify([n,logs,db])),'privacy');
  check(n[0][0].includes('WAIT')&&n.at(-1)[0].includes('OK'),'status');
  print('PASS '+(vtt?'VTT':'TTML')+' '+(startCN?'ZH-EN':'EN-ZH')+' 800');
 }
})();
