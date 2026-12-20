import { serverPicker } from "./servers.js";
import { studio, rolesEditor, asset, enqueue } from "./studio.js";
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { db, admins, audit, config } from "./core.js";
import { render, apply } from "./panel.js";
import { groups, normalizeDashboardSection } from "./options.js";
import { page, logo, serverDashboardPage } from "./layout.js";
import { validFormPost, readFormPost } from "./security.js";
import { resolve, extname } from "node:path";
import { collection as cardCollection, cardStats, cards as cardCatalog, embeddedArt, claim as claimCards, dropWindowKey, nextDropAt } from "./cards.js";
import { applyDailyPowerup, claimDailyPowerup, createChallenge, acceptChallenge, declineChallenge, lockDeck, playAttack, gameStats } from "./card-game.js";
import { createOffer, createProposal, acceptProposal, finish } from "./market.js";
const origin = "https://kurazai.duckdns.org",
  callback = origin + "/callback";
const { CLIENT_ID: id, CLIENT_SECRET: secret } = process.env;
const css = readFileSync("site.css");
const joinSettingsJs = readFileSync("join-settings.js");
const dashboardUiJs = readFileSync("dashboard-ui.js");
const rankingBanner = readFileSync("ranking-banner.png");
const rnd = () => randomBytes(32).toString("hex");
const sessions = new Map();
const activitySessions=new Map();
setInterval(() => {
  for (const [k, s] of sessions) if (s.until < Date.now()) sessions.delete(k);
  for (const [k, s] of activitySessions) if (s.until < Date.now()) activitySessions.delete(k);
}, 60000);
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const home = () =>
  page(`<section class="hero"><div><small>DISCORD COMMUNITY BOT</small><h1>Dein Server.<br><em>Dein Level.</em></h1><p>Sammle XP im Chat und im Talk. Eröffne deinen eigenen Sprachraum und sieh sofort, wer auf Twitch live geht.</p><div class="buttons"><a class="btn" href="/login">Mit Discord anmelden ↗</a>${id ? `<a class="btn alt" href="https://discord.com/oauth2/authorize?client_id=${id}&amp;scope=bot%20applications.commands&amp;permissions=286379088">Bot einladen +</a>` : ""}</div></div><div class="art"><img src="/mark.svg" alt="Kurazai, eine violette Katzenmaske"></div></section>
<section class="spot"><div><small>NEU · KURAZAI STUDIO</small><h2>Dein Discord im neuen Look</h2><p>Vier Designs, zwölf Varianten und eine Vorschau mit Rollen, Kanälen und Embeds.</p><a href="/studio" class="btn">Designs ausprobieren ↗</a></div><img class="wide" src="/art.png?t=1" alt="Sakura"></section>
 <section class="spot"><div><small>DAILY DROPS</small><h2>140 Karten. Vier Welten.</h2><p>Ziehe täglich ein Pack und vervollständige deine Sammlung.</p><a class="btn alt" href="/studio?tab=cards">Zum Kartenkatalog ↗</a></div><div class="fan">${[413, 435, 449].map((x) => '<img alt="" src="/art.png?edition=7&amp;card=' + x + '">').join("")}</div></section>
 <section class="grid">${[
   [
     "01",
     "Level & Rangliste",
     "Sammle XP im Chat und in Sprachkanälen. Mit /level und /top siehst du deinen Fortschritt.",
   ],
   [
     "02",
     "Eigene Talks",
     "Betritt den Startkanal und erhalte deinen eigenen Raum. Sobald alle gehen, wird er aufgeräumt.",
   ],
   [
     "03",
     "Twitch live",
     "Wähle deine Streamer. Kurazai meldet neue Streams direkt im Discord-Kanal deiner Wahl.",
   ],
   [
     "04",
     "Serververwaltung",
     "Mitgliederzahl, Ereignisprotokoll und Kanäle verwaltest du als Server-Admin im Dashboard.",
   ],
 ]
   .map(
     ([n, t, d]) =>
       `<article><small>/ ${n}</small><h2>${t}</h2><p>${d}</p></article>`,
   )
   .join("")}</section>`);
