import { db, config, audit } from "./core.js";
import { cards, categories, collection, tiers, play, albumPage, embeddedArt } from "./cards.js";
import { png } from "./graphics.js";
import { randomUUID } from "node:crypto";
import { ChannelType as C, PermissionFlagsBits as P } from "discord.js";
db.exec(`CREATE TABLE IF NOT EXISTS hubs(g TEXT,kind TEXT,ch TEXT,m TEXT,PRIMARY KEY(g,kind));
CREATE TABLE IF NOT EXISTS offers(id TEXT PRIMARY KEY,g TEXT,ch TEXT,m TEXT,seller TEXT,give INTEGER,want INTEGER,ends INTEGER,state TEXT,buyer TEXT);
CREATE TABLE IF NOT EXISTS trade_proposals(id TEXT PRIMARY KEY,g TEXT,listing TEXT,proposer TEXT,give INTEGER,state TEXT,created INTEGER);
CREATE INDEX IF NOT EXISTS market_open ON offers(g,state,seller,give);`);
export const hub = (g, k) =>
  db.prepare("SELECT * FROM hubs WHERE g=? AND kind=?").get(g, k);
const card = (id) => cards.find((x) => x.id === id);
const label = (id) =>
  "#" + id + " " + card(id).name + " · " + tiers[card(id).rarity];
const offer = (g, id) =>
  db.prepare("SELECT * FROM offers WHERE g=? AND id=?").get(g, id);
const stock = (g, u, id) =>
  db.prepare("SELECT n FROM album WHERE g=? AND u=? AND id=?").get(g, u, id)
    ?.n || 0;
