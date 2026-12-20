import { groups, readOptions, defaults, normalizeDashboardSection, cardSettingKeys } from "./options.js";
import { db, keys, config, save, checkChannels } from "./core.js";
import { authorize } from "./twitch.js";
import { createHash } from "node:crypto";
import { cards } from "./cards.js";
import { enqueueRoles, rolesPayload } from "./roles.js";
import { enqueueGamePanel } from "./card-game.js";
import { randomUUID } from "node:crypto";
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const version = (c) =>
  createHash("sha256").update(JSON.stringify(c)).digest("hex");
const visibleKeys = (name, opts) => name === "Sammelspiel" ? cardSettingKeys : Object.keys(opts);
const href = (g, section) =>
  `/server?id=${g.g}${section ? "&amp;section=" + encodeURIComponent(section) : ""}`;
const nav = (g, active) =>
  `<nav class="server-primary"><a class="${active === "design" ? "selected" : ""}" href="${href(g, "Designtemplates")}"><span class="nav-icon">✦</span><strong>Designtemplates</strong><small>Vorschau, Themes und Serveraufbau</small></a><a class="${active === "settings" ? "selected" : ""}" href="${href(g, "Settings")}"><span class="nav-icon">⚙</span><strong>Settings</strong><small>Alle Botfunktionen konfigurieren</small></a><a class="${active === "logs" ? "selected" : ""}" href="${href(g, "Logs")}"><span class="nav-icon">▤</span><strong>Logs</strong><small>Ereignisse und Änderungen</small></a></nav>`;
