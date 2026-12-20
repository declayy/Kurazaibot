import json,urllib.request
url='http://127.0.0.1:2019/config/apps/http/servers/srv0/routes/'
host='kurazai.duckdns.org'
r=urllib.request.urlopen(url,timeout=6)
routes=json.load(r)
if any(host in m.get('host',[]) for route in routes for m in route.get('match',[])): quit()
if not any('webheaven.duckdns.org' in m.get('host',[]) for route in routes for m in route.get('match',[])): raise SystemExit(1)
route={'@id':'kurazai-site','match':[{'host':[host]}],'handle':[{'handler':'reverse_proxy','upstreams':[{'dial':'127.0.0.1:8786'}]}],'terminal':True}
headers={'Content-Type':'application/json'}
if r.headers.get('Etag'): headers['If-Match']=r.headers['Etag']
urllib.request.urlopen(urllib.request.Request(url,data=json.dumps(route).encode(),headers=headers),timeout=15).read()
