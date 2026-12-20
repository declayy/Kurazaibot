import { handleHub, expire, refreshHubs, hub } from "./market.js";
import { handleGame, refreshGamePanels, expireGames, claimDrop } from "./card-game.js";
import { play, categories } from "./cards.js";
import { react, syncRoles, runJobs } from "./roles.js";
import { template } from "./options.js";
import { png } from "./graphics.js";
import {
  Partials,
  Client,
  GatewayIntentBits as I,
  ChannelType as C,
  PermissionFlagsBits as P,
  MessageFlags,
  Events,
  SlashCommandBuilder,
} from "discord.js";
import {
  db,
  config,
  save,
  level,
  earn,
  eligible,
  fields,
  checkChannels,
  keys,
  audit,
} from "./core.js";
import { poll } from "./twitch.js";
if (!process.env.DISCORD_TOKEN) process.exit(78);
const bot = new Client({
  partials: [
    Partials.Message,
    Partials.Reaction,
    Partials.User,
    Partials.Channel,
  ],
  intents: [
    I.Guilds,
    I.GuildMembers,
    I.GuildVoiceStates,
    I.GuildMessages,
    I.GuildMessageReactions,
  ],
  allowedMentions: { parse: [] },
});
const report = (e) => console.error("Discord", e.code ?? e.name);
const permissionBits = (value) => value?.bitfield ?? value ?? 0n;
const textChannelTypes = [C.GuildText, C.GuildAnnouncement];
const on = (event, fn) =>
  bot.on(event, (...args) =>
    Promise.resolve()
      .then(() => fn(...args))
      .catch(report),
  );
bot.on("error", report);
const cmd = (name, text, admin = false) =>
  new SlashCommandBuilder()
    .setName(name)
    .setDescription(text)
    .setContexts(0)
    .setDefaultMemberPermissions(admin ? P.Administrator : null);
const setup = cmd("setup", "Bestehende Kanäle zuordnen oder anzeigen", true);
for (const [k, v] of Object.entries(fields))
  setup.addChannelOption((o) =>
    o
      .setName(k.replace(/[A-Z]/g, (letter) => "-" + letter.toLowerCase()))
      .setDescription(v)
      .addChannelTypes(
        ...(["join", "count"].includes(k)
          ? [C.GuildVoice]
          : textChannelTypes),
      ),
  );
const commands = [
  cmd("daily", "Dein tägliches Kartenpack abholen"),
  cmd("album", "Deine Sammlung und einzelne Karten ansehen")
    .addIntegerOption((o) => o.setName("nummer").setDescription("Kartennummer"))
    .addIntegerOption((o) =>
      o
        .setName("thema")
        .setDescription("Kategorie")
        .addChoices(...categories.map((name, value) => ({ name, value }))),
    ),
  cmd("leaderboard", "Rangliste der Kartensammler"),
  setup,
  cmd("ping", "Erreichbarkeit prüfen"),
  cmd("level", "Deine XP anzeigen"),
  cmd("top", "Rangliste nach XP"),
  cmd("twitch", "Twitch-Liste verwalten", true)
    .addStringOption((o) =>
      o
        .setName("aktion")
        .setDescription("Aktion")
        .setRequired(true)
        .addChoices(
          ...["hinzufügen", "entfernen", "liste"].map((value) => ({
            name: value,
            value,
          })),
        ),
    )
    .addStringOption((o) =>
      o.setName("name").setDescription("Twitch-Login ohne URL"),
    ),
];
for (const [event, add] of [
  ["messageReactionAdd", true],
  ["messageReactionRemove", false],
])
  on(event, async (r, u) => {
    try {
      await react(r, u, add);
    } catch (e) {
      if (r.message.guildId)
        audit(
          r.message.guildId,
          "Rollen",
          "Reaktionsrolle fehlgeschlagen",
          u.username,
          e.message,
        );
      throw e;
    }
  });
