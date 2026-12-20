import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, EmbedBuilder, MessageFlags, ModalBuilder, PermissionFlagsBits, StringSelectMenuBuilder, TextInputBuilder, TextInputStyle, UserSelectMenuBuilder } from "discord.js";
import { db, config, audit } from "./core.js";
import { cards, categories, albumPage, cardStats, cardImage, embeddedArt, claim as claimCards, dropWindowKey, nextDropAt } from "./cards.js";
import { png } from "./graphics.js";

db.exec(`CREATE TABLE IF NOT EXISTS game_panels(g TEXT PRIMARY KEY,ch TEXT NOT NULL,m TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS card_battles(id TEXT PRIMARY KEY,g TEXT NOT NULL,ch TEXT NOT NULL,m TEXT NOT NULL,challenger TEXT NOT NULL,opponent TEXT NOT NULL,theme INTEGER NOT NULL,state TEXT NOT NULL,turn TEXT,round INTEGER NOT NULL DEFAULT 1,deadline INTEGER NOT NULL,winner TEXT);
CREATE TABLE IF NOT EXISTS battle_decks(b TEXT NOT NULL,u TEXT NOT NULL,slot INTEGER NOT NULL,card INTEGER NOT NULL,hp INTEGER NOT NULL,attack INTEGER NOT NULL DEFAULT 0,maxhp INTEGER NOT NULL DEFAULT 0,defense INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(b,u,slot));
CREATE TABLE IF NOT EXISTS battle_drafts(b TEXT NOT NULL,u TEXT NOT NULL,ids TEXT NOT NULL DEFAULT '[]',PRIMARY KEY(b,u));
CREATE TABLE IF NOT EXISTS battle_choices(b TEXT NOT NULL,u TEXT NOT NULL,attacker INTEGER,target INTEGER,PRIMARY KEY(b,u));\nCREATE TABLE IF NOT EXISTS battle_log(id INTEGER PRIMARY KEY AUTOINCREMENT,b TEXT NOT NULL,round INTEGER NOT NULL,u TEXT NOT NULL,attacker INTEGER NOT NULL,target INTEGER NOT NULL,damage INTEGER NOT NULL,hp INTEGER NOT NULL,created INTEGER NOT NULL);`);
if(!db.prepare("PRAGMA table_info(powerup_inventory)").all().some(column=>column.name==="expires"))db.exec("ALTER TABLE powerup_inventory ADD COLUMN expires INTEGER NOT NULL DEFAULT 0");
db.exec("CREATE INDEX IF NOT EXISTS card_battles_expiry ON card_battles(state,deadline); CREATE INDEX IF NOT EXISTS battle_decks_card ON battle_decks(b,u,card);");
for(const [name,type] of [["attack","INTEGER NOT NULL DEFAULT 0"],["maxhp","INTEGER NOT NULL DEFAULT 0"],["defense","INTEGER NOT NULL DEFAULT 0"]])
  if(!db.prepare("PRAGMA table_info(battle_decks)").all().some(column=>column.name===name))db.exec(`ALTER TABLE battle_decks ADD COLUMN ${name} ${type}`);

const one = (sql,...args)=>db.prepare(sql).get(...args);
const all = (sql,...args)=>db.prepare(sql).all(...args);
const run = (sql,...args)=>db.prepare(sql).run(...args);
const card = (id)=>cards.find(x=>x.id===Number(id));
const poolFor = (theme)=>theme===-1?cards:cards.filter(x=>x.t===theme);
const humanTheme = (theme)=>theme===-1?"Mixed":categories[theme];
const allowed = (battle,u)=>u===battle.challenger||u===battle.opponent;
const ownedPool = (b,u)=>{
  const owned=new Set(all("SELECT id FROM album WHERE g=? AND u=? AND n>0",b.g,u).map(x=>x.id));
  const upgrades=new Map(all("SELECT id,attack,health,defense FROM card_upgrades WHERE g=? AND u=?",b.g,u).map(x=>[x.id,x]));
  return poolFor(b.theme).filter(c=>owned.has(c.id)).map(c=>{const x=upgrades.get(c.id);return {...c,attack:c.attack+(x?.attack||0),health:c.health+(x?.health||0),defense:c.defense+(x?.defense||0)};});
};
function closeIfExpired(b,now=Date.now()){
  if(!b||!['challenge','selecting'].includes(b.state)||b.deadline>now)return false;
  run("UPDATE card_battles SET state='expired' WHERE id=? AND state IN ('challenge','selecting')",b.id);
  run("DELETE FROM battle_drafts WHERE b=?",b.id);
  return true;
}

