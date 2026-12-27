"""Mac only. Test M1's route using a fixed fictional sentence, never episode data."""
import http.client
import json
import pathlib
import re

HOST = '127.0.0.1'
TARGET = 'http://127.0.0.1:49172'
def check(port, method, path, payload=None):
    conn = http.client.HTTPConnection(HOST, port, timeout=8)
    headers = {'Host': '127.0.0.1:49172', 'X-AC-Local': 'm1', 'Cache-Control': 'no-store'}
    if payload:
        headers['Content-Type'] = 'application/json'
    try:
        conn.request(method, TARGET + path, json.dumps(payload) if payload else None, headers)
        response = conn.getresponse()
        if response.status != 200:
            raise RuntimeError('HTTP status %d' % response.status)
        return json.loads(response.read(4096))
    finally:
        conn.close()

def main():
    config = pathlib.Path.home() / 'Library/Application Support/com.follow.clash/config.yaml'
    ports = [int(p) for p in re.findall(r'^(?:mixed-port|port): *(\d+)',config.read_text(),re.M) if 0 < int(p) < 65536]
    if not ports:
        raise RuntimeError('No active local proxy port found')
    if check(ports[0],'GET','/ready') != {'ac':'M1-local-en-zh'}:
        raise RuntimeError('Not the M1 translation assistant')
    print('Proxy to local readiness PASS')
    job = {'id':'route-sample','lines':['The white boat arrived on Tuesday.']}
    output = check(ports[0],'POST','/translate',job)
    if output.get('id') != job['id'] or len(output.get('lines',[]))!=1 or not re.search('[一-鿿]',output['lines'][0]):
        raise RuntimeError('No Chinese in expected result')
    print('Synthetic proxy roundtrip PASS')

if __name__ == '__main__':
    main()