export function available(g, u, id) {
  return (
    stock(g, u, id) -
    db
      .prepare(
        "SELECT (SELECT COUNT(*) FROM offers WHERE g=? AND seller=? AND give=? AND state='open' AND ends>?) + (SELECT COUNT(*) FROM trade_proposals WHERE g=? AND proposer=? AND give=? AND state='open') AS n",
      )
      .get(g, u, id, Date.now(),g,u,id).n
  );
}
function ensure(ok, msg) {
  if (!ok) throw new RangeError(msg);
}
function atomic(fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const x = fn();
    db.exec("COMMIT");
    return x;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
export function createOffer(g, ch, seller, give, want) {
  return atomic(() => {
    const cfg=config(g);
    ensure(hub(g,"market")?.ch===ch||cfg.gameChannel===ch,"Öffne Trading über das Sammelspiel-Menü.");
    ensure(
      card(give) && (!want || (card(want) && give !== want)),
      "Gib eine gültige Kartennummer ein.",
    );
    ensure(
      available(g, seller, give) > 0,
      "Du besitzt keine freie Kopie dieser Karte.",
    );
    const open = db
      .prepare(
        "SELECT COUNT(*) AS n FROM offers WHERE g=? AND seller=? AND state='open' AND ends>?",
      )
      .get(g, seller, Date.now()).n;
    ensure(cfg.tradeEnabled, "Der Handel ist pausiert.");
    ensure(open < cfg.maxOffers, "Dein Angebotslimit ist erreicht.");
    ensure(
      !cfg.duplicates || available(g, seller, give) > 1,
      "Du darfst nur doppelte Karten anbieten.",
    );
    ensure(
      !want || !cfg.equalTier || card(give).rarity === card(want).rarity,
      "Beide Karten müssen gleich selten sein.",
    );
    const id = randomUUID();
    db.prepare("INSERT INTO offers VALUES(?,?,?,NULL,?,?,?,?,'open',NULL)").run(
      id,
      g,
      ch,
      seller,
      give,
      want,
      Date.now() + cfg.tradeHours * 3600000,
    );
    audit(
      g,
      "Handel",
      "Angebot erstellt",
      seller,
      `Karte #${give} gegen #${want}`,
    );
    return offer(g, id);
  });
}
export function createProposal(g, listingId, proposer, give) {
  return atomic(() => {
    const listing=offer(g,listingId), cfg=config(g);
    ensure(listing?.state==="open"&&listing.ends>Date.now()&&listing.want===0,"Dieses Kartenangebot ist nicht mehr offen.");
    ensure(proposer!==listing.seller,"Du kannst dein eigenes Angebot nicht beantworten.");
    ensure(card(give)&&available(g,proposer,give)>0,"Du brauchst eine freie Kopie der angebotenen Karte.");
    ensure(cfg.tradeEnabled,"Der Handel ist pausiert.");
    ensure(!cfg.equalTier||card(give).rarity===card(listing.give).rarity,"Die Seltenheiten stimmen nicht überein.");
    const id=randomUUID();
    db.prepare("INSERT INTO trade_proposals VALUES(?,?,?,?,?,'open',?)").run(id,g,listingId,proposer,give,Date.now());
    audit(g,"Handel","Tauschangebot eingegangen",proposer,`#${give} für #${listing.give}`);
    return db.prepare("SELECT * FROM trade_proposals WHERE id=?").get(id);
  });
}
export function acceptProposal(g,id,seller) {
  return atomic(() => {
    const p=db.prepare("SELECT * FROM trade_proposals WHERE g=? AND id=?").get(g,id),listing=p&&offer(g,p.listing),cfg=config(g);
    ensure(p?.state==="open"&&listing?.state==="open"&&listing.ends>Date.now(),"Dieses Tauschangebot ist nicht mehr offen.");
    ensure(seller===listing.seller,"Nur der Anbieter der Karte kann ein Tauschangebot annehmen.");
    ensure(cfg.tradeEnabled,"Der Handel ist pausiert.");
    ensure(stock(g,p.proposer,p.give)>0&&stock(g,seller,listing.give)>0,"Eine der Karten ist nicht mehr verfügbar.");
    for(const [from,to,id] of [[seller,p.proposer,listing.give],[p.proposer,seller,p.give]]) {
      ensure(db.prepare("UPDATE album SET n=n-1 WHERE g=? AND u=? AND id=? AND n>0").run(g,from,id).changes===1,"Eine Karte fehlt.");
      db.prepare("DELETE FROM album WHERE g=? AND u=? AND id=? AND n=0").run(g,from,id);
      db.prepare("INSERT INTO album VALUES(?,?,?,1,?) ON CONFLICT(g,u,id) DO UPDATE SET n=n+1").run(g,to,id,cfg["points"+card(id).rarity]);
    }
    db.prepare("UPDATE offers SET state='sold',buyer=? WHERE id=?").run(p.proposer,listing.id);
    db.prepare("UPDATE trade_proposals SET state=CASE WHEN id=? THEN 'accepted' ELSE 'closed' END WHERE listing=? AND state='open'").run(id,listing.id);
    audit(g,"Handel","Tauschangebot angenommen",seller,`#${listing.give} gegen #${p.give}`);
    return {listing,proposal:p};
  });
}
export function finish(g, id, u, cancel = false) {
  return atomic(() => {
    const x = offer(g, id);
    ensure(
      x && x.state === "open" && x.ends > Date.now(),
      "Dieses Angebot ist nicht mehr offen.",
    );
    if (cancel) ensure(u === x.seller, "Nur der Anbieter kann zurückziehen.");
    else {
      const cfg = config(g);
      ensure(cfg.tradeEnabled, "Der Handel ist pausiert.");
      ensure(
        !cfg.duplicates ||
          (available(g, u, x.want) > 1 && available(g, x.seller, x.give) > 0),
        "Es dürfen nur doppelte Karten getauscht werden.",
      );
      ensure(
        !cfg.equalTier || card(x.give).rarity === card(x.want).rarity,
        "Die Seltenheiten stimmen nicht überein.",
      );
      ensure(hub(g,"market")?.ch===x.ch||cfg.gameChannel===x.ch,"Handel hier nicht verfügbar.");
      ensure(u !== x.seller, "Du kannst kein eigenes Angebot annehmen.");
      ensure(
        available(g, u, x.want) > 0 && stock(g, x.seller, x.give) > 0,
        "Eine der Karten fehlt oder ist reserviert.",
      );
      for (const [from, to, key] of [
        [u, x.seller, x.want],
        [x.seller, u, x.give],
      ]) {
        ensure(
          db
            .prepare(
              "UPDATE album SET n=n-1 WHERE g=? AND u=? AND id=? AND n>0",
            )
            .run(g, from, key).changes === 1,
          "Karte fehlt.",
        );
        db.prepare("DELETE FROM album WHERE g=? AND u=? AND id=? AND n=0").run(
          g,
          from,
          key,
        );
        db.prepare(
          "INSERT INTO album VALUES(?,?,?,1,?) ON CONFLICT(g,u,id) DO UPDATE SET n=n+1",
        ).run(g, to, key, cfg["points" + card(key).rarity]);
      }
    }
    db.prepare("UPDATE offers SET state=?,buyer=? WHERE id=?").run(
      cancel ? "cancel" : "sold",
      cancel ? null : u,
      id,
    );
    if(cancel)db.prepare("UPDATE trade_proposals SET state='closed' WHERE listing=? AND state='open'").run(id);
    audit(
      g,
      "Handel",
      cancel ? "Angebot zurückgezogen" : "Tausch abgeschlossen",
      u,
      `#${x.give} ↔ #${x.want}`,
    );
    return offer(g, id);
  });
}
const art = (id, x, y, w) =>
  `<image x="${x}" y="${y}" width="${w}" height="${w}" preserveAspectRatio="xMidYMid slice" xlink:href="${embeddedArt(id)}"/>`;
const canvas = (w, h, body) =>
  png(
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}"><defs><linearGradient id="l" x2="1" y2="1"><stop stop-color="#432b71"/><stop offset="1" stop-color="#121026"/></linearGradient></defs><rect width="${w}" height="${h}" rx="28" fill="url(#l)"/><g fill="#fff" font-weight="bold">${body}</g></svg>`,
  );
