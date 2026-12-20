import { existsSync, readFileSync } from "node:fs";
import { randomInt } from "node:crypto";
import { db } from "./core.js";
import { png, board } from "./graphics.js";
import { banner } from "./themes.js";
import { flagFor } from "./country-flags.js";
export const categories = ["Fußball", "Games", "Länder & Völker", "Anime"];
export const categorySizes = [12, 12, 60, 56];
export const rarityStats = [
  { attack: 30, health: 100, defense: 10 },
  { attack: 40, health: 120, defense: 20 },
  { attack: 50, health: 140, defense: 30 },
  { attack: 60, health: 160, defense: 40 },
];
const detailLabels = ["Nation", "Spiel", "Standort", "Anime"];
const data = [
  "Luka Modrić|Kroatien;Son Heung-min|Südkorea;Alexia Putellas|Spanien;Erling Haaland|Norwegen;Mohamed Salah|Ägypten;Marta|Brasilien;Manuel Neuer|Deutschland;Kylian Mbappé|Frankreich;Ronaldinho|Brasilien;Zinédine Zidane|Frankreich;Lionel Messi|Argentinien;Cristiano Ronaldo|Portugal",
  "Johnny \"Soap\" MacTavish|Call of Duty;Polizist|ROB RUN;Lux|League of Legends;Räuber|ROB RUN;Kyle \"Gaz\" Garrick|Call of Duty;Darius|League of Legends;Alex Mason|Call of Duty;Ahri|League of Legends;Captain Price|Call of Duty;Yasuo|League of Legends;Ghost|Call of Duty;Jinx|League of Legends",
  "Portugal|Lissabon;Kanada|Ottawa;Deutschland|Berlin;Italien|Rom;Kenia|Nairobi;Japan|Tokio;Australien|Canberra;Brasilien|Brasília;Island|Reykjavík;Neuseeland|Wellington;Südkorea|Seoul;Argentinien|Buenos Aires;USA|Washington, D.C.;China|Peking;Vereinigtes Königreich|London;Indien|Neu-Delhi;Frankreich|Paris;Russland|Moskau;Mexiko|Mexiko-Stadt;Türkei|Ankara;Indonesien|Jakarta;Niederlande|Amsterdam;Saudi-Arabien|Riad;Schweiz|Bern;Polen|Warschau;Belgien|Brüssel;Israel|Jerusalem;Schweden|Stockholm;Irland|Dublin;Singapur|Singapur;Vereinigte Arabische Emirate|Abu Dhabi;Norwegen|Oslo;Österreich|Wien;Thailand|Bangkok;Kolumbien|Bogotá;Malaysia|Kuala Lumpur;Vietnam|Hanoi;Bangladesch|Dhaka;Philippinen|Manila;Dänemark|Kopenhagen;Südafrika|Pretoria;Rumänien|Bukarest;Pakistan|Islamabad;Ägypten|Kairo;Tschechien|Prag;Chile|Santiago;Peru|Lima;Kasachstan|Astana;Nigeria|Abuja;Finnland|Helsinki;Spanien|Madrid;England|London;Albanien|Tirana;Kosovo|Pristina;Kurdistan|Erbil;Palästina|Ostjerusalem;Tibet|Lhasa;Uiguren / Ostturkestan|Xinjiang;Sahrauis / Westsahara|Westsahara;Amazigh|Tamazgha",
  "Pikachu|Pokémon;Hinata Hyuga|Naruto;Asuna|Sword Art Online;Yugi Muto|Yu-Gi-Oh!;Roronoa Zoro|One Piece;Mikasa Ackermann|Attack on Titan;Vegeta|Dragon Ball;Kirito|Sword Art Online;Levi Ackermann|Attack on Titan;Naruto Uzumaki|Naruto;Son Goku|Dragon Ball;Monkey D. Luffy|One Piece;Gohan Son|Dragon Ball;Piccolo|Dragon Ball;Freezer|Dragon Ball;Broly|Dragon Ball;Beerus|Dragon Ball;Whis|Dragon Ball;Vinsmoke Sanji|One Piece;Shanks|One Piece;Kaido|One Piece;Edward Newgate|One Piece;Marshall D. Teach|One Piece;Gol D. Roger|One Piece;Sasuke Uchiha|Naruto;Madara Uchiha|Naruto;Itachi Uchiha|Naruto;Hashirama Senju|Naruto;Kakashi Hatake|Naruto;Kaguya Otsutsuki|Naruto;Eren Yeager|Attack on Titan;Armin Arlert|Attack on Titan;Annie Leonhart|Attack on Titan;Reiner Braun|Attack on Titan;Hange Zoe|Attack on Titan;Ymir|Attack on Titan;Sinon|Sword Art Online;Alice Zuberg|Sword Art Online;Eugeo|Sword Art Online;Heathcliff|Sword Art Online;Oberon|Sword Art Online;Quinella|Sword Art Online;Ash Ketchum|Pokémon;Charizard|Pokémon;Mewtwo|Pokémon;Arceus|Pokémon;Leon|Pokémon;Greninja|Pokémon;Blue (Pokémon)|Pokémon;Seto Kaiba|Yu-Gi-Oh!;Joey Wheeler|Yu-Gi-Oh!;Maximillion Pegasus|Yu-Gi-Oh!;Jaden Yuki|Yu-Gi-Oh!;Yusei Fudo|Yu-Gi-Oh!;Yuma Tsukumo|Yu-Gi-Oh!;Yusaku Fujiki|Yu-Gi-Oh!",
];
export const tiers = ["Basis", "Selten", "Episch", "Legendär"];
const animeStrength = {
  "Dragon Ball": ["Vegeta", "Piccolo", "Gohan Son", "Freezer", "Broly", "Beerus", "Son Goku", "Whis"],
  "One Piece": ["Vinsmoke Sanji", "Roronoa Zoro", "Shanks", "Kaido", "Edward Newgate", "Marshall D. Teach", "Monkey D. Luffy", "Gol D. Roger"],
  Naruto: ["Hinata Hyuga", "Kakashi Hatake", "Itachi Uchiha", "Hashirama Senju", "Sasuke Uchiha", "Madara Uchiha", "Naruto Uzumaki", "Kaguya Otsutsuki"],
  "Attack on Titan": ["Armin Arlert", "Hange Zoe", "Mikasa Ackermann", "Annie Leonhart", "Reiner Braun", "Ymir", "Levi Ackermann", "Eren Yeager"],
  "Sword Art Online": ["Asuna", "Sinon", "Eugeo", "Oberon", "Kirito", "Alice Zuberg", "Heathcliff", "Quinella"],
  "Pokémon": ["Charizard", "Blue (Pokémon)", "Greninja", "Pikachu", "Leon", "Ash Ketchum", "Mewtwo", "Arceus"],
  "Yu-Gi-Oh!": ["Joey Wheeler", "Maximillion Pegasus", "Jaden Yuki", "Yuma Tsukumo", "Seto Kaiba", "Yusei Fudo", "Yugi Muto", "Yusaku Fujiki"],
};
const economyRank = {USA:1,China:2,Deutschland:3,Japan:4,"Vereinigtes Königreich":5,Indien:6,Frankreich:7,Russland:8,Italien:9,Brasilien:10,Kanada:11,"Südkorea":12,Mexiko:13,Australien:14,Spanien:15,Türkei:16,Indonesien:17,Niederlande:18,"Saudi-Arabien":19,Schweiz:20,Polen:21,Belgien:23,Argentinien:24,Israel:25,Schweden:26,Irland:27,Singapur:28,"Vereinigte Arabische Emirate":29,Norwegen:30,Österreich:31,Thailand:32,Kolumbien:33,Malaysia:34,Vietnam:35,Bangladesch:36,Philippinen:37,Dänemark:38,"Südafrika":39,Rumänien:40,Pakistan:42,Ägypten:43,Tschechien:44,Chile:45,Peru:46,Kasachstan:47,Nigeria:48,Portugal:49,Finnland:50,"Neuseeland":54,Kenia:65,"Island":90};
export const cards = data.flatMap((list, t) =>
  list.split(";").map((line, i) => {
    const [name, info] = line.split("|"),
      rank = t === 2 ? economyRank[name] ?? 100 : 0,
      animeRank = t === 3 ? animeStrength[info]?.indexOf(name) ?? -1 : -1,
      rarity = t === 2 ? (rank <= 8 ? 3 : rank <= 20 ? 2 : rank <= 40 ? 1 : 0) : t === 3 ? (animeRank < 0 ? 0 : Math.floor(animeRank / 2)) : i < 5 ? 0 : i < 8 ? 1 : i < 10 ? 2 : 3;
    return {
      id: 100 * (t + 1) + i + 1,
      t,
      name,
      info,
      detailLabel: detailLabels[t],
      rarity,
      points: [10, 25, 60, 150][rarity],
      ...rarityStats[rarity],
    };
  }),
);
export const embeddedArt = (id) => {
  const country = cards.find((x) => x.id === Number(id));
  if (country?.t === 2) {
    const updated = new URL(`./art/${id}.png`, import.meta.url);
    if (existsSync(updated)) {
      const bytes = readFileSync(updated);
      return `data:image/png;base64,${bytes.toString("base64")}`;
    }
  }
  if (country?.t === 2) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800"><defs><linearGradient id="bg" x2="1" y2="1"><stop stop-color="#0a1021"/><stop offset=".58" stop-color="#211239"/><stop offset="1" stop-color="#58338b"/></linearGradient><linearGradient id="cloth" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".2"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#080611" stop-opacity=".28"/></linearGradient><filter id="glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="24"/></filter><clipPath id="flag"><rect width="600" height="360" rx="18"/></clipPath></defs><rect width="800" height="800" fill="url(#bg)"/><circle cx="655" cy="150" r="180" fill="#ac69ff" opacity=".15" filter="url(#glow)"/><circle cx="135" cy="630" r="155" fill="#5ebdff" opacity=".12" filter="url(#glow)"/><text x="56" y="90" fill="#d9c5ff" font-size="24" font-family="Arial" font-weight="bold" letter-spacing="6">KURAZAI  ·  WORLD COLLECTION</text><path d="M90 245q74-34 148 0t148 0t148 0t148 0" fill="none" stroke="#c9a8ff" stroke-opacity=".65" stroke-width="6"/><rect x="90" y="216" width="620" height="390" rx="32" fill="#000" opacity=".45" filter="url(#glow)"/><g transform="translate(100 210) rotate(-2 300 180)" clip-path="url(#flag)">${flagFor(country.name)}<rect width="600" height="360" fill="url(#cloth)"/></g><rect x="98" y="208" width="604" height="364" rx="22" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="3"/><text x="400" y="685" text-anchor="middle" fill="#fff" font-size="47" font-family="Arial" font-weight="bold">${country.name}</text><text x="400" y="731" text-anchor="middle" fill="#d9c5ff" font-size="24" font-family="Arial" letter-spacing="4">${country.info.toUpperCase()}</text></svg>`;
    return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
  }
  const file = ["webp", "jpg", "jpeg", "png"]
    .map((ext) => new URL(`./art/${id}.${ext}`, import.meta.url))
    .find((url) => existsSync(url));
  if (!file && country?.t === 3) {
    const palette={"Dragon Ball":["#481b1d","#ff9b27"],"One Piece":["#133b55","#f6c55b"],Naruto:["#502719","#ff6a30"],"Attack on Titan":["#25353a","#b4573e"],"Sword Art Online":["#1b2756","#72caff"],"Pokémon":["#254e43","#f5d65b"],"Yu-Gi-Oh!":["#39204c","#df70ff"]}[country.info]||["#211239","#ac69ff"];
    const seed=country.id*37%100,xml=(s)=>String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800"><defs><linearGradient id="b" x2="1" y2="1"><stop stop-color="${palette[0]}"/><stop offset="1" stop-color="#100b20"/></linearGradient><radialGradient id="g"><stop stop-color="${palette[1]}" stop-opacity=".9"/><stop offset="1" stop-color="${palette[1]}" stop-opacity="0"/></radialGradient></defs><rect width="800" height="800" fill="url(#b)"/><circle cx="${180+seed*3}" cy="250" r="330" fill="url(#g)"/><path d="M0 ${550+seed}L210 465L0 420ZM800 390L590 470L800 535Z" fill="${palette[1]}" opacity=".42"/><circle cx="400" cy="340" r="158" fill="#f2c7a6"/><path d="M245 350Q205 115 400 130Q594 110 555 350L510 253Q465 298 430 214Q365 315 275 260Z" fill="${palette[1]}"/><path d="M250 323Q300 278 350 324M450 324Q500 278 550 323" fill="none" stroke="#201527" stroke-width="19" stroke-linecap="round"/><circle cx="330" cy="352" r="15" fill="#171322"/><circle cx="470" cy="352" r="15" fill="#171322"/><path d="M365 425Q400 449 435 425" fill="none" stroke="#8d3e50" stroke-width="12" stroke-linecap="round"/><path d="M145 800Q180 535 400 520Q620 535 655 800Z" fill="${seed%2?"#232746":"#3b253d"}" stroke="${palette[1]}" stroke-width="14"/><path d="M245 580L400 675L555 580" fill="none" stroke="#f2c7a6" stroke-width="27"/><path d="M80 190L220 225M720 170L580 215M95 470L210 450M700 460L580 435" stroke="#fff" stroke-opacity=".34" stroke-width="12"/><text x="400" y="72" text-anchor="middle" fill="#fff" font-family="Arial" font-size="24" font-weight="bold" letter-spacing="6">${xml(country.info.toUpperCase())} · KURAZAI</text><text x="400" y="755" text-anchor="middle" fill="#fff" font-family="Arial" font-size="31" font-weight="bold">${xml(country.name)}</text></svg>`;
    return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
  }
  if (!file) throw Error(`Kartenmotiv fehlt: ${id}`);
  const bytes = readFileSync(file);
  const mime = bytes.subarray(0, 4).toString("ascii") === "RIFF"
    ? "image/webp"
    : bytes[0] === 0xff && bytes[1] === 0xd8
      ? "image/jpeg"
      : "image/png";
  return `data:${mime};base64,${bytes.toString("base64")}`;
};
export function cardImage(c, cfg) {
  const color = ["#9ce4cb", "#75caff", "#d6a1ff", "#ffd273"][c.rarity];
  const portrait = embeddedArt(c.id);
  const stars = "★".repeat(c.rarity + 1);
  return png(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="600" height="800">
 <defs><linearGradient id="frame" x2="1" y2="1"><stop stop-color="${color}"/><stop offset=".35" stop-color="#fff"/><stop offset=".58" stop-color="${color}"/><stop offset=".75" stop-color="#362352"/><stop offset="1" stop-color="${color}"/></linearGradient>
 <linearGradient id="fade" x2="0" y2="1"><stop stop-color="#101121" stop-opacity="0"/><stop offset=".72" stop-color="#101121" stop-opacity=".95"/><stop offset="1" stop-color="#101121"/></linearGradient>
 <clipPath id="crop"><rect x="15" y="15" width="570" height="770" rx="26"/></clipPath></defs>
 <rect x="5" y="5" width="590" height="790" rx="34" fill="#101121" stroke="url(#frame)" stroke-width="9"/>
 <g clip-path="url(#crop)"><image x="15" y="15" width="570" height="570" preserveAspectRatio="xMidYMid slice" xlink:href="${portrait}"/><rect x="15" y="438" width="570" height="153" fill="url(#fade)"/>
 <path fill="#101121" d="M15 15H211L183 62H15Z"/><path fill="${color}" d="M473 15H585V62H496Z"/></g>
 <g font-size="21" font-weight="bold"><text x="35" y="47" fill="${color}" letter-spacing="2">KURAZAI</text><text x="507" y="47" fill="#101121">#${c.id}</text></g>
 <g text-anchor="middle" fill="#fff"><text x="300" y="535" fill="${color}" font-size="19" font-weight="bold" letter-spacing="3">${svgText(categories[c.t].toUpperCase())}</text>
 <text x="300" y="585" font-size="${Math.min(46, Math.floor(765 / c.name.length))}" font-weight="bold">${svgText(c.name)}</text><text x="300" y="620" font-size="22">${svgText(c.detailLabel || detailLabels[c.t])} · ${svgText(c.info)}</text>
 <g font-size="22" font-weight="bold"><text x="135" y="668" fill="#ff887f">⚔ ${c.attack}</text><text x="300" y="668" fill="#ff7698">♥ ${c.health}</text><text x="465" y="668" fill="#8acaff">🛡 ${c.defense}</text></g><path d="M47 693H233M367 693H553" stroke="${color}"/><text x="300" y="708" fill="${color}" font-size="23">${stars}</text><text x="300" y="755" fill="${color}" font-weight="bold" font-size="24">${tiers[c.rarity].toUpperCase()}  /  ${cfg?.["points" + c.rarity] ?? c.points} PUNKTE</text></g></svg>`);
}
db.exec(`CREATE TABLE IF NOT EXISTS album(g TEXT,u TEXT,id INTEGER,n INTEGER,pts INTEGER,PRIMARY KEY(g,u,id));
CREATE TABLE IF NOT EXISTS drops(g TEXT,u TEXT,day TEXT,ids TEXT,PRIMARY KEY(g,u));
CREATE TABLE IF NOT EXISTS card_upgrades(g TEXT NOT NULL,u TEXT NOT NULL,id INTEGER NOT NULL,attack INTEGER NOT NULL DEFAULT 0,health INTEGER NOT NULL DEFAULT 0,defense INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(g,u,id));
CREATE TABLE IF NOT EXISTS powerup_inventory(id TEXT PRIMARY KEY,g TEXT NOT NULL,u TEXT NOT NULL,day TEXT NOT NULL,used INTEGER NOT NULL DEFAULT 0,card INTEGER,attack INTEGER NOT NULL DEFAULT 0,health INTEGER NOT NULL DEFAULT 0,defense INTEGER NOT NULL DEFAULT 0,UNIQUE(g,u,day));`);
export function cardStats(g,u,id){
  const c=cards.find(x=>x.id===Number(id));
  if(!c)return null;
  const up=db.prepare("SELECT attack,health,defense FROM card_upgrades WHERE g=? AND u=? AND id=?").get(g,u,c.id);
  return {...c,attack:c.attack+(up?.attack||0),health:c.health+(up?.health||0),defense:c.defense+(up?.defense||0)};
}
const zonedParts=(ms,zone)=>{const p=new Intl.DateTimeFormat("en-CA",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date(ms)),get=k=>Number(p.find(x=>x.type===k).value);return {y:get("year"),m:get("month"),d:get("day"),h:get("hour"),min:get("minute")};};
const dateStamp=({y,m,d})=>`${y}-${String(m).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
const legacyDay=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Berlin",year:"numeric",month:"2-digit",day:"2-digit"});
const shiftDate=(p,days)=>{const x=new Date(Date.UTC(p.y,p.m-1,p.d+days));return {y:x.getUTCFullYear(),m:x.getUTCMonth()+1,d:x.getUTCDate()};};
function localInstant(date,time,zone){
  const [h,min]=time.split(":").map(Number),wall=Date.UTC(date.y,date.m-1,date.d,h,min);
  const solve=target=>{let guess=target;for(let i=0;i<5;i++){const p=zonedParts(guess,zone),shown=Date.UTC(p.y,p.m-1,p.d,p.h,p.min),delta=target-shown;if(!delta)return guess;guess+=delta;}const p=zonedParts(guess,zone);return p.y===new Date(target).getUTCFullYear()&&p.m===new Date(target).getUTCMonth()+1&&p.d===new Date(target).getUTCDate()&&p.h===new Date(target).getUTCHours()&&p.min===new Date(target).getUTCMinutes()?guess:null;};
  const exact=solve(wall);if(exact!==null)return exact;
  for(let n=1;n<=180;n++){const adjusted=wall+n*60000,candidate=solve(adjusted);if(candidate!==null)return candidate;}
  return null;
}
function scheduled(c,now,offsets){const zone=c.dropTimezone||"Europe/Berlin",base=zonedParts(now,zone),times=[...new Set(c.dropTimes||[])].sort(),out=[];for(const offset of offsets){const date=shiftDate(base,offset);for(const time of times){const at=localInstant(date,time,zone);if(at!==null)out.push({at,key:`${dateStamp(date)}@${time}`});}}return out;}
export function dropWindowKey(c,now=Date.now()){
  if(Array.isArray(c.dropTimes)&&c.dropTimes.length){const latest=scheduled(c,now,[-2,-1,0]).filter(x=>x.at<=now).sort((a,b)=>b.at-a.at)[0];return latest?.key||scheduled(c,now,[-3]).sort((a,b)=>b.at-a.at)[0]?.key||"drop-window";}
  const date=new Date(now), hour=Number(new Intl.DateTimeFormat("de-DE",{timeZone:"Europe/Berlin",hour:"2-digit",hourCycle:"h23"}).format(date));
  if(Number(c.dropHours||24)!==24)return `window-${Math.floor(now/(Number(c.dropHours||24)*3600000))}`;
  return hour<Number(c.resetHour||0)?new Date(Date.parse(legacyDay.format(date))-86400000).toISOString().slice(0,10):legacyDay.format(date);
}
export function claim(g, u, c, now = new Date()) {
  const today = dropWindowKey(c,now.getTime());
  const pool = cards.filter(
    (x) => c["pool" + x.t] && !c.hiddenCards.includes(String(x.id)),
  );
  if (!pool.length) throw Error("Keine Kategorie aktiv.");
  db.exec("BEGIN IMMEDIATE");
  try {
    const prev = db.prepare("SELECT * FROM drops WHERE g=? AND u=?").get(g, u);
    if (prev?.day === today) {
      db.exec("COMMIT");
      return {
        repeat: true,
        list: JSON.parse(prev.ids).map((id) => cards.find((x) => x.id === id)),
      };
    }
    const list = [];
    for (let i = 0; i < c.pack; i++) {
      const weights = [0, 1, 2, 3].map((j) =>
        pool.some((x) => x.rarity === j) ? c["chance" + j] : 0,
      );
      const total = weights.reduce((a, b) => a + b, 0);
      if (!total) throw Error("Keine aktive Seltenheit.");
      let roll = randomInt(total);
      const tier = weights.findIndex((w) => (roll -= w) < 0);
      const choices = pool.filter((x) => x.rarity === tier),
        card = choices[randomInt(choices.length)];
      db.prepare(
        "INSERT INTO album VALUES(?,?,?,1,?) ON CONFLICT(g,u,id) DO UPDATE SET n=n+1",
      ).run(g, u, card.id, c["points" + card.rarity]);
      list.push(card);
    }
    db.prepare("INSERT OR REPLACE INTO drops VALUES(?,?,?,?)").run(
      g,
      u,
      today,
      JSON.stringify(list.map((x) => x.id)),
    );
    db.exec("COMMIT");
    return { repeat: false, list };
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
export function nextDropAt(c, now=Date.now()) {
  if(Array.isArray(c.dropTimes)&&c.dropTimes.length){return scheduled(c,now,[0,1,2]).map(x=>x.at).filter(x=>x>now).sort((a,b)=>a-b)[0]||now+86400000;}
  const hours=Number(c.dropHours||24);
  if(hours!==24){const interval=hours*3600000;return (Math.floor(now/interval)+1)*interval;}
  const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Berlin",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",hourCycle:"h23"}).formatToParts(new Date(now));
  const get=(k)=>Number(parts.find(x=>x.type===k).value), y=get("year"),m=get("month"),d=get("day"),h=get("hour");
  const date=new Date(Date.UTC(y,m-1,d)); if(h>=Number(c.resetHour||0))date.setUTCDate(date.getUTCDate()+1);
  const target=Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate(),Number(c.resetHour||0));
  const fmt=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Berlin",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"});
  let candidate=target;
  for(let n=0;n<3;n++){const p=fmt.formatToParts(new Date(candidate)),v=k=>Number(p.find(x=>x.type===k).value),rendered=Date.UTC(v("year"),v("month")-1,v("day"),v("hour"),v("minute"),v("second"));candidate+=target-rendered;}
  return candidate;
}
export const ranking = (g, limit) =>
  db
    .prepare(
      "SELECT u, SUM(pts) AS score, COUNT(*) AS uniqueCount, SUM(n) AS total FROM album WHERE g=? GROUP BY u ORDER BY score DESC,uniqueCount DESC,u LIMIT ?",
    )
    .all(g, limit);
