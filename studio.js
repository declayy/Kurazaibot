import { hub } from "./market.js";
import { db, config } from "./core.js";
import { plan, themes, banner } from "./themes.js";
import { cards, categories, ranking, cardImage, tiers } from "./cards.js";
import { randomUUID } from "node:crypto";
db.exec(`CREATE TABLE IF NOT EXISTS rolelist(g TEXT PRIMARY KEY,items TEXT);
CREATE TABLE IF NOT EXISTS tasks(id TEXT PRIMARY KEY,g TEXT,kind TEXT,payload TEXT,status TEXT);
CREATE TABLE IF NOT EXISTS panels(g TEXT,m TEXT PRIMARY KEY,ch TEXT,items TEXT,active INTEGER);
CREATE TABLE IF NOT EXISTS builds(g TEXT,t INTEGER,part TEXT,discord TEXT,PRIMARY KEY(g,t,part));`);
export const esc = (x) =>
  String(x)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export const icons = [
  "💜",
  "⭐",
  "🌙",
  "🎮",
  "⚽",
  "🎵",
  "🎨",
  "🔔",
  "🌸",
  "🔥",
  "🟢",
  "🔵",
  "🍀",
  "🏆",
  "📢",
];
const rolelist = (g) =>
  JSON.parse(
    db.prepare("SELECT items FROM rolelist WHERE g=?").get(g)?.items || "[]",
  );
