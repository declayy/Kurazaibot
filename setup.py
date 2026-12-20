import getpass,json,os,re,subprocess,sys,urllib.request,urllib.parse,urllib.error
os.chdir(os.path.dirname(os.path.abspath(__file__)))
os.umask(0o077)
if not sys.stdin.isatty(): sys.exit("Bitte mit ssh -t verbinden.")
values={}
if os.path.exists('.env'):
    with open('.env') as f: values=dict(x.strip().split('=',1) for x in f if '=' in x)
def ask(key,label,private=True):
    prompt=label+(' [Enter = behalten]' if key in values else '')+': '
    v=(getpass.getpass(prompt) if private else input(prompt)).strip() or values.get(key,'')
    if not re.fullmatch(r'[A-Za-z0-9._~-]+',v): sys.exit('Ungültige Eingabe. Erneut starten.')
    values[key]=v
def api(url,body=None,headers=None):
    data=urllib.parse.urlencode(body).encode() if body else None
    req=urllib.request.Request(url,data=data,headers=headers or {})
    try:
        with urllib.request.urlopen(req,timeout=12) as res: return json.load(res)
    except urllib.error.HTTPError as e: sys.exit('Zugang prüfen ('+req.host+', HTTP '+str(e.code)+'). Keine Änderung.')
    except OSError: sys.exit('Dienst nicht erreichbar. Erneut versuchen.')
print('Kurazai bot · Zugangsdaten bleiben auf diesem VPS')
twitch_only='--twitch' in sys.argv
if not twitch_only: ask('CLIENT_ID','Discord Client ID',False)
if not values['CLIENT_ID'].isdigit(): sys.exit('Client ID muss numerisch sein.')
if not twitch_only: ask('CLIENT_SECRET','Discord Client Secret')
if not twitch_only: ask('DISCORD_TOKEN','Discord Bot-Token')
app=api('https://discord.com/api/v10/oauth2/applications/@me',headers={'Authorization':'Bot '+values['DISCORD_TOKEN'],'User-Agent':'DiscordBot (https://kurazai.duckdns.org, 1.0)'})
if app['id']!=values['CLIENT_ID']: sys.exit('Token und Client ID passen nicht zusammen.')
if not app.get('flags',0)&(1<<14|1<<15): sys.exit('Bitte Server Members Intent unter Bot aktivieren.')
if 'redirect_uris' in app and 'https://kurazai.duckdns.org/callback' not in app['redirect_uris']: print('OAuth2 Redirect https://kurazai.duckdns.org/callback eintragen.')
if twitch_only or input('Twitch jetzt einrichten? [j/N] ').strip().lower() in ['j','ja','y']:
    ask('TWITCH_ID','Twitch Client ID',False)
    ask('TWITCH_SECRET','Twitch Client Secret')
    api('https://id.twitch.tv/oauth2/token',dict(client_id=values['TWITCH_ID'],client_secret=values['TWITCH_SECRET'],grant_type='client_credentials'))
with open('.env.new','w') as f:
    for k,v in values.items(): f.write(k+'='+v+'\n')
os.replace('.env.new','.env')
subprocess.run(['systemctl','--user','restart','kurazai-web','kurazai-bot'],check=True)
print('Dienste gestartet. Auf https://kurazai.duckdns.org den Bot einladen und als Admin anmelden.')

