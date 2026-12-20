import { db, config, keys, audit } from "./core.js";
import { template } from "./options.js";
let busy = false;
const cache = new Map(),
  last = new Map(),
  failures = new Map();
export async function authorize({ client, secret }) {
  const body = new URLSearchParams({
    client_id: client,
    client_secret: secret,
    grant_type: "client_credentials",
  });
  const r = await fetch("https://id.twitch.tv/oauth2/token", {
    method: "POST",
    body,
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw Error("Twitch-Zugangsdaten wurden abgelehnt.");
  return (await r.json()).access_token;
}
async function streams(names, g, pair) {
  const id = pair.client;
  let current = cache.get(g);
  if (!current || current.client !== id || current.secret !== pair.secret) {
    current = { ...pair, token: await authorize(pair) };
    cache.set(g, current);
  }
  const token = current.token;
  const query = new URLSearchParams({ first: "100" });
  names.forEach((name) => query.append("user_login", name));
  const res = await fetch("https://api.twitch.tv/helix/streams?" + query, {
    headers: { "Client-Id": id, Authorization: "Bearer " + token },
    signal: AbortSignal.timeout(10000),
  });
  if (res.status === 401) cache.delete(g);
  if (!res.ok) throw Error("Twitch " + res.status);
  return (await res.json()).data;
}
export async function poll(bot, send) {
  if (busy || !bot.isReady()) return;
  busy = true;
  try {
    for (const g of bot.guilds.cache.values()) {
      const c = config(g.id);
      const pair = keys(g.id);
      if (!c.botEnabled || !pair || !c.live || !c.twitch.length) {
        cache.delete(g.id);
        last.delete(g.id);
        continue;
      }
      if (Date.now() - (last.get(g.id) || 0) < c.pollTime * 60000 - 1000)
        continue;
      if (c.pollTime === 1) last.delete(g.id);
      else last.set(g.id, Date.now());
      try {
        for (const s of await streams(c.twitch, g.id, pair)) {
          const name = s.user_login;
          if (
            !config(g.id).twitch.includes(name) ||
            db
              .prepare("SELECT id FROM streams WHERE g=? AND login=?")
              .get(g.id, name)?.id === s.id
          )
            continue;
          const sent = await send(
            g,
            "live",
            template(c.announcement, {
              name,
              titel: s.title || "",
              spiel: s.game_name || "",
              url: "https://www.twitch.tv/" + name,
            }),
          );
          if (sent)
            db.prepare("INSERT OR REPLACE INTO streams VALUES(?,?,?)").run(
              g.id,
              name,
              s.id,
            );
          if (sent)
            audit(g.id, "Twitch", "Stream angekündigt", name, s.title || "");
        }
      } catch (e) {
        console.error("Twitch", e.message);
        const key = g.id + ":" + e.message,
          previous = failures.get(g.id);
        if (
          !previous ||
          previous.key !== key ||
          Date.now() - previous.at > 900000
        ) {
          audit(
            g.id,
            "Twitch",
            "Prüfung fehlgeschlagen",
            "Kurazai bot",
            e.message,
          );
          failures.set(g.id, { key, at: Date.now() });
        }
        continue;
      }
      failures.delete(g.id);
    }
  } finally {
    busy = false;
  }
}
