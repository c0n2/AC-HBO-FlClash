'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const parse=f=>fs.readFileSync(__dirname+'/../'+f,'utf8');
const source='https://raw.githubusercontent.com/c0n2/AC-HBO-FlClash/7c9ec4f5f87cd8c278437b060cddf58e82db881c/AC-NF-iOS-R4.js';
const code=parse('AC-NF-iOS-R4.js');
assert.doesNotMatch(code,/\$httpClient|\$task|\$request\.headers|\bfetch\s*\(|XMLHttpRequest|translate\.google/);
const rules=[];
for(const [name,loon] of [['Loon/AC-NF-Diagnostic-R4.plugin',true],['Shadowrocket/AC-NF-Diagnostic-R4.srmodule',false]]){
 const s=parse(name);
 assert.equal(s.split('[MITM]')[1].trim(),'hostname = '+(loon?'':'%APPEND% ')+'*.oca.nflxvideo.net');
 const body=s.split('[Script]')[1].split('[MITM]')[0].trim();
 assert(!body.includes('\n'));
 const match=loon?body.match(/^http-response (\S+) requires-body=1,/):body.match(/^AC-N4c-Netflix-Official = type=http-response, pattern=(\S+), requires-body=1, max-size=1572864,/);
 assert(match);rules.push(match[1]);const pattern=new RegExp(match[1]);
 assert.equal(body.match(/script-path=([^, ]+)/)[1],source);
 assert(body.includes('timeout=15'));
 for(const prefix of ['https://mock','http://mock','https://mock.demo','https://a.b.c']){
  const url=prefix+'.oca.nflxvideo.net/?o=1&v=2&e=3&t=DEMO';
  assert(pattern.test(url));
  for(const bad of [url.replace('oca.','cdn.'),url.replace('?o=','?p='),url.replace('.net/','.net.bad/'),url.replace('/?','/sample.mp4?'),url.replace('/?','/license?'),url.replace('t=DEMO','t=')])assert(!pattern.test(bad));
 }
 console.log('PASS',name);
}

assert.equal(rules[0],rules[1]);
const stash=parse('Stash/AC-NF-Diagnostic-R4.stoverride');
assert.equal(stash.split('    - match: ').length,2);
assert.equal(stash.split('    url: ').length,2);
assert(stash.includes("    - match: '"+rules[0]+"'"));
assert(stash.includes("    url: '"+source+"'"));
console.log('PASS Stash configuration parity');
