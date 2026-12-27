'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const plugin=read('Install/AC-M1-Netflix.plugin');
assert.equal(plugin.replace('https://raw.githubusercontent.com/c0n2/AC-HBO-FlClash/24e7e671706d9227246a32941156ea9554ad8864/Local/AC-M1-Netflix.js','AC-M1-Netflix.js'),read('Local/AC-M1-Netflix.plugin'));
const rules=x=>x.split('\n').filter(l=>l.startsWith('http-'));
const hosts=x=>x.split('hostname = ')[1].trim().split(', ');
assert.equal(rules(plugin).length,1);
assert.deepEqual(hosts(plugin),['*.oca.nflxvideo.net']);
assert.equal(plugin.split('[Rule]')[1].split('[Script]')[0].trim(),'AND,((NETWORK,TCP),(DST-PORT,49172),(IP-CIDR,127.0.0.1/32,no-resolve)),DIRECT');
console.log('PASS: pinned M1, Netflix only, loopback TCP 49172');
if(process.argv[2]){
 const other=f=>fs.readFileSync(path.join(process.argv[2],'Install',f),'utf8');
 const pair=other('AC-HBO-Disney-Companion.plugin'),universal=other('AC-Universal-FlClash.plugin');
 assert.equal(rules(pair).length,7);
 assert.equal(hosts(pair).filter(v=>hosts(plugin).includes(v)).length,0);
 const stable=rules(universal).map(l=>l.split(' ')[1]),combined=rules(pair+'\n'+plugin).map(l=>l.split(' ')[1]);
 assert.deepEqual(combined,stable);
 const netflix='https://mock.a.oca.nflxvideo.net/?o=1&v=2&e=3&t=TEST';
 const hits=p=>rules(p).filter(l=>new RegExp(l.split(' ')[1]).test(netflix));
 assert.equal(hits(pair+'\n'+plugin).length,1);
 assert.equal(hits(universal+'\n'+plugin).length,2);
 console.log('PASS: companion + M1 covers all eight original patterns, only one Netflix handler');
}
