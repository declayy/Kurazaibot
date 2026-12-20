import os,sys,urllib.request,urllib.parse,urllib.error,json
os.umask(0o077)
vals={}
if os.path.exists('.env'):
    with open('.env') as f: vals=dict(x.strip().split('=',1) for x in f if '=' in x)
vals['CLIENT_ID']='1583651376435822715'
vals['CLIENT_SECRET']=sys.stdin.readline().strip()
data=urllib.parse.urlencode(dict(client_id=vals['CLIENT_ID'],client_secret=vals['CLIENT_SECRET'],grant_type='client_credentials',scope='identify')).encode()
headers={'User-Agent':'DiscordBot (https://kurazai.duckdns.org, 1.0)'}
try:
    result=json.load(urllib.request.urlopen(urllib.request.Request('https://discord.com/api/v10/oauth2/token',data=data,headers=headers),timeout=10))
    print('OAuth credentials valid:',bool(result.get('access_token')))
except urllib.error.HTTPError as e:
    print('Discord HTTP',e.code,json.load(e).get('error'))
with open('.env.init','w') as f:
    for k,v in vals.items(): f.write(k+'='+v+'\n')
os.replace('.env.init','.env')
