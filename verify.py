import json,urllib.request,urllib.error
with open('.env') as f: v=dict(x.strip().split('=',1) for x in f if '=' in x)
def api(path,payload=None):
    req=urllib.request.Request('https://discord.com/api/v10/'+path,headers={'User-Agent':'DiscordBot (https://kurazai.duckdns.org, 1.0)','Content-Type':'application/json','Authorization':'Bot '+v['DISCORD_TOKEN']},method='PATCH' if payload else 'GET',data=json.dumps(payload).encode() if payload else None)
    try: return json.load(urllib.request.urlopen(req,timeout=10))
    except urllib.error.HTTPError as e: raise SystemExit((e.code,json.load(e).get('message')))
a=api('applications/@me')
if not a['flags']&49152: a=api('applications/@me',{'flags':a['flags']|32768})
print('members',bool(a['flags']&49152),'callback','https://kurazai.duckdns.org/callback' in a.get('redirect_uris',[]))
print('commands',[c['name'] for c in api('applications/'+a['id']+'/commands')],'guilds',len(api('users/@me/guilds')))
