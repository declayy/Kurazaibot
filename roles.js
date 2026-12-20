import { publishHubs } from "./market.js";
import { PermissionFlagsBits as P, ChannelType as C } from "discord.js";
import { db, config, audit, save } from "./core.js";
import { plan, banner } from "./themes.js";
import { icons } from "./studio.js";
import { publishGamePanel } from "./card-game.js";
import { randomUUID } from "node:crypto";
db.exec("CREATE TABLE IF NOT EXISTS member_banners(g TEXT NOT NULL,kind TEXT NOT NULL,mime TEXT NOT NULL,name TEXT NOT NULL,data BLOB NOT NULL,updated INTEGER NOT NULL,PRIMARY KEY(g,kind));");
const safeBits =
  P.ViewChannel |
  P.SendMessages |
  P.AddReactions |
  P.ReadMessageHistory |
  P.Connect |
  P.Speak |
  P.UseVAD |
  P.UseApplicationCommands |
  P.ChangeNickname |
  P.EmbedLinks |
  P.AttachFiles |
  P.UseExternalEmojis |
  P.Stream;
export function assignable(r) {
  if (
    !r ||
    r.managed ||
    r.id === r.guild.id ||
    !r.editable ||
    (r.permissions.bitfield & ~safeBits) !== 0n
  )
    return false;
  return !r.guild.channels.cache.some((ch) => {
    const over = ch.permissionOverwrites?.cache.get(r.id);
    return over && over.allow.bitfield !== 0n;
  });
}
export function syncRoles(g) {
  const items = g.roles.cache
    .filter(assignable)
    .map((r) => ({ name: r.name, id: r.id }));
  const joinRoles = g.roles.cache
    .filter((r) => r && !r.managed && r.id !== g.id && r.editable)
    .map((r) => ({ name: r.name, id: r.id }));
  db.prepare("INSERT OR REPLACE INTO rolelist VALUES(?,?)").run(
    g.id,
    JSON.stringify(items),
  );
  db.prepare("INSERT OR REPLACE INTO join_rolelist VALUES(?,?)").run(
    g.id,
    JSON.stringify(joinRoles),
  );
}
const norm = (x) => x.replaceAll("\uFE0F", "");
const emojiKey=(value)=>{const custom=String(value||"").match(/^<a?:([A-Za-z0-9_]{2,32}):(\d+)>$/);return custom?`id:${custom[2]}`:`name:${norm(String(value||""))}`;};
export async function react(reaction, user, add) {
  if (user.bot) return;
  const m = reaction.message;
  const row = db
    .prepare("SELECT * FROM panels WHERE m=? AND active=1")
    .get(m.id);
  if (!row || row.ch !== m.channelId || row.g !== m.guildId) return;
  const cfg = config(row.g);
  if (!cfg.botEnabled || !cfg.rolesActive || (!add && !cfg.removeRole)) return;
  const reactionKey=reaction.emoji.id?`id:${reaction.emoji.id}`:`name:${norm(reaction.emoji.name||"")}`;
  const item = JSON.parse(row.items).find(x=>emojiKey(x.emoji)===reactionKey);
  if (!item) return;
  const g = m.guild,
    member = await g.members.fetch(user.id);
  const role = g.roles.cache.get(item.role);
  if (!assignable(role) || member.user.bot) return;
  if (add) await member.roles.add(role, "Kurazai Reaktionsrolle");
  else await member.roles.remove(role, "Kurazai Reaktionsrolle");
  audit(
    row.g,
    "Rollen",
    add ? "Reaktionsrolle vergeben" : "Reaktionsrolle entfernt",
    user.username,
    role.name,
  );
}
function must(ok, text) {
  if (!ok) throw new RangeError(text);
}
export function rolesPayload(guild, cfg) {
  const channel = cfg.roleChannel, title = String(cfg.roleTitle || "").trim(), text = String(cfg.roleText || "").trim();
  const channels = JSON.parse(db.prepare("SELECT channels FROM servers WHERE g=?").get(guild)?.channels || "[]");
  must(channels.some((x) => !x.voice && x.id === channel), "Bitte einen gültigen Textkanal für das Reactionrole-Embed auswählen.");
  must(title && title.length <= 120 && text && text.length <= 800, "Embed-Titel und Text prüfen.");
  const items = [];
  for (let i=0;i<5;i++) {
    const role = cfg[`role${i}`], emoji = String(cfg[`roleEmoji${i}`] || "").trim();
    if (!role) continue;
    must(emoji && emoji.length <= 40 && !items.some(x=>x.role===role || x.emoji===emoji), "Rollen und Emojis müssen ausgefüllt und eindeutig sein.");
    must(JSON.parse(db.prepare("SELECT items FROM rolelist WHERE g=?").get(guild)?.items || "[]").some(x=>x.id===role), "Eine ausgewählte Rolle kann der Bot nicht sicher vergeben.");
    const emojiFile=db.prepare("SELECT mime,data,name FROM member_banners WHERE g=? AND kind=?").get(guild,`roleEmoji${i}`);
    items.push({slot:i,role,emoji,...(emojiFile?{emojiImage:{mime:emojiFile.mime,name:emojiFile.name,data:Buffer.from(emojiFile.data).toString("base64")}}:{})});
  }
  must(items.length > 0, "Bitte mindestens eine Rolle auswählen.");
  const image = db.prepare("SELECT mime,data FROM member_banners WHERE g=? AND kind='roles'").get(guild);
  return { channel,title,text,items,image: image ? { mime:image.mime,name:image.mime === "image/jpeg" ? "reactionroles.jpg" : "reactionroles.png",data:Buffer.from(image.data).toString("base64") } : null };
}
export function enqueueRoles(guild, cfg) {
  const payload = rolesPayload(guild, cfg), id=randomUUID();
  must(!db.prepare("SELECT 1 FROM tasks WHERE g=? AND status IN ('Wartet','Läuft')").get(guild), "Bitte warte, bis die aktuelle Discord-Aktion abgeschlossen ist.");
  db.prepare("INSERT INTO tasks VALUES(?,?,?,?,?)").run(id,guild,"roles",JSON.stringify(payload),"Wartet");
  return id;
}
async function post(ch, p, i, items = [], existing) {
  const g = ch.guild;
  for (const x of items)
    must(
      assignable(g.roles.cache.get(x.role)),
      "Rolle nicht mehr verfügbar oder zu hoch.",
    );
  const panel = items.length > 0;
  must(
    ch
      .permissionsFor(g.members.me)
      ?.has([
        P.ViewChannel,
        P.SendMessages,
        P.EmbedLinks,
        P.AttachFiles,
        ...(panel ? [P.AddReactions, P.ReadMessageHistory] : []),
        ...(items.some(x=>x.emojiImage)?[P.ManageEmojisAndStickers]:[]),
      ]),
    "Fehlende Kanalrechte für Nachrichten, Embeds, Bilder oder Reaktionen.",
  );
  for(const [index,x] of items.entries())if(x.emojiImage){
    const created=await g.emojis.create({attachment:Buffer.from(x.emojiImage.data,"base64"),name:`kurazai_${randomUUID().replaceAll("-","").slice(0,12)}`,reason:"Reactionrole-Emoji für Kurazai"});
    x.emoji=created.toString();
    delete x.emojiImage;
  }
  const info = p.embeds[i];
  let msg;
  if (existing) msg = await ch.messages.fetch(existing);
  else {
    const image = p.image?.data ? Buffer.from(p.image.data,"base64") : banner(p.t ?? 0, (p.v ?? 0) + i);
    const filename = p.image?.name || "kurazai.png";
    msg = await ch.send({
      embeds: [
        {
          author: { name: "KURAZAI BOT  /  COMMUNITY ROLES" },
          title: info.title,
          description:
            info.text + "\n\n" + items.map((x) => x.emoji + "  <@&" + x.role + ">").join("\n"),
          color: 0x9b5cff,
          ...(image ? { image: { url: `attachment://${filename}` } } : {}),
          footer: { text: "KURAZAI COMMUNITY  ·  Reagiere, um deine Rollen zu wählen" },
        },
      ],
      files: image ? [{ attachment: image, name: filename }] : [],
      allowedMentions: { parse: [] },
    });
  }
  if (panel) {
    db.prepare("INSERT OR REPLACE INTO panels VALUES(?,?,?,?,1)").run(
      g.id,
      msg.id,
      ch.id,
      JSON.stringify(items),
    );
    for (const x of items) await msg.react(x.emoji);
  }
  return msg;
}
async function build(g, p) {
  const perms = g.members.me.permissions;
  must(
    perms.has([P.ManageRoles, P.ManageChannels]),
    "Rollen verwalten und Kanäle verwalten erforderlich.",
  );
  const saved = (k) =>
    db
      .prepare("SELECT discord FROM builds WHERE g=? AND t=? AND part=?")
      .get(g.id, p.t, k)?.discord;
  const remember = (k, id) =>
    db.prepare("INSERT INTO builds VALUES(?,?,?,?)").run(g.id, p.t, k, id);
  must(!saved("done"), "Dieses Theme wurde bereits angelegt.");
  if (!saved("variant")) remember("variant", String(p.v));
  p.v = Number(saved("variant"));
  Object.assign(p, plan(p.t, p.v));
  const items = [];
  for (const [j, name] of p.roles.entries()) {
    const key = "role" + j;
    let role = g.roles.cache.get(saved(key));
    if (!saved(key)) {
      role = await g.roles.create({
        name,
        permissions: 0n,
        colors: {
          primaryColor: parseInt([p.color, p.mid, "#aaaaff"][j].slice(1), 16),
        },
      });
      remember(key, role.id);
    }
    must(
      assignable(role),
      "Eine Entwurfsrolle fehlt oder ist nicht mehr sicher zuweisbar.",
    );
    items.push({ role: role.id, emoji: icons[j] });
  }
  async function channel(key, opts) {
    if (!saved(key)) {
      const ch = await g.channels.create(opts);
      remember(key, ch.id);
      return ch;
    }
    const found = g.channels.cache.get(saved(key));
    must(found, "Ein angelegter Kanal wurde entfernt.");
    return found;
  }
  for (const [j, x] of p.groups.entries()) {
    const cat = await channel("cat" + j, {
      name: x.label,
      type: C.GuildCategory,
    });
    for (const [k, name] of x.channels.entries()) {
      const ch = await channel("ch" + j + k, {
        name,
        parent: cat.id,
        type: x.voice ? C.GuildVoice : C.GuildText,
      });
      if (j === 0 && !saved("msg" + k)) {
        if (k === 2)
          p.embeds[k].text =
            "Reagiere für deine Rolle. Zum Abwählen entferne die Reaktion.";
        const prev =
          k === 2
            ? db
                .prepare("SELECT m FROM panels WHERE g=? AND ch=?")
                .get(g.id, ch.id)?.m
            : null;
        const msg = await post(ch, p, k, k === 2 ? items : [], prev);
        remember("msg" + k, msg.id);
      }
    }
  }
  remember("done", "1");
}
let processing = false;
export async function runJobs(bot, sync) {
  if (processing || !bot.isReady()) return;
  const task = db
    .prepare("SELECT * FROM tasks WHERE status='Wartet' ORDER BY rowid LIMIT 1")
    .get();
  if (!task) return;
  processing = true;
  const status = (text) =>
    db.prepare("UPDATE tasks SET status=? WHERE id=?").run(text, task.id);
  try {
    status("Läuft");
    const g = bot.guilds.cache.get(task.g),
      p = JSON.parse(task.payload);
    must(g?.available, "Server nicht erreichbar.");
    if (task.kind === "hubs") await publishHubs(g, p);
    else if (task.kind === "design") await build(g, p);
    else {
      if(task.kind==="game")await publishGamePanel(g,p.channel);
      else {
      const ch = g.channels.cache.get(p.channel);
      must(ch?.type === C.GuildText, "Textkanal fehlt.");
      if (task.kind === "roles") {
        const info={title:p.title,text:p.text};
        await post(ch,{...p,embeds:[info]},0,p.items);
        const c=config(g.id);
        for(const item of p.items)if(item.emoji?.match(/^<a?:[A-Za-z0-9_]{2,32}:(\d+)>$/)&&item.emoji!==c[`roleEmoji${item.slot}`]){
          c[`roleEmoji${item.slot}`]=item.emoji;
          db.prepare("DELETE FROM member_banners WHERE g=? AND kind=?").run(g.id,`roleEmoji${item.slot}`);
        }
        save(g.id,c);
      } else await post(ch,{ ...p, color: plan(p.t, p.v).color, embeds: [p] },0,p.items);
      }
    }
    sync(g);
    status(
      task.kind === "hubs"
        ? "Kartenkanäle aktualisiert"
        : task.kind === "roles"
          ? "Reactionrole-Embed veröffentlicht"
        : task.kind === "game"
          ? "Sammelspiel-Menü veröffentlicht"
        : "Erfolgreich · " + plan(p.t, p.v).name,
    );
    audit(
      g.id,
      "Discord",
      task.kind === "design"
        ? "Serverdesign angewendet"
        : task.kind === "hubs"
          ? "Kartenkanäle aktualisiert"
          : task.kind === "roles"
            ? "Reactionrole-Embed veröffentlicht"
          : task.kind === "game"
            ? "Sammelspiel-Menü veröffentlicht"
          : "Embed veröffentlicht",
      "Kurazai bot",
      task.kind === "roles" ? "Reactionroles" : task.kind === "game" ? "Sammelspiel" : plan(p.t, p.v).name,
    );
  } catch (e) {
    const message =
      e instanceof RangeError
        ? e.message
        : "Discord-Fehler " +
          (e.code || "") +
          " · Berechtigungen prüfen. Teiländerungen möglich.";
    status(message);
    audit(task.g, "Discord", "Aktion fehlgeschlagen", "Kurazai bot", message);
  } finally {
    processing = false;
  }
}
