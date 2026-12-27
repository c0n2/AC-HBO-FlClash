'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const read=p=>fs.readFileSync(path.join(__dirname,p),'utf8');
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const base='6d2a9ae90b5c83d0f50e646d9cae6de1bc3aace22ed7d0e148dafd297799bd1f';
const file='AC-Universal-FlClash.plugin';
const header='#!name=AC Universal · FlClash 2.1.0\n#!desc=HBO Max + Disney+ + Netflix TTML。Netflix 需切换英中官方字幕，第一轨暂存本机。Disney+ 翻译可外发字幕。';
function verify(text){
 const lines=text.split('\n'),nf=lines.filter(l=>l.startsWith('http-')&&l.includes('script-path=AC-Netflix-TTML.js,'));
 assert.equal(nf.length,1);
 assert.equal(nf[0].split(' ')[1],read('AC-Netflix-TTML.js').match(/const route=\/(.*)\/;/)[1]);
 assert.equal(lines.filter(l=>l.startsWith('http-')).length,8);
 const original=text.replace(nf[0]+'\n\n','').replace(', *.oca.nflxvideo.net\n','\n').replace(header,'#!name=AC Universal · FlClash 2.0.0-rc.1\n#!desc=HBO Max DASH + Disney+ HLS · 英上中下 · 请停用 G3 与 HBO 独立版。Disney+ 翻译选项会向翻译服务发送字幕。');
 assert.equal(sha(original),base);
 console.log('7 original rules + 1 Netflix rule, host scope and base digest PASS');
}

verify(read(file));
const local=read(file).replace(/script-path=https:\/\/[^,\s]+\//g,'script-path=').replace('2.1.0\n','2.1.0 Local\n');
if(process.argv.includes('--local')){
 fs.writeFileSync(path.join(__dirname,'Local',file),local);
 fs.copyFileSync(path.join(__dirname,'AC-Netflix-TTML.js'),path.join(__dirname,'Local','AC-Netflix-TTML.js'));
}
assert.equal(read('Local/'+file),local);
assert.equal(read('Local/AC-Netflix-TTML.js'),read('AC-Netflix-TTML.js'));
console.log('Local version mirrors all 8 rules, including Netflix script PASS');
