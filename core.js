import { defaults, validate } from "./options.js";
import { DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";
if (existsSync(".env")) process.loadEnvFile(".env");
export const db = new DatabaseSync(process.env.DB_FILE || "data/kurazai.db");
db.exec(`PRAGMA busy_timeout=5000;
PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS settings(g TEXT PRIMARY KEY, config TEXT);
CREATE TABLE IF NOT EXISTS xp(g TEXT,u TEXT,points INTEGER,last INTEGER,PRIMARY KEY(g,u));
CREATE TABLE IF NOT EXISTS rooms(g TEXT,c TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS streams(g TEXT,login TEXT,id TEXT,PRIMARY KEY(g,login));
CREATE TABLE IF NOT EXISTS rank_posts(g TEXT PRIMARY KEY,ch TEXT,m TEXT,updated INTEGER);
CREATE TABLE IF NOT EXISTS servers(g TEXT PRIMARY KEY,name TEXT,channels TEXT,updated INTEGER);`);
db.exec(`CREATE TABLE IF NOT EXISTS twitch_keys(g TEXT PRIMARY KEY,client TEXT,secret TEXT);
CREATE TABLE IF NOT EXISTS empty_since(c TEXT PRIMARY KEY,ts INTEGER);`);
db.exec(`CREATE TABLE IF NOT EXISTS join_rolelist(g TEXT PRIMARY KEY,items TEXT);`);
db.exec(`CREATE TABLE IF NOT EXISTS member_banners(g TEXT NOT NULL,kind TEXT NOT NULL,mime TEXT NOT NULL,name TEXT NOT NULL,data BLOB NOT NULL,updated INTEGER NOT NULL,PRIMARY KEY(g,kind));`);
db.exec(`CREATE TABLE IF NOT EXISTS room_sources(c TEXT PRIMARY KEY,delay INTEGER NOT NULL);`);
db.exec(
  `CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY AUTOINCREMENT,g TEXT,at INTEGER,category TEXT,event TEXT,actor TEXT,detail TEXT);CREATE INDEX IF NOT EXISTS audit_g_time ON audit(g,at DESC);`,
);
export function audit(g, category, event, actor = "", detail = "") {
  db.prepare(
    "INSERT INTO audit(g,at,category,event,actor,detail) VALUES(?,?,?,?,?,?)",
  ).run(
    g,
    Date.now(),
    String(category).slice(0, 40),
    String(event).slice(0, 120),
    String(actor).slice(0, 80),
    String(detail).slice(0, 400),
  );
  db.prepare(
    "DELETE FROM audit WHERE g=? AND id NOT IN (SELECT id FROM audit WHERE g=? ORDER BY at DESC LIMIT 1000)",
  ).run(g, g);
}
export const config = (g) => {
  const saved=JSON.parse(db.prepare("SELECT config FROM settings WHERE g=?").get(g)?.config||"{}");
  if(!Array.isArray(saved.dropTimes)){
    const interval=Number(saved.dropHours||24),anchor=Number(saved.resetHour||0),times=[];
    if(interval>0&&interval<=24&&24%interval===0)for(let n=0;n<24/interval;n++){const h=(anchor+n*interval)%24;times.push(`${String(h).padStart(2,"0")}:00`);}
    saved.dropTimes=times.length?times:[`${String(anchor).padStart(2,"0")}:00`];
  }
  return {...defaults(),...saved,dropTimezone:saved.dropTimezone||"Europe/Berlin"};
};
export function keys(g) {
  const row = db
    .prepare("SELECT client,secret FROM twitch_keys WHERE g=?")
    .get(g);
  return (
    row ||
    (process.env.TWITCH_ID && process.env.TWITCH_SECRET
      ? { client: process.env.TWITCH_ID, secret: process.env.TWITCH_SECRET }
      : null)
  );
}
export function save(g, c, credentials) {
  const data = validate({ ...defaults(), ...c });
  db.exec("BEGIN IMMEDIATE");
  try {
    if (credentials === null)
      db.prepare("DELETE FROM twitch_keys WHERE g=?").run(g);
    else if (credentials)
      db.prepare("INSERT OR REPLACE INTO twitch_keys VALUES(?,?,?)").run(
        g,
        credentials.client,
        credentials.secret,
      );
    db.prepare("INSERT OR REPLACE INTO settings VALUES(?,?)").run(
      g,
      JSON.stringify(data),
    );
    if (db.prepare("SELECT 1 FROM sqlite_master WHERE name='album'").get()) {
      db.prepare(
        "UPDATE album SET pts=CASE WHEN id%100<=5 THEN ? WHEN id%100<=8 THEN ? WHEN id%100<=10 THEN ? ELSE ? END WHERE g=?",
      ).run(data.points0, data.points1, data.points2, data.points3, g);
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
export function earn(g, u, chat, now = Date.now(), c = config(g)) {
  if (!(chat ? c.chat : c.voice)) return 0;
  return db
    .prepare(
      `INSERT INTO xp VALUES(?,?,?,?)
 ON CONFLICT(g,u) DO UPDATE SET points=points+excluded.points,last=max(last,excluded.last)
 WHERE excluded.last=0 OR excluded.last-last>=?`,
    )
    .run(g, u, chat ? c.chatXP : c.voiceXP, chat ? now : 0, c.cooldown * 1000)
    .changes;
}
export const level = (x, base = 100) => Math.floor(Math.sqrt(x / base));
export const fields = {
  join: "Join to Create",
  count: "Mitgliederzähler",
  welcomeChannel: "Welcome-Kanal",
  leaveChannel: "Leave-Kanal",
  logs: "Logs",
  live: "Twitch-Ankündigungen",
};
export function admins(guilds) {
  return guilds
    .filter((g) => g.owner || (BigInt(g.permissions || 0) & 8n) !== 0n)
    .map((g) => g.id);
}
export function checkChannels(c, channels) {
  for (const k of [...Object.keys(fields), "topChannel", "gameChannel"])
    if (
      c[k] &&
      !channels.some(
        (x) => x.id === c[k] && x.voice === ["join", "count"].includes(k),
      )
    )
      throw Error("Ungültiger Kanal.");
  for (const route of c.extraJoins || [])
    if (
      !channels.some((x) => x.id === route.channel && x.voice) ||
      [c.join, c.count, ...(c.extraJoins || []).map((r) => r.channel).filter((id) => id !== route.channel)].includes(route.channel)
    )
      throw Error("Zusätzlicher Startkanal fehlt, ist kein Sprachkanal oder bereits vergeben.");
}
export const eligible = (m, c = {}) =>
  !m.user.bot &&
  (c.deaf || (!m.voice.selfDeaf && !m.voice.serverDeaf)) &&
  (c.muted !== false || (!m.voice.selfMute && !m.voice.serverMute));
