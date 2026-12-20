export const groups = [
  [
    "General",
    "Schaltet die Botfunktionen dieses Servers gemeinsam ein oder aus. Das Dashboard bleibt immer erreichbar.",
    {
      botEnabled: ["Kurazai auf diesem Server aktiv", true],
    },
  ],
  [
    "Join/Leave-Settings",
    "Welcome und Leave haben eigene Kanäle. Botnachricht und Embedtext sind getrennt. Nutze {user}, {server} und {usercount}.",
    {
      welcomeEnabled: ["Willkommensnachricht aktiv", true],
      leaveEnabled: ["Abschiedsnachricht aktiv", true],
      welcomeChannel: ["Welcome-Kanal", null, "text"],
      welcomeBotMessage: ["Welcome-Botnachricht über dem Embed", "Hallo {user}, du bist der {usercount}. Member!", 700, ""],
      welcomeMessage: ["Welcome-Embednachricht im Banner", "Willkommen auf {server}!", 700, ""],
      welcomeBanner: ["Welcome-Banner mit Profilbild und Nachricht", true],
      leaveChannel: ["Leave-Kanal", null, "text"],
      leaveBotMessage: ["Leave-Botnachricht über dem Embed", "{user} hat den Server verlassen.", 700, ""],
      leaveMessage: ["Leave-Embednachricht im Banner", "Auf Wiedersehen von {server}!", 700, ""],
      leaveBanner: ["Leave-Banner mit Profilbild und Nachricht", true],
      joinRole: ["Joinrolle", null, "role"],
    },
  ],
  [
    "Membercounter",
    "Der ausgewählte Sprachkanal wird umbenannt. {anzahl} steht für die gezählten Mitglieder.",
    {
      countBots: ["Bots mitzählen", true],
      count: ["Zählerkanal", null, "voice"],
      counter: ["Kanalname", "Mitglieder · {anzahl}", 70, "{anzahl}"],
      countTime: ["Aktualisierung in Minuten", 6, 6, 1440],
    },
  ],
  [
    "Reactionroles",
    "Konfiguriere Embed, Bild und Rollen direkt hier. Veröffentlichung erfolgt nach Bestätigung im ausgewählten Kanal.",
    {
      rolesActive: ["Reaktionsrollen aktiv", true],
      removeRole: ["Bei entfernter Reaktion Rolle abnehmen", true],
      roleChannel: ["Zielkanal für das Reactionrole-Embed", null, "text"],
      roleTitle: ["Embed-Titel", "Wähle deine Rollen", 120, ""],
      roleText: ["Embed-Text", "Reagiere mit dem passenden Emoji. Zum Abwählen entfernst du deine Reaktion.", 800, ""],
      roleEmoji0: ["Emoji 1", "💜", 40, ""], role0: ["Rolle 1", null, "role"],
      roleEmoji1: ["Emoji 2", "⭐", 40, ""], role1: ["Rolle 2", null, "role"],
      roleEmoji2: ["Emoji 3", "🌙", 40, ""], role2: ["Rolle 3", null, "role"],
      roleEmoji3: ["Emoji 4", "🎮", 40, ""], role3: ["Rolle 3", null, "role"],
      roleEmoji4: ["Emoji 5", "⚽", 40, ""], role4: ["Rolle 4", null, "role"],
    },
  ],
  [
    "JoinToCreate",
    "Neue Räume übernehmen die Zugriffsrechte des Startkanals. Der Ersteller kann den eigenen Raum in Discord öffnen oder schließen. {name} steht für den Anzeigenamen.",
    {
      talkBitrate: ["Bitrate in kbit/s", 64, 8, 96],
      join: ["Startkanal", null, "voice"],
      roomName: ["Raumname", "🎙・{name}", 65, "{name}"],
      limit: ["Personenlimit", 0, 0, 99],
      delay: ["Leere Räume löschen nach Sekunden", 4, 1, 600],
      extraJoins: ["Weitere JoinToCreate-Startkanäle", []],
    },
  ],
  [
    "Level & XP",
    "Chat- und Talk-XP getrennt einstellen. Bereits gesammelte XP bleiben erhalten.",
    {
      chat: ["Chat-XP aktiv", true],
      chatXP: ["XP je Nachricht", 10, 1, 1000],
      cooldown: ["Pause in Sekunden", 60, 0, 3600],
      voice: ["Talk-XP aktiv", true],
      voiceXP: ["XP pro Minute", 5, 1, 1000],
      minimum: ["Personen im Talk", 2, 1, 99],
      deaf: ["Taubgeschaltete mitzählen", false],
      muted: ["Stummgeschaltete mitzählen", true],
      base: ["Level-Faktor", 100, 1, 100000],
      topSize: ["Plätze in /top", 10, 1, 20],
      topChannel: ["XP-Ranglisten-Kanal", null, "text"],
      exclude: ["Kanäle ohne Chat- und Talk-XP", []],
    },
  ],
  [
    "Sammelspiel",
    "Lege mehrere tägliche Drop-Zeiten und eine Region fest. Zeiten folgen dort automatisch der Sommer- und Winterzeit.",
    {
      dropTimezone: ["Region / Zeitzone", "Europe/Berlin", 80, ""],
      dropTimes: ["Drop-Uhrzeiten", ["00:00"]],
      gameChannel: ["Sammelspiel-Menü-Kanal", null, "text"],
      hiddenCards: ["Motive ohne Drops", []],
      pack: ["Karten pro Pack", 3, 1, 5],
      cardTop: ["Ranglistenplätze", 10, 1, 20],
      pool0: ["Fußball", true],
      pool1: ["Games", true],
      pool2: ["Länder", true],
      pool3: ["Anime", true],
      chance0: ["Basis · %", 55, 0, 100],
      points0: ["Basis · Punkte", 10, 0, 9999],
      chance1: ["Selten · %", 28, 0, 100],
      points1: ["Selten · Punkte", 25, 0, 9999],
      chance2: ["Episch · %", 13, 0, 100],
      points2: ["Episch · Punkte", 60, 0, 9999],
      chance3: ["Legendär · %", 4, 0, 100],
      points3: ["Legendär · Punkte", 150, 0, 9999],
      bookTitle: ["Titel Sammelbuch", "Mein Sammelbuch", 70, ""],
      bookText: [
        "Beschreibung Sammelbuch",
        "Öffne dein persönliches Album. Nur du siehst deine Seiten und deine Karten.",
        400,
        "",
      ],
      marketTitle: ["Titel Handel", "Kartenhandel", 70, ""],
      marketText: [
        "Beschreibung Handel",
        "Biete eine Karte gegen eine andere an.",
        400,
        "",
      ],
      bookName: ["Name bei Neuanlage", "📚・sammelbuch", 75, ""],
      marketName: ["Handelskanal bei Neuanlage", "🤝・kartenhandel", 75, ""],
      tradeHours: ["Laufzeit pro Angebot in Stunden", 24, 1, 168],
      maxOffers: ["Offene Angebote pro Mitglied", 5, 1, 5],
      duplicates: ["Nur doppelte Karten tauschen", false],
      equalTier: ["Nur gleiche Seltenheit tauschen", false],
      tradeEnabled: ["Handel aktiv", true],
      showMissing: ["Fehlende Motive im Album benennen", true],
    },
  ],
  [
    "Chatcommands",
    "Deaktivierte Befehle bleiben in Discord sichtbar und geben nur einen Hinweis zurück. Die Webverwaltung bleibt erreichbar.",
    {
      cmd_daily: ["/daily", true],
      cmd_album: ["/album", true],
      cmd_leaderboard: ["/leaderboard", true],
      pingText: ["Antwort auf /ping", "Pong! 🏓", 200, ""],
      topPublic: ["Antwort von /top öffentlich anzeigen", false],
      cardsPublic: ["/leaderboard öffentlich antworten", false],
      cmd_ping: ["/ping", true],
      cmd_level: ["/level", true],
      cmd_top: ["/top", true],
      cmd_setup: ["/setup · Admins", true],
      cmd_twitch: ["/twitch · Admins", true],
    },
  ],
  [
    "Logs",
    "Wähle einen privaten Kanal. Nachrichteninhalte werden nicht protokolliert.",
    {
      logBots: ["Bot-Ereignisse einbeziehen", true],
      logExclude: ["Kanäle ohne Logs", []],
      joinText: ["Beitritt", "Beitritt · {user}", 300, "{user}"],
      leaveText: ["Austritt", "Austritt · {user}", 300, "{user}"],
      voiceText: ["Talk · {von} und {nach} verfügbar", "Talk · {user} · {von} → {nach}", 300, "{user}"],
      editText: ["Änderung", "Nachricht bearbeitet · {link}", 300, "{link}"],
      deleteText: ["Löschung · {id} verfügbar", "Nachricht gelöscht in {kanal} · ID {id}", 300, "{kanal}"],
      logs: ["Logkanal", null, "text"],
      guildMemberAdd: ["Beitritt", true],
      guildMemberRemove: ["Austritt", true],
      moves: ["Talk-Wechsel", true],
      edits: ["Nachricht bearbeitet", true],
      deletes: ["Nachricht gelöscht", true],
    },
  ],
  [
    "Extern (Twitch)",
    "Trenne Login-Namen durch Kommas. In der Meldung kannst du {name}, {titel}, {spiel} und {url} verwenden. Es werden keine Rollen oder Personen angepingt.",
    {
      live: ["Ankündigungskanal", null, "text"],
      twitch: ["Twitch-Namen", []],
      announcement: ["Meldung", "🔴 **{name}** ist live!\n{url}", 700, "{url}"],
      pollTime: ["Prüfintervall in Minuten", 1, 1, 60],
    },
  ],
];
export const cardSettingKeys = [
  "gameChannel", "dropTimezone", "dropTimes", "pack",
  "pool0", "pool1", "pool2", "pool3", "hiddenCards",
  "chance0", "points0", "chance1", "points1", "chance2", "points2", "chance3", "points3",
  "showMissing", "cardTop",
];
const dashboardSectionAliases = new Map([
  ["design", "Designtemplates"],
  ["templates", "Designtemplates"],
  ["studio", "Designtemplates"],
  ["roles", "Reactionroles"],
  ["reactionroles", "Reactionroles"],
  ["all", "Settings"],
  ["settings", "Settings"],
  ["log-einstellungen", "Log-Einstellungen"],
  ["cards", "Kartenkanäle"],
  ["cardchannels", "Kartenkanäle"],
  ["xp", "Level & XP"],
  ["level", "Level & XP"],
  ["level & xp", "Level & XP"],
  ["counter", "Membercounter"],
  ["membercount", "Membercounter"],
  ["mitgliederzähler", "Membercounter"],
  ["join", "JoinToCreate"],
  ["jointocreate", "JoinToCreate"],
  ["join to create", "JoinToCreate"],
  ["rollenregeln", "Reactionroles"],
  ["seltenheiten & punkte", "Sammelspiel"],
  ["sammelkarten", "Sammelspiel"],
  ["sammelbuch & handel", "Sammelspiel"],
  ["discord-befehle", "Chatcommands"],
  ["ereignisprotokoll", "Log-Einstellungen"],
  ["events", "Log-Einstellungen"],
  ["eventlog", "Log-Einstellungen"],
  ["twitch", "Extern (Twitch)"],
]);
export function normalizeDashboardSection(section) {
  if (!section) return null;
  const normalized = section.trim().toLocaleLowerCase("de-DE"),
    known = ["Designtemplates", "Kartenkanäle", "Logs", "Settings", "Log-Einstellungen", ...groups.map(([name]) => name)],
    match = known.find((name) => name.toLocaleLowerCase("de-DE") === normalized);
  return match || dashboardSectionAliases.get(normalized) || null;
}
export const schema = Object.assign({}, ...groups.map((g) => g[2]));
export const defaults = () =>
  Object.fromEntries(
    Object.entries(schema).map(([k, [, v]]) => [k, k==="dropTimes"?["00:00"]:Array.isArray(v) ? [] : v]),
  );