export function home(g, s, note = "") {
  const c = config(g.g),
    pending = [];
  if (!c.join)
    pending.push({
      label: "Join to Create · Startkanal wählen oder deaktivieren",
      section: "Join to Create",
    });
  if (!c.count)
    pending.push({
      label: "Mitgliederzähler · Kanal wählen oder deaktivieren",
      section: "Mitgliederzähler",
    });
  if (!c.logs)
    pending.push({
      label: "Ereignisprotokoll · Logkanal wählen oder deaktivieren",
      section: "Ereignisprotokoll",
    });
  if (!c.live)
    pending.push({
      label: "Twitch · Ankündigungskanal wählen oder deaktivieren",
      section: "Twitch",
    });
  if (c.live && (!c.twitch.length || !keys(g.g)))
    pending.push({
      label: "Twitch · App-Zugang und Streamer eintragen",
      section: "Twitch",
    });
  if (!c.gameChannel)
    pending.push({
      label: "Sammelspiel-Menü · Kanal auswählen",
      section: "Sammelspiel",
    });
  if (!c.topChannel)
    pending.push({
      label:
        "XP-Ranglisten-Embed · Kanal wählen (Aktualisierung alle 30 Minuten)",
      section: "Level & XP",
    });
  const status = pending.length
    ? `<section class="setup-status"><div><strong>${pending.length} Einrichtung${pending.length === 1 ? " offen" : "en offen"}</strong><p>Öffne einen Punkt, um die passende Einstellung direkt zu bearbeiten.</p></div><ul>${pending.map((x) => `<li><a href="${href(g, x.section)}">${esc(x.label)} →</a></li>`).join("")}</ul></section>`
    : `<section class="setup-status ready"><strong>Alle Kanäle sind zugeordnet.</strong><p>Weitere Optionen findest du in den Settings.</p></section>`;
  return `<div class="server-home"><a href="/dashboard">← Serverübersicht</a><p class="eyebrow">SERVER DASHBOARD</p><h1>${esc(g.name)}</h1>${note ? `<p role="status">${esc(note)}</p>` : ""}<p>Wähle einen Bereich, um deinen Kurazai-Bot einzurichten.</p>${nav(g, "")}<section class="server-summary"><span>🤖</span><div><strong>Kurazai ist verbunden</strong><p>XP, Karten, Sprachkanäle und Benachrichtigungen verwaltest du hier.</p></div></section>${status}</div>`;
}
function field(k, [label, v, min, max], x, channels, roles, reactionRoles = roles) {
  const wrap = (input) =>
    `<label class="control ${["exclude", "logExclude", "hiddenCards", "welcomeMessage", "leaveMessage", "welcomeBotMessage", "leaveBotMessage"].includes(k) ? "control-wide" : ""}">${esc(label)}${input}</label>`;
  if (typeof v === "boolean")
    return `<label class="switch"><input type="checkbox" name="${k}" ${x ? "checked" : ""}>${esc(label)}</label>`;
  if (typeof v === "number")
    return wrap(
      `<input type="number" name="${k}" min="${min}" max="${max}" value="${x}" required>`,
    );
  if (k === "joinRole")
    return wrap(
      `<select name="${k}"><option value="">Keine Joinrolle</option>${roles
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name, "de"))
        .map((role) => `<option value="${esc(role.id)}" ${role.id === x ? "selected" : ""}>${esc(role.name)}</option>`)
        .join("")}</select><small class="field-help">Nur Rollen, die Kurazai sicher vergeben kann, werden angeboten.</small>`,
    );
  if (/^role[0-4]$/.test(k))
    return wrap(`<select name="${k}"><option value="">Keine Rolle</option>${reactionRoles.slice().sort((a,b)=>a.name.localeCompare(b.name,"de")).map(role=>`<option value="${esc(role.id)}" ${role.id===x?"selected":""}>${esc(role.name)}</option>`).join("")}</select>`);
  if (/^roleEmoji[0-4]$/.test(k))
    return wrap(`<input type="text" name="${k}" maxlength="40" value="${esc(x)}" required>`);
  if(k==="dropTimezone"){
    let zones=typeof Intl.supportedValuesOf==="function"?Intl.supportedValuesOf("timeZone"):[];
    if(!zones.length)zones=["Etc/UTC","Europe/Berlin","Europe/London","America/New_York","America/Los_Angeles","Asia/Tokyo","Australia/Sydney"];
    if(x&&!zones.includes(x))zones.push(x);
    zones.sort((a,b)=>a.localeCompare(b,"de"));
    return wrap(`<select name="dropTimezone">${zones.map(zone=>`<option value="${esc(zone)}" ${zone===x?"selected":""}>${esc(zone.replaceAll("_"," ").replace("/"," / "))}</option>`).join("")}</select><small class="field-help">Drop-Zeiten werden nach der lokalen Zeitzone einschließlich Sommerzeit berechnet.</small>`);
  }
  if (v === null || ["exclude", "logExclude", "hiddenCards"].includes(k)) {
    const multi = Array.isArray(v),
      opts =
        multi && k === "hiddenCards"
          ? cards.map((c) => ({
              id: String(c.id),
              name: `#${c.id} ${c.name} · ${c.info}`,
              voice: false,
            }))
          : channels;
    const eligible = opts.filter((ch) =>
      multi
        ? k === "hiddenCards" ||
          k === "logExclude" ||
          k === "exclude" ||
          !ch.voice
        : ch.voice === (min === "voice"),
    );
    if (!multi) {
      const current = eligible.find((ch) => ch.id === x),
        value = current ? `#${current.name} [${current.id}]` : x || "",
        help =
          k === "topChannel"
            ? "Kanalnamen eintippen und den passenden Vorschlag wählen. Text- und Ankündigungskanäle, die Kurazai sehen kann, werden angeboten."
            : "Kanalnamen eintippen und den passenden Vorschlag wählen. Angezeigt werden Kanäle, die Kurazai sehen kann.";
      return wrap(
        `<input type="text" name="${k}" list="${k}-channels" value="${esc(value)}" placeholder="Kanal suchen …" autocomplete="off"><datalist id="${k}-channels">${eligible.map((ch) => `<option value="${esc(`#${ch.name} [${ch.id}]`)}" label="${ch.voice ? "♫" : "#"} ${esc(ch.name)} · ${ch.id}"></option>`).join("")}</datalist><small class="field-help">${help}</small>`,
      );
    }
    return wrap(
      `<select name="${k}" ${multi ? 'multiple size="6"' : ""}>${multi ? "" : '<option value="">Aus</option>'}${eligible.map((ch) => `<option value="${esc(ch.id)}" ${(multi ? x.includes(ch.id) : x === ch.id) ? "selected" : ""}>${ch.voice ? "♫" : "#"} ${esc(ch.name)}</option>`).join("")}</select>${multi ? "<small>Mehrfachauswahl mit Strg oder ⌘</small>" : ""}`,
    );
  }
  if (k === "twitch")
    return wrap(
      `<textarea name="${k}" rows="4" maxlength="2700">${esc(x.join(", "))}</textarea>`,
    );
  if (["announcement", "welcomeMessage", "leaveMessage", "welcomeBotMessage", "leaveBotMessage"].includes(k) || k.endsWith("Text"))
    return wrap(
      `<textarea name="${k}" rows="3" maxlength="${min}" required>${esc(x)}</textarea>`,
    );
  return wrap(
    `<input type="text" name="${k}" maxlength="${min}" required value="${esc(x)}">`,
  );
}
function renderGroup(name, opts, c, channels, roles, bannerFiles = {}, guildId = "") {
  if (name === "Reactionroles") {
    const image = bannerFiles.roles, safeRoles = JSON.parse(db.prepare("SELECT items FROM rolelist WHERE g=?").get(guildId)?.items || "[]");
    const emojiRows=Array.from({length:5},(_,i)=>{const file=db.prepare("SELECT name FROM member_banners WHERE g=? AND kind=?").get(guildId,`roleEmoji${i}`);return `<div class="role-pair">${field(`roleEmoji${i}`,opts[`roleEmoji${i}`],c[`roleEmoji${i}`],channels,roles)}${field(`role${i}`,opts[`role${i}`],c[`role${i}`],channels,roles,safeRoles)}<label class="control control-wide">Eigenes Emoji für diese Rolle (PNG, JPG oder GIF, bis 256 KB)<input type="file" name="roleEmoji${i}File" accept="image/png,image/jpeg,image/gif"></label>${file?`<small class="field-help control-wide">Emoji-Datei gespeichert: ${esc(file.name)}. Sie wird beim Senden zum Server-Emoji.</small>`:""}</div>`;}).join("");
    return `<section class="settings-subgroup"><div class="controls controls-stack">${["rolesActive","removeRole"].map(k=>field(k,opts[k],c[k],channels,roles)).join("")}</div><div class="subgroup-heading"><h3>Embed-Inhalt</h3><p>Das Embed nutzt dieselbe klare Struktur wie die XP-Rangliste. Lade ein eigenes Banner hoch, das im unteren Bildbereich erscheint.</p></div><div class="controls controls-stack">${["roleChannel","roleTitle","roleText"].map(k=>field(k,opts[k],c[k],channels,roles)).join("")}<div class="banner-upload control-wide"><label class="control">Eigenes Embed-Bild (PNG oder JPG, bis 4 MB)<input type="file" name="rolesBannerFile" accept="image/png,image/jpeg"></label><small class="field-help">${image?`Aktuelle Datei: ${esc(image.name)}`:"Noch kein eigenes Bild. Das Embed erscheint ohne Banner."} Empfohlen sind 1200 × 480 Pixel.</small>${image?'<label class="switch"><input type="checkbox" name="removeRolesBanner">Eigenes Embed-Bild entfernen</label>':''}</div></div></section><section class="settings-subgroup separated"><div class="subgroup-heading"><h3>Reaktionen und Rollen</h3><p>Wähle pro Zeile ein Emoji und eine Rolle. Eigene Bilddateien werden beim Senden als Discord-Emojis angelegt. Der Bot braucht dafür „Emojis und Sticker verwalten“.</p></div><div class="controls controls-stack">${emojiRows}<button class="btn primary" type="submit" name="publishRoles" value="1">Reactionrole-Embed speichern und senden</button></div></section>`;
  }
  if (name === "Sammelspiel") {
    const sections = [
      ["Spielort", "Wähle den Channel für das Sammelspiel-Menü. Mit dem Button veröffentlichst oder aktualisierst du das Menü direkt in Discord.", ["gameChannel"]],
      ["Daily Drops", "Lege lokale Drop-Zeiten, Kartenanzahl, Themen und Seltenheitschancen fest.", ["pack", "pool0", "pool1", "pool2", "pool3", "hiddenCards", "chance0", "points0", "chance1", "points1", "chance2", "points2", "chance3", "points3"]],
      ["Kartenanzeige", "Bestimme, ob fehlende Motive im Sammelbuch benannt werden und wie viele Plätze die Kartenrangliste zeigt.", ["showMissing", "cardTop"]],
    ];
    return sections
      .map(
        ([title, description, fields], i) =>
          `<section class="settings-subgroup ${i ? "separated" : ""}"><div class="subgroup-heading"><h3>${esc(title)}</h3><p>${esc(description)}</p></div>${title==="Daily Drops"?`<div class="drop-schedule"><div class="drop-schedule-zone">${field("dropTimezone",opts.dropTimezone,c.dropTimezone,channels,roles)}</div><div class="drop-times-heading"><strong>Drop-Zeiten</strong><span data-drop-time-count>${c.dropTimes.length} von 24</span></div><div class="drop-time-list" data-drop-time-list>${c.dropTimes.map(time=>`<div class="drop-time-row"><label class="control">Uhrzeit<input type="time" name="dropTimes" value="${esc(time)}" required></label><button class="btn alt" type="button" data-remove-drop-time aria-label="Drop-Zeit entfernen">Entfernen</button></div>`).join("")}</div><button class="btn alt" type="button" data-add-drop-time>＋ Weitere Drop-Zeit</button><small class="field-help">Jede Uhrzeit startet ein eigenes Drop-Fenster. Maximal 24 Drop-Zeiten täglich.</small><template data-drop-time-template><div class="drop-time-row"><label class="control">Uhrzeit<input type="time" name="dropTimes" value="12:00" required></label><button class="btn alt" type="button" data-remove-drop-time aria-label="Drop-Zeit entfernen">Entfernen</button></div></template></div>`:""}<div class="controls controls-stack">${fields
            .map((k) => field(k, opts[k], c[k], channels, roles))
            .join("")}${title==="Spielort"?'<button class="btn" type="submit" name="publishGame" value="1">Sammelspiel-Menü speichern und senden</button>':''}</div></section>`,
      )
      .join("") + `<a class="btn alt" href="/server?id=${guildId}&amp;tab=cards">Kartengalerie öffnen ↗</a>`;
  }
  if (name === "Join/Leave-Settings")
    return [
      ["Welcome", "Eigener Kanal, Botnachricht über dem Embed und Embedtext für neue Mitglieder. {user} wird in der Botnachricht erwähnt. Die Joinrolle gilt nur für Welcome.", ["welcomeEnabled", "welcomeChannel", "joinRole", "welcomeBotMessage", "welcomeMessage", "welcomeBanner"]],
      ["Leave", "Eigener Kanal, Botnachricht über dem Embed und Embedtext für Mitglieder, die den Server verlassen.", ["leaveEnabled", "leaveChannel", "leaveBotMessage", "leaveMessage", "leaveBanner"]],
    ]
      .map(
        ([title, description, fields], i) =>
          `<section class="settings-subgroup ${i ? "separated" : ""}"><div class="subgroup-heading"><h3>${esc(title)}</h3><p>${esc(description)}</p></div><div class="controls controls-stack">${fields.map((k) => field(k, opts[k], c[k], channels, roles)).join("")}${bannerUpload(title.toLowerCase(), bannerFiles[title.toLowerCase()])}</div></section>`,
      )
      .join("");
  if (name === "JoinToCreate") {
    const primary = ["join", "roomName", "limit", "delay", "talkBitrate"];
    return `<section class="settings-subgroup"><div class="subgroup-heading"><h3>Erster Startkanal</h3><p>Diese Einstellungen gelten für den vorhandenen JoinToCreate.</p></div><div class="controls controls-stack">${primary.map((k) => field(k, opts[k], c[k], channels, roles)).join("")}</div></section><section class="settings-subgroup separated"><div class="subgroup-heading"><h3>Weitere Startkanäle</h3><p>Jeder zusätzliche Startkanal bekommt eigene Einstellungen für Raumname, Personenlimit, Löschzeit und Bitrate.</p></div><div class="join-route-list" id="join-route-list">${(c.extraJoins || []).map((route) => joinRoute(route, channels)).join("")}</div><template id="join-route-template">${joinRoute(null, channels)}</template><button type="button" class="btn alt" id="add-join-route">＋ Weiteren JoinToCreate hinzufügen</button><small class="field-help" id="join-route-help">Bis zu 20 zusätzliche Startkanäle.</small></section><script src="/join-settings.js" defer></script>`;
  }
  if (name !== "Level & XP")
    return Object.entries(opts)
      .map(([k, spec]) => field(k, spec, c[k], channels, roles))
      .join("");
  const sections = [
    [
      "Chat-XP",
      "XP für normale Nachrichten. Die Pause verhindert XP durch Nachrichtenspam.",
      ["chat", "chatXP", "cooldown"],
    ],
    [
      "Talk-XP",
      "XP pro aktiver Gesprächsminute. Die Mindestanzahl zählt berechtigte Personen im Sprachkanal.",
      ["voice", "voiceXP", "minimum", "deaf", "muted"],
    ],
    [
      "Level & Rangliste",
      "Der gewählte Textkanal erhält ein XP-Ranglisten-Embed. Kurazai aktualisiert es alle 30 Minuten. Der Level-Faktor bestimmt die Level-Schwellen.",
      ["base", "topSize", "topChannel"],
    ],
    [
      "Gemeinsame XP-Ausnahmen",
      "Diese Kanäle erhalten weder Chat- noch Talk-XP.",
      ["exclude"],
    ],
  ];
  return sections
    .map(
      ([title, description, fields], i) =>
        `<section class="settings-subgroup ${i ? "separated" : ""}"><div class="subgroup-heading"><h3>${esc(title)}</h3><p>${esc(description)}</p></div><div class="controls controls-stack">${fields
          .map((k) => field(k, opts[k], c[k], channels, roles))
          .join("")}</div></section>`,
    )
    .join("");
}
function joinRoute(route, channels) {
  const channel = channels.find((ch) => ch.id === route?.channel),
    channelValue = channel ? `#${channel.name} [${channel.id}]` : "";
  return `<div class="join-route-card" data-join-route><div class="controls controls-stack"><label class="control">Zusätzlicher Startkanal<input type="text" name="extraJoinChannel" list="join-channels" value="${esc(channelValue)}" placeholder="Sprachkanal suchen …" autocomplete="off"><small class="field-help">Kanalnamen eintippen und einen Sprachkanal aus den Vorschlägen wählen.</small></label><label class="control">Raumname<input type="text" name="extraRoomName" maxlength="65" required value="${esc(route?.roomName || "🎙・{name}")}"></label><label class="control">Personenlimit<input type="number" name="extraLimit" min="0" max="99" required value="${route?.limit ?? 0}"></label><label class="control">Leeren Raum löschen nach Sekunden<input type="number" name="extraDelay" min="1" max="600" required value="${route?.delay ?? 4}"></label><label class="control">Bitrate in kbit/s<input type="number" name="extraBitrate" min="8" max="96" required value="${route?.talkBitrate ?? 64}"></label><button type="button" class="btn alt" data-remove-join>Startkanal entfernen</button></div></div>`;
}
function bannerUpload(kind, current) {
  const prefix = kind === "welcome" ? "Welcome" : "Leave";
  return `<div class="banner-upload control-wide"><label class="control">Eigenes ${prefix}-Bannerbild (PNG oder JPG, bis 4 MB)<input type="file" name="${kind}BannerFile" accept="image/png,image/jpeg"></label><small class="field-help">${current ? `Aktuelle Datei: ${esc(current.name)}` : "Noch kein eigenes Banner hochgeladen. Das Standarddesign wird verwendet."} Empfohlen sind 1200 × 480 Pixel.</small>${current ? `<label class="switch"><input type="checkbox" name="remove${prefix}Banner">Eigenes ${prefix}-Banner entfernen</label>` : ""}</div>`;
}
export function render(g, s, note = "", section = null) {
  const channels = JSON.parse(g.channels),
    c = config(g.g),
    roles = JSON.parse(
      db.prepare("SELECT items FROM join_rolelist WHERE g=?").get(g.g)?.items || "[]",
    ),
    bannerFiles = Object.fromEntries(
      db.prepare("SELECT kind,name FROM member_banners WHERE g=?").all(g.g).map((row) => [row.kind, row]),
    ),
    selected = groups.filter(
      ([name]) =>
        !section ||
        section === "all" ||
        name === section ||
        (name === "Logs" && section === "Log-Einstellungen"),
    );
  const keysNow = keys(g.g),
    auth = `<div class="credential-box full"><strong>Twitch API · ${keysNow ? "verbunden" : "Zugang fehlt"}</strong><p>Trage eine Twitch-App ein. Die Daten werden geprüft und sicher gespeichert.</p><a href="https://dev.twitch.tv/console/apps" target="_blank" rel="noopener">Twitch-Konsole ↗</a><label class="control">Client ID<input name="client" autocomplete="off"></label><label class="control">Client Secret<input type="password" name="secret" autocomplete="new-password"></label><label class="switch"><input type="checkbox" name="remove">Twitch-Zugang entfernen</label></div>`;
  const sectionName = (name) => (name === "Logs" ? "Log-Einstellungen" : name);
  const settingsNav = groups
    .map(
      ([name, , opts], i) =>
        `<a class="setting-link ${section === name || section === sectionName(name) ? "selected" : ""}" href="${href(g, sectionName(name))}"><span>${esc(name)}</span><small>${visibleKeys(name,opts).length} Einstellungen</small></a>`,
    )
    .join("");
  const activeRolePanels = db.prepare("SELECT m,ch FROM panels WHERE g=? AND active=1 ORDER BY rowid DESC").all(g.g);
  const rolePanelSection = `<section class="settings-card"><div class="section-heading"><span class="eyebrow">REACTIONROLES · DISCORD</span><h2>Aktive Embeds</h2><p>Hier kannst du ein bestehendes Panel direkt in Discord öffnen oder die Reaktionszuweisung stoppen.</p></div>${activeRolePanels.length ? activeRolePanels.map((x)=>`<article class="active-role-panel"><a href="https://discord.com/channels/${g.g}/${x.ch}/${x.m}">Embed in Discord öffnen ↗</a><form method="post"><input type="hidden" name="csrf" value="${s.csrf}"><input type="hidden" name="action" value="stop"><input type="hidden" name="nonce" value="${randomUUID()}"><input type="hidden" name="t" value="0"><input type="hidden" name="v" value="0"><input type="hidden" name="message" value="${x.m}"><button class="btn alt">Reaktionszuweisung stoppen</button></form></article>`).join("") : '<p class="empty-state">Noch keine Reactionrole-Panels veröffentlicht.</p>'}</section>`;
  const top = `<a href="${href(g)}">← Serverübersicht</a><h1>${esc(g.name)}</h1>${nav(g, "settings")}`;
  return `<div class="settings-page">${top}<div class="settings-layout"><aside class="settings-sidebar"><div class="settings-sidebar-title"><span class="nav-icon">⚙</span><div><h2>Settings</h2><small>Server konfigurieren</small></div></div><label class="settings-search">Einstellungen durchsuchen<input id="settings-search" type="search" placeholder="XP, Kanal, Nachricht …" autocomplete="off"></label><a class="setting-link ${!section || section === "all" ? "selected" : ""}" href="${href(g, "Settings")}"><span>Alle Einstellungen</span><small>Übersicht</small></a>${settingsNav}<div class="settings-sidebar-divider"></div><a class="setting-link" href="/server?id=${g.g}&amp;tab=cards"><span>Kartengalerie</span><small>Alle Motive ansehen</small></a></aside><div class="settings-main"><div class="settings-toolbar"><div><span class="eyebrow">SERVER-KONFIGURATION</span><h2>${section ? esc(section) : "Alle Einstellungen"}</h2></div><p>Änderungen werden nur für <strong>${esc(g.name)}</strong> gespeichert.</p></div>${note ? `<p role="status" class="notice">${esc(note)}</p>` : ""}<form method="post" enctype="multipart/form-data" autocomplete="off" data-settings-form><input type="hidden" name="csrf" value="${s.csrf}"><input type="hidden" name="version" value="${version(c)}"><input type="hidden" name="section" value="${esc(section || "all")}">${selected
    .map(
        ([name, hint, opts], i) =>
        `<section class="settings-card"><div class="section-heading"><span class="eyebrow">BOT-MODUL · ${String(i + 1).padStart(2, "0")}</span><h2>${esc(name)}</h2><p>${esc(hint)}</p></div>${renderGroup(name, opts, c, channels, roles, bannerFiles, g.g)}${opts.twitch ? `<div class="controls">${auth}</div>` : ""}</section>`,
    )
      .join(
      "",
    )}<div class="save-bar"><span class="save-state" id="save-state" aria-live="polite">Keine Änderungen</span><button class="btn alt" type="reset" data-reset-settings disabled>Verwerfen</button><button type="submit" data-save-settings disabled>Änderungen speichern</button></div></form>${!section || section === "all" || section === "Reactionroles" ? rolePanelSection : ""}</div></div><script src="/dashboard-ui.js" defer></script></div>`;
}
export async function apply(g, form, fallbackSection = null) {
  const requested = form.get("section"),
    scope = (value) =>
      !value || ["all", "settings"].includes(value.trim().toLowerCase())
        ? "all"
        : normalizeDashboardSection(value),
    normalized = scope(requested) || scope(fallbackSection),
    section = normalized,
    selected = groups.filter(
      ([name]) =>
        section === "all" ||
        section === name ||
        (name === "Logs" && section === "Log-Einstellungen"),
    );
  if (!selected.length)
    throw Error(
      `Unbekannte Settings-Seite${requested ? ` (${String(requested).slice(0, 60)})` : ""}.`,
    );
  const channels = JSON.parse(g.channels),
    roles = JSON.parse(
      db.prepare("SELECT items FROM join_rolelist WHERE g=?").get(g.g)?.items || "[]",
    ),
    reactionRoles = JSON.parse(
      db.prepare("SELECT items FROM rolelist WHERE g=?").get(g.g)?.items || "[]",
    ),
    before = config(g.g),
    merged = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...defaults(), ...before })) {
    const active = selected.some(([name, , options]) => visibleKeys(name,options).includes(key));
    if (active && typeof value === "boolean") {
      if (form.has(key)) merged.set(key, "on");
    } else if (active && form.has(key))
      for (const item of form.getAll(key)) merged.append(key, item);
    else if (typeof value === "boolean") {
      if (value) merged.set(key, "on");
    } else if (Array.isArray(value))
      for (const item of value) merged.append(key, item);
    else if (value !== null && value !== undefined)
      merged.set(key, String(value));
  }
  for (const [key, value] of Object.entries(defaults())) {
    if (value !== null) continue;
    const raw = merged.get(key)?.trim();
    if (/^role[0-4]$/.test(key)) {
      if (raw && !reactionRoles.some((role) => role.id === raw))
        throw Error("Bitte eine sicher vergebbare Reactionrole auswählen.");
      merged.set(key, raw || "");
      continue;
    }
    if (key === "joinRole") {
      if (!raw) {
        merged.set(key, "");
        continue;
      }
      if (!roles.some((role) => role.id === raw))
        throw Error("Bitte eine verfügbare Joinrolle auswählen.");
      continue;
    }
    if (!raw) {
      merged.set(key, "");
      continue;
    }
    const channel = channels.find(
      (ch) => ch.id === raw || raw === `#${ch.name} [${ch.id}]`,
    );
    if (!channel)
      throw Error("Bitte einen Kanal aus den Vorschlägen auswählen.");
    merged.set(key, channel.id);
  }
  const parsed = readOptions(merged, channels);
  if (selected.some(([, , options]) => Object.hasOwn(options, "extraJoins"))) {
    const channelValues = form.getAll("extraJoinChannel"),
      nameValues = form.getAll("extraRoomName"),
      limitValues = form.getAll("extraLimit"),
      delayValues = form.getAll("extraDelay"),
      bitrateValues = form.getAll("extraBitrate");
    if (channelValues.length > 20)
      throw Error("Es sind höchstens 20 zusätzliche JoinToCreate-Kanäle möglich.");
    parsed.extraJoins = channelValues.flatMap((raw, i) => {
      const value = raw.trim();
      if (!value) return [];
      const channel = channels.find(
        (ch) => ch.voice && (ch.id === value || value === `#${ch.name} [${ch.id}]`),
      );
      if (!channel)
        throw Error("Bitte für jeden zusätzlichen JoinToCreate einen Sprachkanal aus den Vorschlägen wählen.");
      return [{
        channel: channel.id,
        roomName: nameValues[i]?.trim() || "",
        limit: /^\d+$/.test(limitValues[i] || "") ? Number(limitValues[i]) : NaN,
        delay: /^\d+$/.test(delayValues[i] || "") ? Number(delayValues[i]) : NaN,
        talkBitrate: /^\d+$/.test(bitrateValues[i] || "") ? Number(bitrateValues[i]) : NaN,
      }];
    });
  }
  const c = { ...before };
  for (const [name, , options] of selected)
    for (const key of visibleKeys(name,options)) c[key] = parsed[key];
  checkChannels(c, channels);
  const client = form.get("client")?.trim(),
    secret = form.get("secret")?.trim();
  const bannerUpdates = ["welcome", "leave", "roles"].map((kind) => {
    const prefix = kind === "welcome" ? "Welcome" : kind === "leave" ? "Leave" : "Roles",
      upload = form.uploads?.get(kind + "BannerFile"),
      remove = form.has("remove" + prefix + "Banner");
    if (upload && remove)
      throw Error(`Bitte ${prefix}-Banner hochladen oder entfernen.`);
    if (!upload) return { kind, remove };
    const { data, type } = upload;
    if (!Buffer.isBuffer(data) || data.length > 4 * 1024 * 1024)
      throw Error(`${prefix}-Banner darf höchstens 4 MB groß sein.`);
    let mime, width, height;
    if (
      data.length >= 24 &&
      data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    ) {
      mime = "image/png";
      width = data.readUInt32BE(16);
      height = data.readUInt32BE(20);
    } else if (data.length >= 4 && data[0] === 255 && data[1] === 216 && data[2] === 255) {
      mime = "image/jpeg";
      for (let offset = 2; offset + 8 < data.length; ) {
        if (data[offset] !== 255) { offset++; continue; }
        while (data[offset] === 255) offset++;
        const marker = data[offset++];
        if ([0xd8, 0xd9, 0x01].includes(marker) || (marker >= 0xd0 && marker <= 0xd7)) continue;
        const segmentLength = data.readUInt16BE(offset);
        if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
          height = data.readUInt16BE(offset + 3);
          width = data.readUInt16BE(offset + 5);
          break;
        }
        if (segmentLength < 2) break;
        offset += segmentLength;
      }
    }
    if (!mime || (type && type !== mime))
      throw Error(`${prefix}-Bild muss eine gültige PNG- oder JPG-Datei sein.`);
    if (!width || !height || width > 5000 || height > 2500 || width * height > 8_000_000)
      throw Error(`${prefix}-Banner hat ungültige oder zu große Bildabmessungen.`);
    return { kind, upload: { ...upload, type: mime } };
  });
  const emojiUpdates=Array.from({length:5},(_,i)=>{
    const kind=`roleEmoji${i}`,upload=form.uploads?.get(kind+"File");
    if(!upload)return {kind,upload:null};
    const data=upload.data;
    if(!Buffer.isBuffer(data)||data.length>256*1024)throw Error("Eigene Reactionrole-Emojis dürfen höchstens 256 KB groß sein.");
    const mime=data.length>=8&&data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?"image/png":data.length>=3&&data[0]===255&&data[1]===216&&data[2]===255?"image/jpeg":data.length>=6&&["GIF87a","GIF89a"].includes(data.subarray(0,6).toString("ascii"))?"image/gif":null;
    if(!mime||(upload.type&&upload.type!==mime))throw Error("Reactionrole-Emojis müssen gültige PNG-, JPG- oder GIF-Dateien sein.");
    return {kind,upload:{...upload,type:mime}};
  });
  let pair;
  if (form.has("remove")) {
    if (client || secret)
      throw Error("Zugang entweder ersetzen oder entfernen.");
    pair = null;
  } else if (client || secret) {
    if (
      !client ||
      !secret ||
      !/^\w{5,120}$/.test(client) ||
      !/^[\w-]{5,160}$/.test(secret)
    )
      throw Error("Bitte beide Twitch-Felder korrekt ausfüllen.");
    pair = { client, secret };
    await authorize(pair).catch(() => {
      throw Error("Twitch-Zugangsdaten wurden abgelehnt.");
    });
  }
  if (form.get("version") !== version(before))
    throw Error("Konfiguration wurde inzwischen geändert. Bitte neu laden.");
  if (form.has("publishRoles")) rolesPayload(g.g, c);
  if(form.has("publishGame")&&!selected.some(([name])=>name==="Sammelspiel"))throw Error("Das Sammelspiel-Menü kann nur in den Sammelspiel-Settings gesendet werden.");
  save(g.g, c, pair);
  if (bannerUpdates.some((item) => item.upload || item.remove)||emojiUpdates.some(item=>item.upload)) {
    db.exec("BEGIN IMMEDIATE");
    try {
      for (const item of bannerUpdates) {
        if (item.remove)
          db.prepare("DELETE FROM member_banners WHERE g=? AND kind=?").run(g.g, item.kind);
        else if (item.upload)
          db.prepare("INSERT OR REPLACE INTO member_banners VALUES(?,?,?,?,?,?)").run(
            g.g,
            item.kind,
            item.upload.type,
            item.upload.name || `${item.kind}-banner`,
            item.upload.data,
            Date.now(),
          );
      }
      for(const item of emojiUpdates)if(item.upload)db.prepare("INSERT OR REPLACE INTO member_banners VALUES(?,?,?,?,?,?)").run(g.g,item.kind,item.upload.type,item.upload.name||item.kind,item.upload.data,Date.now());
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  if (form.has("publishRoles")) enqueueRoles(g.g, c);
  if(form.has("publishGame"))enqueueGamePanel(g.g,c.gameChannel);
}
