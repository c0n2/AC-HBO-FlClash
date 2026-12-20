'use strict';
// Rebuild from two frozen, independently verified FlClash configurations.
const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto'), assert=require('node:assert/strict');
const sources={
  'G3.plugin':['https://raw.githubusercontent.com/c0n2/Universal/4f80c8bc70580059021b42a72e2d29c4ecc514b5/ac/rc2-g3/AC-Universal-TV-RC2-Google-G3.plugin','abecea6091ad0058f645e504eadacadc0defe7e88cc23c6f5ce02cec09a5a87e'],
  'HBO.plugin':['https://raw.githubusercontent.com/c0n2/AC-HBO-FlClash/v1.0.0/releases/1.0.0/AC-HBO-FlClash.plugin','d841588e6c550061d7d759df4b1ab30638f883aea0dd64392a93c9d65e3d2b1d']
};
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
async function load(name,url,expected,dir){
  let data;
  if(dir) data=fs.readFileSync(path.join(dir,name));
  else {
    const res=await fetch(url,{signal:AbortSignal.timeout(30000)});
    if(!res.ok) throw Error(name+' '+res.status);
    data=Buffer.from(await res.arrayBuffer());
  }
  assert.equal(sha(data),expected,'unexpected bytes in '+name);
  return data.toString('utf8');
}
function build(g3,hbo){
  const args=g3.split('[Argument]\n')[1].split('\n[Rewrite]')[0].trim();
  const disney=g3.split('\n').filter(l=>/^http-/.test(l)&&l.includes('ps01\\/disney\\/'));
  const max=hbo.split('\n').filter(l=>l.startsWith('http-response '));
  assert.equal(disney.length,5); assert.equal(max.length,2);
  // Match the same three DNS suffixes as G3 MITM. Never match a URL in a query.
  const base=String.raw`^https?:\/\/[a-zA-Z0-9.-]+\.(?:media\.dssott|media\.starott|prod\.dssedge)\.com(?::443)?\/(?:[^?#]*\/)?ps01\/disney\/[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}\/`;
  const master=String.raw`(?:cbcs|ctr|unenc|una-cbcs|una-ctr)-all-[^?#]+\.m3u8(?:\?|$)`;
  const list=String.raw`r\/[^?#]*(?:(?:composite|subtitles)_[^?#]+|subtitles)\.m3u8\?(?:[^#]*&)?subtype=`;
  const cue=String.raw`r\/[^?#]+\.vtt\?(?:[^#]*&)?subtype=`;
  const tails=[master,master,list,cue+'(?:Official|External)(?:&|$)',cue+'Translate(?:&|$)'];
  const rules=disney.map((line,i)=>{
    const [kind,,...options]=line.split(' ');
    assert.equal(kind,i===0?'http-request':'http-response');
    // v1.7.5 calls an undefined log() for a single subtitle segment.
    const opts=options.join(' ')
      .replace('/v1.7.5/Composite.Subtitles.', '/v1.7.6/Composite.Subtitles.')
      .replace('/Universal/v1.7.5-ac.5/','/Universal/e713d016eec726ddf1c1e981fba859a5ce974244/');
    return [kind,base+tails[i],opts].join(' ');
  });
  return [
    '#!name=AC Universal · FlClash 2.0.0-rc.1',
    '#!desc=HBO Max DASH + Disney+ HLS · 英上中下 · 请停用 G3 与 HBO 独立版。Disney+ 翻译选项会向翻译服务发送字幕。',
    '', '[Argument]',args,'','[Script]',...max,'',...rules,'','[MITM]',
    'hostname = *.e.hbo, *.media.dssott.com, *.media.starott.com, *.prod.dssedge.com',''
  ].join('\n');
}
async function main(){
  const dir=process.argv.slice(2).find(arg=>arg!=='--check');
  const inputs=await Promise.all(Object.entries(sources).map(([name,[url,digest]])=>load(name,url,digest,dir)));
  const out=build(...inputs), file=path.join(__dirname,'AC-Universal-FlClash.plugin');
  if(process.argv.includes('--check'))assert.equal(fs.readFileSync(file,'utf8'),out);
  else fs.writeFileSync(file,out);
  console.log(sha(out),path.basename(file));
}
module.exports={load,sha};
if(require.main===module) main().catch(e=>{console.error(e.message);process.exitCode=1});
