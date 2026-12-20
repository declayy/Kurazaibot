import os,sys,urllib.request,urllib.error,json
os.umask(0o077)
with open('.env') as f: vals=dict(x.strip().split('=',1) for x in f if '=' in x)
vals['DISCORD_TOKEN']=sys.stdin.readline().strip()
headers={'User-Agent':'DiscordBot (https://kurazai.duckdns.org, 1.0)','Authorization':'Bot '+vals['DISCORD_TOKEN']}
try:
    app=json.load(urllib.request.urlopen(urllib.request.Request('https://discord.com/api/v10/oauth2/applications/@me',headers=headers),timeout=10))
except urllib.error.HTTPError as e: sys.exit('Discord HTTP '+str(e.code))
if app['id']!=vals['CLIENT_ID']: sys.exit('Wrong app')
print(app['name'],'members intent:',bool(app.get('flags',0)&49152),'callback:',('https://kurazai.duckdns.org/callback' in app['redirect_uris']) if 'redirect_uris' in app else 'unknown')
with open('.env.init','w') as f:
    for k,v in vals.items(): f.write(k+'='+v+'\n')
os.replace('.env.init','.env')
