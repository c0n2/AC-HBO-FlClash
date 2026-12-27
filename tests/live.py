import json,http.client,time,sys,re
def hit(method,path,payload=None,extra=None):
 c=http.client.HTTPConnection('127.0.0.1',49172,timeout=15)
 c.request(method,path,json.dumps(payload) if payload else None,{'Content-Type':'application/json','X-AC-Local':'m1',**(extra or {})})
 r=c.getresponse();data=r.read()
 c.close();return r.status,json.loads(data) if data else None
assert hit('GET','/ready')==(200,{'ac':'M1-local-en-zh'})
assert hit('GET','/ready',extra={'Origin':'https://example.invalid'})[0]==403
assert hit('POST','/translate',{'id':'test','lines':['x'*281]})[0]==422
sample=['The library closes at six tonight.','Is there any water in the bottle?','I will take the train tomorrow.','The cat is sleeping under the table.']
n=int(sys.argv[1]) if len(sys.argv)>1 else 4
req={'id':'test','lines':[sample[i%4]+' ('+str(i)+')' for i in range(n)]}
start=time.monotonic()
for i in range(70):
 status,output=hit('POST','/translate',req)
 print('status',status,round(time.monotonic()-start,2),flush=True)
 if status==200:break
 if status!=503:raise Exception(status)
 time.sleep(3)
assert output['id']=='test' and len(output['lines'])==n
print('Han',sum(bool(re.search('[一-鿿]',s)) for s in output['lines']),output['lines'][:4])
req['id']='second'
assert hit('POST','/translate',req)[1]=={'id':'second','lines':output['lines']}