const api = "https://discord.com/api/v10";
async function discord(path, opts) {
  const r = await fetch(api + path, {
    ...opts,
    signal: AbortSignal.timeout(9000),
  });
  if (!r.ok)
    throw Object.assign(Error("Discord " + r.status), { status: r.status });
  return r.json();
}
async function jsonBody(req){let raw="";for await(const chunk of req){raw+=chunk;if(raw.length>24_000)throw Object.assign(Error("Request too large"),{status:413});}try{return JSON.parse(raw||"{}");}catch{throw Object.assign(Error("Invalid JSON"),{status:400});}}
const activitySessionFor=(req)=>{const key=(req.headers.authorization||"").replace(/^Bearer\s+/i,""),session=activitySessions.get(key);if(!session||session.until<Date.now()){if(key)activitySessions.delete(key);return null;}return session;};
createServer(async (req, res) => {
  const isActivityRequest=/^\/activity(?:\/|$)/.test(req.url||"");
  if(isActivityRequest)res.setHeader("Access-Control-Allow-Origin","*");
  res.setHeader(
    "Content-Security-Policy",
    isActivityRequest
      ? "default-src 'self'; script-src 'self' https://kurazai.duckdns.org; style-src 'self' https://kurazai.duckdns.org; img-src 'self' data: https://cdn.discordapp.com https://kurazai.duckdns.org; connect-src 'self' https://discord.com https://kurazai.duckdns.org; frame-ancestors https://discord.com https://*.discord.com https://*.discordsays.com; base-uri 'self'; form-action 'self'"
      : "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' https://cdn.discordapp.com; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  );
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
  const send = (b, status = 200, type = "text/html; charset=utf-8") => {
    res.writeHead(status, { "Content-Type": type });
    res.end(b);
  };
  const sendJson=(value,status=200)=>send(JSON.stringify(value),status,"application/json; charset=utf-8");
  const fail = (msg, status = 403) =>
    send(
      page("<h2>" + esc(msg) + '</h2><a href="/">Zur Startseite</a>'),
      status,
    );
  const go = (to) => {
    res.writeHead(303, { Location: to });
    res.end();
  };
  const cookie = (key, age) =>
    res.setHeader(
      "Set-Cookie",
      "__Host-kz=" +
        key +
        "; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=" +
        age,
    );
  try {
    const { pathname: p, searchParams: q } = new URL(req.url, origin);
    if (
      req.method !== "GET" &&
      !(req.method === "POST" && ["/server", "/logout", "/api/activity/token", "/api/activity/session", "/api/activity/drop", "/api/activity/powerup", "/api/activity/trading/list", "/api/activity/trading/propose", "/api/activity/trading/accept", "/api/activity/trading/cancel", "/api/activity/battles/challenge"].includes(p)) &&
      !(req.method === "POST" && /^\/api\/activity\/battles\/[a-f0-9-]+\/(accept|decline|deck|attack)$/i.test(p))
    )
      return fail("Methode nicht erlaubt", 405);
    if(p==="/api/activity/config"&&req.method==="GET")return sendJson(id?{clientId:id}:{error:"Discord-Anwendung nicht konfiguriert"},id?200:503);
    if(p==="/api/activity/token"&&req.method==="POST"){
      if(!id||!secret)return sendJson({error:"Discord OAuth ist auf dem Webserver nicht konfiguriert."},503);
      const {code}=await jsonBody(req);if(typeof code!=="string"||code.length<8||code.length>500)return sendJson({error:"Ungültiger Discord-Autorisierungscode."},400);
      const tokenResponse=await fetch(api+"/oauth2/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:id,client_secret:secret,grant_type:"authorization_code",code}),signal:AbortSignal.timeout(9000)});
      const token=await tokenResponse.json().catch(()=>({}));if(!tokenResponse.ok||!token.access_token)return sendJson({error:"Discord-Autorisierung konnte nicht abgeschlossen werden."},401);
      return sendJson({access_token:token.access_token});
    }
    if(p==="/api/activity/session"&&req.method==="POST"){
      const {accessToken,guildId}=await jsonBody(req);if(typeof accessToken!=="string"||typeof guildId!=="string"||!/^\d{15,22}$/.test(guildId))return sendJson({error:"Ungültige Activity-Sitzung."},400);
      const headers={Authorization:`Bearer ${accessToken}`},[user,guilds]=await Promise.all([discord("/users/@me",{headers}),discord("/users/@me/guilds",{headers})]);
      if(!Array.isArray(guilds)||!guilds.some(x=>x.id===guildId))return sendJson({error:"Du bist kein Mitglied dieses Servers."},403);
      const server=db.prepare("SELECT name FROM servers WHERE g=?").get(guildId),cfg=config(guildId);if(!server||!cfg.botEnabled)return sendJson({error:"Kurazai ist auf diesem Server nicht aktiv."},403);
      const token=rnd();activitySessions.set(token,{g:guildId,u:user.id,username:user.global_name||user.username,avatar:user.avatar,until:Date.now()+30*60_000});
      return sendJson({session:token,user:{id:user.id,name:user.global_name||user.username,avatar:user.avatar},guild:{id:guildId,name:server.name}});
    }
    if(p==="/api/activity/art"&&req.method==="GET"){let buf,mime="image/png";if(q.has("portrait")){const id=Number(q.get("card"));if(!cardCatalog.some(x=>x.id===id))return fail("Ungültiges Motiv",404);const data=embeddedArt(id),match=/^data:([^;,]+)(;base64)?,([\s\S]*)$/.exec(data);if(!match)return fail("Ungültiges Motiv",404);mime=match[1];buf=match[2]?Buffer.from(match[3],"base64"):Buffer.from(decodeURIComponent(match[3]));}else buf=asset(q);if(!buf)return fail("Ungültiges Motiv",404);res.setHeader("Cache-Control","public,max-age=3600");return send(buf,200,mime);}
    if(p.startsWith("/api/activity/")&&!['/api/activity/config','/api/activity/token','/api/activity/session'].includes(p)){
      const auth=activitySessionFor(req);if(!auth)return sendJson({error:"Activity-Sitzung abgelaufen. Bitte starte das Spiel erneut."},401);
      const g=auth.g,u=auth.u,cfg=config(g);
      const cardView=(row)=>{const base=cardCatalog.find(x=>x.id===row.id),stats=cardStats(g,u,row.id);return base?{id:base.id,name:base.name,info:base.info,theme:base.t,rarity:base.rarity,count:row.n,points:row.pts,attack:stats.attack,health:stats.health,defense:stats.defense,image:`https://kurazai.duckdns.org/art.png?card=${base.id}`} : null;};
      if(p==="/api/activity/state"&&req.method==="GET"){
        const now=Date.now(),window=dropWindowKey(cfg,now),last=db.prepare("SELECT day FROM drops WHERE g=? AND u=?").get(g,u),powerups=db.prepare("SELECT id,expires FROM powerup_inventory WHERE g=? AND u=? AND used=0 AND (expires=0 OR expires>?) ORDER BY expires,id").all(g,u,now);
        return sendJson({user:{id:u,name:auth.username,avatar:auth.avatar},guild:{id:g,name:db.prepare("SELECT name FROM servers WHERE g=?").get(g)?.name},collection:cardCollection(g,u).map(cardView).filter(Boolean),drop:{available:last?.day!==window,nextAt:nextDropAt(cfg,now),timezone:cfg.dropTimezone},powerups:powerups.map(x=>({id:x.id,expires:x.expires})),cards:cardCatalog.map(x=>({id:x.id,name:x.name,info:x.info,theme:x.t,rarity:x.rarity,image:`https://kurazai.duckdns.org/art.png?card=${x.id}`}))});
      }
      if(p==="/api/activity/drop"&&req.method==="POST"){
        const claimed=claimCards(g,u,cfg,new Date()),reward=claimed.repeat?{granted:false,available:db.prepare("SELECT COUNT(*) AS n FROM powerup_inventory WHERE g=? AND u=? AND used=0 AND (expires=0 OR expires>?)").get(g,u,Date.now()).n}:claimDailyPowerup(g,u,Date.now(),cfg);
        return sendJson({repeat:claimed.repeat,granted:reward.granted,cards:claimed.list.map(x=>cardView({id:x.id,n:1,pts:cfg["points"+x.rarity]})),nextAt:nextDropAt(cfg,Date.now())});
      }
      if(p==="/api/activity/powerup"&&req.method==="POST"){
        const {id:powerupId,cardId,attack,health,defense}=await jsonBody(req),result=applyDailyPowerup(powerupId,g,u,Number(cardId),{attack,health,defense});return sendJson({card:result.card,available:result.available});
      }
      if(p==="/api/activity/trading"&&req.method==="GET"){
        const now=Date.now(),offers=db.prepare("SELECT * FROM offers WHERE g=? AND want=0 AND state='open' AND ends>? ORDER BY ends").all(g,now).map(x=>({id:x.id,seller:x.seller,give:cardCatalog.find(c=>c.id===x.give),ends:x.ends,mine:x.seller===u,proposals:x.seller===u?db.prepare("SELECT id,proposer,give,created FROM trade_proposals WHERE g=? AND listing=? AND state='open' ORDER BY created").all(g,x.id).map(y=>({...y,card:cardCatalog.find(c=>c.id===y.give)})):[]}));return sendJson({offers});
      }
      if(p==="/api/activity/trading/list"&&req.method==="POST"){
        const {cardId}=await jsonBody(req);if(!cfg.gameChannel)return sendJson({error:"Im Dashboard muss zuerst der Sammelspiel-Channel ausgewählt werden."},400);const x=createOffer(g,cfg.gameChannel,u,Number(cardId),0);return sendJson({id:x.id});
      }
      if(p==="/api/activity/trading/propose"&&req.method==="POST"){
        const {listingId,cardId}=await jsonBody(req),x=createProposal(g,listingId,u,Number(cardId));return sendJson({id:x.id});
      }
      if(p==="/api/activity/trading/accept"&&req.method==="POST"){
        const {proposalId}=await jsonBody(req);acceptProposal(g,proposalId,u);return sendJson({ok:true});
      }
      if(p==="/api/activity/trading/cancel"&&req.method==="POST"){
        const {listingId}=await jsonBody(req);finish(g,listingId,u,true);return sendJson({ok:true});
      }
      if(p==="/api/activity/battles/players"&&req.method==="GET"){
        const rows=db.prepare("SELECT u,id FROM album WHERE g=? AND u<>? AND n>0").all(g,u),counts=new Map();
        for(const row of rows){const user=counts.get(row.u)||{total:0,themes:new Map()};user.total++;const base=cardCatalog.find(x=>x.id===row.id);if(base)user.themes.set(base.t,(user.themes.get(base.t)||0)+1);counts.set(row.u,user);}
        const members=process.env.DISCORD_TOKEN?await discord(`/guilds/${g}/members?limit=1000`,{headers:{Authorization:`Bot ${process.env.DISCORD_TOKEN}`}}).catch(()=>[]):[];
        return sendJson({players:[...counts].filter(([,x])=>x.total>=5).map(([id,x])=>{const member=members.find(y=>y.user.id===id);return member?{id,name:member.nick||member.user.global_name||member.user.username,count:x.total,themes:[...Array(4).keys()].filter(t=>(x.themes.get(t)||0)>=5).concat(x.total>=5?[-1]:[])}:null;}).filter(Boolean)});
      }
      if(p==="/api/activity/battles/challenge"&&req.method==="POST"){
        const {opponent,theme}=await jsonBody(req);if(!cfg.gameChannel)return sendJson({error:"Im Dashboard muss zuerst der Sammelspiel-Channel ausgewählt werden."},400);const b=createChallenge(g,cfg.gameChannel,u,String(opponent),Number(theme));return sendJson({id:b.id});
      }
      const battleAction=p.match(/^\/api\/activity\/battles\/([a-f0-9-]+)\/(accept|decline|deck|attack)$/i);
      if(req.method==="POST"&&battleAction){const [,battleId,action]=battleAction,battle=db.prepare("SELECT * FROM card_battles WHERE g=? AND id=?").get(g,battleId);if(!battle)return sendJson({error:"Partie nicht gefunden."},404);const body=await jsonBody(req);if(action==="accept")acceptChallenge(battleId,u);else if(action==="decline")declineChallenge(battleId,u);else if(action==="deck")lockDeck(battleId,u,body.cards);else playAttack(battleId,u,Number(body.attacker),Number(body.target));return sendJson({ok:true});}
      if(p==="/api/activity/battles"&&req.method==="GET"){
        const battles=db.prepare("SELECT * FROM card_battles WHERE g=? AND (challenger=? OR opponent=?) AND state IN ('challenge','selecting','active','finished','declined','expired') ORDER BY CASE state WHEN 'active' THEN 0 WHEN 'challenge' THEN 1 WHEN 'selecting' THEN 2 ELSE 3 END,deadline DESC LIMIT 20").all(g,u,u).map(b=>({...b,units:b.state==='active'?gameStats(b.id):[],decks:b.state==='selecting'?db.prepare("SELECT u,COUNT(*) AS n FROM battle_decks WHERE b=? GROUP BY u").all(b.id):[],lastMove:["active","finished"].includes(b.state)?db.prepare("SELECT round,u,attacker,target,damage,hp,created FROM battle_log WHERE b=? ORDER BY id DESC LIMIT 1").get(b.id)||null:null,lastMoves:["active","finished"].includes(b.state)?db.prepare("SELECT round,u,attacker,target,damage,hp,created FROM battle_log WHERE b=? ORDER BY id DESC LIMIT 5").all(b.id).reverse():[]}));return sendJson({battles});
      }
      return sendJson({error:"Activity-API nicht gefunden."},404);
    }
    if(p==="/activity")return go("/activity/");
    if(p.startsWith("/activity/")){
      const relative=p.slice("/activity/".length)||"index.html",root=resolve("activity-dist"),file=resolve(root,relative);if(!file.startsWith(root+"\\")&&!file.startsWith(root+"/"))return fail("Ungültiger Activity-Pfad",404);
      try{const mime={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".svg":"image/svg+xml",".png":"image/png",".woff2":"font/woff2"}[extname(file)]||"application/octet-stream";return send(readFileSync(file),200,mime);}catch{return fail("Activity-Dateien fehlen",404);}
    }
    if (p === "/") return send(home());
    if (p === "/studio") return send(page(studio(null, null, q)));
    if (p === "/art.png") {
      const buf = asset(q);
      if (!buf) return fail("Ungültiges Motiv", 404);
      res.setHeader("Cache-Control", "public,max-age=3600");
      return send(buf, 200, "image/png");
    }
    if (p === "/mark.svg") return send(logo, 200, "image/svg+xml");
    if (p === "/site.css") return send(css, 200, "text/css");
    if (p === "/join-settings.js")
      return send(joinSettingsJs, 200, "text/javascript; charset=utf-8");
    if (p === "/dashboard-ui.js")
      return send(dashboardUiJs, 200, "text/javascript; charset=utf-8");
    if (p === "/ranking-banner.png") {
      res.setHeader("Cache-Control", "public,max-age=86400,immutable");
      return send(rankingBanner, 200, "image/png");
    }
    if (p === "/privacy")
      return send(
        page(
          "<h2>Datenschutz</h2><p>Kurazai speichert auf dem VPS Server-, Nutzer-, Rollen- und Kanal-IDs, Server- und Kanalnamen, Embed-Entwürfe nach Freigabe, Reaktionsrollen-Zuordnungen, XP und den Zeitpunkt der letzten XP-Nachricht, Kartensammlungen, Daily-Drop-Zeitpunkte und Tauschangebote samt beteiligten Nutzer-IDs. Twitch-Konfiguration, optional gespeicherte Twitch-App-Zugangsdaten und zuletzt angekündigte Stream-IDs werden ebenfalls serverbezogen gespeichert. Nachrichteninhalte werden nicht gespeichert.</p><p>Das Dashboard-Protokoll erfasst Zeit, Ereigniskategorie, Ereignis, beteiligte Namen und kurze technische Details. Es enthält keine Nachrichteninhalte und hält höchstens die 1.000 neuesten Einträge pro Server vor. Wenn ein Discord-Logkanal eingerichtet ist, sendet Kurazai dort die aktivierten Ereignismeldungen. Für die Admin-Prüfung fragt Kurazai deine Serverrechte bei Discord ab. Das Discord-OAuth-Zugangstoken bleibt nur im flüchtigen Serverspeicher und wird nach 30 Minuten verworfen. Das Sitzungscookie läuft ebenfalls nach 30 Minuten ab. Bei Löschwünschen wende dich an die Serververwaltung.</p>",
        ),
      );
    if (
      !["/dashboard", "/login", "/callback", "/logout", "/server"].includes(p)
    )
      return fail("Seite nicht gefunden", 404);
    if (!id || !secret)
      return fail("Die Discord-Anmeldung wird noch eingerichtet.", 503);
    const key = req.headers.cookie?.match(
      /(?:^|; *)__Host-kz=([a-f0-9]{64})(?:;|$)/,
    )?.[1];
    const s = sessions.get(key);
    if (p === "/login") {
      if (sessions.size >= 5000)
        return fail("Bitte später erneut versuchen.", 429);
      const k = rnd(),
        state = rnd();
      sessions.set(k, { state, until: Date.now() + 300000 });
      cookie(k, 300);
      return go(
        "https://discord.com/oauth2/authorize?" +
          new URLSearchParams({
            client_id: id,
            redirect_uri: callback,
            response_type: "code",
            scope: "guilds",
            state,
          }),
      );
    }
    if (!s || s.until < Date.now())
      return p === "/dashboard" ? go("/login") : fail("Bitte erneut anmelden.");
    if (p === "/callback") {
      if (!s.state || s.state !== q.get("state") || !q.get("code"))
        return fail("Anmeldung ungültig.");
      sessions.delete(key);
      const data = await discord("/oauth2/token", {
        method: "POST",
        body: new URLSearchParams({
          client_id: id,
          client_secret: secret,
          grant_type: "authorization_code",
          code: q.get("code"),
          redirect_uri: callback,
        }),
      });
      const k = rnd();
      sessions.set(k, {
        token: data.access_token,
        csrf: rnd(),
        until: Date.now() + 1800000,
      });
      cookie(k, 1800);
      return go("/dashboard");
    }
    if (!s.token) return fail("Bitte neu anmelden.");
    let form;
    if (req.method === "POST") {
      if (!validFormPost(req))
        return fail("Ungültige Anfrage.");
      try {
        form = await readFormPost(req);
      } catch (e) {
        return fail(e.message || "Ungültiger Datei-Upload.", e.status || 400);
      }
      if (form.get("csrf") !== s.csrf) return fail("Ungültige Sitzung.");
      if (p === "/logout") {
        sessions.delete(key);
        cookie("", 0);
        return go("/");
      }
    }
    const guilds = await discord("/users/@me/guilds?limit=200", {
      headers: { Authorization: "Bearer " + s.token },
    });
    const access = admins(guilds);
    const rows = db
      .prepare("SELECT * FROM servers WHERE updated>?")
      .all(Date.now() - 150000)
      .filter((g) => access.includes(g.g));
    if (p === "/dashboard")
      return send(page(serverPicker(guilds, rows, id, s.csrf)));
    const g = rows.find((x) => x.g === q.get("id"));
    if (!g || p !== "/server") return fail("Kein Zugriff.");
    const requestedSection = q.get("section"),
      section = normalizeDashboardSection(requestedSection);
    if (requestedSection && !section) return send(serverDashboardPage(g, s));
    if (form?.get("action") === "stop") {
      try { enqueue(g, form); }
      catch (e) { return send(page(render(g,s,e.message,"Reactionroles")),400); }
      audit(g.g,"Rollen","Reactionrole-Panel gestoppt","Dashboard",form.get("message"));
      return go("/server?" + new URLSearchParams({id:g.g,section:"Reactionroles",ok:"1"}));
    }
    if (q.has("tab")) {
      if (q.get("tab") === "roles")
        return go("/server?" + new URLSearchParams({ id: g.g, section: "Reactionroles" }));
      if (form) {
        try {
          enqueue(g, form);
        } catch (e) {
          return send(page(studio(g, s, q, e.message)), 400);
        }
        return go(
          "/server?" +
            new URLSearchParams({
              id: g.g,
              tab: q.get("tab"),
              t: q.get("t") || "0",
              v: q.get("v") || "0",
              ok: "1",
            }),
        );
      }
      const note = q.has("ok") ? "Aktion angenommen. Status unten prüfen." : "",
        content = q.get("tab") === "roles"
          ? rolesEditor(g, s, q, note)
          : studio(g, s, q, note);
      return send(page(content));
    }
    if (form) {
      try {
        await apply(g, form, q.get("section"));
        audit(
          g.g,
          "Settings",
          "Einstellungen geändert",
          "Dashboard",
          form.get("section") || "all",
        );
      } catch (e) {
        return send(
          page(
            render(
              g,
              s,
              e.message,
              normalizeDashboardSection(form.get("section") || q.get("section")),
            ),
          ),
          400,
        );
      }
      const savedSection = normalizeDashboardSection(
        form.get("section") || "Settings",
      );
      return send(
        page(
          render(
            g,
            s,
            form.has("publishRoles") ? "Einstellungen gespeichert. Das Reactionrole-Embed wurde zur Veröffentlichung eingeplant." : form.has("publishGame") ? "Sammelspiel-Einstellungen gespeichert. Das Menü wurde zur Veröffentlichung eingeplant." : "Änderungen gespeichert.",
            savedSection === "Settings" ? null : savedSection,
          ),
        ),
      );
    }
    if (section === "Designtemplates" || section === "Kartenkanäle")
      return send(
        page(
          studio(
            g,
            s,
            new URLSearchParams({
              tab: section === "Kartenkanäle" ? "cards" : "design",
            }),
          ),
        ),
      );
    if (section === "Logs") {
      const cat = q.get("category") || "all",
        allowed = [
          "all",
          "Mitglieder",
          "Nachrichten",
          "Talk",
          "XP",
          "Karten",
          "Handel",
          "Rollen",
          "Settings",
          "Twitch",
          "Discord",
        ];
      const events = allowed.includes(cat)
        ? db
            .prepare(
              "SELECT at,category,event,actor,detail FROM audit WHERE g=? AND (?='all' OR category=?) ORDER BY at DESC LIMIT 200",
            )
            .all(g.g, cat, cat)
        : [];
      const filters = allowed
        .map(
          (x) =>
            `<a class="filter ${x === cat ? "selected" : ""}" href="/server?id=${g.g}&amp;section=Logs&amp;category=${encodeURIComponent(x)}">${x === "all" ? "Alle" : x}</a>`,
        )
        .join("");
      const rows = events
        .map(
          (x) =>
            `<article class="audit-row"><time>${new Date(x.at).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" })}</time><span class="audit-category">${esc(x.category)}</span><strong>${esc(x.event)}</strong><span>${esc(x.actor || "System")}</span><small>${esc(x.detail || "")}</small></article>`,
        )
        .join("");
      return send(
        page(
          `<div class="logs-page"><a href="/server?id=${g.g}">← Serverübersicht</a><p class="eyebrow">SERVERPROTOKOLL</p><h1>${esc(g.name)} · Logs</h1><p>Bis zu 200 aktuelle Ereignisse · Aufbewahrung der letzten 1.000</p><nav class="log-filters">${filters}</nav>${rows || '<p class="empty-state">Noch keine protokollierten Ereignisse. Neue Ereignisse erscheinen hier.</p>'}<a class="btn" href="/server?id=${g.g}&amp;section=${encodeURIComponent("Ereignisprotokoll")}">Discord-Logkanal einstellen →</a></div>`,
        ),
      );
    }
    if (!section) return send(serverDashboardPage(g, s));
    const settingSection = section !== "Settings" ? section : null;
    return send(
      page(
        render(
          g,
          s,
          q.has("ok") ? "Änderungen gespeichert." : "",
          settingSection,
        ),
      ),
    );
  } catch (e) {
    console.error("Kurazai web request failed", {
      method: req.method,
      path: new URL(req.url, origin).pathname,
      status: e?.status,
      code: e?.code,
      message: String(e?.message || e).slice(0, 200),
    });
    if (new URL(req.url, origin).pathname.startsWith("/api/activity/"))
      return sendJson({ error: e?.message || "Activity-Anfrage fehlgeschlagen." }, e?.status || (e instanceof RangeError ? 400 : 500));
    if (e?.status === 401) {
      cookie("", 0);
      return go("/login");
    }
    fail("Anfrage fehlgeschlagen. Bitte später neu anmelden.", 502);
  }
}).listen(Number(process.env.PORT || 8786), "127.0.0.1");