function sync(g) {
  syncRoles(g);
  const channels = g.channels.cache
    .filter(
      (c) =>
        [C.GuildVoice, ...textChannelTypes].includes(c.type) && c.viewable,
    )
    .map((c) => ({
      id: c.id,
      name: c.name,
      voice: c.type === C.GuildVoice,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "de"));
  db.prepare("INSERT OR REPLACE INTO servers VALUES(?,?,?,?)").run(
    g.id,
    g.name,
    JSON.stringify(channels),
    Date.now(),
  );
  return channels;
}
const sendFailures = new Map();
const send = async (g, k, text) => {
  const id = config(g.id)[k],
    ch = g.channels.cache.get(id);
  if (!id || !ch) return false;
  try {
    await ch.send({
      content: text.slice(0, 2000),
      allowedMentions: { parse: [] },
    });
    sendFailures.delete(g.id + ":" + k);
    return true;
  } catch (e) {
    const key = g.id + ":" + k,
      previous = sendFailures.get(key);
    if (
      !previous ||
      previous.code !== e.code ||
      Date.now() - previous.at > 900000
    ) {
      audit(
        g.id,
        k === "live" ? "Twitch" : "Discord",
        "Nachricht konnte nicht gesendet werden",
        "Kurazai bot",
        `${id} · ${e.code || e.message}`,
      );
      sendFailures.set(key, { code: e.code, at: Date.now() });
    }
    report(e);
    return false;
  }
};
const log = (g, text) => send(g, "logs", text);
const rankFailures = new Map();
let rankingsBusy = false;
function rankFailure(g, channelId, e, now) {
  const code = e.code || e.message,
    previous = rankFailures.get(g.id),
    shouldLog =
      !previous || previous.code !== code || now - previous.logged >= 900000;
  if (shouldLog) {
    audit(
      g.id,
      "XP",
      "XP-Rangliste konnte nicht aktualisiert werden",
      "Kurazai bot",
      `${channelId || "kein Kanal"} · ${code}`,
    );
    console.error("XP-Rangliste", code);
  }
  rankFailures.set(g.id, {
    channelId,
    code,
    logged: shouldLog ? now : previous.logged,
    retryAt: now + 300000,
  });
}
export async function refreshRankings(bot, now = Date.now()) {
  if (rankingsBusy) return;
  rankingsBusy = true;
  try {
    for (const g of bot.guilds.cache.values()) {
      if (!g.available) continue;
      const c = config(g.id),
        previous = db.prepare("SELECT * FROM rank_posts WHERE g=?").get(g.id),
        failure = rankFailures.get(g.id);
      const retryChannel = c.topChannel || previous?.ch;
      if (
        failure &&
        failure.channelId === retryChannel &&
        now < failure.retryAt
      )
        continue;
      if (!c.botEnabled || !c.topChannel) {
        if (!previous) continue;
        const old = g.channels.cache.get(previous.ch);
        try {
          if (old) {
            const message = await old.messages.fetch(previous.m);
            await message.edit({
              content: "Die automatische XP-Rangliste wurde deaktiviert.",
              embeds: [],
            });
          }
        } catch (e) {
          if (e.code !== 10008) rankFailure(g, previous.ch, e, now);
        }
        db.prepare("DELETE FROM rank_posts WHERE g=?").run(g.id);
        rankFailures.delete(g.id);
        continue;
      }
      if (previous?.ch === c.topChannel && now - previous.updated < 1800000)
        continue;
      const channel = g.channels.cache.get(c.topChannel);
      if (!channel || !textChannelTypes.includes(channel.type)) {
        rankFailure(
          g,
          c.topChannel,
          Error("Kanal fehlt oder ist kein Textkanal"),
          now,
        );
        continue;
      }
      const rows = db
        .prepare("SELECT * FROM xp WHERE g=? ORDER BY points DESC,u LIMIT ?")
        .all(g.id, c.topSize);
      const payload = () => ({
        embeds: [
          {
            author: { name: "KURAZAI BOT  /  COMMUNITY RANKING" },
            title: "🏆 XP-Rangliste",
            description: rows.length
              ? "Die aktivsten Mitglieder dieser Community"
              : "Sobald XP gesammelt werden, erscheinen die ersten Plätze hier.",
            fields: [
              ...rows.slice(0, 3).map((r, j) => ({
                name: ["🥇 Platz 1", "🥈 Platz 2", "🥉 Platz 3"][j],
                value: `<@${r.u}>\n**Level ${level(r.points, c.base)}**  ·  ${r.points.toLocaleString("de-DE")} XP`,
                inline: true,
              })),
              ...(rows.length > 3
                ? [{
                    name: "Weitere Platzierungen",
                    value: rows
                      .slice(3)
                      .map(
                        (r, j) =>
                          `**#${j + 4}**  <@${r.u}>  ·  Level ${level(r.points, c.base)}  ·  ${r.points.toLocaleString("de-DE")} XP`,
                      )
                      .join("\n"),
                  }]
                : []),
            ],
            color: 0x9b5cff,
            image: { url: "https://kurazai.duckdns.org/ranking-banner.png" },
            footer: { text: "KURAZAI COMMUNITY  ·  Aktualisiert alle 30 Minuten" },
            timestamp: new Date(now).toISOString(),
          },
        ],
        attachments: [],
        allowedMentions: { parse: [] },
      });
      try {
        let message;
        if (previous?.ch === channel.id) {
          try {
            message = await channel.messages.fetch(previous.m);
            await message.edit(payload());
          } catch (e) {
            if (e.code !== 10008) throw e;
            message = await channel.send(payload());
          }
        } else message = await channel.send(payload());
        if (previous && previous.ch !== channel.id) {
          const old = g.channels.cache.get(previous.ch);
          if (old)
            await old.messages
              .fetch(previous.m)
              .then((m) =>
                m.edit({
                  content:
                    "Die XP-Rangliste wurde in einen anderen Kanal verschoben.",
                  embeds: [],
                }),
              )
              .catch((e) => {
                if (e.code !== 10008) rankFailure(g, previous.ch, e, now);
              });
        }
        db.prepare("INSERT OR REPLACE INTO rank_posts VALUES(?,?,?,?)").run(
          g.id,
          channel.id,
          message.id,
          now,
        );
        audit(
          g.id,
          "XP",
          previous?.ch === channel.id
            ? "XP-Rangliste aktualisiert"
            : "XP-Rangliste veröffentlicht",
          "Kurazai bot",
          channel.name,
        );
        rankFailures.delete(g.id);
      } catch (e) {
        rankFailure(g, channel.id, e, now);
      }
    }
  } finally {
    rankingsBusy = false;
  }
}
on("interactionCreate", async (i) => {
  if (i.isButton() || i.isModalSubmit() || i.isAnySelectMenu()) {
    if (i.guildId && !config(i.guildId).botEnabled)
      return i.reply({
        content: "Kurazai ist auf diesem Server deaktiviert.",
        flags: MessageFlags.Ephemeral,
      });
    if (i.customId?.startsWith("game:")) return handleGame(i);
    return handleHub(i);
  }
  if (!i.isChatInputCommand() || !i.guild) return;
  const g = i.guild,
    u = i.user.id,
    c = config(g.id),
    n = i.commandName;
  const reply = (content) =>
    i.reply({
      content,
      flags: n === "top" && c.topPublic ? 0 : MessageFlags.Ephemeral,
    });
  if (!c.botEnabled)
    return reply("Kurazai ist auf diesem Server deaktiviert.");
  if (!c["cmd_" + n])
    return reply("Dieser Befehl ist auf diesem Server deaktiviert.");
  if (
    ["album", "daily", "leaderboard"].includes(n) &&
    c.bookOnly &&
    hub(g.id, "book")?.ch !== i.channelId
  )
    return reply("Nutze dafür den Sammelbuch-Kanal.");
  if (["album", "daily", "leaderboard"].includes(n))
    if(n==="daily") return claimDrop(i).then(()=>audit(g.id,"Karten",n,i.user.username)).catch(async e=>{report(e);if(!i.replied)await reply("Der Daily Drop konnte nicht geöffnet werden.");});
  if (["album", "daily", "leaderboard"].includes(n))
    return play(i, c)
      .then(() => audit(g.id, "Karten", n, i.user.username))
      .catch(async (e) => {
        report(e);
        if (i.deferred)
          await i.editReply(
            "Karte konnte nicht angezeigt werden. Prüfe Dateirechte und rufe den Befehl erneut auf.",
          );
      });
  if (n === "ping") return reply(c.pingText);
  if (n === "level") {
    const x =
      db.prepare("SELECT points FROM xp WHERE g=? AND u=?").get(g.id, u)
        ?.points || 0;
    return reply(
      `Level **${level(x, c.base)}** · ${x} XP · noch ${c.base * (level(x, c.base) + 1) ** 2 - x} XP bis zum nächsten Level`,
    );
  }
  if (n === "top") {
    const content =
      db
        .prepare("SELECT * FROM xp WHERE g=? ORDER BY points DESC,u LIMIT ?")
        .all(g.id, c.topSize)
        .map(
          (r, j) =>
            `${j + 1}. <@${r.u}> · Level ${level(r.points, c.base)} · ${r.points} XP`,
        )
        .join("\n") || "Noch keine XP gesammelt.";
    audit(g.id, "XP", "XP-Rangliste aufgerufen", i.user.username, i.channelId);
    return reply(content);
  }
  if (!i.memberPermissions.has(P.Administrator))
    return reply("Nur für Server-Admins.");
  try {
    if (n === "setup") {
      for (const k in fields)
        c[k] =
          i.options.getChannel(
            k.replace(/[A-Z]/g, (letter) => "-" + letter.toLowerCase()),
          )?.id || c[k];
      checkChannels(c, sync(g));
      save(g.id, c);
      audit(g.id, "Settings", "Kanäle zugeordnet", i.user.username);
      updateCount(g).catch(report);
      return reply(
        Object.entries(fields)
          .map(([k, v]) => v + " · " + (c[k] ? "<#" + c[k] + ">" : "aus"))
          .join("\n"),
      );
    }
    if (n === "twitch") {
      const action = i.options.getString("aktion"),
        name = i.options.getString("name")?.trim().toLowerCase();
      if (action !== "liste" && !name)
        return reply("Bitte Twitch-Namen angeben.");
      if (action === "hinzufügen") c.twitch.push(name);
      if (action === "entfernen") c.twitch = c.twitch.filter((x) => x !== name);
      save(g.id, c);
      audit(g.id, "Twitch", "Streamliste geändert", i.user.username, action);
      return reply(
        "Twitch · " +
          (c.twitch.join(", ").slice(0, 1850) || "leer") +
          (keys(g.id) ? "" : "\nTwitch-Zugang fehlt.") +
          (c.live ? "" : "\nAnkündigungskanal fehlt."),
      );
    }
  } catch (e) {
    return reply(e.message.slice(0, 200));
  }
});
on("messageCreate", (m) => {
  if (m.guild && !m.author.bot && !m.webhookId && !m.system) {
    const c = config(m.guild.id);
    if (
      c.botEnabled &&
      !c.exclude.includes(m.channelId) &&
      !(m.channel.isThread() && c.exclude.includes(m.channel.parentId))
    )
      earn(m.guild.id, m.author.id, true, Date.now(), c);
  }
});
export function messageLog(m, kind) {
  if (!m.guild) return;
  const c = config(m.guild.id);
  if (
    !c.botEnabled ||
    !c[kind] ||
    (!c.logBots && m.author?.bot) ||
    c.logExclude.includes(m.channelId) ||
    (m.channel?.isThread?.() && c.logExclude.includes(m.channel.parentId))
  )
    return;
  audit(
    m.guild.id,
    "Nachrichten",
    kind,
    m.author?.username || "",
    `Kanal ${m.channelId}`,
  );
  log(
    m.guild,
    template(kind === "edits" ? c.editText : c.deleteText, {
      id: m.id,
      kanal: "<#" + m.channelId + ">",
      link: m.url,
    }),
  );
}
on("messageDelete", (m) => messageLog(m, "deletes"));
on("messageUpdate", (a, m) => {
  if (m.editedTimestamp && a.editedTimestamp !== m.editedTimestamp)
    messageLog(m, "edits");
});
export async function memberLog(m, event) {
  const c = config(m.guild.id);
  if (!c.botEnabled || !c[event] || (!c.logBots && m.user.bot)) return false;
  audit(m.guild.id, "Mitglieder", event, m.user.username);
  await log(
    m.guild,
    template(event === "guildMemberAdd" ? c.joinText : c.leaveText, {
      user: "<@" + m.id + ">",
    }),
  );
  return true;
}
export async function welcomeLeave(m, joined) {
  if (!m.guild) return false;
  const c = config(m.guild.id);
  if (!c.botEnabled) return false;
  if (joined && c.joinRole) {
    const role = m.guild.roles.cache.get(c.joinRole);
    try {
      if (!role?.editable) throw Error("Joinrolle nicht mehr verfügbar oder zu hoch.");
      await m.roles.add(role, "Kurazai Joinrolle");
      audit(m.guild.id, "Mitglieder", "Joinrolle vergeben", m.user.username, role.name);
    } catch (e) {
      audit(m.guild.id, "Mitglieder", "Joinrolle konnte nicht vergeben werden", m.user.username, e.message);
    }
  }
  const enabled = joined ? c.welcomeEnabled : c.leaveEnabled,
    embedTemplate = joined ? c.welcomeMessage : c.leaveMessage,
    botTemplate = joined ? c.welcomeBotMessage : c.leaveBotMessage,
    channelId = joined ? c.welcomeChannel : c.leaveChannel,
    banner = joined ? c.welcomeBanner : c.leaveBanner;
  if (enabled && channelId) {
    const bannerFile = db.prepare("SELECT mime,data FROM member_banners WHERE g=? AND kind=?").get(
      m.guild.id,
      joined ? "welcome" : "leave",
    );
    const userName = m.displayName || m.user.username,
      vars = {
        user: userName,
        name: userName,
        server: m.guild.name,
        usercount: Number(m.guild.memberCount || 0).toLocaleString("de-DE"),
      },
      embedText = template(embedTemplate, vars),
      botMessage = template(botTemplate, {
        ...vars,
        user: `<@${m.id}>`,
      }),
      channel = m.guild.channels.cache.get(channelId),
      allowedMentions = { parse: [], users: [m.id] };
    let sent = false;
    try {
      if (banner) {
        const image = await memberBanner(m, embedText, joined, bannerFile),
          filename = joined ? "welcome.png" : "leave.png";
        await channel?.send({
          content: botMessage.slice(0, 2000),
          files: [{ attachment: image, name: filename }],
          embeds: [{
            color: 0x9b5cff,
            image: { url: `attachment://${filename}` },
          }],
          allowedMentions,
        });
      } else {
        await channel?.send({
          content: botMessage.slice(0, 2000),
          embeds: [{ color: 0x9b5cff, description: embedText.slice(0, 4000) }],
          allowedMentions,
        });
      }
      sent = Boolean(channel);
    } catch (e) {
      audit(
        m.guild.id,
        "Mitglieder",
        joined ? "Welcome-Banner konnte nicht gesendet werden" : "Leave-Banner konnte nicht gesendet werden",
        m.user.username,
        `${channelId} · ${e.code || e.message}`,
      );
      try {
        await channel?.send({
          content: botMessage.slice(0, 1600) + "\n" + embedText.slice(0, 350),
          allowedMentions,
        });
        sent = Boolean(channel);
      } catch (fallbackError) {
        audit(
          m.guild.id,
          "Mitglieder",
          joined ? "Welcome-Nachricht konnte nicht gesendet werden" : "Leave-Nachricht konnte nicht gesendet werden",
          m.user.username,
          `${channelId} · ${fallbackError.code || fallbackError.message}`,
        );
      }
    }
    if (sent)
      audit(
        m.guild.id,
        "Mitglieder",
        joined ? "Willkommensnachricht gesendet" : "Abschiedsnachricht gesendet",
        m.user.username,
        channel?.name || channelId,
      );
  }
  return true;
}
export async function memberBanner(member, message, joined, bannerFile) {
  const escape = (value) => String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;")
    .replace(/[\x00-\x1f]/g, " ");
  let avatar = "";
  try {
    const url = member.displayAvatarURL({ extension: "png", size: 256 }),
      response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (response.ok) {
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length <= 1_000_000)
        avatar = `data:image/png;base64,${bytes.toString("base64")}`;
    }
  } catch {}
  const lines = [];
  for (const paragraph of String(message).slice(0, 700).split(/\n/)) {
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      if (!word) continue;
      if (line && (line + " " + word).length > 67) {
        lines.push(line);
        line = word;
      } else line += (line ? " " : "") + word;
    }
    if (line) lines.push(line);
  }
  const shown = lines.slice(0, 9),
    shift = Math.max(0, 9 - shown.length) * 12;
  if (lines.length > shown.length)
    shown[shown.length - 1] = shown.at(-1).slice(0, 63) + "…";
  const
    user = escape(member.displayName || member.user.username).slice(0, 60),
    title = joined ? "WILLKOMMEN" : "AUF WIEDERSEHEN",
    customBackground = bannerFile?.data
      ? `<image href="data:${bannerFile.mime};base64,${Buffer.from(bannerFile.data).toString("base64")}" x="0" y="0" width="1200" height="480" preserveAspectRatio="xMidYMid slice"/><rect width="1200" height="480" rx="34" fill="#100c1e" opacity=".58"/>`
      : "",
    image = avatar
      ? `<image href="${avatar}" x="952" y="152" width="176" height="176" preserveAspectRatio="xMidYMid slice" clip-path="url(#avatar)"/>`
      : `<circle cx="1040" cy="240" r="88" fill="#9b5cff"/><text x="1040" y="258" text-anchor="middle" fill="white" font-size="50" font-weight="700">${escape(user.slice(0, 1))}</text>`;
  return png(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="480" viewBox="0 0 1200 480">
    <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#100c1e"/><stop offset=".55" stop-color="#23123e"/><stop offset="1" stop-color="#512b83"/></linearGradient><linearGradient id="line"><stop stop-color="#a56aff"/><stop offset="1" stop-color="#5e35a6"/></linearGradient><clipPath id="avatar"><circle cx="1040" cy="240" r="88"/></clipPath></defs>
    <rect width="1200" height="480" rx="34" fill="url(#bg)"/>${customBackground}<rect x="3" y="3" width="1194" height="474" rx="32" fill="none" stroke="url(#line)" stroke-width="5"/>
    <text x="250" y="${86 + shift}" fill="#d3baff" font-size="18" font-family="Arial,sans-serif" font-weight="700" letter-spacing="4">KURAZAI COMMUNITY</text>
    <text x="250" y="${136 + shift}" fill="white" font-size="42" font-family="Arial,sans-serif" font-weight="800">${title}</text>
    <text x="250" y="${173 + shift}" fill="#e2d5f5" font-size="25" font-family="Arial,sans-serif" font-weight="600">${user}</text>
    <rect x="250" y="${195 + shift}" width="620" height="2" rx="1" fill="#a56aff" opacity=".75"/>
    ${shown.map((line, i) => `<text x="250" y="${226 + shift + i * 22}" fill="#f5f0fb" font-size="19" font-family="Arial,sans-serif">${escape(line)}</text>`).join("")}
    <circle cx="1040" cy="240" r="101" fill="#a56aff" opacity=".3"/>${image}<circle cx="1040" cy="240" r="96" fill="none" stroke="#e1cbff" stroke-width="5"/>
  </svg>`);
}
for (const event of ["guildMemberAdd", "guildMemberRemove"])
  on(event, async (m) => {
    await welcomeLeave(m, event === "guildMemberAdd");
    await memberLog(m, event);
  });
const counts = new Map();
export async function updateCount(g) {
  const c = config(g.id),
    last = counts.get(g.id);
  if (
    !c.botEnabled ||
    !c.count ||
    (last?.id === c.count &&
      last.bots === c.countBots &&
      last.text === c.counter &&
      Date.now() - last.time < c.countTime * 60000)
  )
    return;
  counts.set(g.id, {
    id: c.count,
    bots: c.countBots,
    text: c.counter,
    time: Date.now(),
  });
  const ch = g.channels.cache.get(config(g.id).count);
  if (ch?.type !== C.GuildVoice) return;
  try {
    const name = template(c.counter, {
      anzahl: c.countBots
        ? g.memberCount
        : (await g.members.fetch()).filter((m) => !m.user.bot).size,
    }).slice(0, 100);
    if (ch.name !== name) {
      await ch.setName(name);
      audit(
        g.id,
        "Mitglieder",
        "Mitgliederzähler aktualisiert",
        "Kurazai bot",
        name,
      );
    }
  } catch (e) {
    audit(
      g.id,
      "Mitglieder",
      "Zähler konnte nicht aktualisiert werden",
      "Kurazai bot",
      e.message,
    );
    throw e;
  }
}
const pending = new Set(),
  cleaning = new Set(),
  timers = new Map();
function resetEmpty(id) {
  clearTimeout(timers.get(id));
  timers.delete(id);
  db.prepare("DELETE FROM empty_since WHERE c=?").run(id);
}
function emptyTime(id) {
  db.prepare("INSERT OR IGNORE INTO empty_since VALUES(?,?)").run(
    id,
    Date.now(),
  );
  return db.prepare("SELECT ts FROM empty_since WHERE c=?").get(id).ts;
}
function schedule(g, id, ms) {
  clearTimeout(timers.get(id));
  timers.set(
    id,
    setTimeout(
      () => {
        timers.delete(id);
        cleanup(g, id).catch(report);
      },
      Math.max(1, ms),
    ),
  );
}
export async function cleanup(g, id) {
  if (
    !id ||
    pending.has(id) ||
    cleaning.has(id) ||
    !db.prepare("SELECT 1 FROM rooms WHERE g=? AND c=?").get(g.id, id)
  )
    return;
  cleaning.add(id);
  try {
    const ch = g.channels.cache.get(id);
    if (ch) {
      const c = config(g.id);
      const startChannels = [c.join, c.count, ...(c.extraJoins || []).map((r) => r.channel)];
      if (ch.members.size || startChannels.includes(id)) {
        resetEmpty(id);
        return;
      }
      const ts = emptyTime(id);
      const delay = db.prepare("SELECT delay FROM room_sources WHERE c=?").get(id)?.delay ?? c.delay;
      if (Date.now() - ts < delay * 1000) {
        schedule(g, id, delay * 1000 - (Date.now() - ts));
        return;
      }
      await ch.delete("Temporärer Talk ist leer").catch((e) => {
        audit(
          g.id,
          "Talk",
          "Leerer Sprachraum konnte nicht gelöscht werden",
          "Kurazai bot",
          `${ch.name} · ${e.code || e.message}`,
        );
        throw e;
      });
      audit(g.id, "Talk", "Temporärer Talk gelöscht", "Kurazai bot", ch.name);
    }
    resetEmpty(id);
    db.prepare("DELETE FROM rooms WHERE c=?").run(id);
    db.prepare("DELETE FROM room_sources WHERE c=?").run(id);
  } finally {
    cleaning.delete(id);
  }
}
export async function voiceState(a, b) {
  if (a.channelId === b.channelId) return;
  const g = b.guild,
    c = config(g.id);
  if (b.channelId) resetEmpty(b.channelId);
  if (!c.botEnabled) {
    if (a.channelId) cleanup(g, a.channelId).catch(report);
    return;
  }
  if (
    c.moves &&
    (c.logBots || !b.member?.user.bot) &&
    ![a.channelId, b.channelId].some((id) => c.logExclude.includes(id))
  ) {
    audit(
      g.id,
      "Talk",
      "Kanalwechsel",
      b.member?.user.username || "",
      `${a.channelId || "–"} → ${b.channelId || "–"}`,
    );
    log(
      g,
      template(c.voiceText, {
        user: "<@" + b.id + ">",
        von: a.channelId ? "<#" + a.channelId + ">" : "–",
        nach: b.channelId ? "<#" + b.channelId + ">" : "–",
      }),
    );
  }
  if (a.channelId) cleanup(g, a.channelId).catch(report);
  if (!b.channel || !b.member || b.member.user.bot) return;
  const route = b.channelId === c.join
    ? { roomName: c.roomName, limit: c.limit, delay: c.delay, talkBitrate: c.talkBitrate }
    : (c.extraJoins || []).find((item) => item.channel === b.channelId);
  if (!route) return;
  const roomOverwrites = new Map(
      [...b.channel.permissionOverwrites.cache.values()].map((overwrite) => [
        overwrite.id,
        {
          id: overwrite.id,
          ...(overwrite.type === undefined ? {} : { type: overwrite.type }),
          allow: permissionBits(overwrite.allow),
          deny: permissionBits(overwrite.deny),
        },
      ]),
    ),
    creator = roomOverwrites.get(b.id) || {
      id: b.id,
      type: 1,
      allow: 0n,
      deny: 0n,
    };
  creator.allow |= P.ManageChannels | P.Connect;
  creator.deny &= ~(P.ManageChannels | P.Connect);
  roomOverwrites.set(b.id, creator);
  const ch = await g.channels
    .create({
      name: template(route.roomName, { name: b.member.displayName }).slice(0, 100),
      userLimit: route.limit,
      bitrate: route.talkBitrate * 1000,
      nsfw: b.channel.nsfw,
      type: C.GuildVoice,
      parent: b.channel.parentId,
      permissionOverwrites: [...roomOverwrites.values()],
    })
    .catch((e) => {
      audit(
        g.id,
        "Talk",
        "Sprachraum konnte nicht erstellt werden",
        b.member.user.username,
        e.message,
      );
      throw e;
    });
  db.prepare("INSERT INTO rooms VALUES(?,?)").run(g.id, ch.id);
  db.prepare("INSERT OR REPLACE INTO room_sources VALUES(?,?)").run(ch.id, route.delay);
  audit(
    g.id,
    "Talk",
    "Temporärer Talk erstellt",
    b.member.user.username,
    ch.name,
  );
  pending.add(ch.id);
  try {
    if (b.member.voice.channelId === b.channelId)
      await b.setChannel(ch).catch((e) => {
        audit(
          g.id,
          "Talk",
          "Mitglied konnte nicht verschoben werden",
          b.member.user.username,
          `${ch.name} · ${e.code || e.message}`,
        );
        throw e;
      });
  } finally {
    pending.delete(ch.id);
    schedule(g, ch.id, 1500);
  }
}
on("voiceStateUpdate", voiceState);
export function awardVoiceXP(g, now = Date.now()) {
  const c = config(g.id);
  const joinChannels = new Set([c.join, ...(c.extraJoins || []).map((r) => r.channel)]);
  let awarded = 0;
  for (const ch of g.channels.cache.values()) {
    if (
      !c.botEnabled ||
      !c.voice ||
      c.exclude.includes(ch.id) ||
      !ch.isVoiceBased() ||
      [g.afkChannelId, c.count].includes(ch.id) ||
      joinChannels.has(ch.id)
    )
      continue;
    const users = ch.members.filter((m) => eligible(m, c));
    if (users.size >= c.minimum)
      for (const m of users.values())
        awarded += earn(g.id, m.id, false, now, c);
  }
  return awarded;
}
function minute() {
  if (!bot.isReady()) return;
  for (const g of bot.guilds.cache.values()) {
    if (!g.available) continue;
    sync(g);
    awardVoiceXP(g);
    for (const r of db.prepare("SELECT c FROM rooms WHERE g=?").all(g.id))
      cleanup(g, r.c).catch(report);
  }
}
function counters() {
  for (const g of bot.guilds.cache.values())
    if (g.available) updateCount(g).catch(report);
}
on("guildCreate", sync);
on("guildDelete", (g) => db.prepare("DELETE FROM servers WHERE g=?").run(g.id));
bot.once(Events.ClientReady, async () => {
  try {
    await bot.application.commands.set(commands);
    for (const g of bot.guilds.cache.values()) if (g.available) sync(g);
    await refreshGamePanels(bot);
    db.prepare(
      "UPDATE tasks SET status='Unterbrochen · bitte Ergebnis prüfen' WHERE status='Läuft'",
    ).run();
    setInterval(() => runJobs(bot, sync).catch(report), 2500);
    console.log("Kurazai bot bereit");
    counters();
    setInterval(counters, 60000);
    setInterval(minute, 60000);
    setInterval(() => refreshHubs(bot).catch(report), 30000);
    setInterval(() => expire(bot).catch(report), 60000);
    setInterval(() => refreshGamePanels(bot).catch(report), 60000);
    setInterval(() => expireGames(bot).catch(report), 60000);
    refreshRankings(bot).catch(report);
    setInterval(() => refreshRankings(bot).catch(report), 60000);
    {
      const tick = () => poll(bot, send).catch(report);
      tick();
      setInterval(tick, 60000);
    }
  } catch (e) {
    report(e);
    process.exit(1);
  }
});
if (process.env.CHECK_ONLY === "1") {
  commands.forEach((c) => c.toJSON());
  bot.destroy();
} else
  bot.login(process.env.DISCORD_TOKEN).catch((e) => {
    report(e);
    process.exit(e.code === "TokenInvalid" ? 78 : 1);
  });