export function createChallenge(g,ch,challenger,opponent,theme,now=Date.now()){
  if(!challenger||!opponent||challenger===opponent)throw new RangeError("Wähle eine andere Person aus.");
  if(![-1,0,1,2,3].includes(Number(theme)))throw new RangeError("Dieses Kartenthema gibt es nicht.");
  const pool=new Set(poolFor(Number(theme)).map(c=>c.id));
  for(const u of [challenger,opponent]){
    const count=one(`SELECT COUNT(*) AS n FROM album WHERE g=? AND u=? AND n>0 AND id IN (${[...pool].map(()=>"?").join(",")})`,g,u,...pool).n;
    if(count<5)throw new RangeError(`<@${u}> braucht mindestens fünf verschiedene Karten aus dem gewählten Thema.`);
  }
  const id=randomUUID();
  run("INSERT INTO card_battles(id,g,ch,m,challenger,opponent,theme,state,turn,round,deadline,winner) VALUES(?,?,?,'',?,?,?,'challenge',NULL,1,?,NULL)",id,g,ch,challenger,opponent,Number(theme),now+15*60_000);
  return one("SELECT * FROM card_battles WHERE id=?",id);
}
export function acceptChallenge(id,u,now=Date.now()){
  const b=one("SELECT * FROM card_battles WHERE id=?",id);
  if(closeIfExpired(b,now))throw new RangeError("Diese Herausforderung ist abgelaufen.");
  if(!b||b.opponent!==u||b.state!=="challenge"||b.deadline<=now)throw new RangeError("Diese Herausforderung ist nicht mehr offen.");
  run("UPDATE card_battles SET state='selecting',deadline=? WHERE id=?",now+30*60_000,id);
  return one("SELECT * FROM card_battles WHERE id=?",id);
}
export function declineChallenge(id,u){
  const b=one("SELECT * FROM card_battles WHERE id=?",id);
  if(closeIfExpired(b))throw new RangeError("Diese Herausforderung ist abgelaufen.");
  if(!b||b.opponent!==u||b.state!=="challenge")throw new RangeError("Diese Herausforderung ist nicht mehr offen.");
  run("UPDATE card_battles SET state='declined' WHERE id=?",id);
  return one("SELECT * FROM card_battles WHERE id=?",id);
}
export function saveDeckSelection(id,u,ids){
  const b=one("SELECT * FROM card_battles WHERE id=?",id);
  if(closeIfExpired(b))throw new RangeError("Die Deckauswahl ist abgelaufen.");
  if(!b||b.state!=="selecting"||!allowed(b,u)||one("SELECT 1 FROM battle_decks WHERE b=? AND u=?",id,u))throw new RangeError("Du kannst für diese Partie gerade kein Deck wählen.");
  const picked=[...new Set(ids.map(Number))], pool=new Set(poolFor(b.theme).map(x=>x.id));
  if(picked.length>5||picked.some(x=>!pool.has(x)))throw new RangeError("Das Deck enthält eine Karte außerhalb des gewählten Themas.");
  if(picked.length&&picked.some(x=>!one("SELECT 1 FROM album WHERE g=? AND u=? AND id=? AND n>0",b.g,u,x)))throw new RangeError("Du kannst nur Karten aus deiner Sammlung auswählen.");
  run("INSERT INTO battle_drafts(b,u,ids) VALUES(?,?,?) ON CONFLICT(b,u) DO UPDATE SET ids=excluded.ids",id,u,JSON.stringify(picked));
  return picked;
}
export function lockDeck(id,u,ids){
  const b=one("SELECT * FROM card_battles WHERE id=?",id);
  if(closeIfExpired(b))throw new RangeError("Die Deckauswahl ist abgelaufen.");
  if(!b||b.state!=="selecting"||!allowed(b,u)||one("SELECT 1 FROM battle_decks WHERE b=? AND u=?",id,u))throw new RangeError("Du kannst für diese Partie gerade kein Deck festlegen.");
  const picked=[...new Set(ids.map(Number))], pool=new Set(poolFor(b.theme).map(x=>x.id));
  if(picked.length!==5||picked.some(x=>!pool.has(x)))throw new RangeError("Wähle genau fünf Karten aus dem gewählten Thema.");
  if(picked.some(id=>!one("SELECT 1 FROM album WHERE g=? AND u=? AND id=? AND n>0",b.g,u,id)))throw new RangeError("Eine Karte gehört nicht zu deiner Sammlung.");
  db.exec("BEGIN IMMEDIATE");
  try {
    for(let slot=0;slot<picked.length;slot++){
      const id=picked[slot],c=cardStats(b.g,u,id);
      run("INSERT INTO battle_decks(b,u,slot,card,hp,attack,maxhp,defense) VALUES(?,?,?,?,?,?,?,?)",b.id,u,slot,id,c.health,c.attack,c.health,c.defense);
    }
    run("DELETE FROM battle_drafts WHERE b=? AND u=?",id,u);
    const submitted=all("SELECT DISTINCT u FROM battle_decks WHERE b=?",id).map(x=>x.u);
    if(submitted.includes(b.challenger)&&submitted.includes(b.opponent))run("UPDATE card_battles SET state='active',turn=challenger,round=1 WHERE id=?",id);
  db.exec("COMMIT");
  } catch(e) { db.exec("ROLLBACK"); throw e; }
  return one("SELECT * FROM card_battles WHERE id=?",id);
}
export function playAttack(id,u,attackerId,targetId,random=Math.random){
  const b=one("SELECT * FROM card_battles WHERE id=?",id);
  if(!b||b.state!=="active"||b.turn!==u)throw new RangeError("Du bist gerade nicht am Zug.");
  const other=u===b.challenger?b.opponent:b.challenger,
    attacker=one("SELECT * FROM battle_decks WHERE b=? AND u=? AND card=?",id,u,Number(attackerId)),
    target=one("SELECT * FROM battle_decks WHERE b=? AND u=? AND card=?",id,other,Number(targetId));
  if(!attacker||!target||attacker.hp<=0||target.hp<=0)throw new RangeError("Wähle zwei lebende Karten aus diesem Kampf.");
  const units=gameStats(id),a=units.find(x=>x.u===u&&x.card===attacker.card),d=units.find(x=>x.u===other&&x.card===target.card),variance=Math.floor(random()*9)-4,
    damage=Math.max(1,a.attack-Math.floor(d.defense*.65)+variance),hp=Math.max(0,target.hp-damage);
  run("UPDATE battle_decks SET hp=? WHERE b=? AND u=? AND slot=?",hp,id,other,target.slot);
  run("INSERT INTO battle_log(b,round,u,attacker,target,damage,hp,created) VALUES(?,?,?,?,?,?,?,?)",id,b.round,u,a.card,d.card,damage,hp,Date.now());
  const alive=one("SELECT COUNT(*) AS n FROM battle_decks WHERE b=? AND u=? AND hp>0",id,other).n,
    winner=alive?null:u;
  const nextRound=winner?b.round:(u===b.opponent?b.round+1:b.round);
  run("UPDATE card_battles SET state=?,winner=?,turn=?,round=? WHERE id=?",winner?"finished":"active",winner,winner?null:other,nextRound,id);
  audit(b.g,"Kartenkampf",winner?"Partie beendet":"Angriff",u,`${a.name} gegen ${d.name} · ${damage} Schaden`);
  return {battle:one("SELECT * FROM card_battles WHERE id=?",id),attacker:a,target:d,damage,hp,winner};
}
export const gameStats = (id)=>all("SELECT d.u,d.slot,d.card,d.hp,d.attack,d.maxhp,d.defense FROM battle_decks d WHERE d.b=? ORDER BY d.u,d.slot",id).map(x=>{const base=card(x.card);return {...base,...x,attack:x.attack||base.attack,health:x.maxhp||base.health,defense:x.defense||base.defense};});
const berlinDay=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Berlin",year:"numeric",month:"2-digit",day:"2-digit"});
export function claimDailyPowerup(g,u,now=Date.now(),cfg={}){
  const day=dropWindowKey(cfg,now),existing=one("SELECT id FROM powerup_inventory WHERE g=? AND u=? AND day=?",g,u,day);
  if(!existing)run("INSERT OR IGNORE INTO powerup_inventory(id,g,u,day,used,expires) VALUES(?,?,?,?,0,?)",randomUUID(),g,u,day,nextDropAt(cfg,now));
  return {granted:!existing,available:one("SELECT COUNT(*) AS n FROM powerup_inventory WHERE g=? AND u=? AND used=0 AND (expires=0 OR expires>?)",g,u,now).n};
}
export function applyDailyPowerup(powerupId,g,u,cardId,allocation,now=Date.now()){
  const values=[allocation.attack,allocation.health,allocation.defense].map(x=>/^\d{1,2}$/.test(String(x).trim())?Number(String(x).trim()):NaN);
  if(values.some(x=>!Number.isInteger(x)||x<0||x>90)||values.reduce((sum,x)=>sum+x,0)!==90)
    throw new RangeError("Verteile genau 90 ganze Punkte auf Angriff, Leben und Verteidigung.");
  if(!card(cardId))throw new RangeError("Diese Karte gibt es nicht.");
  db.exec("BEGIN IMMEDIATE");
  try{
    const powerup=one("SELECT * FROM powerup_inventory WHERE id=? AND g=? AND u=? AND used=0 AND (expires=0 OR expires>?)",powerupId,g,u,now);
    if(!powerup)throw new RangeError("Dieses Rank-up wurde bereits verwendet, ist abgelaufen oder gehört dir nicht.");
    if(!one("SELECT 1 FROM album WHERE g=? AND u=? AND id=? AND n>0",g,u,Number(cardId)))throw new RangeError("Du kannst nur eine Karte aus deiner Sammlung verbessern.");
    run("INSERT INTO card_upgrades(g,u,id,attack,health,defense) VALUES(?,?,?,?,?,?) ON CONFLICT(g,u,id) DO UPDATE SET attack=card_upgrades.attack+excluded.attack,health=card_upgrades.health+excluded.health,defense=card_upgrades.defense+excluded.defense",g,u,Number(cardId),...values);
    const changed=run("UPDATE powerup_inventory SET used=1,card=?,attack=?,health=?,defense=? WHERE id=? AND used=0",Number(cardId),...values,powerupId);
    if(changed.changes!==1)throw new RangeError("Dieses Power-up wurde bereits verwendet.");
    db.exec("COMMIT");
  }catch(e){db.exec("ROLLBACK");throw e;}
  const c=cardStats(g,u,cardId);
  audit(g,"Kartenkampf","Power-up eingesetzt",u,`${c.name} · +${values[0]} Angriff · +${values[1]} Leben · +${values[2]} Verteidigung`);
  return {card:c,available:one("SELECT COUNT(*) AS n FROM powerup_inventory WHERE g=? AND u=? AND used=0 AND (expires=0 OR expires>?)",g,u,Date.now()).n,allocation:{attack:values[0],health:values[1],defense:values[2]}};
}
export async function expireGames(bot,now=Date.now()){
  const expired=all("SELECT * FROM card_battles WHERE state IN ('challenge','selecting') AND deadline<=?",now);
  for(const b of expired){
    run("UPDATE card_battles SET state='expired' WHERE id=? AND state IN ('challenge','selecting')",b.id);
    run("DELETE FROM battle_drafts WHERE b=?",b.id);
    await updateBattleMessage(bot,one("SELECT * FROM card_battles WHERE id=?",b.id));
  }
  return expired.length;
}

