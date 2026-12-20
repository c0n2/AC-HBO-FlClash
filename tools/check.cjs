// Run directly with Node. No dependencies, network, or access to FlClash storage.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const {version} = JSON.parse(read('package.json'));
const hash = file => crypto.createHash('sha256').update(read(file)).digest('hex');
const local = read('AC-HBO-FlClash.plugin');
const script = 'AC-HBO-FlClash.js';
assert.match(version, /^\d+\.\d+\.\d+(?:-rc\.\d+)?$/);
assert(local.split('\n')[0].endsWith(' '+version));
assert(read(script).split('\n')[0].includes(' '+version+' '));
assert.equal(local.split('\n').filter(x=>x.includes('script-path='+script+',')).length,2);
assert.equal(local.trim().split('[MITM]')[1].trim(), 'hostname = *.e.hbo');
const lock = 'releases/'+version+'/manifest.json';
if (fs.existsSync(path.join(root,lock))) {
  const meta = JSON.parse(read(lock));
  assert.equal(meta.version,version);
  assert.match(meta.scriptCommit,/^[a-f0-9]{40}$/);
  assert.equal(meta.scriptSha256,hash(script));
  const raw = 'https://raw.githubusercontent.com/c0n2/AC-HBO-FlClash/'+meta.scriptCommit+'/'+script;
  const remote = 'releases/'+version+'/AC-HBO-FlClash.plugin';
  assert.equal(hash(remote),meta.pluginSha256);
  const expected = local.replace(' '+version+'\n',' '+version+' (Remote)\n')
    .replaceAll('script-path='+script+',','script-path='+raw+',');
  assert.equal(read(remote),expected);
  console.log('Pinned script and remote rules PASS');
} else if (process.argv.includes('--release')) {
  throw Error('Missing release manifest for '+version);
}
for (const name of ['test','long-test','timing-test']) {
  execFileSync(process.execPath,[path.join(root,'tests',name+'.cjs')],{stdio:'inherit'});
}
console.log(version, hash(script));
