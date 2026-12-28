"""Generate three iOS formats. No network access. The Loon adapter is pinned to an immutable revision."""
import json
from pathlib import Path
root=Path(__file__).resolve().parent
spec=json.loads((root/'tests/targets.json').read_text())
pin='71e11936a4e083e4b27a9b0c07c927816aa050be'
def resolve(rule,client,mode):
 r=rule.copy()
 loon=client=='Loon'
 if r['url']=='HBO':
  r['url']=spec['HBO']+('loon' if loon else 'compat')+'.js'
 if r['url']=='Netflix':
  r['url']=spec['Netflix']+'AC-Manual-'+mode+'.js'
  if mode=='Google' and loon:
   r['url']='https://raw.githubusercontent.com/c0n2/AC-HBO-FlClash/'+pin+'/Loon/AC-Netflix-Google-Loon.js'
  if mode=='Official':r['timeout']=12
 r['name']='ACiOS-'+mode+'-'+r['name']
 return r
def quote(s):return "'"+s.replace("'","''")+"'"
def stash(name,desc,rules):
 lines=['name: '+quote(name),'desc: '+quote(desc),'category: AC Universal',"version: '2.3.0-rc.1'",'http:','  mitm:']
 lines+=['    - '+quote(h) for h in spec['hosts']]
 lines+=['  script:']
 for r in rules:
  lines+=['    - match: '+quote(r['match']),'      name: '+r['name'],'      type: '+r['kind'],'      require-body: '+('true' if r['kind']=='response' else 'false'),'      timeout: '+str(r['timeout'])]
  if r['limit']:lines+=['      max-size: '+str(r['limit'])]
 lines+=['script-providers:']
 for r in rules:
  lines+=['  '+r['name']+':','    url: '+quote(r['url']),'    interval: 86400']
 return lines
def module(name,desc,rules,loon):
 lines=['#!name = '+name,'#!desc = '+desc,'#!author = AC Universal','#!version = 2.3.0-rc.1','','[Script]']
 for r in rules:
  typ='http-'+r['kind']
  rex=r['match']
  if loon:
   head=typ+' '+rex+' '
  else:
   head=r['name']+' = type='+typ+', pattern='+rex+', '
  args=[]
  if r['kind']=='response':args.append('requires-body=1')
  if not loon and r['limit']:args.append('max-size='+str(r['limit']))
  args+=['script-path='+r['url'],'timeout='+str(r['timeout'])]
  if loon:args.append('tag='+r['name'])
  lines.append(head+', '.join(args))
 lines+=['','[MITM]','hostname = '+('' if loon else '%APPEND% ')+', '.join(spec['hosts'])]
 return lines
for client,ext in [('Stash','stoverride'),('Loon','plugin'),('Shadowrocket','srmodule')]:
 (root/client).mkdir(exist_ok=True)
 for mode in ['Official','Google']:
  name='AC Universal iOS 2.3.0 Manual RC1 · Netflix '+mode
  desc=('Netflix 官方英中配对，首轨暂存本机。' if mode=='Official' else 'Netflix 英文字幕将送往 Google，译文暂存本机。')+'HBO 和 Disney+ 可在线翻译。勿与另一版、G3 或 DualSubs 同开。'
  rules=[resolve(r,client,mode) for r in spec['rules']]
  lines=stash(name,desc,rules) if client=='Stash' else module(name,desc,rules,client=='Loon')
  path=root/client/('AC-iOS-'+mode+'.'+ext)
  path.write_text('\n'.join(lines)+'\n',encoding='utf8')