const button=(id,label,style=ButtonStyle.Secondary,disabled=false)=>new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style).setDisabled(disabled);
const row=(...components)=>new ActionRowBuilder().addComponents(...components);
function powerupPicker(g,u,page=0){
  const pool=ownedPool({g,theme:-1},u),start=page*25,visible=pool.slice(start,start+25),available=one("SELECT COUNT(*) AS n FROM powerup_inventory WHERE g=? AND u=? AND used=0 AND (expires=0 OR expires>?)",g,u,Date.now()).n,components=[];
  if(visible.length)components.push(row(new StringSelectMenuBuilder().setCustomId(`game:powercard:${page}`).setPlaceholder("Karte für dein Power-up wählen").setMinValues(1).setMaxValues(1).addOptions(visible.map(c=>({label:`#${c.id} ${c.name}`.slice(0,100),value:String(c.id),description:`ATK ${c.attack} · Leben ${c.health} · DEF ${c.defense}`.slice(0,100)})))));
  if(pool.length>25)components.push(row(button(`game:powerpage:${Math.max(0,page-1)}`,"← Zurück",ButtonStyle.Secondary,page===0),button(`game:powerpage:${Math.min(Math.ceil(pool.length/25)-1,page+1)}`,`Seite ${page+1}/${Math.ceil(pool.length/25)} →`,ButtonStyle.Secondary,page>=Math.ceil(pool.length/25)-1)));
  return {content:pool.length?`**Rank-up** · ${available} verfügbar\nWähle eine eigene Karte. Im nächsten Schritt verteilst du genau 90 Punkte. Unbenutzte Rank-ups laufen mit dem nächsten Drop ab.`:`**Rank-up** · ${available} verfügbar\nSammle zuerst Karten. Dein Rank-up bleibt bis zum nächsten Drop verfügbar.`,components};
}
async function openPowerup(i){
  const payload=powerupPicker(i.guildId,i.user.id);
  payload.content=`**Rank-up** · ${payload.content}`;
  return i.reply({...payload,flags:MessageFlags.Ephemeral});
}
export async function claimDrop(i){
  const cfg=config(i.guildId),claimed=claimCards(i.guildId,i.user.id,cfg,new Date()),now=Date.now();
  const reward=claimed.repeat?{granted:false,available:one("SELECT COUNT(*) AS n FROM powerup_inventory WHERE g=? AND u=? AND used=0 AND (expires=0 OR expires>?)",i.guildId,i.user.id,now).n}:claimDailyPowerup(i.guildId,i.user.id,now,cfg);
  const next=nextDropAt(cfg,now),list=claimed.list;
  const content=claimed.repeat?`📦 Dein Drop für diesen Zeitraum ist bereits abgeholt. Der nächste erscheint <t:${Math.floor(next/1000)}:R>.\n${reward.available?`✨ ${reward.available} Rank-up${reward.available===1?"":"s"} verfügbar.`:""}`:`🎉 **Deine Kiste ist offen!**\nDu erhältst ${list.length} Karte${list.length===1?"":"n"} und ${reward.granted?"ein Rank-up mit 90 Punkten":"dein Rank-up ist bereits gutgeschrieben"}.\n\n${list.map(c=>`**${c.name}** · ${categories[c.t]} · ${["Basis","Selten","Episch","Legendär"][c.rarity]}`).join("\n")}\n\nNächster Drop <t:${Math.floor(next/1000)}:R>. Öffne deine Sammlung, um das Rank-up einer Karte zuzuweisen.`;
  const files=claimed.repeat?[]:list.map((x,j)=>({attachment:cardImage(cardStats(i.guildId,i.user.id,x.id),cfg),name:`drop-${x.id}-${j}.png`}));
  return i.reply({content,files,flags:MessageFlags.Ephemeral});
}
async function openPowerupModal(i,powerupId,cardId){
  const memberCard=cardStats(i.guildId,i.user.id,cardId);
  if(!memberCard||!one("SELECT 1 FROM album WHERE g=? AND u=? AND id=? AND n>0",i.guildId,i.user.id,Number(cardId)))throw new RangeError("Du kannst nur eine Karte aus deiner Sammlung verbessern.");
  const modal=new ModalBuilder().setCustomId(`game:powerapply:${powerupId}:${cardId}`).setTitle("90 Power-up-Punkte verteilen");
  const fields=[["Angriff","power-attack","20"],["Leben","power-health","40"],["Verteidigung","power-defense","30"]].map(([label,id,value])=>new TextInputBuilder().setCustomId(id).setLabel(`${label} · 0 bis 90`).setStyle(TextInputStyle.Short).setMinLength(1).setMaxLength(2).setValue(value).setRequired(true));
  modal.addComponents(...fields.map(input=>row(input)));
  return i.showModal(modal);
}
function gameWindowImage(){const featured=[cards.find(x=>x.t===2),cards.find(x=>x.t===0),cards.find(x=>x.t===3)].filter(Boolean),tiles=featured.map((c,i)=>`<g transform="translate(${72+i*78} 246) rotate(${[-8,2,10][i]} 72 92)"><rect width="142" height="188" rx="17" fill="#090714" stroke="${["#d6a1ff","#75caff","#ffd273"][i]}" stroke-width="3"/><image x="8" y="8" width="126" height="142" preserveAspectRatio="xMidYMid slice" href="${embeddedArt(c.id)}"/><text x="71" y="171" text-anchor="middle" fill="#fff" font-size="13" font-weight="bold">${String(c.name).replaceAll("&","&amp;").replaceAll("<","&lt;")}</text></g>`).join("");
  return png(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="780"><defs><linearGradient id="bg" x2="1" y2="1"><stop stop-color="#090914"/><stop offset=".55" stop-color="#17102c"/><stop offset="1" stop-color="#2c1550"/></linearGradient><linearGradient id="hero" x2="1" y2="1"><stop stop-color="#21123d"/><stop offset=".55" stop-color="#281344"/><stop offset="1" stop-color="#111020"/></linearGradient><linearGradient id="gold" x2="0" y2="1"><stop stop-color="#ffe6a3"/><stop offset="1" stop-color="#b36bff"/></linearGradient><filter id="glow"><feGaussianBlur stdDeviation="17"/></filter></defs><rect width="1200" height="780" rx="38" fill="url(#bg)"/><circle cx="1000" cy="180" r="250" fill="#8b45ff" opacity=".15" filter="url(#glow)"/><path d="M0 128H1200" stroke="#b08aff" stroke-opacity=".22"/><text x="58" y="58" fill="#cdb4ff" font-size="17" font-family="Arial" font-weight="bold" letter-spacing="5">KURAZAI  /  CARD ARENA</text><text x="1140" y="58" text-anchor="end" fill="#a89bbd" font-size="15" font-family="Arial" letter-spacing="2">COMMUNITY GAME</text><rect x="42" y="150" width="1116" height="280" rx="28" fill="url(#hero)" stroke="#8c5cc9" stroke-opacity=".6"/><path d="M42 385Q285 304 515 430H42Z" fill="#a05dff" opacity=".08"/>${tiles}<text x="330" y="222" fill="#bd9bff" font-size="17" font-family="Arial" font-weight="bold" letter-spacing="5">DEIN NÄCHSTES KAPITEL</text><text x="330" y="284" fill="#fff" font-size="52" font-family="Arial" font-weight="bold">SAMMELSPIEL</text><text x="330" y="326" fill="#d5c9e6" font-size="22" font-family="Arial">Sammle. Kämpfe. Tausche.</text><text x="330" y="365" fill="#a99cbd" font-size="16" font-family="Arial">Entdecke seltene Karten und baue deine Sammlung aus.</text><g transform="translate(875 194)"><ellipse cx="125" cy="193" rx="130" ry="25" fill="#a35eff" opacity=".27" filter="url(#glow)"/><path d="M24 96L55 52H193L226 96V181H24Z" fill="#38205a" stroke="#d5aeff" stroke-width="4"/><path d="M16 95H234L220 119H30Z" fill="url(#gold)"/><path d="M32 119H218V185H32Z" fill="#7642aa" stroke="#d9b8ff" stroke-width="3"/><path d="M91 125H159V185H91Z" fill="#251438" stroke="#f1d291" stroke-width="3"/><path d="M105 142L125 128L145 142V166L125 179L105 166Z" fill="#ffd875"/><path d="M56 52Q125 8 193 52L220 96H30Z" fill="#593580" stroke="#d5aeff" stroke-width="4"/><path d="M98 49Q125 20 151 49" fill="none" stroke="#fff0c1" stroke-width="5" opacity=".8"/><text x="125" y="218" text-anchor="middle" fill="#e4c9ff" font-size="14" font-family="Arial" font-weight="bold" letter-spacing="3">DAILY DROP</text></g><g font-family="Arial"><rect x="42" y="464" width="350" height="250" rx="24" fill="#181427" stroke="#7350a5"/><rect x="425" y="464" width="350" height="250" rx="24" fill="#181427" stroke="#7350a5"/><rect x="808" y="464" width="350" height="250" rx="24" fill="#181427" stroke="#7350a5"/><circle cx="104" cy="528" r="29" fill="#31204c"/><text x="104" y="539" text-anchor="middle" fill="#d8b8ff" font-size="30">✦</text><text x="150" y="524" fill="#fff" font-size="23" font-weight="bold">SAMMLUNG</text><text x="150" y="550" fill="#a99cbd" font-size="14" letter-spacing="2">DEIN ALBUM</text><text x="70" y="610" fill="#e8e0f2" font-size="18">Sieh deine Karten, Werte</text><text x="70" y="638" fill="#e8e0f2" font-size="18">und fehlende Motive an.</text><text x="70" y="682" fill="#b995ff" font-size="15" font-weight="bold" letter-spacing="2">ÖFFNE DEINE SAMMLUNG  →</text><circle cx="487" cy="528" r="29" fill="#31204c"/><text x="487" y="539" text-anchor="middle" fill="#e8b5ff" font-size="28">⚔</text><text x="533" y="524" fill="#fff" font-size="23" font-weight="bold">KAMPF</text><text x="533" y="550" fill="#a99cbd" font-size="14" letter-spacing="2">CARD ARENA</text><text x="453" y="610" fill="#e8e0f2" font-size="18">Fordere Spieler heraus</text><text x="453" y="638" fill="#e8e0f2" font-size="18">und stelle dein Fünfer-Deck.</text><text x="453" y="682" fill="#b995ff" font-size="15" font-weight="bold" letter-spacing="2">STARTE EIN DUELL  →</text><circle cx="870" cy="528" r="29" fill="#31204c"/><text x="870" y="539" text-anchor="middle" fill="#f1d291" font-size="28">⇄</text><text x="916" y="524" fill="#fff" font-size="23" font-weight="bold">TRADING</text><text x="916" y="550" fill="#a99cbd" font-size="14" letter-spacing="2">TAUSCHBÖRSE</text><text x="836" y="610" fill="#e8e0f2" font-size="18">Stelle Karten aus und</text><text x="836" y="638" fill="#e8e0f2" font-size="18">erhalte Angebote.</text><text x="836" y="682" fill="#b995ff" font-size="15" font-weight="bold" letter-spacing="2">HANDLE MIT ALLEN  →</text></g><text x="600" y="752" text-anchor="middle" fill="#827796" font-size="13" font-family="Arial" letter-spacing="4">KURAZAI COMMUNITY  •  DEIN SPIEL  •  DEINE KARTEN</text></svg>`);}
function gameEmbed(){return new EmbedBuilder().setColor(0x9b5cff).setAuthor({name:"KURAZAI  /  SAMMELSPIEL"}).setTitle("Dein Spielmenü").setDescription("Öffne deinen persönlichen Drop oder spring direkt in Sammlung, Kampf und Trading.").setImage("attachment://game-window.png").setThumbnail("attachment://daily-chest.gif").setFooter({text:"Kurazai · Länder · Anime · Fußball · Games"});}
const lobbyComponents=()=>[row(button("game:launch","Spiel in Discord öffnen",ButtonStyle.Success)),row(button("game:drop","📦 Drop öffnen",ButtonStyle.Secondary),button("game:book","Sammlung",ButtonStyle.Secondary),button("game:challenge","Kampf",ButtonStyle.Primary),button("game:trading","Trading",ButtonStyle.Secondary))];
const chestGif=readFileSync(new URL("./assets/daily-chest.gif",import.meta.url));
export const gamePanelPayload=()=>({embeds:[gameEmbed()],components:lobbyComponents(),files:[{attachment:gameWindowImage(),name:"game-window.png"},{attachment:chestGif,name:"daily-chest.gif"}]});

export function enqueueGamePanel(g,channel){
  if(!channel||channel!==config(g).gameChannel)throw new RangeError("Wähle zuerst den Sammelspiel-Menü-Kanal aus.");
  if(db.prepare("SELECT 1 FROM tasks WHERE g=? AND status IN ('Wartet','Läuft')").get(g))throw new RangeError("Bitte warte, bis die aktuelle Discord-Aktion abgeschlossen ist.");
  const id=randomUUID();db.prepare("INSERT INTO tasks VALUES(?,?,?,?,?)").run(id,g,"game",JSON.stringify({channel}),"Wartet");return id;
}
export async function publishGamePanel(g,channelId){
  const channel=g.channels.cache.get(channelId),previous=one("SELECT * FROM game_panels WHERE g=?",g.id);
  if(!channel||channel.type!==ChannelType.GuildText)throw new RangeError("Bitte einen gültigen Textkanal für das Sammelspiel-Menü auswählen.");
  if(!channel.permissionsFor(g.members.me)?.has([PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.EmbedLinks,PermissionFlagsBits.AttachFiles]))throw new RangeError("Für das Sammelspiel-Menü fehlen Kanal-, Embed- oder Dateirechte.");
  if(previous?.ch===channelId){const old=await channel.messages.fetch(previous.m).catch(()=>null);if(old){await old.edit(gamePanelPayload());return old;}}
  if(previous&&previous.ch!==channelId){const oldChannel=g.channels.cache.get(previous.ch),old=oldChannel&&await oldChannel.messages.fetch(previous.m).catch(()=>null);if(old)await old.edit({content:"Das Sammelspiel-Menü wurde in einen anderen Kanal verschoben.",embeds:[],components:[]}).catch(()=>{});}
  const message=await channel.send(gamePanelPayload());run("INSERT OR REPLACE INTO game_panels(g,ch,m) VALUES(?,?,?)",g.id,channel.id,message.id);return message;
}

export async function refreshGamePanels(bot){
  for(const g of bot.guilds.cache.values()){
    if(!g.available)continue;
    const cfg=config(g.id),channelId=cfg.botEnabled?cfg.gameChannel:null,previous=one("SELECT * FROM game_panels WHERE g=?",g.id);
    if(!channelId){
      if(previous){const old=bot.channels.cache.get(previous.ch);if(old){const msg=await old.messages.fetch(previous.m).catch(()=>null);if(msg)await msg.edit({content:"Die Kartenkampf-Arena wurde im Dashboard deaktiviert.",embeds:[],components:[]}).catch(()=>{});}run("DELETE FROM game_panels WHERE g=?",g.id);}
      continue;
    }
    if(previous&&previous.ch!==channelId){const old=bot.channels.cache.get(previous.ch);if(old){const msg=await old.messages.fetch(previous.m).catch(()=>null);if(msg)await msg.edit({content:"Die Kartenkampf-Arena wurde in einen anderen Kanal verschoben.",embeds:[],components:[]}).catch(()=>{});}}
    const channel=g.channels.cache.get(channelId);
    if(!channel||channel.type!==ChannelType.GuildText)continue;
    try{
      let msg;
      if(previous?.ch===channelId){try{msg=await channel.messages.fetch(previous.m);await msg.edit(gamePanelPayload());}catch{msg=null;}}
      if(!msg)msg=await channel.send(gamePanelPayload());
      run("INSERT OR REPLACE INTO game_panels(g,ch,m) VALUES(?,?,?)",g.id,channel.id,msg.id);
    }catch(e){audit(g.id,"Kartenkampf","Arena-Embed konnte nicht aktualisiert werden","Kurazai",e.code||e.message);}
  }
}

const cardOption=(c)=>({label:`#${c.id} ${c.name}`.slice(0,100),value:String(c.id),description:`ATK ${c.attack} · LP ${c.health} · DEF ${c.defense}`.slice(0,100)});
function deckPicker(b,u,page=0){
  const picked=JSON.parse(one("SELECT ids FROM battle_drafts WHERE b=? AND u=?",b.id,u)?.ids||"[]"), pool=ownedPool(b,u),start=page*25,visible=pool.slice(start,start+25),visibleIds=new Set(visible.map(c=>c.id)),selectedVisible=picked.filter(id=>visibleIds.has(id)).length,maxValues=Math.min(visible.length,5-picked.length+selectedVisible);
  const components=[];
  if(maxValues>0)components.push(row(new StringSelectMenuBuilder().setCustomId(`game:deckselect:${b.id}:${page}`).setPlaceholder(`Karten wählen · ${picked.length}/5 ausgewählt`).setMinValues(0).setMaxValues(maxValues).addOptions(visible.map(c=>({...cardOption(c),default:picked.includes(c.id)})))));
  if(pool.length>25)components.push(row(button(`game:deckpage:${b.id}:${Math.max(0,page-1)}`,"← Zurück",ButtonStyle.Secondary,page===0),button(`game:deckpage:${b.id}:${Math.min(Math.ceil(pool.length/25)-1,page+1)}`,`Seite ${page+1}/${Math.ceil(pool.length/25)} →`,ButtonStyle.Secondary,page>=Math.ceil(pool.length/25)-1)));
  if(picked.length)components.push(row(button(`game:deckclear:${b.id}:${page}`,"Auswahl leeren"),button(`game:decklock:${b.id}`,"Fünfer-Deck festlegen",ButtonStyle.Success,picked.length!==5)));
  const text=`**${humanTheme(b.theme)} · Deck wählen**\nWähle fünf verschiedene Karten, die du besitzt. ${picked.length}/5 ausgewählt.${picked.length?"\n\n"+picked.map(x=>{const c=card(x);return `• **${c.name}** · ⚔ ${c.attack} · ♥ ${c.health} · 🛡 ${c.defense}`;}).join("\n"):""}`;
  return {content:text+(pool.length===0?"\nDu besitzt noch keine Karten aus diesem Thema.":""),components};
}
function battleEmbed(b){
  const units=gameStats(b.id),side=(u)=>units.filter(x=>x.u===u).map(x=>{const fill=Math.max(0,Math.min(10,Math.ceil(10*x.hp/x.health)));return `${x.hp>0?"🟣":"☠️"} **${x.name}**\n♥ ${x.hp}/${x.health}  ${"▰".repeat(fill)}${"▱".repeat(10-fill)}\n⚔ ${x.attack}  ·  🛡 ${x.defense}`;}).join("\n\n")||"Deck wird gewählt …";
  const state=b.state==="challenge"?"Wartet auf Annahme":b.state==="selecting"?"Deckauswahl":b.state==="active"?`Zug ${b.round} · <@${b.turn}> ist dran`:b.state==="finished"?`Sieg für <@${b.winner}>`:b.state==="declined"?"Herausforderung abgelehnt":b.state==="expired"?"Abgelaufen":"Beendet";
  return new EmbedBuilder().setColor(b.state==="finished"?0xf0bf5a:0x9b5cff).setAuthor({name:"KURAZAI  /  CARD ARENA"}).setTitle(`⚔ ${humanTheme(b.theme)}-Duell`).setDescription(`${state}\n<@${b.challenger}> gegen <@${b.opponent}>`).addFields({name:"Deck · Herausforderer",value:side(b.challenger)},{name:"Deck · Herausgeforderter",value:side(b.opponent)}).setFooter({text:"Schaden = Angriff − 65 % Verteidigung ± 4 (mindestens 1). Besiegte Karten scheiden aus."});
}
function battleComponents(b){
  if(b.state==="challenge")return [row(button(`game:accept:${b.id}`,"Annehmen",ButtonStyle.Success),button(`game:decline:${b.id}`,"Ablehnen",ButtonStyle.Danger))];
  if(b.state==="selecting")return [row(button(`game:deck:${b.id}`,"Eigenes Deck wählen",ButtonStyle.Primary))];
  if(b.state==="active")return [row(button(`game:turn:${b.id}`,"Zug wählen · Angriff",ButtonStyle.Primary),button(`game:forfeit:${b.id}`,"Aufgeben",ButtonStyle.Danger))];
  return [];
}
async function updateBattleMessage(client,b){
  const channel=await client.channels.fetch(b.ch).catch(()=>null),msg=channel&&await channel.messages.fetch(b.m).catch(()=>null);
  if(msg)await msg.edit({embeds:[battleEmbed(b)],components:battleComponents(b),allowedMentions:{parse:[]}});
}
async function bookResponse(i,theme=0,missing=true,update=false,page=0){
  const view=albumPage(i.guildId,i.user.id,{showMissing:missing},theme);
  const c=config(i.guildId),now=Date.now(),next=nextDropAt(c,now),powerup=one("SELECT * FROM powerup_inventory WHERE g=? AND u=? AND used=0 AND (expires=0 OR expires>?) ORDER BY expires,id LIMIT 1",i.guildId,i.user.id,now),available=one("SELECT COUNT(*) AS n FROM powerup_inventory WHERE g=? AND u=? AND used=0 AND (expires=0 OR expires>?)",i.guildId,i.user.id,now).n;
  const dropClaimed=one("SELECT day FROM drops WHERE g=? AND u=?",i.guildId,i.user.id)?.day===dropWindowKey(c,now);
  const when=powerup?.expires?`<t:${Math.floor(powerup.expires/1000)}:R>`:"–";
  const allOwned=ownedPool({g:i.guildId,theme:-1},i.user.id),owned=allOwned.slice(page*25,page*25+25), upgradeRow=powerup&&owned.length?[row(new StringSelectMenuBuilder().setCustomId("game:upgradepick").setPlaceholder("Karte für verfügbares Rank-up auswählen").addOptions(owned.map(c=>({label:`#${c.id} ${c.name}`.slice(0,100),value:String(c.id),description:`⚔ ${c.attack} · ♥ ${c.health} · 🛡 ${c.defense}`.slice(0,100)}))))]:[];
  const status=`\n\n${dropClaimed?`**📦 Nächster Drop** · <t:${Math.floor(next/1000)}:R>`:"**📦 Dein Daily Drop ist verfügbar** · Öffne die Kiste im Hauptmenü."}\n${available?`**✨ Ein Rank-up verfügbar!** Läuft ab in ${when} · ${available} verfügbar`:"Kein Rank-up verfügbar. Mit deinem nächsten Drop erhältst du wieder eines."}`;
  const payload={content:view.content+status,files:view.files,attachments:[],components:[row(new StringSelectMenuBuilder().setCustomId(`game:booktheme:${missing?1:0}`).setPlaceholder("Sammelbuch-Thema wählen").addOptions(categories.map((name,value)=>({label:name,value:String(value),default:value===theme})))),row(button(`game:booktoggle:${theme}:${missing?0:1}`,`${missing?"☑":"☐"} Fehlende Motive anzeigen`),button("game:challenge","Kampf",ButtonStyle.Primary)),...upgradeRow,...(powerup&&allOwned.length>25?[row(button(`game:upgradepage:${Math.max(0,page-1)}:${theme}:${missing?1:0}`,"← Karten",ButtonStyle.Secondary,page===0),button(`game:upgradepage:${Math.min(Math.ceil(allOwned.length/25)-1,page+1)}:${theme}:${missing?1:0}`,`Karten ${page+1}/${Math.ceil(allOwned.length/25)} →`,ButtonStyle.Secondary,page>=Math.ceil(allOwned.length/25)-1))]:[])]};
  return update?i.update(payload):i.reply({...payload,flags:MessageFlags.Ephemeral});
}
async function showTurnPicker(i,b){
  const attacker=one("SELECT attacker,target FROM battle_choices WHERE b=? AND u=?",b.id,i.user.id),units=gameStats(b.id),own=units.filter(x=>x.u===i.user.id&&x.hp>0),foe=units.filter(x=>x.u!==i.user.id&&x.hp>0);
  const components=[];
  components.push(row(new StringSelectMenuBuilder().setCustomId(`game:chooseattacker:${b.id}`).setPlaceholder("Eigene Angriffskarte wählen").addOptions(own.map(x=>({label:x.name,value:String(x.card),description:`⚔ ${x.attack} · ♥ ${x.hp}/${x.health} · 🛡 ${x.defense}`,default:x.card===attacker?.attacker})))));
  components.push(row(new StringSelectMenuBuilder().setCustomId(`game:choosetarget:${b.id}`).setPlaceholder("Zielkarte des Gegners wählen").addOptions(foe.map(x=>({label:x.name,value:String(x.card),description:`♥ ${x.hp}/${x.health} · 🛡 ${x.defense}`,default:x.card===attacker?.target})))));
  if(attacker?.attacker&&attacker?.target)components.push(row(button(`game:attack:${b.id}`,"Angriff bestätigen",ButtonStyle.Danger)));
  return {content:`**Dein Zug · ${b.round}**\nWähle eine lebende eigene Karte und danach ein gegnerisches Ziel.`,components};
}
async function sayError(i,e){const content=e instanceof RangeError?e.message:"Die Kartenkampf-Aktion ist fehlgeschlagen.";if(i.deferred||i.replied)await i.followUp({content,flags:MessageFlags.Ephemeral}).catch(()=>{});else await i.reply({content,flags:MessageFlags.Ephemeral}).catch(()=>{});}

export async function handleGame(i){
  const [kind,id,third,fourth,fifth]=i.customId.split(":");
  try{
    if(kind!=="game")return false;
    if(id==="launch"){
      if(typeof i.launchActivity!=="function")throw new RangeError("Die Kurazai-Activity ist noch nicht aktiviert. Aktiviere sie im Discord Developer Portal und richte das URL Mapping ein.");
      return i.launchActivity();
    }
    if(id==="drop")return claimDrop(i);
    if(id==="powerup")return openPowerup(i);
    if(id==="powerpage")return i.update(powerupPicker(i.guildId,i.user.id,Number(third)));
    if(id==="powercard"){
      const powerup=one("SELECT id FROM powerup_inventory WHERE g=? AND u=? AND used=0 ORDER BY day,id LIMIT 1",i.guildId,i.user.id);
      if(!powerup)throw new RangeError("Du hast gerade kein unverbrauchtes Power-up.");
      return openPowerupModal(i,powerup.id,Number(i.values[0]));
    }
    if(id==="powerapply"){
      const result=applyDailyPowerup(third,i.guildId,i.user.id,Number(fourth),{attack:i.fields.getTextInputValue("power-attack"),health:i.fields.getTextInputValue("power-health"),defense:i.fields.getTextInputValue("power-defense")});
      return i.reply({content:`**${result.card.name} verbessert**\n+${result.allocation.attack} Angriff · +${result.allocation.health} Leben · +${result.allocation.defense} Verteidigung\nAktuell · ⚔ ${result.card.attack} · ♥ ${result.card.health} · 🛡 ${result.card.defense}\n${result.available} weitere Power-up${result.available===1?"":"s"} verfügbar.`,flags:MessageFlags.Ephemeral});
    }
    if(id==="upgradepick"){
      const chosen=Number(i.values[0]),powerup=one("SELECT id,expires FROM powerup_inventory WHERE g=? AND u=? AND used=0 AND (expires=0 OR expires>?) ORDER BY expires,id LIMIT 1",i.guildId,i.user.id,Date.now());
      if(!powerup)throw new RangeError("Dein Rank-up ist nicht mehr verfügbar.");
      if(!one("SELECT 1 FROM album WHERE g=? AND u=? AND id=? AND n>0",i.guildId,i.user.id,chosen))throw new RangeError("Diese Karte gehört nicht zu deiner Sammlung.");
      const c=cardStats(i.guildId,i.user.id,chosen);
      return i.update({content:`**${c.name}** ausgewählt · ⚔ ${c.attack} · ♥ ${c.health} · 🛡 ${c.defense}\n\nMöchtest du dein verfügbares Rank-up auf diese Karte anwenden? Du verteilst dabei genau 90 Punkte.`,components:[row(button(`game:upgradeconfirm:${powerup.id}:${chosen}`,"Ja, Karte verbessern",ButtonStyle.Success),button("game:upgradecancel","Abbrechen",ButtonStyle.Secondary))],files:[]});
    }
    if(id==="upgradepage")return bookResponse(i,Number(fourth),fifth==="1",true,Number(third));
    if(id==="upgradeconfirm")return openPowerupModal(i,third,Number(fourth));
    if(id==="upgradecancel")return i.update({content:"Rank-up nicht verwendet. Du kannst es bis zum nächsten Drop einer Karte zuweisen.",components:[],files:[]});
    if(id==="trading"){
      return i.reply({content:"🤝 **Trading**\nErstelle ein Kartenangebot oder verwalte deine offenen Angebote direkt hier.",components:[row(button("kz:new","Karte anbieten",ButtonStyle.Primary),button("kz:mine","Meine Angebote",ButtonStyle.Secondary))],flags:MessageFlags.Ephemeral});
    }
    if(id==="book")return bookResponse(i,0,true,false);
    if(id==="booktheme")return bookResponse(i,Number(i.values[0]),third==="1",true);
    if(id==="booktoggle")return bookResponse(i,Number(third),fourth==="1",true);
    if(id==="challenge"){
      const menu=new StringSelectMenuBuilder().setCustomId("game:topic").setPlaceholder("Thema wählen").addOptions([...categories.map((x,j)=>({label:x,value:String(j)})),{label:"Mixed",description:"Karten aus allen Themen",value:"-1"}]);
      return i.reply({content:"**Welches Thema soll das Duell haben?**",components:[row(menu)],flags:MessageFlags.Ephemeral});
    }
    if(id==="topic"){
      const user=new UserSelectMenuBuilder().setCustomId(`game:opponent:${i.values[0]}`).setPlaceholder("Gegner auswählen").setMinValues(1).setMaxValues(1);
      return i.update({content:`**${humanTheme(Number(i.values[0]))}** · Wähle eine Person herauszufordern.`,components:[row(user)]});
    }
    if(id==="opponent"){
      const opponent=i.values[0],member=await i.guild.members.fetch(opponent);
      if(member.user.bot||opponent===i.user.id)throw new RangeError("Du kannst nur eine andere Person herausfordern.");
      const b=createChallenge(i.guildId,i.channelId,i.user.id,opponent,Number(third));
      const msg=await i.channel.send({content:`<@${opponent}> wurde von <@${i.user.id}> herausgefordert.`,embeds:[battleEmbed(b)],components:battleComponents(b),allowedMentions:{parse:[],users:[opponent]}});
      run("UPDATE card_battles SET m=? WHERE id=?",msg.id,b.id);
      audit(i.guildId,"Kartenkampf","Herausforderung gesendet",i.user.username,humanTheme(b.theme));
      return i.update({content:"Herausforderung gesendet. Die Partie erscheint in diesem Channel.",components:[]});
    }
    if(id==="accept"){
      let b=acceptChallenge(third,i.user.id);
      run("UPDATE card_battles SET m=? WHERE id=?",i.message.id,third);
      b=one("SELECT * FROM card_battles WHERE id=?",third);
      await i.update({content:"",embeds:[battleEmbed(b)],components:battleComponents(b),allowedMentions:{parse:[]}});
      return;
    }
    if(id==="decline"){
      const b=declineChallenge(third,i.user.id);await i.update({content:"",embeds:[battleEmbed(b)],components:[],allowedMentions:{parse:[]}});return;
    }
    if(id==="deck"){
      const b=one("SELECT * FROM card_battles WHERE id=?",third);
      if(!b||b.state!=="selecting"||!allowed(b,i.user.id))throw new RangeError("Diese Partie erwartet gerade kein Deck von dir.");
      run("INSERT OR IGNORE INTO battle_drafts(b,u,ids) VALUES(?,?,'[]')",third,i.user.id);
      return i.reply({content:"Deck wird vorbereitet …",...deckPicker(b,i.user.id),flags:MessageFlags.Ephemeral});
    }
    if(id==="deckselect"){
      const page=Number(fourth),ids=JSON.parse(one("SELECT ids FROM battle_drafts WHERE b=? AND u=?",third,i.user.id)?.ids||"[]"),b=one("SELECT * FROM card_battles WHERE id=?",third);
      const visibleIds=new Set(ownedPool(b,i.user.id).slice(page*25,page*25+25).map(c=>c.id));
      const merged=[...ids.filter(cardId=>!visibleIds.has(cardId)),...i.values.map(Number)];
      saveDeckSelection(third,i.user.id,merged);
      return i.update(deckPicker(b,i.user.id,page));
    }
    if(id==="deckpage")return i.update(deckPicker(one("SELECT * FROM card_battles WHERE id=?",third),i.user.id,Number(fourth)));
    if(id==="deckclear"){
      run("UPDATE battle_drafts SET ids='[]' WHERE b=? AND u=?",third,i.user.id);
      return i.update(deckPicker(one("SELECT * FROM card_battles WHERE id=?",third),i.user.id,Number(fourth)));
    }
    if(id==="decklock"){
      const ids=JSON.parse(one("SELECT ids FROM battle_drafts WHERE b=? AND u=?",third,i.user.id)?.ids||"[]");
      const b=lockDeck(third,i.user.id,ids);
      await i.update({content:"Dein Fünfer-Deck steht. Warte auf die andere Person.",components:[]});
      await updateBattleMessage(i.client,b);return;
    }
    if(id==="turn"){
      const b=one("SELECT * FROM card_battles WHERE id=?",third);
      if(!b||b.state!=="active"||b.turn!==i.user.id)throw new RangeError("Du bist gerade nicht am Zug.");
      run("INSERT OR REPLACE INTO battle_choices(b,u,attacker,target) VALUES(?,?,NULL,NULL)",third,i.user.id);
      return i.reply({...await showTurnPicker(i,b),flags:MessageFlags.Ephemeral});
    }
    if(id==="chooseattacker"||id==="choosetarget"){
      const column=id==="chooseattacker"?"attacker":"target";
      run(`UPDATE battle_choices SET ${column}=? WHERE b=? AND u=?`,Number(i.values[0]),third,i.user.id);
      return i.update(await showTurnPicker(i,one("SELECT * FROM card_battles WHERE id=?",third)));
    }
    if(id==="attack"){
      const choice=one("SELECT attacker,target FROM battle_choices WHERE b=? AND u=?",third,i.user.id);
      if(!choice?.attacker||!choice?.target)throw new RangeError("Wähle zuerst beide Karten aus.");
      const result=playAttack(third,i.user.id,choice.attacker,choice.target);
      run("DELETE FROM battle_choices WHERE b=?",third);
      await i.update({content:`${result.attacker.name} trifft ${result.target.name} für **${result.damage} Schaden**. ${result.hp?`Noch ${result.hp} Leben.`: "Die Karte ist besiegt."}`,components:[]});
      await updateBattleMessage(i.client,result.battle);return;
    }
    if(id==="forfeit"){
      const b=one("SELECT * FROM card_battles WHERE id=?",third);
      if(!b||b.state!=="active"||!allowed(b,i.user.id))throw new RangeError("Diese Partie kannst du nicht aufgeben.");
      const winner=i.user.id===b.challenger?b.opponent:b.challenger;
      run("UPDATE card_battles SET state='finished',winner=?,turn=NULL WHERE id=?",winner,third);
      const ended=one("SELECT * FROM card_battles WHERE id=?",third);await i.update({content:"",embeds:[battleEmbed(ended)],components:[],allowedMentions:{parse:[]}});return;
    }
    return false;
  }catch(e){return sayError(i,e);}
}