export function spread(rows, t, showMissing = true) {
  const list = cards.filter((x) => x.t === t);
  return canvas(
    1000,
    970,
    `<text x="32" y="58" font-size="32">KURAZAI   /   ${categories[t].toUpperCase()}</text>` +
      list
        .map((x, j) => {
          const row = rows.find((y) => y.id === x.id);
          return `<g transform="translate(${26 + (j % 4) * 240} ${87 + Math.floor(j / 4) * 290})"><rect rx="12" width="226" height="276" fill="#14132b"/>${row ? art(x.id, 8, 8, 210) : '<text x="90" y="148" font-size="100" fill="#595274">?</text>'}<text x="12" y="241" font-size="17">${row || showMissing ? x.name : "Unbekannt"}</text><text x="12" y="264" font-size="15" fill="#c6a9ff">#${x.id}    ${row ? "× " + row.n : "FEHLT"}</text></g>`;
        })
        .join(""),
  );
}
const button = (id, label, style = 2) => ({
  type: 2,
  style,
  custom_id: "kz:" + id,
  label,
});
const row = (...components) => ({ type: 1, components });
const file = (attachment) => [{ name: "kurazai.png", attachment }];
const embed = (title, description) => [
  {
    title,
    description,
    color: 0xb08aff,
    image: { url: "attachment://kurazai.png" },
  },
];
function panel(kind, cfg) {
  const book = kind === "book";
  const title = book ? "Mein Sammelbuch" : "Kartenhandel";
  return {
    embeds: embed(
      cfg[kind + "Title"],
      book
        ? cfg.bookText
        : cfg.tradeEnabled
          ? cfg.marketText +
            " · " +
            cfg.tradeHours +
            " Std. · Max. " +
            cfg.maxOffers +
            " offen." +
            (cfg.duplicates ? " Nur Duplikate." : " Auch letzte Kopien.") +
            (cfg.equalTier ? " Nur gleiche Seltenheit." : "")
          : "Handel pausiert.",
    ),
    files: file(
      canvas(
        940,
        270,
        `<text x="36" y="90" font-size="24" fill="#b9ffd9">KURAZAI   /   CARDS</text><text x="36" y="165" font-size="46">${title}</text>` +
          [book ? 111 : 205, book ? 311 : 401, book ? 411 : 108]
            .map((id, j) => art(id, 510 + j * 125, 35 + j * 26, 165))
            .join(""),
      ),
    ),
    components: [
      book
        ? row(
            button("book:0", "Sammelbuch öffnen", 1),
            button("daily", "Daily Drop", 3),
            button("rank", "Rangliste"),
          )
        : row(
            button("new", "Angebot erstellen", 1),
            button("mine", "Meine Angebote"),
            button("book:0", "Mein Album"),
          ),
    ],
  };
}
export async function publishHubs(g, p) {
  for (const kind of ["book", "market"]) {
    let ch = p[kind];
    const old = hub(g.id, kind);
    if (ch === "keep") continue;
    if (ch === "new") {
      const made = await g.channels.create({
        name: config(g.id)[kind + "Name"],
        type: C.GuildText,
      });
      ch = made.id;
    }
    let msg;
    if (ch) {
      const channel = g.channels.cache.get(ch);
      ensure(
        channel?.type === C.GuildText &&
          channel
            .permissionsFor(g.members.me)
            ?.has([P.ViewChannel, P.SendMessages, P.EmbedLinks, P.AttachFiles]),
        "Für die Kartenkanäle fehlen Schreib-, Datei- oder Embed-Rechte.",
      );
      msg = await channel.send(panel(kind, config(g.id)));
    }
    if (kind === "market" && old?.ch !== ch)
      db.prepare(
        "UPDATE offers SET state='cancel' WHERE g=? AND state='open'",
      ).run(g.id);
    db.prepare("DELETE FROM hubs WHERE g=? AND kind=?").run(g.id, kind);
    if (ch)
      db.prepare("INSERT INTO hubs VALUES(?,?,?,?)").run(
        g.id,
        kind,
        ch,
        msg.id,
      );
    if (old)
      await g.channels.cache
        .get(old.ch)
        ?.messages.edit(old.m, { components: [] })
        .catch(() => {});
  }
}
function offerPost(x) {
  return {
    embeds: embed(
      x.want ? "Karte gegen Karte" : "Karte zum Tausch",
      "<@" + x.seller + ">\n**Bietet** " + label(x.give) +
        (x.want ? "\n**Sucht** " + label(x.want) : "\nMach ein Tauschangebot mit einer Karte aus deiner Sammlung.") +
        "\nEndet <t:" +
        Math.floor(x.ends / 1000) +
        ":R>",
    ),
    files: file(
      canvas(
        680,
        270,
        art(x.give, 24, 20, 230) +
        (x.want ? art(x.want, 426, 20, 230) : '<text x="440" y="150" font-size="30">DEIN ANGEBOT</text>') +
          '<text x="288" y="159" font-size="88">⇄</text>',
      ),
    ),
    components: [
      row(
        x.want ? button("check:" + x.id, "Tausch prüfen", 3) : button("propose:" + x.id, "Tauschangebot machen", 3),
        button("cancel:" + x.id, "Zurückziehen"),
      ),
    ],
  };
}
const privateText = (i, content) => i.reply({ content, flags: 64 });
export async function handleHub(i) {
  if (!i.guild || !i.customId?.startsWith("kz:")) return;
  const [_, cmd, id] = i.customId.split(":"),
    g = i.guild.id,
    u = i.user.id,
    ch = i.channelId;
  const book = hub(g, "book"),
    market = hub(g, "market"),
    cfg = config(g);
  try {
    ensure(
      ch === book?.ch || ch === market?.ch || ch === cfg.gameChannel,
      "Dieser Kartenkanal ist deaktiviert.",
    );
    if (cmd === "book" || cmd === "album") {
      ensure(cfg.cmd_album, "Das Album ist deaktiviert.");
      const t = Number(id);
      ensure(categories[t], "Kategorie fehlt.");
      const update = i.message?.flags.has(64);
      if (update) await i.deferUpdate();
      else await i.deferReply({ flags: 64 });
      await i.editReply({ ...albumPage(g, u, cfg, t), attachments: [] });
      return;
    }
    if (cmd === "daily" || cmd === "rank") {
      const n = cmd === "daily" ? "daily" : "leaderboard";
      ensure(cfg["cmd_" + n], "Dieser Befehl ist deaktiviert.");
      return await play(i, cfg, n);
    }
    ensure(ch === market?.ch || ch === cfg.gameChannel, "Öffne Trading über das Sammelspiel-Menü.");
    if (!cfg.tradeEnabled && !["cancel", "mine"].includes(cmd))
      throw new RangeError("Handel pausiert.");
    if (cmd === "new") {
      return await i.showModal({
        custom_id: "kz:post",
        title: "Karte ausstellen",
        components: ["Kartennummer deiner Karte"].map((label, j) =>
          row({
            type: 4,
            custom_id: "id" + j,
            label,
            style: 1,
            required: true,
            min_length: 3,
            max_length: 3,
            placeholder: "111",
          }),
        ),
      });
    }
    if (cmd === "mine") {
      const own = db
        .prepare(
          "SELECT * FROM offers WHERE g=? AND ch=? AND seller=? AND state='open' AND ends>?",
        )
        .all(g, ch, u, Date.now());
      return await i.reply({
        flags: 64,
        content: own.length
          ? own
              .map(
                (x, j) => j + 1 + ". " + label(x.give) + (x.want ? " → " + label(x.want) : " · Tauschangebote offen"),
              )
              .join("\n")
          : "Du hast keine offenen Angebote.",
        components: own.map((x, j) =>
          row(
            ...(x.want===0?[button("offers:"+x.id,"Angebote für #"+x.give+" ansehen",1),button("cancel:"+x.id,"Zurückziehen",4)]:[button("cancel:" + x.id, "Angebot " + (j + 1) + " zurückziehen", 4)]),
          ),
        ),
      });
    }
    if (cmd === "post") {
      await i.deferReply({ flags: 64 });
      const give=Number(i.fields.getTextInputValue("id0"));
      ensure(card(give)&&available(g,u,give)>0,"Wähle eine gültige Karte, von der du eine freie Kopie besitzt.");
      return await i.editReply({
        content:
          "Du bietest **" +
          label(give) +
          "** zur Verhandlung. Andere Mitglieder können dir anschließend Tauschangebote senden. " +
          (stock(g, u, give) === 1 ? "Das ist deine letzte Kopie. " : "") +
          "Nach Veröffentlichung kann jemand sofort verbindlich tauschen.",
        components: [
          row(
            button("publish:" + give,cfg.tradeHours+" Stunden ausstellen",3),
          ),
        ],
      });
    }
    if (cmd === "publish") {
      await i.deferUpdate();
      const x = createOffer(
        g,
        ch,
        u,
        Number(id),0,
      );
      let msg;
      try {
        msg = await i.channel.send(offerPost(x));
        db.prepare("UPDATE offers SET m=? WHERE id=?").run(msg.id, x.id);
      } catch (e) {
        finish(g, x.id, u, true);
        throw e;
      }
      return await i.editReply({
        content: "Dein Angebot ist online. " + msg.url,
        components: [],
      });
    }
    if(cmd==="propose") {
      return await i.showModal({custom_id:"kz:proposal:"+id,title:"Tauschangebot senden",components:[row({type:4,custom_id:"card",label:"Deine angebotene Kartennummer",style:1,required:true,min_length:3,max_length:3,placeholder:"201"})]});
    }
    if(cmd==="proposal") {
      await i.deferReply({flags:64});
      const proposal=createProposal(g,id,u,Number(i.fields.getTextInputValue("card")));
      return await i.editReply({content:`Dein Angebot für **#${offer(g,id).give} ${card(offer(g,id).give).name}** wurde an <@${offer(g,id).seller}> gesendet.`,components:[]});
    }
    if(cmd==="offers") {
      const listing=offer(g,id);ensure(listing?.seller===u&&listing.want===0,"Diese Angebotsliste gehört dir nicht.");
      const proposals=db.prepare("SELECT * FROM trade_proposals WHERE g=? AND listing=? AND state='open' ORDER BY created").all(g,id);
      return await i.reply({flags:64,content:proposals.length?`**Tauschangebote für ${label(listing.give)}**\n`+proposals.map((p,j)=>`${j+1}. <@${p.proposer}> bietet ${label(p.give)}`).join("\n"):"Noch keine Tauschangebote eingegangen.",components:proposals.map(p=>row(button("acceptproposal:"+p.id,"Angebot von #"+p.give+" annehmen",3)))});
    }
    if(cmd==="acceptproposal") {
      await i.deferReply({flags:64});
      const result=acceptProposal(g,id,u);
      if(result.listing.m)await i.channel.messages.edit(result.listing.m,{content:`✅ Tausch abgeschlossen: #${result.listing.give} gegen #${result.proposal.give}`,components:[]}).catch(()=>{});
      return await i.editReply({content:"Tauschangebot angenommen. Beide Karten wurden getauscht.",components:[]});
    }
    const x = offer(g, id);
    ensure(
      x?.ch === ch && x.state === "open" && x.ends > Date.now(),
      "Dieses Angebot ist nicht mehr offen.",
    );
    if (cmd === "check") {
      ensure(x.seller !== u, "Eigene Angebote kannst du nur zurückziehen.");
      ensure(
        available(g, u, x.want) > 0,
        "Du hast keine freie Kopie der gesuchten Karte.",
      );
      return await i.reply({
        flags: 64,
        content:
          "Du gibst **" +
          label(x.want) +
          "** und erhältst **" +
          label(x.give) +
          "**." +
          (stock(g, u, x.want) === 1 ? " Das ist deine letzte Kopie!" : "") +
          " Der Tausch ist verbindlich.",
        components: [row(button("accept:" + id, "Jetzt tauschen", 3))],
      });
    }
    ensure(cmd === "cancel" || cmd === "accept", "Unbekannte Aktion.");
    await i.deferReply({ flags: 64 });
    if (cmd === "accept") {
      const seller = await i.guild.members
        .fetch({ user: x.seller, force: true })
        .catch(() => null);
      ensure(
        seller && i.channel.permissionsFor(seller)?.has(P.ViewChannel),
        "Anbieter ist nicht mehr erreichbar.",
      );
    }
    finish(g, id, u, cmd === "cancel");
    const result =
      cmd === "cancel" ? "Angebot zurückgezogen." : "Tausch abgeschlossen.";
    await i.editReply(result);
    if (x.m)
      await i.channel.messages
        .edit(x.m, { content: "**" + result + "**", components: [] })
        .catch(() => {});
  } catch (e) {
    const content =
      e instanceof RangeError
        ? e.message
        : "Aktion fehlgeschlagen. Prüfe bitte dein Album und die Kanalrechte.";
    if (!(e instanceof RangeError))
      audit(g, "Handel", "Aktion fehlgeschlagen", u, e.message);
    if (i.deferred || i.replied) await i.editReply({ content, components: [] });
    else await privateText(i, content);
  }
}
export async function expire(bot) {
  const rows = db
    .prepare("SELECT * FROM offers WHERE state='open' AND ends<=? LIMIT 20")
    .all(Date.now());
  for (const x of rows) {
    db.prepare("UPDATE offers SET state='expired' WHERE id=?").run(x.id);
    db.prepare("UPDATE trade_proposals SET state='closed' WHERE listing=? AND state='open'").run(x.id);
    audit(
      x.g,
      "Handel",
      "Angebot abgelaufen",
      x.seller,
      `#${x.give} gegen #${x.want}`,
    );
    if (x.m)
      await bot.guilds.cache
        .get(x.g)
        ?.channels.cache.get(x.ch)
        ?.messages.edit(x.m, { content: "Angebot abgelaufen.", components: [] })
        .catch(() => {});
  }
}
const refreshed = new Map();
const hubSignature=(cfg,kind)=>JSON.stringify([cfg[kind+"Title"],cfg[kind+"Text"],cfg.tradeEnabled,cfg.tradeHours,cfg.maxOffers,cfg.duplicates,cfg.equalTier]);
export async function refreshHubs(bot) {
  for (const x of db.prepare("SELECT * FROM hubs").all()) {
    const cfg = config(x.g),
      signature = hubSignature(cfg,x.kind);
    const ch = bot.guilds.cache.get(x.g)?.channels.cache.get(x.ch);
    if (!ch || refreshed.get(x.m) === signature) continue;
    await ch.messages
      .edit(x.m, { embeds: panel(x.kind, cfg).embeds })
      .then(() => refreshed.set(x.m, signature))
      .catch(() => {});
  }
}