export const collection = (g, u) =>
  db.prepare("SELECT * FROM album WHERE g=? AND u=? ORDER BY id").all(g, u);
const cardArt = (id, x, y, w) =>
  `<image x="${x}" y="${y}" width="${w}" height="${w}" preserveAspectRatio="xMidYMid slice" href="${embeddedArt(id)}"/>`;
const svgText = (value) => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
export function collectionSheet(rows, t, showMissing = true, upgrades = []) {
  const list = cards.filter((x) => x.t === t), height = 150 + Math.ceil(list.length / 4) * 288;
  const boost=new Map(upgrades.map(x=>[x.id,x]));
  return png(`<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="${height}"><defs><linearGradient id="bg" x2="1" y2="1"><stop stop-color="#432b71"/><stop offset="1" stop-color="#121026"/></linearGradient><linearGradient id="head"><stop stop-color="#693e9e"/><stop offset="1" stop-color="#2b1d49"/></linearGradient></defs><rect width="1000" height="${height}" rx="28" fill="url(#bg)"/><rect x="18" y="18" width="964" height="104" rx="22" fill="url(#head)"/><text x="38" y="58" fill="#d9c4ff" font-size="18" font-weight="bold" letter-spacing="3">KURAZAI  /  SAMMELBUCH</text><text x="38" y="99" fill="white" font-size="30" font-weight="bold">${svgText(categories[t])} · ${rows.filter((r) => Math.floor(r.id / 100) === t + 1).length}/${categorySizes[t]} Motive</text>${list.map((x, j) => { const own = rows.find((r) => r.id === x.id), extra=boost.get(x.id), atk=x.attack+(extra?.attack||0),hp=x.health+(extra?.health||0),def=x.defense+(extra?.defense||0), col = j % 4, line = Math.floor(j / 4), xx = 26 + col * 240, yy = 137 + line * 288; return `<g transform="translate(${xx} ${yy})"><rect rx="15" width="226" height="270" fill="#14111f" stroke="${own ? "#9e7ad3" : "#ffffff20"}" stroke-width="${own ? 2 : 1}"/>${own ? cardArt(x.id, 8, 8, 210) : `<rect x="8" y="8" width="210" height="210" rx="10" fill="#211b2e"/><text x="113" y="135" text-anchor="middle" fill="#8b7b9f" font-size="72">?</text>`}<text x="14" y="235" fill="${own ? "#fff" : "#b3a8c0"}" font-size="15" font-weight="bold">${svgText(own || showMissing ? x.name : "Unbekannt")}</text><text x="212" y="235" text-anchor="end" fill="#c5a6ff" font-size="13">${own ? "×" + own.n : "FEHLT"}</text><text x="14" y="256" fill="#d9c4ff" font-size="11">⚔ ${atk} · ♥ ${hp} · 🛡 ${def}</text></g>`; }).join("")}</svg>`);
}
const albumButton = (t) => ({
  type: 2,
  style: t === 0 ? 1 : 2,
  custom_id: "kz:album:" + t,
  label: categories[t],
});
export function albumPage(g, u, c, t = 0) {
  const rows = collection(g, u),
    upgrades = db.prepare("SELECT id,attack,health,defense FROM card_upgrades WHERE g=? AND u=?").all(g,u),
    unique = rows.filter((x) => Math.floor(x.id / 100) === t + 1).length,
    count = rows.reduce((sum, x) => sum + x.n, 0),
    score = rows.reduce((sum, x) => sum + x.pts, 0);
  return {
    content: `**${categories[t]} · ${unique}/${categorySizes[t]} Motive**  ·  ${count} Karten  ·  ${score.toLocaleString("de-DE")} Punkte`,
    files: [{ attachment: collectionSheet(rows, t, c.showMissing, upgrades), name: "sammelbuch.png" }],
    components: [{ type: 1, components: categories.map((_, j) => albumButton(j)) }],
  };
}
export async function play(i, c, n = i.commandName) {
  const g = i.guild.id,
    u = i.user.id;
  await i.deferReply(
    n === "leaderboard" && c.cardsPublic && i.isChatInputCommand()
      ? {}
      : { flags: 64 },
  );
  if (n === "leaderboard") {
    const top = ranking(g, c.cardTop);
    const picture = board(
      "Sammelrangliste",
      "KARTEN",
      top.map((x, j) => [
        String(j + 1).padStart(2, "0"),
        i.guild.members.cache.get(x.u)?.displayName ||
          i.client.users.cache.get(x.u)?.username ||
          "ID …" + x.u.slice(-6),
        x.score + " P · " + x.uniqueCount + "/" + cards.length,
      ]),
    );
    return i.editReply({
      files: [{ attachment: picture, name: "top.png" }],
      content:
        top
          .map(
            (x, j) =>
              `**${j + 1}.** <@${x.u}> · ${x.score} Punkte · ${x.uniqueCount} Motive`,
          )
          .join("\n") || "Noch keine Karten gezogen.",
    });
  }
  if (n === "daily") {
    if (
      !cards.some(
        (x) =>
          c["pool" + x.t] &&
          !c.hiddenCards.includes(String(x.id)) &&
          c["chance" + x.rarity],
      )
    )
      return i.editReply("Die Drops sind pausiert.");
    const { repeat, list } = claim(g, u, c);
    const next=nextDropAt(c,Date.now()),zone=c.dropTimezone||"Europe/Berlin";
    return i.editReply({
      content:
        (repeat
          ? "Heute bereits abgeholt. Hier ist dein Pack noch einmal."
          : "Dein tägliches Pack!") +
        ` Nächster Drop <t:${Math.floor(next/1000)}:F> · ${zone}.\n` +
        list
          .map(
            (x) =>
              "#" +
              x.id +
              " " +
              x.name +
              " · " +
              x.info +
              " · " +
              tiers[x.rarity],
          )
          .join("\n"),
      files: list.map((x, j) => ({
              attachment: cardImage(cardStats(g,u,x.id), c),
        name: "karte-" + x.id + "-" + j + ".png",
      })),
    });
  }
  const rows = collection(g, u),
    id = i.options.getInteger("nummer");
  if (id) {
    const found = cards.find((x) => x.id === id);
    if (!found || !rows.some((r) => r.id === id))
      return i.editReply("Diese Karte fehlt dir noch.");
    return i.editReply({
      files: [{ attachment: cardImage(cardStats(g,u,found.id), c), name: "karte.png" }],
    });
  }
  return i.editReply(albumPage(g, u, c, i.options.getInteger("thema") ?? 0));
}