export function validate(c) {
  for (const [k, [label, v, min, max]] of Object.entries(schema)) {
    const x = c[k];
    if (typeof v === "number" && (!Number.isInteger(x) || x < min || x > max))
      throw Error(label + " muss zwischen " + min + " und " + max + " liegen.");
    if (typeof v === "boolean" && typeof x !== "boolean")
      throw Error("Ungültiger Schalter.");
    if (
      typeof v === "string" &&
      (typeof x !== "string" ||
        !x.trim() ||
        x.length > min ||
        !x.includes(max) ||
        (!["announcement", "welcomeMessage", "leaveMessage", "welcomeBotMessage", "leaveBotMessage"].includes(k) && /[\r\n]/.test(x)))
    )
      throw Error(
        label +
          " braucht " +
          max +
          " und darf maximal " +
          min +
          " Zeichen enthalten.",
      );
    if (Array.isArray(v) && !Array.isArray(x)) throw Error("Ungültige Liste.");
  }
  if ([0, 1, 2, 3].reduce((s, i) => s + c["chance" + i], 0) !== 100)
    throw Error("Alle vier Chancen müssen zusammen 100 % ergeben.");
  if (c.join && c.join === c.count)
    throw Error("Bitte zwei verschiedene Sprachkanäle wählen.");
  if(!Array.isArray(c.dropTimes)||c.dropTimes.length<1||c.dropTimes.length>24||c.dropTimes.some(x=>typeof x!=="string"||!/^([01]\d|2[0-3]):[0-5]\d$/.test(x))||new Set(c.dropTimes).size!==c.dropTimes.length)
    throw Error("Lege ein bis 24 eindeutige Drop-Uhrzeiten im 24-Stunden-Format fest.");
  try{new Intl.DateTimeFormat("en",{timeZone:c.dropTimezone}).format();}catch{throw Error("Bitte eine gültige Region / Zeitzone wählen.");}
  if (!Array.isArray(c.extraJoins) || c.extraJoins.length > 20)
    throw Error("Es sind höchstens 20 zusätzliche JoinToCreate-Kanäle möglich.");
  const extraJoinIds = new Set([c.join, c.count].filter(Boolean));
  for (const route of c.extraJoins) {
    if (
      !route ||
      typeof route.channel !== "string" ||
      !route.channel ||
      typeof route.roomName !== "string" ||
      !route.roomName.trim() ||
      route.roomName.length > 65 ||
      !route.roomName.includes("{name}") ||
      !Number.isInteger(route.limit) ||
      route.limit < 0 ||
      route.limit > 99 ||
      !Number.isInteger(route.delay) ||
      route.delay < 1 ||
      route.delay > 600 ||
      !Number.isInteger(route.talkBitrate) ||
      route.talkBitrate < 8 ||
      route.talkBitrate > 96 ||
      extraJoinIds.has(route.channel)
    )
      throw Error("Ein zusätzlicher JoinToCreate-Startkanal ist ungültig oder doppelt.");
    extraJoinIds.add(route.channel);
  }
  c.twitch = [
    ...new Set(c.twitch.map((x) => x.trim().toLowerCase()).filter(Boolean)),
  ];
  if (c.twitch.length > 100 || c.twitch.some((x) => !/^\w{1,25}$/.test(x)))
    throw Error("Maximal 100 Twitch-Namen ohne URL angeben.");
  return c;
}
export function readOptions(form, channels) {
  const c = defaults();
  for (const [k, v] of Object.entries(c)) {
    const raw = form.get(k);
    if (typeof v === "boolean") c[k] = raw === "on";
    else if (typeof v === "number")
      c[k] = /^\d+$/.test(raw) ? Number(raw) : NaN;
    else if (["exclude", "logExclude", "hiddenCards"].includes(k))
      c[k] = form.getAll(k);
    else if(k==="dropTimes") c[k]=form.getAll(k);
    else if (k === "extraJoins") c[k] = [];
    else if (k === "twitch") c[k] = (raw || "").split(/[,\s]+/);
    else if (v === null) c[k] = raw || null;
    else c[k] = raw?.trim();
  }
    if (c.hiddenCards.some((id) => !/^(?:1(?:0[1-9]|1[0-2])|2(?:0[1-9]|1[0-2])|3(?:0[1-9]|[1-5]\d|60)|4(?:0[1-9]|[1-4]\d|5[0-6]))$/.test(id)))
    throw Error("Ungültige Kartennummer.");
  if (
    [...c.exclude, ...c.logExclude].some(
      (id) => !channels.some((ch) => ch.id === id),
    )
  )
    throw Error("Unbekannter XP-Kanal.");
  return validate(c);
}
export function template(text, vars) {
  return text.replace(
    /\{(name|anzahl|url|titel|spiel|user|usercount|server|von|nach|link|kanal|id)\}/g,
    (tag, k) => vars[k] ?? tag,
  );
}