const assetCache = new Map();
export function asset(q) {
  const t = Number(q.get("t")),
    v = Number(q.get("v")),
    icon = q.has("icon"),
    card = cards.find((x) => x.id === Number(q.get("card")));
  if (q.has("card")) {
    if (!card) return null;
    const key = "c" + card.id;
    if (!assetCache.has(key)) assetCache.set(key, cardImage(card));
    return assetCache.get(key);
  }
  if (!Number.isInteger(t) || t < 0 || t > 3 || ![0, 1, 2].includes(v))
    return null;
  const key = [t, v, icon].join(".");
  if (!assetCache.has(key))
    assetCache.set(key, banner(t, v, icon));
  return assetCache.get(key);
}
const preview = (t, v, name) => {
  const p = plan(t, v),
    url = "/art.png?t=" + t + "&amp;v=" + v;
  return `<div class="mock theme${t}"><div class="sidebar"><img src="${url}&amp;icon=1" width="56" alt=""><h3>${esc(name)}</h3>
 ${p.groups.map((x) => "<strong>" + x.label + "</strong>" + x.channels.map((y) => "<div>" + (x.voice ? "♫ " : "# ") + y + "</div>").join("")).join("")}</div>
 <div class="chat"><img class="wide" src="${url}" alt="${p.name}"><h2>${p.name}</h2><p>Kurazai bot · Vorschau</p>
 ${p.embeds.map((x, i) => `<article><b>${x.title}</b><p>${x.text.replaceAll("\n", "<br>")}</p><img class="wide" loading="lazy" src="/art.png?t=${t}&amp;v=${(v + i) % 3}" alt=""></article>`).join("")}</div></div>
 <nav><a href="${url}" download="banner.png">Banner ↓</a><a href="${url}&amp;icon=1" download="icon.png">Icon ↓</a></nav>`;
};
export function rolesEditor(g, s, q, note = "") {
  const server = g.g,
    t = [1, 2, 3].includes(+q.get("t")) ? +q.get("t") : 0,
    v = [1, 2].includes(+q.get("v")) ? +q.get("v") : 0,
    roles = rolelist(server),
    textChannels = JSON.parse(g.channels).filter((x) => !x.voice),
    panels = db.prepare("SELECT * FROM panels WHERE g=? AND active=1").all(server),
    tasks = db.prepare("SELECT status FROM tasks WHERE g=? AND kind='roles' ORDER BY rowid DESC LIMIT 3").all(server),
    base = `/server?id=${server}&amp;tab=roles`,
    hidden = (kind) => `<input type="hidden" name="csrf" value="${s.csrf}"><input type="hidden" name="action" value="${kind}"><input type="hidden" name="nonce" value="${randomUUID()}"><input type="hidden" name="t" value="${t}"><input type="hidden" name="v" value="${v}">`;
  return `<div class="role-editor-page"><a class="back-link" href="/server?id=${server}&amp;section=Reactionroles">← Zurück zu Reactionroles</a><div class="role-editor-heading"><p class="eyebrow">ROLLENVERGABE · ${esc(g.name)}</p><h1>Reactionroles</h1><p>Mitglieder wählen Rollen über Reaktionen unter einem Embed. Bestehende Panels bleiben aktiv, bis du sie stoppst.</p></div>${note ? `<p role="status" class="notice">${esc(note)}</p>` : ""}<div class="role-editor-grid"><section class="role-editor-preview"><div class="role-editor-art"><img src="/art.png?t=${t}&amp;v=${v}" alt="Banner-Vorschau ${esc(themes[t][0])}"><div><small>EMBED-VORSCHAU</small><strong>${esc(themes[t][0])} · Variante ${v + 1}</strong></div></div><div class="role-theme-select"><h2>Motiv auswählen</h2><div class="role-theme-options">${themes.map(([label], i) => `<a class="${i === t ? "selected" : ""}" href="${base}&amp;t=${i}&amp;v=${v}"><img src="/art.png?t=${i}&amp;v=${v}" alt=""><span>${esc(label)}</span></a>`).join("")}</div><div class="variant-switch"><span>Variante</span>${[0, 1, 2].map((n) => `<a class="${v === n ? "selected" : ""}" href="${base}&amp;t=${t}&amp;v=${n}" aria-label="Variante ${n + 1}">${n + 1}</a>`).join("")}</div></div><p class="role-editor-tip">Das ausgewählte Motiv erscheint als Banner im Rollen-Embed.</p></section><section class="role-editor-form"><h2>Embed einstellen</h2><form method="post">${hidden("roles")}<label class="control">Zielkanal<select name="channel" required><option value="">Textkanal wählen</option>${textChannels.map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join("")}</select></label><label class="control">Titel<input name="title" value="Wähle deine Rollen" maxlength="120" required></label><label class="control">Beschreibung<textarea name="text" rows="4" maxlength="800" required>Reagiere mit dem passenden Emoji. Zum Abwählen entfernst du deine Reaktion.</textarea></label><h3>Reaktionen und Rollen</h3>${roles.length ? Array.from({ length: 5 }, (_, i) => `<div class="role-pair"><label class="control">Emoji ${i + 1}<select name="emoji${i}">${icons.map((icon) => `<option>${icon}</option>`).join("")}</select></label><label class="control">Rolle ${i + 1}<select name="role${i}"><option value="">Keine Rolle</option>${roles.map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join("")}</select></label></div>`).join("") : "<p>Es gibt aktuell keine Rollen, die der Bot sicher vergeben darf. Prüfe Rollenposition und Rechte.</p>"}<label class="switch"><input type="checkbox" name="confirm" required>Embed im gewählten Kanal veröffentlichen</label><button ${roles.length ? "" : "disabled"}>Embed veröffentlichen</button></form></section></div><section class="role-editor-active"><div class="role-editor-heading"><h2>Aktive Panels</h2><p>Das Stoppen beendet neue Rollenzuweisungen. Bereits vergebene Rollen bleiben bestehen.</p></div>${panels.length ? panels.map((x) => `<article class="active-role-panel"><div><strong>Reaktionsrollen-Embed</strong><p><a href="https://discord.com/channels/${server}/${x.ch}/${x.m}">In Discord öffnen ↗</a></p></div><form method="post">${hidden("stop")}<input type="hidden" name="message" value="${x.m}"><button class="btn alt">Panel stoppen</button></form></article>`).join("") : '<p class="empty-state">Noch keine Reactionroles-Panels veröffentlicht.</p>'}</section>${tasks.length ? `<details class="role-task-status"><summary>Letzte Veröffentlichungen</summary>${tasks.map((x) => `<p>${esc(x.status)}</p>`).join("")}</details>` : ""}</div>`;
}
export function studio(g, s, q, note = "") {
  const server = g?.g,
    tab = q.get("tab") || "design",
    base = server ? "/server?id=" + server + "&amp;" : "/studio?",
    t = [1, 2, 3].includes(+q.get("t")) ? +q.get("t") : 0,
    v = [1, 2].includes(+q.get("v")) ? +q.get("v") : 0;
  const cardSettings = server
    ? config(server)
    : { pack: 3, chance0: 55, chance1: 28, chance2: 13, chance3: 4 };
  const name = g?.name || "Kurazai Community";
  if (server && tab === "roles") return rolesEditor(g, s, q, note);
  const nav = `<nav aria-label="Kurazai Studio"><a class="${tab === "design" ? "selected" : ""}" ${tab === "design" ? 'aria-current="page"' : ""} href="${base}tab=design">Server-Designer</a><a class="${tab === "cards" ? "selected" : ""}" ${tab === "cards" ? 'aria-current="page"' : ""} href="${base}tab=cards">Kartengalerie</a>${server ? '<a href="/server?id=' + server + '&amp;section=Reactionroles">Reactionroles-Settings</a><a href="/server?id=' + server + '">Einstellungen</a>' : '<a href="/dashboard">Als Admin anmelden ↗</a>'}</nav>`;
  const hidden = (kind) =>
    `<input type="hidden" name="csrf" value="${s.csrf}"><input type="hidden" name="action" value="${kind}"><input type="hidden" name="nonce" value="${randomUUID()}"><input type="hidden" name="t" value="${t}"><input type="hidden" name="v" value="${v}">`;
  let out = "";
  if (tab === "cards") {
    const records = server ? ranking(server, 20) : [];
    if (server) {
      const currentGame=JSON.parse(g.channels).find(x=>x.id===cardSettings.gameChannel);
      out = `<section class="setup-status ready"><div><strong>Spielmenü · ${currentGame?"# "+esc(currentGame.name):"Noch kein Kanal ausgewählt"}</strong><p>Drop-Einstellungen, Kartenanzeige und Spielort findest du gemeinsam unter Settings → Sammelspiel.</p><a class="btn alt" href="/server?id=${server}&amp;section=Sammelspiel">Sammelspiel einstellen ↗</a></div></section>`;
    }
    out += `<section class="catalog-hero"><div><small>KURAZAI · DAILY COLLECTION</small><h2>Sammelkarten</h2><p>${cards.length} illustrierte Motive in vier Themenwelten. Die Anime-Seltenheit richtet sich nach der Stärke innerhalb der jeweiligen Serie. Ziehe Karten, vervollständige dein persönliches Album und tausche Duplikate mit deiner Community.</p></div><div class="catalog-stats"><span><strong>${cards.length}</strong><small>Motivkarten</small></span><span><strong>4</strong><small>Themenwelten</small></span><span><strong>${cardSettings.pack}</strong><small>Karten pro Pack</small></span></div></section><section class="catalog-leaderboard"><div><small>COMMUNITY · RANGLISTE</small><h2>Sammelrangliste</h2><p>Jedes Motiv zählt einmal. Duplikate bleiben im Album und erhöhen deine Punkte.</p></div>
${records.length ? records.slice(0, 5).map((r, j) => `<article><span class="leader-rank">${String(j + 1).padStart(2, "0")}</span><strong>Discord-Mitglied</strong><span>${r.score.toLocaleString("de-DE")} Punkte</span><small>ID ${esc(r.u)} · ${r.uniqueCount}/${cards.length} Motive</small></article>`).join("") : '<p class="empty-state">Mit <code>/leaderboard</code> kannst du die aktuelle Rangliste in Discord ansehen.</p>'}</section><section class="catalog-collection"><div class="catalog-heading"><div><small>ILLUSTRIERTE SAMMLUNG</small><h2>Alle ${cards.length} Motive</h2><p>Jede Karte zeigt Motiv, Thema und Seltenheit.</p></div><div class="rarity-key">${tiers.map((tier, i) => `<span>${tier} · ${cardSettings["chance" + i]} %</span>`).join("")}</div></div>
<nav>${categories.map((x, j) => '<a href="#cat' + j + '">' + x + "</a>").join("")}</nav>
 ${categories
   .map(
     (x, j) =>
       '<h2 id="cat' +
       j +
       '">' +
       x +
       '</h2><div class="gallery">' +
       cards
         .filter((c) => c.t === j)
         .map(
           (c) =>
             '<a href="/art.png?edition=7&amp;card=' +
             c.id +
             '"><img class="wide" width="300" height="400" loading="lazy" src="/art.png?edition=7&amp;card=' +
             c.id +
             '" alt="' +
             esc(c.name + " · " + c.info) +
             '"></a>',
         )
         .join("") +
       "</div>",
   )
   .join("")}</section>`;
  } else {
    out = `<nav class="chooser">${themes.map(([label], i) => `<a href="${base}tab=${tab === "roles" ? "roles" : "design"}&amp;t=${i}&amp;v=${v}" class="${i === t ? "chosen" : ""}"><img class="wide" src="/art.png?t=${i}&amp;v=${v}" alt="">${label}</a>`).join("")}</nav>`;
    if (tab === "roles" && server) {
      const roles = rolelist(server);
      const panels = db
        .prepare("SELECT * FROM panels WHERE g=? AND active=1")
        .all(server);
      out += `<h2>Reaktionsrollen</h2><p>Reagieren vergibt eine Rolle. Entfernen der Reaktion nimmt sie zurück. Verwende dafür eigene, unprivilegierte Rollen unterhalb von Kurazai. Ein Mitglied kann mehrere wählen.</p>
 <form method="post">${hidden("roles")}<img class="wide" src="/art.png?t=${t}&amp;v=${v}" alt="Embed-Banner">
 <label>Zielkanal<select name="channel" required>${JSON.parse(g.channels)
   .filter((x) => !x.voice)
   .map((x) => '<option value="' + x.id + '">' + esc(x.name) + "</option>")
   .join("")}</select></label>
 <label class="control">Titel<input name="title" value="Wähle deine Rollen" maxlength="120" required></label>
 <label>Beschreibung<textarea name="text" maxlength="800" required>Reagiere mit dem passenden Emoji. Zum Abwählen entfernst du deine Reaktion.</textarea></label>
 ${roles.length ? "" : "<p>Keine geeignete Rolle gefunden. Prüfe Rollenreihenfolge und „Rollen verwalten“.</p>"}
 ${Array.from({ length: 5 }, (_, i) => `<div class="pair"><select aria-label="Emoji ${i + 1}" name="emoji${i}">${icons.map((x, j) => "<option " + (i === j ? "selected" : "") + ">" + x + "</option>").join("")}</select><select name="role${i}" aria-label="Rolle ${i + 1}"><option value="">Rolle auswählen</option>${roles.map((x) => '<option value="' + x.id + '">' + esc(x.name) + "</option>").join("")}</select></div>`).join("")}
 <label class="switch"><input type="checkbox" name="confirm" required>Jetzt im ausgewählten Kanal posten</label><button>Embed veröffentlichen</button></form>
 ${panels.map((x) => `<form method="post">${hidden("stop")}<input type="hidden" name="message" value="${x.m}"><a href="https://discord.com/channels/${server}/${x.ch}/${x.m}">Zum Embed ↗</a><p>Die Nachricht und bereits vergebene Rollen bleiben bestehen.</p><button>Rollenzuweisung stoppen</button></form>`).join("")}`;
    } else {
      out += `<a class="btn alt" href="${base}tab=design&amp;t=${t}&amp;v=${(v + 1) % 3}">Neue Variante · ${v + 1}/3 ↻</a>${preview(t, v, name)}`;
      if (server)
        out += `<form method="post">${hidden("design")}<h2>${themes[t][0]} hinzufügen</h2><p>3 Kategorien, 6 Textkanäle, 3 Talks und 3 farbige Rollen ohne Zusatzrechte. Kurazai postet 3 bebilderte Embeds, einschließlich der Reaktionsrollen. Neue Kanäle übernehmen die allgemeinen Serverrechte. Bestehende Inhalte, Serverbild und Name bleiben unverändert. Pro Theme einmal, bei Abbruch fortsetzbar.</p><label class="switch"><input type="checkbox" required name="confirm">Ich bestätige die Änderungen auf ${esc(name)}.</label><button>Entwurf auf Discord anlegen</button></form>`;
    }
  }
  const tasks = server
    ? db
        .prepare(
          "SELECT kind,status FROM tasks WHERE g=? ORDER BY rowid DESC LIMIT 4",
        )
        .all(server)
    : [];
  return `<div class="panel"><small>KURAZAI STUDIO</small><h1>${esc(name)}</h1>${nav}${note ? '<p role="status">' + esc(note) + "</p>" : ""}${tasks.length ? "<details open><summary>Letzte Aktionen · Seite zum Aktualisieren neu laden</summary>" + tasks.map((x) => "<p>" + (x.kind === "hubs" ? "Kartenkanäle" : x.kind === "design" ? "Design" : "Rollen") + " · " + esc(x.status) + "</p>").join("") + "</details>" : ""}${out}</div>`;
}
export function enqueue(g, f) {
  const kind = f.get("action"),
    t = Number(f.get("t")),
    v = Number(f.get("v")),
    id = f.get("nonce");
  if (
    !/^[a-f0-9-]{36}$/.test(id) ||
    ![0, 1, 2, 3].includes(t) ||
    ![0, 1, 2].includes(v)
  )
    throw Error("Ungültiger Entwurf.");
  if (kind === "stop") {
    db.prepare("UPDATE panels SET active=0 WHERE g=? AND m=?").run(
      g.g,
      f.get("message"),
    );
    return;
  }
  if (!f.has("confirm") || !["design", "roles", "hubs"].includes(kind))
    throw Error("Bestätigung fehlt.");
  const payload = { t, v };
  if (kind === "hubs") {
    const chosen = [];
    for (const k of ["book", "market"]) {
      const x = f.get(k);
      if (
        !["keep", "new", "off"].includes(x) &&
        !JSON.parse(g.channels).some((ch) => !ch.voice && ch.id === x)
      )
        throw Error("Ungültiger Kartenkanal.");
      payload[k] = x === "off" ? null : x;
      const actual = x === "keep" ? hub(g.g, k)?.ch : payload[k];
      if (actual && actual !== "new") chosen.push(actual);
    }
    if (payload.book === "keep" && payload.market === "keep")
      throw Error("Wähle mindestens eine Änderung.");
    if (new Set(chosen).size !== chosen.length)
      throw Error("Bitte zwei verschiedene Kanäle auswählen.");
  }
  if (kind === "roles") {
    const items = [];
    for (let i = 0; i < 5; i++) {
      const role = f.get("role" + i),
        emoji = f.get("emoji" + i);
      if (!role) continue;
      if (
        !icons.includes(emoji) ||
        !rolelist(g.g).some((x) => x.id === role) ||
        items.some((x) => x.role === role || x.emoji === emoji)
      )
        throw Error("Bitte eindeutige, verfügbare Rollen und Emojis wählen.");
      items.push({ role, emoji });
    }
    const channel = f.get("channel"),
      title = f.get("title")?.trim(),
      text = f.get("text")?.trim();
    if (
      !items.length ||
      !title ||
      !text ||
      title.length > 120 ||
      text.length > 800 ||
      !JSON.parse(g.channels).some((x) => !x.voice && x.id === channel)
    )
      throw Error("Kanal, Text und mindestens eine Rolle sind nötig.");
    Object.assign(payload, { channel, title, text, items });
  }
  if (
    db
      .prepare("SELECT 1 FROM tasks WHERE g=? AND status IN ('Wartet','Läuft')")
      .get(g.g)
  )
    throw Error("Bitte warte, bis die aktuelle Aktion fertig ist.");
  db.prepare("INSERT OR IGNORE INTO tasks VALUES(?,?,?,?,?)").run(
    id,
    g.g,
    kind,
    JSON.stringify(payload),
    "Wartet",
  );
}
