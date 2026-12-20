// Generate an immutable remote module from a previously committed local script.
'use strict';
const {createHash}=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const root=path.join(__dirname,'..');
const {version}=require('../package.json');
const scriptCommit=process.argv[2];
if (!/^[0-9a-f]{40}$/.test(scriptCommit||'')) throw Error('Provide the full script commit SHA.');
execFileSync(process.execPath,[path.join(__dirname,'check.cjs')],{stdio:'inherit'});
const sha=data=>createHash('sha256').update(data).digest('hex');
const file='AC-HBO-FlClash.plugin', script='AC-HBO-FlClash.js';
const dir=path.join(root,'releases',version);
const raw='https://raw.githubusercontent.com/c0n2/AC-HBO-FlClash/'+scriptCommit+'/'+script;
const local=fs.readFileSync(path.join(root,file),'utf8');
const remote=local.replace(' '+version+'\n',' '+version+' (Remote)\n')
  .replaceAll('script-path='+script+',','script-path='+raw+',');
const meta={version,scriptCommit,scriptSha256:sha(fs.readFileSync(path.join(root,script))),pluginSha256:sha(remote)};
fs.mkdirSync(path.dirname(dir),{recursive:true});
fs.mkdirSync(dir); // Existing release directories are never overwritten.
fs.writeFileSync(path.join(dir,file),remote,{flag:'wx'});
fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify(meta,null,2)+'\n',{flag:'wx'});
execFileSync(process.execPath,[path.join(__dirname,'check.cjs'),'--release'],{stdio:'inherit'});
