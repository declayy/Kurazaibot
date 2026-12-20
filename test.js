import test from "node:test";
import assert from "node:assert/strict";
import { PermissionFlagsBits as P, Collection } from "discord.js";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { validFormPost, readFormPost } from "./security.js";
import { Readable } from "node:stream";
import { normalizeDashboardSection, groups, defaults, readOptions, cardSettingKeys } from "./options.js";
process.env.TWITCH_ID = "mockclient";
process.env.TWITCH_SECRET = "mocksecret";
process.env.DB_FILE = ":memory:";
process.env.CHECK_ONLY = "1";
process.env.DISCORD_TOKEN = "dummy";
const {
  db,
  save,
  config,
  admins,
  level,
  earn,
  checkChannels,
  eligible,
  audit,
} = await import("./core.js");
const botModule = await import("./bot.js");
test("Ausgewählter Server zeigt die drei Dashboard-Bereiche und Audit-Historie", async () => {
  const { home } = await import("./panel.js");
  const g = { g: "dashboard", name: "Kurazai Test" };
  const html = home(g, { csrf: "test" });
  for (const label of ["Designtemplates", "Settings", "Logs"])
    assert.ok(html.includes(label));
  assert.ok(html.includes("Einrichtung"));
  assert.ok(html.includes("Sammelspiel-Menü · Kanal auswählen"));
  audit(g.g, "Discord", "Testereignis", "Testperson", "Details");
  assert.deepEqual(
    {
      ...db
        .prepare("SELECT category,event,actor,detail FROM audit WHERE g=?")
        .get(g.g),
    },
    {
      category: "Discord",
      event: "Testereignis",
      actor: "Testperson",
      detail: "Details",
    },
  );
});
test("Server-Startseite rendert nur eine gemeinsame Kopf- und Fußleiste", async () => {
  const { serverDashboardPage } = await import("./layout.js"),
    html = serverDashboardPage(
      { g: "single-shell", name: "Kurazai Test", channels: "[]" },
      { csrf: "test" },
    ),
    source = readFileSync(new URL("./web.js", import.meta.url), "utf8");
  assert.equal((html.match(/<header>/g) || []).length, 1);
  assert.equal((html.match(/<footer>/g) || []).length, 1);
  assert.match(html, /SERVER DASHBOARD/);
  assert.match(source, /if \(!section\) return send\(serverDashboardPage\(g, s\)\)/);
});
test("Settings-POST akzeptiert Formulare und blockiert Cross-Site-Requests", () => {
  const request = (headers) => ({ headers });
  assert.equal(
    validFormPost(
      request({
        origin: "https://kurazai.duckdns.org/",
        "content-type": "application/x-www-form-urlencoded; charset=UTF-8",
      }),
    ),
    true,
  );
  assert.equal(
    validFormPost(
      request({
        origin: "https://evil.example",
        "sec-fetch-site": "cross-site",
        "content-type": "application/x-www-form-urlencoded",
      }),
    ),
    false,
  );
  assert.equal(
    validFormPost(
      request({
        "sec-fetch-site": "same-origin",
        "content-type": "application/x-www-form-urlencoded",
      }),
    ),
    true,
  );
  assert.equal(
    validFormPost(
      request({
        "sec-fetch-site": "cross-site",
        "content-type": "application/x-www-form-urlencoded",
      }),
    ),
    false,
  );
  assert.equal(
    validFormPost(
      request({
        origin: "https://kurazai.duckdns.org",
        "content-type": "application/json",
      }),
    ),
    false,
  );
});
test("Multipart-POST liest Bannerdateien und Formfelder", async () => {
  const boundary = "KzUploadBoundary123",
    bytes = Buffer.from([0, 1, 2, 255, 13, 10, 4]),
    body = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="section"\r\n\r\nJoin/Leave-Settings\r\n--${boundary}\r\nContent-Disposition: form-data; name="welcomeBannerFile"; filename="welcome.png"\r\nContent-Type: image/png\r\n\r\n`),
      bytes,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]),
    request = Readable.from([body]);
  request.headers = {
    "content-type": `multipart/form-data; boundary=${boundary}`,
    "sec-fetch-site": "same-origin",
  };
  assert.equal(validFormPost(request), true);
  const form = await readFormPost(request);
  assert.equal(form.get("section"), "Join/Leave-Settings");
  assert.equal(form.uploads.get("welcomeBannerFile").name, "welcome.png");
  assert.deepEqual(form.uploads.get("welcomeBannerFile").data, bytes);
});
test("Dashboard erkennt alte Bereichslinks und führt unbekannte Links zurück", () => {
  assert.equal(normalizeDashboardSection("design"), "Designtemplates");
  assert.equal(normalizeDashboardSection("cards"), "Kartenkanäle");
  assert.equal(normalizeDashboardSection("settings"), "Settings");
  assert.equal(normalizeDashboardSection("Logs"), "Logs");
  assert.equal(normalizeDashboardSection("mitgliederzähler"), "Membercounter");
  assert.equal(normalizeDashboardSection("all"), "Settings");
  assert.equal(normalizeDashboardSection("unbekannt"), null);
  assert.equal(normalizeDashboardSection(null), null);
  const source = readFileSync(new URL("./web.js", import.meta.url), "utf8");
  assert.match(source, /if \(requestedSection && !section\) return send\(serverDashboardPage\(g, s\)\)/);
  assert.match(source, /"Änderungen gespeichert\."/);
  assert.match(source, /Kurazai web request failed/);
  assert.match(source, /status: e\?\.status/);
});
test("Settings erscheinen in der gewünschten Reihenfolge und die Oberfläche hilft beim Navigieren", async () => {
  assert.deepEqual(
    groups.map(([name]) => name),
    [
      "General",
      "Join/Leave-Settings",
      "Membercounter",
      "Reactionroles",
      "JoinToCreate",
      "Level & XP",
      "Sammelspiel",
      "Chatcommands",
      "Logs",
      "Extern (Twitch)",
    ],
  );
  const { render } = await import("./panel.js"),
    html = render({ g: "ui", name: "Kurazai UI", channels: "[]" }, { csrf: "test" });
  assert.ok(html.includes('id="settings-search"'));
  assert.ok(html.includes('data-settings-form'));
  assert.ok(html.includes('/dashboard-ui.js'));
  assert.ok(html.includes('name="rolesBannerFile"'));
  assert.ok(html.includes('name="publishRoles"'));
  assert.ok(!html.includes('Reactionroles-Editor'));
  assert.ok(!html.includes("<main><div class=\"settings-toolbar\""));
  const uiScript = readFileSync(new URL("./dashboard-ui.js", import.meta.url), "utf8");
  assert.ok(uiScript.includes("Änderungen nicht gespeichert"));
  assert.ok(uiScript.includes('data-reset-settings'));
  assert.ok(uiScript.includes('data-save-settings'));
  assert.ok(uiScript.includes('reset.disabled = true'));
  assert.ok(uiScript.includes('save.disabled = true'));
  assert.ok(uiScript.includes("addEventListener(\"beforeunload\""));
  const styles = readFileSync(new URL("./site.css", import.meta.url), "utf8");
  assert.match(styles, /\.settings-main form\[data-settings-form\] \{ width: 100%; max-width: none/);
  assert.match(styles, /\.settings-subgroup \.controls\.controls-stack \{ grid-template-columns: minmax\(0, 1fr\); \}/);
  assert.match(styles, /\.settings-subgroup \{ padding: 14px 0 0; border: 0; border-radius: 0; background: transparent; box-shadow: none; \}/);
  assert.match(styles, /\.settings-subgroup\.separated \{ padding: 24px 0 4px; \}/);
});
test("Jeder Settings-Tab rendert seine vollständigen Felder und gemeinsame Gestaltung", async () => {
  const { render } = await import("./panel.js"),
    channels = [
      { id: "text-a", voice: false, name: "allgemein" },
      { id: "text-b", voice: false, name: "ankündigungen" },
      { id: "voice-a", voice: true, name: "Lounge" },
    ],
    g = { g: "settings-audit", name: "Designprüfung", channels: JSON.stringify(channels) },
    source = readFileSync(new URL("./site.css", import.meta.url), "utf8");
  for (const [name, , options] of groups) {
    const html = render(g, { csrf: "test" }, "", name);
    assert.ok(html.includes('class="settings-card"'), `${name} zeigt eine Settings-Karte`);
    assert.ok(html.includes('name="section" value='), `${name} wird beim Speichern beibehalten`);
    for (const key of Object.keys(options)) {
      if (key === "extraJoins") continue;
      if (name === "Sammelspiel" && !cardSettingKeys.includes(key)) continue;
      assert.ok(html.includes(
      `name="${key}"`), `${name} enthält ${key}`);
    }
    if (["Membercounter", "JoinToCreate", "Level & XP", "Logs", "Extern (Twitch)"].includes(name)) {
      const datalistChannels = [...html.matchAll(/<option value="#[^"]+\[[^\]]+\]"/g)];
      assert.ok(datalistChannels.length >= 1, `${name} hat auswählbare Kanäle`);
    }
  }
  assert.match(render(g, { csrf: "test" }, "", "Sammelspiel"), /name="gameChannel"/);
  const cardsSettings=render(g,{csrf:"test"},"","Sammelspiel");
  assert.match(cardsSettings,/Spielort[\s\S]*Daily Drops[\s\S]*Kartenanzeige/);
  assert.match(cardsSettings,/name="gameChannel"/);
  assert.match(cardsSettings,/name="dropTimezone"/);
  assert.match(cardsSettings,/data-add-drop-time/);
  assert.match(cardsSettings,/name="dropTimes"/);
  assert.match(cardsSettings,/name="publishGame" value="1"/);
  assert.match(cardsSettings,/Europe \/ Berlin/);
  assert.doesNotMatch(cardsSettings,/name="bookTitle"|name="marketTitle"|name="tradeHours"/);
  const xp = render(g, { csrf: "test" }, "", "Level & XP");
  for (const text of ["Chat-XP", "Talk-XP", "Level &amp; Rangliste", "Gemeinsame XP-Ausnahmen"])
    assert.ok(xp.includes(text));
  const joinLeave = render(g, { csrf: "test" }, "", "Join/Leave-Settings");
  assert.ok(joinLeave.indexOf("<h3>Welcome</h3>") < joinLeave.indexOf("<h3>Leave</h3>"));
  assert.match(joinLeave, /type="file" name="welcomeBannerFile"/);
  assert.match(joinLeave, /type="file" name="leaveBannerFile"/);
  assert.match(source, /\.catalog-hero/);
  assert.match(source, /\.settings-card/);
  assert.match(source, /\.panel \.chooser/);
  assert.match(source, /\.servers article/);
  assert.match(source, /prefers-reduced-motion/);
  assert.match(source, /:focus-visible/);
});
test("XP cooldown, Talk und Servertrennung", () => {
  assert.equal(earn("a", "1", true, 70000), 1);
  assert.equal(earn("a", "1", false), 1);
  assert.equal(earn("a", "1", true, 129999), 0);
  assert.equal(earn("a", "1", true, 130000), 1);
  assert.equal(earn("b", "1", true, 130000), 1);
  assert.equal(
    db.prepare("SELECT points FROM xp WHERE g='a'").get().points,
    25,
  );
  assert.deepEqual(
    [0, 99, 100, 399, 400].map((x) => level(x)),
    [0, 0, 1, 1, 2],
  );
  assert.equal(eligible({ user: { bot: true } }), false);
  assert.equal(eligible({ user: {}, voice: { selfDeaf: true } }), false);
});
test("Talk-XP wendet Mindestanzahl, Ausschlüsse und Mute-Filter je Kanal an", () => {
  const { awardVoiceXP } = botModule,
    user = (id, flags = {}) => ({
      id,
      user: { bot: false },
      voice: {
        selfDeaf: false,
        serverDeaf: false,
        selfMute: false,
        serverMute: false,
        ...flags,
      },
    }),
    channel = (id, members) => ({
      id,
      isVoiceBased: () => true,
      members: {
        filter: (predicate) => {
          const eligibleMembers = members.filter(predicate);
          return {
            size: eligibleMembers.length,
            values: () => eligibleMembers.values(),
          };
        },
      },
    }),
    channels = new Map([
      ["enough", channel("enough", [user("talk-a"), user("talk-b")])],
      ["lonely", channel("lonely", [user("talk-lonely")])],
      [
        "deaf",
        channel("deaf", [user("talk-deaf-ok"), user("talk-deaf", { selfDeaf: true })]),
      ],
      [
        "muted",
        channel("muted", [user("talk-muted-ok"), user("talk-muted", { selfMute: true })]),
      ],
      ["afk", channel("afk", [user("talk-afk-a"), user("talk-afk-b")])],
      ["excluded", channel("excluded", [user("talk-excluded-a"), user("talk-excluded-b")])],
      ["join", channel("join", [user("talk-join-a"), user("talk-join-b")])],
      ["count", channel("count", [user("talk-count-a"), user("talk-count-b")])],
    ]),
    guild = { id: "voice-xp-test", afkChannelId: "afk", channels: { cache: channels } };
  save(guild.id, {
    ...config(guild.id),
    voice: true,
    voiceXP: 7,
    minimum: 2,
    deaf: false,
    muted: false,
    exclude: ["excluded"],
    join: "join",
    count: "count",
  });
  assert.equal(awardVoiceXP(guild, 300000), 2);
  for (const id of ["talk-a", "talk-b"])
    assert.equal(
      db.prepare("SELECT points FROM xp WHERE g=? AND u=?").get(guild.id, id)
        .points,
      7,
    );
  for (const id of [
    "talk-lonely",
    "talk-deaf",
    "talk-deaf-ok",
    "talk-muted",
    "talk-muted-ok",
    "talk-excluded-a",
    "talk-join-a",
    "talk-count-a",
  ])
    assert.equal(
      db.prepare("SELECT points FROM xp WHERE g=? AND u=?").get(guild.id, id),
      undefined,
    );
  save(guild.id, {
    ...config(guild.id),
    minimum: 1,
    deaf: true,
    muted: true,
  });
  assert.equal(awardVoiceXP(guild, 360000), 7);
  for (const id of ["talk-deaf", "talk-deaf-ok", "talk-muted", "talk-muted-ok"])
    assert.equal(
      db.prepare("SELECT points FROM xp WHERE g=? AND u=?").get(guild.id, id)
        .points,
      7,
    );
});
test("Adminrechte und Kanäle", () => {
  assert.deepEqual(
    admins([
      { id: "a", permissions: "8" },
      { id: "b", permissions: "32" },
      { id: "c", owner: true },
    ]),
    ["a", "c"],
  );
  assert.throws(() =>
    checkChannels({ join: "1" }, [{ id: "1", voice: false }]),
  );
  assert.throws(() =>
    checkChannels({ topChannel: "1" }, [{ id: "1", voice: true }]),
  );
  assert.throws(() => checkChannels({ logs: "2" }, []));
  assert.throws(() => save("a", { join: "1", count: "1", twitch: [] }));
  assert.throws(() => save("a", { twitch: ["https://bad"] }));
  save("a", { live: "5", twitch: ["Test", "test"] });
  assert.deepEqual(config("a").twitch, ["test"]);
  assert.deepEqual(config("b").twitch, []);
});
test("Mitgliederzähler: Bots ein-/ausschließen und Kanalname formatieren", async () => {
  const { updateCount } = botModule,
    voice = {
      id: "voice",
      type: 2,
      name: "alt",
      setName: async (name) => {
        voice.name = name;
      },
    },
    members = [{ user: { bot: false } }, { user: { bot: true } }],
    guild = {
      id: "counter-test",
      memberCount: members.length,
      channels: { cache: new Map([[voice.id, voice]]) },
      members: {
        fetch: async () => ({
          filter: (predicate) => ({
            size: members.filter(predicate).length,
          }),
        }),
      },
    };
  save("counter-test", {
    ...config("counter-test"),
    count: voice.id,
    counter: "Mitglieder {anzahl}",
    countBots: true,
  });
  await updateCount(guild);
  assert.equal(voice.name, "Mitglieder 2");
  save("counter-test", { ...config("counter-test"), countBots: false });
  await updateCount(guild);
  assert.equal(voice.name, "Mitglieder 1");
});
test("Join to Create: Raumrechte übernehmen, Mitglied verschieben, leeren Raum löschen", async () => {
  const { voiceState, cleanup } = botModule,
    overwrites = new Map([
      ["everyone", { id: "everyone", allow: 0n, deny: 0n }],
    ]),
    channels = new Map(),
    roomNumber = { value: 0 },
    start = {
      id: "start-room",
      name: "Start",
      parentId: "category",
      nsfw: false,
      permissionOverwrites: { cache: overwrites },
    },
    secondStart = {
      id: "second-start",
      name: "Second Start",
      parentId: "other-category",
      nsfw: false,
      permissionOverwrites: { cache: overwrites },
    },
    guild = {
      id: "join-create-test",
      channels: {
        cache: channels,
        create: async (options) => {
          const room = {
            ...options,
            id: ++roomNumber.value === 1 ? "temporary-room" : `temporary-room-${roomNumber.value}`,
            members: { size: 0 },
            delete: async () => {
              room.deleted = true;
            },
          };
          channels.set(room.id, room);
          return room;
        },
      },
    },
    member = {
      user: { username: "Tester", bot: false },
      displayName: "Tester",
      voice: { channelId: start.id },
    },
    state = {
      guild,
      channelId: start.id,
      channel: start,
      id: "user-1",
      member,
      setChannel: async (room) => {
        state.channelId = room.id;
        member.voice.channelId = room.id;
        room.members.size = 1;
      },
    };
  channels.set(start.id, start);
  channels.set(secondStart.id, secondStart);
  save(guild.id, {
    ...config(guild.id),
    join: start.id,
    roomName: "Talk {name}",
    delay: 1,
    extraJoins: [{
      channel: secondStart.id,
      roomName: "Gaming {name}",
      limit: 6,
      delay: 8,
      talkBitrate: 48,
    }],
  });
  await voiceState({ channelId: null }, state);
  const room = channels.get("temporary-room");
  assert.equal(state.channelId, room.id);
  assert.equal(room.name, "Talk Tester");
  assert.equal(room.parent, start.parentId);
  const creatorOverwrite = room.permissionOverwrites.find((x) => x.id === state.id);
  assert.ok(creatorOverwrite.allow & P.ManageChannels);
  assert.ok(creatorOverwrite.allow & P.Connect);
  assert.deepEqual(room.permissionOverwrites[0], [...overwrites.values()][0]);
  assert.ok(
    db.prepare("SELECT 1 FROM rooms WHERE g=? AND c=?").get(guild.id, room.id),
  );
  room.members.size = 0;
  let deleteCalls = 0;
  const releases = [];
  room.delete = async () => {
    deleteCalls++;
    await new Promise((resolve) => releases.push(resolve));
    room.deleted = true;
  };
  db.prepare("INSERT OR REPLACE INTO empty_since VALUES(?,?)").run(
    room.id,
    Date.now() - 2000,
  );
  const firstCleanup = cleanup(guild, room.id);
  await new Promise((resolve) => setTimeout(resolve, 0));
  const secondCleanup = cleanup(guild, room.id);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(deleteCalls, 1);
  for (const release of releases) release();
  await Promise.all([firstCleanup, secondCleanup]);
  assert.equal(room.deleted, true);
  assert.equal(
    db.prepare("SELECT 1 FROM rooms WHERE c=?").get(room.id),
    undefined,
  );
  const secondMember = { ...member, voice: { channelId: secondStart.id } },
    secondState = {
      ...state,
      channelId: secondStart.id,
      channel: secondStart,
      member: secondMember,
      setChannel: async (created) => {
        secondState.channelId = created.id;
        secondMember.voice.channelId = created.id;
        created.members.size = 1;
      },
    };
  await voiceState({ channelId: null }, secondState);
  const secondRoom = channels.get("temporary-room-2");
  assert.equal(secondState.channelId, secondRoom.id);
  assert.equal(secondRoom.name, "Gaming Tester");
  assert.equal(secondRoom.userLimit, 6);
  assert.equal(secondRoom.bitrate, 48000);
  assert.equal(db.prepare("SELECT delay FROM room_sources WHERE c=?").get(secondRoom.id).delay, 8);
});
test("XP-Ranglisten-Embed wird erstellt, nach 30 Minuten aktualisiert und verschoben", async () => {
  const { refreshRankings } = botModule,
    now = 1800000000000,
    channels = new Map(),
    makeChannel = (id) => {
      const state = { sent: [], edits: [], message: null };
      const channel = {
        id,
        name: id,
        type: 0,
        state,
        send: async (payload) => {
          state.sent.push(payload);
          state.message = {
            id: id + "-message",
            edit: async (update) => {
              state.edits.push(update);
              Object.assign(state.message, update);
            },
          };
          return state.message;
        },
        messages: {
          fetch: async (messageId) => {
            if (state.message?.id === messageId) return state.message;
            throw Object.assign(new Error("Unknown Message"), { code: 10008 });
          },
        },
      };
      channels.set(id, channel);
      return channel;
    },
    first = makeChannel("rank-one"),
    guild = {
      id: "rank-test",
      available: true,
      channels: { cache: channels },
    },
    bot = { guilds: { cache: new Map([[guild.id, guild]]) } };
  db.prepare("DELETE FROM rank_posts WHERE g=?").run(guild.id);
  save(guild.id, { ...config(guild.id), topChannel: first.id, topSize: 2 });
  db.prepare("INSERT INTO xp VALUES(?,?,?,?)").run(guild.id, "user-1", 500, 0);
  db.prepare("INSERT INTO xp VALUES(?,?,?,?)").run(guild.id, "user-2", 300, 0);
  await refreshRankings(bot, now);
  assert.equal(first.state.sent.length, 1);
  assert.equal(first.state.sent[0].embeds[0].title, "🏆 XP-Rangliste");
  assert.equal(first.state.sent[0].embeds[0].image.url, "https://kurazai.duckdns.org/ranking-banner.png");
  assert.deepEqual(first.state.sent[0].attachments, []);
  assert.equal(first.state.sent[0].files, undefined);
  assert.equal(first.state.sent[0].embeds[0].fields.length, 2);
  assert.match(first.state.sent[0].embeds[0].fields[0].value, /<@user-1>/);
  assert.deepEqual(first.state.sent[0].allowedMentions, { parse: [] });
  await refreshRankings(bot, now + 1000);
  assert.equal(first.state.edits.length, 0);
  await refreshRankings(bot, now + 1800000);
  assert.equal(first.state.edits.length, 1);
  assert.equal(
    first.state.edits[0].embeds[0].timestamp,
    new Date(now + 1800000).toISOString(),
  );
  assert.deepEqual(first.state.edits[0].attachments, []);
  assert.equal(first.state.edits[0].files, undefined);
  const second = makeChannel("rank-two");
  save(guild.id, { ...config(guild.id), topChannel: second.id });
  await refreshRankings(bot, now + 1800001);
  assert.equal(second.state.sent.length, 1);
  assert.match(first.state.edits.at(-1).content, /verschoben/);
  assert.equal(
    db.prepare("SELECT ch FROM rank_posts WHERE g=?").get(guild.id).ch,
    second.id,
  );
  save(guild.id, { ...config(guild.id), topChannel: null });
  await refreshRankings(bot, now + 1800002);
  assert.match(second.state.edits.at(-1).content, /deaktiviert/);
  assert.equal(
    db.prepare("SELECT 1 FROM rank_posts WHERE g=?").get(guild.id),
    undefined,
  );
});
test("XP-Rangliste wechselt sofort von einem fehlgeschlagenen Kanal zum neuen Ziel", async () => {
  const { refreshRankings } = botModule,
    now = 1800000000000,
    oldChannel = {
      id: "rank-old-failure",
      name: "old",
      type: 0,
      send: async () => {
        throw Object.assign(new Error("Missing Permissions"), { code: 50013 });
      },
    },
    nextState = { sent: [] },
    nextChannel = {
      id: "rank-new-after-failure",
      name: "new",
      type: 0,
      send: async (payload) => {
        nextState.sent.push(payload);
        return { id: "rank-new-message" };
      },
    },
    guild = {
      id: "rank-failure-test",
      available: true,
      channels: {
        cache: new Map([
          [oldChannel.id, oldChannel],
          [nextChannel.id, nextChannel],
        ]),
      },
    },
    bot = { guilds: { cache: new Map([[guild.id, guild]]) } };
  db.prepare("DELETE FROM rank_posts WHERE g=?").run(guild.id);
  save(guild.id, {
    ...config(guild.id),
    topChannel: oldChannel.id,
  });
  await refreshRankings(bot, now);
  assert.equal(
    db.prepare("SELECT 1 FROM rank_posts WHERE g=?").get(guild.id),
    undefined,
  );
  save(guild.id, { ...config(guild.id), topChannel: nextChannel.id });
  await refreshRankings(bot, now + 1000);
  assert.equal(nextState.sent.length, 1);
  assert.equal(
    db.prepare("SELECT ch FROM rank_posts WHERE g=?").get(guild.id).ch,
    nextChannel.id,
  );
});
test("Ereignisprotokoll respektiert Filter und speichert keine Nachrichtentexte", async () => {
  const { messageLog } = botModule,
    sent = [],
    guild = {
      id: "message-log-test",
      channels: {
        cache: new Map([
          [
            "log-channel",
            { send: async (payload) => sent.push(payload) },
          ],
        ]),
      },
    },
    message = {
      guild,
      id: "message-123",
      url: "https://discord.test/message-123",
      channelId: "source-channel",
      channel: { isThread: () => false },
      author: { username: "Tester", bot: false },
      content: "vertraulicher Nachrichtentext",
    };
  save(guild.id, {
    ...config(guild.id),
    logs: "log-channel",
    deletes: true,
    logBots: false,
  });
  const before = db
    .prepare("SELECT COUNT(*) n FROM audit WHERE g=?")
    .get(guild.id).n;
  messageLog(message, "deletes");
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(sent.length, 1);
  assert.match(sent[0].content, /message-123/);
  assert.doesNotMatch(sent[0].content, /vertraulicher Nachrichtentext/);
  assert.equal(
    db.prepare("SELECT COUNT(*) n FROM audit WHERE g=?").get(guild.id).n,
    before + 1,
  );
  save(guild.id, {
    ...config(guild.id),
    logExclude: ["source-channel", "parent-channel"],
  });
  messageLog(message, "deletes");
  messageLog(
    {
      ...message,
      channelId: "thread-channel",
      channel: { isThread: () => true, parentId: "parent-channel" },
    },
    "deletes",
  );
  messageLog({ ...message, author: { username: "Bot", bot: true } }, "deletes");
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(sent.length, 1);
  assert.equal(
    db.prepare("SELECT COUNT(*) n FROM audit WHERE g=?").get(guild.id).n,
    before + 1,
  );
});
test("Mitgliederprotokoll filtert Bots und Beitritt/Austritt einzeln", async () => {
  const { memberLog } = botModule,
    sent = [],
    guild = {
      id: "member-log-test",
      channels: {
        cache: new Map([
          ["member-log-channel", { send: async (payload) => sent.push(payload) }],
        ]),
      },
    },
    human = {
      guild,
      id: "member-human",
      user: { username: "Mitglied", bot: false },
    },
    botMember = {
      guild,
      id: "member-bot",
      user: { username: "Bot", bot: true },
    };
  save(guild.id, {
    ...config(guild.id),
    logs: "member-log-channel",
    guildMemberAdd: true,
    guildMemberRemove: false,
    logBots: false,
    joinText: "Willkommen {user}",
  });
  assert.equal(await memberLog(human, "guildMemberAdd"), true);
  assert.equal(await memberLog(botMember, "guildMemberAdd"), false);
  assert.equal(await memberLog(human, "guildMemberRemove"), false);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].content, "Willkommen <@member-human>");
  assert.deepEqual(sent[0].allowedMentions, { parse: [] });
  save(guild.id, { ...config(guild.id), logBots: true });
  assert.equal(await memberLog(botMember, "guildMemberAdd"), true);
  assert.equal(sent.length, 2);
});
test("Welcome und Leave haben eigene Kanäle und senden ein Avatar-Banner", async () => {
  const sent = [],
    channel = (name) => ({
      name,
      send: async (payload) => sent.push({ name, payload }),
    }),
    guild = {
      id: "welcome-banner-test",
      name: "Kurazai Testserver",
      memberCount: 41,
      channels: { cache: new Map([
        ["welcome-channel", channel("welcome")],
        ["leave-channel", channel("leave")],
      ]) },
      roles: { cache: new Map() },
    },
    member = {
      guild,
      id: "new-member",
      displayName: "Neues Mitglied",
      user: { username: "Neues Mitglied", bot: false },
      displayAvatarURL: () => "https://cdn.example.invalid/avatar.png",
      roles: { add: async () => {} },
    },
    originalFetch = globalThis.fetch;
  save(guild.id, {
    ...config(guild.id),
    welcomeChannel: "welcome-channel",
    leaveChannel: "leave-channel",
    welcomeBotMessage: "Hallo {user}, du bist der {usercount}. Member!",
    welcomeMessage: "Willkommen auf {server}!",
    leaveBotMessage: "Tschüss {user}, {usercount} Mitglieder bleiben.",
    leaveMessage: "Auf Wiedersehen von {server}!",
    welcomeBanner: true,
    leaveBanner: true,
  });
  const { png } = await import("./graphics.js"),
    background = png('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="100"><rect width="120" height="100" fill="#7544aa"/></svg>');
  db.prepare("INSERT OR REPLACE INTO member_banners VALUES(?,?,?,?,?,?)").run(
    guild.id,
    "welcome",
    "image/png",
    "test.png",
    background,
    Date.now(),
  );
  globalThis.fetch = async () => ({ ok: false });
  try {
    assert.equal(await botModule.welcomeLeave(member, true), true);
    assert.equal(await botModule.welcomeLeave(member, false), true);
  } finally {
    globalThis.fetch = originalFetch;
  }
  assert.deepEqual(sent.map((item) => item.name), ["welcome", "leave"]);
  assert.equal(sent[0].payload.content, "Hallo <@new-member>, du bist der 41. Member!");
  assert.equal(sent[1].payload.content, "Tschüss <@new-member>, 41 Mitglieder bleiben.");
  for (const { payload } of sent) {
    assert.equal(payload.files[0].attachment.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    assert.equal(payload.embeds[0].image.url, `attachment://${payload.files[0].name}`);
    assert.deepEqual(payload.allowedMentions, { parse: [], users: ["new-member"] });
  }
});
test("Twitch kündigt neue Streams einmal an und wiederholt fehlende Zustellungen", async () => {
  const { poll } = await import("./twitch.js");
  const orig = globalThis.fetch;
  let id = "1",
    count = 0;
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({
      access_token: "test",
      data: [{ id, user_login: "test" }],
    }),
  });
  try {
    const bot = { isReady: () => true, guilds: { cache: [{ id: "a" }] } };
    await poll(bot, () => null);
    for (const key of ["1", "1", "2", "2"]) {
      id = key;
      await poll(bot, () => ++count);
    }
    assert.equal(count, 2);
    id = "delivery-retry";
    let attempts = 0;
    await poll(bot, () => ++attempts > 1);
    await poll(bot, () => ++attempts > 1);
    assert.equal(attempts, 2);
  } finally {
    globalThis.fetch = orig;
  }
});
test("Web: OAuth-Start, abgelehnte Anfragen und Cookie-Schutz", async () => {
  const child = spawn(process.execPath, ["web.js"], {
    env: {
      ...process.env,
      PORT: "18786",
      CLIENT_ID: "123",
      CLIENT_SECRET: "dummy",
    },
  });
  try {
    for (let n = 0; n < 100; n++) {
      if (child.exitCode !== null) throw Error("Webprozess beendet");
      try {
        const response = await fetch("http://127.0.0.1:18786/");
        if (response.ok) break;
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    const get = (p, options) =>
      fetch("http://127.0.0.1:18786" + p, { redirect: "manual", ...options });
    const r = await get("/login");
    assert.equal(r.status, 303);
    assert.match(r.headers.get("set-cookie"), /Secure; HttpOnly; SameSite=Lax/);
    assert.equal(
      new URL(r.headers.get("location")).searchParams.get("redirect_uri"),
      "https://kurazai.duckdns.org/callback",
    );
    assert.equal(
      (
        await get("/callback?code=bad&state=bad", {
          headers: { cookie: r.headers.get("set-cookie").split(";")[0] },
        })
      ).status,
      403,
    );
    assert.equal((await get("/server?id=123", { method: "POST" })).status, 403);
    assert.equal((await get("/.env")).status, 404);
    const privacy = await get("/privacy");
    assert.match(await privacy.text(), /1\.000 neuesten Einträge pro Server/);
    const banner = await get("/ranking-banner.png");
    assert.equal(banner.status, 200);
    assert.match(banner.headers.get("content-type"), /image\/png/);
    assert.ok((await banner.arrayBuffer()).byteLength > 1000000);
  } finally {
    child.kill();
  }
});
import { template } from "./options.js";
const { render, apply } = await import("./panel.js");
const { keys } = await import("./core.js");
const guild = {
  g: "123",
  name: "<test>",
  channels: JSON.stringify([
    { id: "9", voice: false, name: "Chat" },
    { id: "10", voice: true, name: "Voice" },
    { id: "11", voice: false, name: "News" },
    { id: "12", voice: true, name: "Voice Two" },
  ]),
};
function sample() {
  const markup = render(guild, { csrf: "mock" });
  const form = new URLSearchParams({
    version: markup.match(/name="version" value="([^"]+)"/)[1],
  });
  form.set("section", "all");
  for (const [k, v] of Object.entries(defaults())) {
    if (k === "extraJoins") continue;
    if (!markup.includes('name="' + k + '"')) continue;
    if (v === true) form.set(k, "on");
    if (Array.isArray(v)) for(const item of v)form.append(k,item);
    if (["number", "string"].includes(typeof v)) form.set(k, v);
  }
  return form;
}
test("Dashboard speichert mehrere Drop-Uhrzeiten und die gewählte Zeitzone",async()=>{
  const form=sample();form.set("section","Sammelspiel");form.delete("dropTimes");form.append("dropTimes","08:15");form.append("dropTimes","20:45");form.set("dropTimezone","America/New_York");
  await apply(guild,form,"Sammelspiel");
  assert.deepEqual(config(guild.g).dropTimes,["08:15","20:45"]);
  assert.equal(config(guild.g).dropTimezone,"America/New_York");
});
test("Dashboard: vollständiges Formular, XP, Konflikte und Kanalprüfung", async () => {
  const xpPage = render(guild, { csrf: "mock" }, "", "Level & XP"),
    excludeField = xpPage.match(
      /<select name="exclude"[\s\S]*?<\/select>/,
    )?.[0],
    rankChannel = xpPage.match(
      /<input type="text" name="topChannel"[\s\S]*?<\/label>/,
    )?.[0];
  const chatBlock = xpPage.indexOf("<h3>Chat-XP</h3>"),
    talkBlock = xpPage.indexOf("<h3>Talk-XP</h3>"),
    levelBlock = xpPage.indexOf("<h3>Level &amp; Rangliste</h3>");
  assert.ok(chatBlock >= 0 && chatBlock < talkBlock && talkBlock < levelBlock);
  assert.ok(xpPage.includes('class="settings-subgroup separated"'));
  assert.ok(xpPage.includes('class="controls controls-stack"'));
  assert.ok(xpPage.slice(chatBlock, talkBlock).includes('name="chatXP"'));
  assert.ok(xpPage.slice(talkBlock, levelBlock).includes('name="voiceXP"'));
  assert.ok(excludeField?.includes('value="10"'));
  assert.ok(rankChannel?.includes('list="topChannel-channels"'));
  assert.ok(rankChannel?.includes('value="#Chat [9]"'));
  assert.ok(rankChannel?.includes('value="#News [11]"'));
  assert.ok(!rankChannel?.includes('value="#Voice [10]"'));
  const form = sample();
  form.set("topChannel", "#Chat [9]");
  form.set("chatXP", "42");
  form.set("cooldown", "10");
  form.set("minimum", "3");
  form.set("join", "10");
  form.set("base", "40");
  form.set("exclude", "9");
  form.delete("voice");
  form.delete("moves");
  await apply(guild, form);
  const c = config(guild.g);
  assert.equal(c.moves, false);
  assert.equal(c.topChannel, "9");
  assert.equal(c.minimum, 3);
  assert.equal(c.join, "10");
  assert.deepEqual(c.exclude, ["9"]);
  assert.equal(earn("123", "1", true, 70000), 1);
  assert.equal(earn("123", "1", true, 79999), 0);
  assert.equal(earn("123", "1", true, 80000), 1);
  assert.equal(earn("123", "1", false), 0);
  assert.equal(
    db.prepare("SELECT points FROM xp WHERE g='123'").get().points,
    84,
  );
  assert.equal(level(84, c.base), 1);
  assert.equal(config("456").chatXP, 10);
  const commandForm = sample();
  commandForm.set("section", "Discord-Befehle");
  commandForm.set("pingText", "Kurazai online");
  commandForm.delete("cmd_setup");
  await apply(guild, commandForm);
  assert.equal(config("123").chatXP, 42);
  assert.equal(config("123").pingText, "Kurazai online");
  assert.equal(config("123").cmd_setup, false);
  const overviewForm = sample();
  overviewForm.set("section", "Settings");
  overviewForm.set("pingText", "Gesamtübersicht speichert");
  overviewForm.set("chatXP", "42");
  await apply(guild, overviewForm);
  assert.equal(config("123").pingText, "Gesamtübersicht speichert");
  const fallbackForm = sample();
  fallbackForm.delete("section");
  fallbackForm.set("pingText", "URL-Fallback speichert");
  fallbackForm.set("chatXP", "42");
  await apply(guild, fallbackForm, "Settings");
  assert.equal(config("123").pingText, "URL-Fallback speichert");
  await assert.rejects(apply(guild, form), /inzwischen/);
  for (const [k, v] of [
    ["minimum", "-1"],
    ["logs", "10"],
    ["join", "99"],
    ["base", "0"],
    ["counter", "abc"],
    ["topChannel", "10"],
    ["exclude", "42"],
  ]) {
    const bad = sample();
    bad.set(k, v);
    await assert.rejects(apply(guild, bad));
  }
  assert.equal(config("123").chatXP, 42);
  assert.equal(
    template("Hallo {name} {url}", { name: "Tester", url: "link" }),
    "Hallo Tester link",
  );
  const joinForm = sample();
  joinForm.set("section", "Join to Create");
  joinForm.set("join", "#Voice [10]");
  joinForm.set("roomName", "Lounge {name}");
  await apply(guild, joinForm);
  assert.equal(config(guild.g).join, "10");
  assert.equal(config(guild.g).roomName, "Lounge {name}");
  assert.equal(config(guild.g).chatXP, 42);
  const extraJoinForm = sample();
  extraJoinForm.set("section", "JoinToCreate");
  extraJoinForm.set("extraJoinChannel", "#Voice Two [12]");
  extraJoinForm.set("extraRoomName", "Game {name}");
  extraJoinForm.set("extraLimit", "6");
  extraJoinForm.set("extraDelay", "25");
  extraJoinForm.set("extraBitrate", "48");
  await apply(guild, extraJoinForm);
  assert.deepEqual(config(guild.g).extraJoins, [{
    channel: "12",
    roomName: "Game {name}",
    limit: 6,
    delay: 25,
    talkBitrate: 48,
  }]);
  const joinSettings = render(guild, { csrf: "mock" }, "", "JoinToCreate");
  assert.ok(joinSettings.includes('id="add-join-route"'));
  assert.ok(joinSettings.includes('value="#Voice Two [12]"'));
  assert.ok(joinSettings.includes('/join-settings.js'));
});
test("Welcome-Banner-Datei lässt sich speichern, anzeigen und entfernen", async () => {
  const { png } = await import("./graphics.js"),
    image = png('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="100"><rect width="120" height="100" fill="#7544aa"/></svg>'),
    upload = { name: "custom-welcome.png", type: "image/png", data: image },
    form = sample();
  form.set("section", "Join/Leave-Settings");
  Object.defineProperty(form, "uploads", { value: new Map([["welcomeBannerFile", upload]]) });
  await apply(guild, form);
  const saved = db.prepare("SELECT mime,name,data FROM member_banners WHERE g=? AND kind='welcome'").get(guild.g);
  assert.equal(saved.mime, "image/png");
  assert.equal(saved.name, upload.name);
  assert.deepEqual(Buffer.from(saved.data), image);
  assert.ok(render(guild, { csrf: "mock" }, "", "Join/Leave-Settings").includes("Aktuelle Datei: custom-welcome.png"));
  const remove = sample();
  remove.set("section", "Join/Leave-Settings");
  remove.set("removeWelcomeBanner", "on");
  await apply(guild, remove);
  assert.equal(db.prepare("SELECT 1 FROM member_banners WHERE g=? AND kind='welcome'").get(guild.g), undefined);
});
test("Twitch-Zugang pro Server, verdeckte Speicherung und Entfernen", async () => {
  const orig = globalThis.fetch;
  try {
    const form = sample();
    form.set("client", "client123");
    form.set("secret", "mock-hidden");
    globalThis.fetch = async () => ({ ok: false });
    await assert.rejects(apply(guild, form), /Twitch/);
    globalThis.fetch = async () => ({
      ok: true,
      json: async () => ({ access_token: "dummy" }),
    });
    await apply(guild, form);
    assert.equal(keys("123").client, "client123");
    assert.notEqual(keys("456").client, "client123");
    assert.ok(!render(guild, { csrf: "test" }).includes("mock-hidden"));
    assert.ok(!JSON.stringify(config("123")).includes("mock-hidden"));
    const del = sample();
    del.set("remove", "on");
    await apply(guild, del);
    assert.notEqual(keys("123").client, "client123");
  } finally {
    globalThis.fetch = orig;
  }
});
const { claim, collection, ranking, cards, cardImage, albumPage, embeddedArt, rarityStats, cardStats } =
  await import("./cards.js");
const {dropWindowKey,nextDropAt}=await import("./cards.js");
const { enqueue, studio, asset } = await import("./studio.js");
const { assignable, runJobs, react, syncRoles, enqueueRoles } = await import("./roles.js");
const { randomUUID } = await import("node:crypto");
test("Tagesgrenze Berlin, Kategorie, Duplikate, Servertrennung", () => {
  const c = {
    ...defaults(),
    pool1: false,
    pool2: false,
    pool3: false,
    pack: 5,
  };
  const before = new Date("2026-07-12T21:59:59Z");
  const result = claim("a", "1", c, before);
  assert.equal(result.list.length, 5);
  assert.ok(result.list.every((x) => x.t === 0));
  assert.deepEqual(claim("a", "1", c, before), {
    repeat: true,
    list: result.list,
  });
  assert.equal(
    claim("a", "1", c, new Date("2026-07-12T22:00:00Z")).repeat,
    false,
  );
  assert.equal(ranking("a", 10)[0].total, 10);
  assert.equal(
    ranking("a", 10)[0].score,
    collection("a", "1").reduce((s, x) => s + x.pts, 0),
  );
  assert.equal(collection("b", "1").length, 0);
});
test("Drop-Intervall bestimmt persönliche Dropfenster und den nächsten Timer",()=>{
  const c={dropHours:6,resetHour:4},now=Date.parse("2026-03-15T00:00:00Z");
  assert.equal(dropWindowKey(c,now),dropWindowKey(c,now+5*3600000));
  assert.notEqual(dropWindowKey(c,now),dropWindowKey(c,now+6*3600000));
  assert.equal(nextDropAt(c,now),Date.parse("2026-03-15T06:00:00Z"));
  const daily={dropHours:24,resetHour:4};
  assert.equal(nextDropAt(daily,Date.parse("2026-12-19T02:00:00Z")),Date.parse("2026-12-19T03:00:00Z"));
  assert.equal(nextDropAt(daily,Date.parse("2026-12-19T03:30:00Z")),Date.parse("2026-12-20T03:00:00Z"));
});
test("Mehrere lokale Drop-Uhrzeiten beachten Zeitzonen und Sommerzeit",async()=>{
  const {dropWindowKey,nextDropAt}=await import("./cards.js"),cfg={dropTimezone:"Europe/Berlin",dropTimes:["09:00","18:00"]};
  const now=Date.parse("2026-03-15T08:30:00Z");
  assert.equal(dropWindowKey(cfg,now),"2026-03-15@09:00");
  assert.equal(nextDropAt(cfg,now),Date.parse("2026-03-15T17:00:00Z"));
  assert.equal(dropWindowKey({dropTimezone:"America/New_York",dropTimes:["09:00","18:00"]},Date.parse("2026-12-19T14:30:00Z")),"2026-12-19@09:00");
  assert.equal(nextDropAt({dropTimezone:"America/New_York",dropTimes:["09:00","18:00"]},Date.parse("2026-12-19T14:30:00Z")),Date.parse("2026-12-19T23:00:00Z"));
  assert.equal(nextDropAt({dropTimezone:"Europe/Berlin",dropTimes:["09:00"]},Date.parse("2026-03-29T00:30:00Z")),Date.parse("2026-03-29T07:00:00Z"));
});
test("Alte Drop-Abstände werden ohne Verlust in lokale Tageszeiten überführt",()=>{
  const guild="legacy-drop-schedule",old={...defaults(),dropHours:6,resetHour:4};delete old.dropTimes;delete old.dropTimezone;
  db.prepare("INSERT OR REPLACE INTO settings VALUES(?,?)").run(guild,JSON.stringify(old));
  assert.deepEqual(config(guild).dropTimes,["04:00","10:00","16:00","22:00"]);
  assert.equal(config(guild).dropTimezone,"Europe/Berlin");
});
test("Alle Karten als PNG und Studio ohne Discord-Änderung", () => {
  assert.equal(cards.length, 140);
  for(let rarity=0;rarity<4;rarity++){
    const values=new Set(cards.filter(c=>c.rarity===rarity).map(c=>JSON.stringify([c.attack,c.health,c.defense])));
    assert.deepEqual([...values],[JSON.stringify([rarityStats[rarity].attack,rarityStats[rarity].health,rarityStats[rarity].defense])],`Seltenheit ${rarity} nutzt einheitliche Grundwerte`);
  }
  const countries=cards.filter(x=>x.t===2);
  assert.equal(countries.length,60);
  for (const name of ["Kurdistan","Türkei","Albanien","Kosovo","Deutschland","England","Palästina","Tibet","Uiguren / Ostturkestan","Sahrauis / Westsahara","Amazigh"])
    assert.ok(countries.some(x=>x.name===name), `Länderkarte ${name} ist vorhanden`);
  for (const name of ["Palästina","Tibet","Uiguren / Ostturkestan","Sahrauis / Westsahara","Amazigh"]) {
    const card=countries.find(x=>x.name===name);
    assert.equal(card.rarity,0,`${name} hat Basis-Seltenheit`);
    assert.equal(card.points,10,`${name} erhält Basis-Punkte`);
    assert.equal(card.detailLabel,"Standort",`${name} nutzt das einheitliche Kartenlayout`);
  }
  assert.equal(countries.find(x=>x.name==="Deutschland").rarity,3);
  assert.equal(countries.find(x=>x.name==="Nigeria").rarity,0);
  assert.ok(embeddedArt(301).startsWith("data:image/png;base64,"));
  assert.ok(embeddedArt(360).startsWith("data:image/png;base64,"));
  for (const x of cards) assert.equal(cardImage(x).readUInt32BE(16), 600);
  const html = studio(null, null, new URLSearchParams("t=1&v=1"));
  assert.ok(html.includes("Sakura"));
  assert.ok(!html.includes('method="post"'));
  const catalog = studio(null, null, new URLSearchParams("tab=cards"));
  assert.ok(catalog.includes('class="catalog-hero"'));
  assert.equal((catalog.match(/loading="lazy" src="\/art\.png\?edition=7/g) || []).length, 140);
  assert.equal(asset(new URLSearchParams("card=101"))?.readUInt32BE(16), 600);
  assert.equal(asset(new URLSearchParams("card=999")), null);
  assert.match(catalog, /aria-current="page"/);
  const guildId = "cards-config-catalog";
  save(guildId, {
    ...config(guildId),
    pack: 5,
    chance0: 40,
    chance1: 30,
    chance2: 20,
    chance3: 10,
  });
  const configuredCatalog = studio(
    { g: guildId, name: "Custom Cards", channels: "[]" },
    { csrf: "test" },
    new URLSearchParams("tab=cards"),
  );
  assert.ok(configuredCatalog.includes("<strong>5</strong><small>Karten pro Pack</small>"));
  assert.ok(configuredCatalog.includes("Basis · 40 %"));
});
test("Sammelbuch zeigt je Thema eine private, blätterbare Kartenseite", () => {
  const g = "album-page-ui",
    user = "album-reader";
  db.prepare("INSERT OR REPLACE INTO album VALUES(?,?,?,?,?)").run(g, user, 101, 2, 20);
  const first = albumPage(g, user, { showMissing: true }, 0),
    next = albumPage(g, user, { showMissing: true }, 1);
  assert.match(first.content, /Fußball · 1\/12 Motive/);
  assert.match(first.content, /2 Karten\s+·\s+20 Punkte/);
  assert.match(next.content, /Games · 0\/12 Motive/);
  const countryPage=albumPage(g,user,{showMissing:true},2);
  assert.match(countryPage.content,/Länder & Völker · 0\/60 Motive/);
  assert.ok(countryPage.files[0].attachment.readUInt32BE(20)>3000);
  const animePage=albumPage(g,user,{showMissing:true},3);
  assert.match(animePage.content,/Anime · 0\/56 Motive/);
  assert.ok(animePage.files[0].attachment.readUInt32BE(20)>3000);
  assert.equal(first.files[0].attachment.readUInt32BE(16), 1000);
  assert.deepEqual(first.components[0].components.map((x) => x.custom_id), [
    "kz:album:0", "kz:album:1", "kz:album:2", "kz:album:3",
  ]);
  assert.ok(first.components[0].components.every((x) => x.type === 2));
  db.prepare("DELETE FROM album WHERE g=?").run(g);
});
test("Kartenkampf: Themenbindung, fünf Karten je Deck, Zugwechsel und Schaden", async () => {
  const { createChallenge, acceptChallenge, lockDeck, playAttack, gameStats, expireGames, gamePanelPayload, handleGame } = await import("./card-game.js");
  const lobby=gamePanelPayload();
  assert.equal(lobby.embeds.length,1);
  assert.equal(lobby.embeds[0].data.image.url,"attachment://game-window.png");
  assert.equal(lobby.files[0].name,"game-window.png");
  assert.equal(lobby.files[1].name,"daily-chest.gif");
  assert.deepEqual(lobby.components[0].components.map(x=>x.data.custom_id),["game:launch"]);
  assert.deepEqual(lobby.components[1].components.map(x=>x.data.custom_id),["game:drop","game:book","game:challenge","game:trading"]);
  let launched=0;
  await handleGame({customId:"game:launch",launchActivity:async()=>{launched++;}});
  assert.equal(launched,1,"Discord starts the game as an embedded Activity");
  const replies=[];
  await handleGame({customId:"game:book",guildId:"arena-ui",user:{id:"reader"},reply:async payload=>replies.push(payload)});
  assert.equal(replies[0].flags,64);
  assert.ok(replies[0].files.length);
  const updates=[];
  await handleGame({customId:"game:booktheme:1",guildId:"arena-ui",user:{id:"reader"},values:["2"],update:async payload=>updates.push(payload)});
  assert.match(updates[0].content,/Länder & Völker/);
  assert.equal(updates[0].components[1].components[0].data.custom_id,"game:booktoggle:2:0");
  const guild="card-battle-flow", a="battle-a", b="battle-b";
  db.prepare("DELETE FROM album WHERE g=?").run(guild);
  for(const id of [101,102,103,104,105]) db.prepare("INSERT INTO album VALUES(?,?,?,1,10)").run(guild,a,id);
  for(const id of [106,107,108,109,110]) db.prepare("INSERT INTO album VALUES(?,?,?,1,10)").run(guild,b,id);
  db.prepare("INSERT INTO card_upgrades VALUES(?,?,?,?,?,?)").run(guild,a,101,20,40,30);
  const now=Date.now(),challenge=createChallenge(guild,"battle-channel",a,b,0,now);
  assert.throws(()=>acceptChallenge(challenge.id,a,now+1),/nicht mehr offen/);
  acceptChallenge(challenge.id,b,now+1);
  assert.throws(()=>lockDeck(challenge.id,a,[301,302,303,304,305]),/gewählten Thema/);
  const deckPrompt=[];
  await handleGame({customId:`game:deck:${challenge.id}`,guildId:guild,user:{id:a},reply:async payload=>deckPrompt.push(payload)});
  const deckSelectId=deckPrompt[0].components[0].components[0].data.custom_id;
  assert.equal(deckPrompt[0].components[0].components[0].data.min_values,0);
  await handleGame({customId:deckSelectId,guildId:guild,user:{id:a},values:["101","102"],update:async()=>{}});
  await handleGame({customId:deckSelectId,guildId:guild,user:{id:a},values:["102","103"],update:async()=>{}});
  assert.deepEqual(JSON.parse(db.prepare("SELECT ids FROM battle_drafts WHERE b=? AND u=?").get(challenge.id,a).ids),[102,103],"Auswahl auf einer Seite wird ersetzt statt doppelt addiert");
  await handleGame({customId:`game:deckclear:${challenge.id}:0`,guildId:guild,user:{id:a},update:async()=>{}});
  assert.deepEqual(JSON.parse(db.prepare("SELECT ids FROM battle_drafts WHERE b=? AND u=?").get(challenge.id,a).ids),[]);
  lockDeck(challenge.id,a,[101,102,103,104,105]);
  assert.throws(()=>lockDeck(challenge.id,b,[106,107,108,109,111]),/gehört nicht/);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM battle_decks WHERE b=? AND u=?").get(challenge.id,b).n,0,"ungültige Decks werden vollständig zurückgerollt");
  const active=lockDeck(challenge.id,b,[106,107,108,109,110]);
  assert.equal(active.state,"active");
  assert.equal(active.turn,a);
  assert.equal(gameStats(challenge.id).length,10);
  const upgraded=gameStats(challenge.id).find(x=>x.u===a&&x.card===101);
  assert.deepEqual([upgraded.attack,upgraded.health,upgraded.defense],[50,140,40]);
  db.prepare("UPDATE card_upgrades SET attack=attack+10 WHERE g=? AND u=? AND id=101").run(guild,a);
  assert.equal(gameStats(challenge.id).find(x=>x.u===a&&x.card===101).attack,50,"laufende Duelle behalten ihre Werte-Momentaufnahme");
  const attacker=gameStats(challenge.id).find(x=>x.u===a), target=gameStats(challenge.id).find(x=>x.u===b);
  const result=playAttack(challenge.id,a,attacker.card,target.card,()=>0.5);
  assert.equal(result.damage,Math.max(1,attacker.attack-Math.floor(target.defense*.65)));
  assert.equal(result.battle.turn,b);
  assert.equal(result.battle.round,1,"eine Runde bleibt bestehen, bis beide Seiten angegriffen haben");
  assert.equal(result.hp,target.health-result.damage);
  assert.throws(()=>playAttack(challenge.id,a,attacker.card,target.card,()=>0.5),/nicht am Zug/);
  assert.throws(()=>playAttack(challenge.id,b,attacker.card,target.card,()=>0.5),/lebende Karten/);
  const counter=gameStats(challenge.id).find(x=>x.u===b),retaliation=playAttack(challenge.id,b,counter.card,attacker.card,()=>0.5);
  assert.equal(retaliation.battle.round,2,"die nächste Runde beginnt nach dem Gegenzug");
  assert.equal(db.prepare("SELECT damage FROM battle_log WHERE b=? ORDER BY id DESC LIMIT 1").get(challenge.id).damage,retaliation.damage);
  const combatLog=db.prepare("SELECT round,u,damage FROM battle_log WHERE b=? ORDER BY id").all(challenge.id);
  assert.deepEqual(combatLog.map(x=>x.u),[a,b]);
  assert.deepEqual(combatLog.map(x=>x.round),[1,1]);
  assert.ok(combatLog.every(x=>x.damage>0),"jeder Zug verursacht sichtbaren Schaden");
  db.prepare("DELETE FROM battle_log WHERE b=?").run(challenge.id);
  db.prepare("DELETE FROM card_battles WHERE id=?").run(challenge.id);
  db.prepare("DELETE FROM card_upgrades WHERE g=?").run(guild);
  const pending=createChallenge(guild,"battle-channel",a,b,0,Date.now());
  assert.equal(await expireGames({channels:{fetch:async()=>({messages:{fetch:async()=>null}})}},pending.deadline+1),1);
  assert.equal(db.prepare("SELECT state FROM card_battles WHERE id=?").get(pending.id).state,"expired");
  db.prepare("DELETE FROM card_battles WHERE id=?").run(pending.id);
  db.prepare("DELETE FROM album WHERE g=?").run(guild);
});
test("Tägliche Power-ups sammeln sich an, verteilen exakt 90 Punkte und bleiben spielerbezogen", async () => {
  const {claimDailyPowerup,applyDailyPowerup,handleGame}=await import("./card-game.js"),g="powerup-ledger",u="powerup-user",cardId=101;
  db.prepare("DELETE FROM album WHERE g=?").run(g);
  db.prepare("INSERT INTO album VALUES(?,?,?,1,10)").run(g,u,cardId);
  const dayOne=Date.parse("2026-10-25T00:30:00Z"),first=claimDailyPowerup(g,u,dayOne);
  assert.deepEqual(first,{granted:true,available:1});
  assert.deepEqual(claimDailyPowerup(g,u,dayOne+60_000),{granted:false,available:1});
  const firstPowerup=db.prepare("SELECT id FROM powerup_inventory WHERE g=? AND u=? AND day='2026-10-25'").get(g,u).id;
  assert.throws(()=>applyDailyPowerup(firstPowerup,g,u,cardId,{attack:20,health:40,defense:29}),/genau 90/);
  const applied=applyDailyPowerup(firstPowerup,g,u,cardId,{attack:"20",health:"40",defense:"30"},dayOne);
  assert.deepEqual(applied.allocation,{attack:20,health:40,defense:30});
  assert.deepEqual([applied.card.attack,applied.card.health,applied.card.defense],[50,140,40]);
  assert.equal(applied.available,0);
  assert.throws(()=>applyDailyPowerup(firstPowerup,g,u,cardId,{attack:30,health:30,defense:30}),/bereits verwendet/);
  const next=claimDailyPowerup(g,u,Date.parse("2026-10-25T23:30:00Z"));
  assert.deepEqual(next,{granted:true,available:1},"neuer Berlin-Kalendertag gibt ein weiteres Power-up");
  assert.deepEqual([cardStats(g,u,cardId).attack,cardStats(g,u,cardId).health,cardStats(g,u,cardId).defense],[50,140,40]);
  const isolated=cardStats("other-guild",u,cardId);
  assert.deepEqual([isolated.attack,isolated.health,isolated.defense],[30,100,10]);
  const interactionUser="powerup-ui-user";
  db.prepare("INSERT INTO album VALUES(?,?,?,1,10)").run(g,interactionUser,cardId);
  claimDailyPowerup(g,interactionUser,Date.now());
  const replies=[];
  await handleGame({customId:"game:book",guildId:g,user:{id:interactionUser},reply:async payload=>replies.push(payload)});
  assert.match(replies[0].content,/Ein Rank-up verfügbar/);
  const modal=[];
  const selected=[];
  await handleGame({customId:replies[0].components[2].components[0].data.custom_id,guildId:g,user:{id:interactionUser},values:[String(cardId)],update:async value=>selected.push(value)});
  assert.match(selected[0].content,/Möchtest du dein verfügbares Rank-up/);
  await handleGame({customId:selected[0].components[0].components[0].data.custom_id,guildId:g,user:{id:interactionUser},showModal:async value=>modal.push(value)});
  assert.match(modal[0].data.title,/90/);
  assert.equal(modal[0].components.length,3);
  assert.equal(modal[0].components[0].components[0].data.value,"20");
  db.prepare("DELETE FROM album WHERE g=?").run(g);
  db.prepare("DELETE FROM powerup_inventory WHERE g=?").run(g);
  db.prepare("DELETE FROM card_upgrades WHERE g=?").run(g);
});
test("Mainmenü-Drop gibt Kartenpack und Rank-up gemeinsam und pro Intervall nur einmal", async () => {
  const { claimDrop }=await import("./card-game.js"),g="combined-daily-drop",u="drop-member",cfg=config(g);
  db.prepare("DELETE FROM album WHERE g=?").run(g);db.prepare("DELETE FROM drops WHERE g=?").run(g);db.prepare("DELETE FROM powerup_inventory WHERE g=?").run(g);
  const first=[];await claimDrop({guildId:g,user:{id:u},reply:async payload=>first.push(payload)});
  assert.equal(first[0].files.length,cfg.pack);
  assert.match(first[0].content,/Kiste ist offen/);assert.match(first[0].content,/Rank-up/);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM album WHERE g=? AND u=?").get(g,u).n>=1,true);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM powerup_inventory WHERE g=? AND u=? AND used=0").get(g,u).n,1);
  const repeat=[];await claimDrop({guildId:g,user:{id:u},reply:async payload=>repeat.push(payload)});
  assert.equal(repeat[0].files.length,0);assert.match(repeat[0].content,/bereits abgeholt/);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM powerup_inventory WHERE g=? AND u=?").get(g,u).n,1);
  db.prepare("DELETE FROM album WHERE g=?").run(g);db.prepare("DELETE FROM drops WHERE g=?").run(g);db.prepare("DELETE FROM powerup_inventory WHERE g=?").run(g);
});
test("Bestätigung, Theme-Anlage, Reaktionen und Rollenprüfung", async () => {
  const changes = [],
    roleMap = new Map(),
    chanMap = new Map();
  let count = 0;
  const g = {
    id: "mock",
    available: true,
    roles: {
      cache: roleMap,
      create: async (opts) => {
        const r = {
          ...opts,
          id: String(++count),
          editable: true,
          guild: g,
          permissions: { bitfield: 0n },
        };
        roleMap.set(r.id, r);
        return r;
      },
    },
    channels: {
      cache: chanMap,
      create: async (opts) => {
        const ch = {
          ...opts,
          guild: g,
          id: String(++count),
          permissionsFor: () => ({ has: () => true }),
          send: async (opts) => {
            const msg = {
              ...opts,
              id: String(++count),
              channelId: ch.id,
              guildId: g.id,
              guild: g,
              react: async () => {},
            };
            changes.push(msg);
            return msg;
          },
        };
        chanMap.set(ch.id, ch);
        return ch;
      },
    },
    members: {
      me: { permissions: { has: () => true } },
      fetch: async () => ({
        user: { bot: false },
        roles: {
          add: (r) => changes.push("+" + r.id),
          remove: (r) => changes.push("-" + r.id),
        },
      }),
    },
  };
  chanMap.some = (fn) => [...chanMap.values()].some(fn);
  const request = new URLSearchParams({
    nonce: randomUUID(),
    action: "design",
    t: "1",
    v: "0",
  });
  assert.throws(() => enqueue({ g: g.id }, request));
  request.set("confirm", "on");
  enqueue({ g: g.id }, request);
  const bot = { isReady: () => true, guilds: { cache: new Map([[g.id, g]]) } };
  await runJobs(bot, () => {});
  assert.equal(chanMap.size, 12);
  assert.equal(roleMap.size, 3);
  assert.equal(changes.length, 3);
  const reaction = { message: changes[2], emoji: { name: "💜" } };
  await react(reaction, { id: "user" }, true);
  await react(reaction, { id: "user" }, false);
  assert.deepEqual(changes.slice(3), ["+1", "-1"]);
  roleMap.get("1").permissions.bitfield = 8n;
  assert.equal(assignable(roleMap.get("1")), false);
  request.set("nonce", randomUUID());
  enqueue({ g: g.id }, request);
  await runJobs(bot, () => {});
  assert.equal(chanMap.size, 12);
});
test("Alle zwölf Entwürfe als Banner und Icon", async () => {
  const { banner } = await import("./themes.js");
  for (let t = 0; t < 4; t++)
    for (let v = 0; v < 3; v++)
      for (const icon of [false, true])
        assert.equal(banner(t, v, icon).readUInt32BE(16), icon ? 400 : 1200);
});
test("Sammelspiel-Sendebutton veröffentlicht das Menü im ausgewählten Channel",async()=>{
  const {enqueueGamePanel}=await import("./card-game.js"),guildId="manual-game-panel",channelId="manual-game-channel";
  save(guildId,{...config(guildId),gameChannel:channelId});
  const guild={id:guildId,available:true,members:{me:{}},channels:{cache:new Collection()}};let sent;
  guild.channels.cache.set(channelId,{id:channelId,type:0,permissionsFor:()=>({has:()=>true}),send:async payload=>(sent=payload,{id:"manual-game-message"})});
  const id=enqueueGamePanel(guildId,channelId);
  await runJobs({isReady:()=>true,guilds:{cache:new Map([[guildId,guild]])}},()=>{});
  assert.equal(sent.embeds[0].data.title,"Dein Spielmenü");
  assert.equal(sent.components[0].components[0].data.custom_id,"game:launch");
  assert.equal(db.prepare("SELECT ch FROM game_panels WHERE g=?").get(guildId).ch,channelId);
  assert.equal(db.prepare("SELECT status FROM tasks WHERE id=?").get(id).status,"Sammelspiel-Menü veröffentlicht");
});
test("Joinrollen-Auswahl enthält hohe vergebbare Rollen", async () => {
  const guildId = "join-role-sync-test",
    guild = { id: guildId, channels: { cache: new Collection() } },
    important = {
      id: "important-role",
      name: "Teamleitung",
      guild,
      editable: true,
      managed: false,
      permissions: { bitfield: P.Administrator },
    },
    safe = {
      id: "safe-role",
      name: "Community",
      guild,
      editable: true,
      managed: false,
      permissions: { bitfield: P.ViewChannel },
    };
  guild.roles = { cache: new Collection([[important.id, important], [safe.id, safe]]) };
  syncRoles(guild);
  assert.deepEqual(
    JSON.parse(db.prepare("SELECT items FROM rolelist WHERE g=?").get(guildId).items).map((r) => r.id),
    [safe.id],
  );
  assert.deepEqual(
    JSON.parse(db.prepare("SELECT items FROM join_rolelist WHERE g=?").get(guildId).items).map((r) => r.id),
    [important.id, safe.id],
  );
  save(guildId, { ...config(guildId), joinRole: important.id });
  const { render } = await import("./panel.js"),
    html = render({ g: guildId, name: "Test", channels: "[]" }, { csrf: "test" }, "", "Join/Leave-Settings");
  assert.ok(html.includes('value="important-role" selected'));
});
test("Reactionroles aus Settings veröffentlicht Ranglisten-Embed mit eigenem Bild", async () => {
  const guildId="reactionroles-settings-test", channelId="reaction-text", roleId="reaction-safe";
  const guild={id:guildId,available:true,roles:{cache:new Collection()},channels:{cache:new Collection()},members:{me:{}}};
  const role={id:roleId,name:"Community",guild,editable:true,managed:false,permissions:{bitfield:0n}};
  guild.roles.cache.set(roleId,role);
  const image=Buffer.from("test-image"); let sent;
  const channel={id:channelId,type:0,guild,permissionsFor:()=>({has:()=>true}),send:async payload=>{sent=payload;return {id:"reaction-message",react:async()=>{}}}};
  guild.channels.cache.set(channelId,channel);
  guild.channels.cache.some=(fn)=>[...guild.channels.cache.values()].some(fn);
  syncRoles(guild);
  db.prepare("INSERT OR REPLACE INTO servers VALUES(?,?,?,?)").run(guildId,"Reaction test",JSON.stringify([{id:channelId,name:"roles",voice:false}]),Date.now());
  db.prepare("INSERT OR REPLACE INTO member_banners VALUES(?,?,?,?,?,?)").run(guildId,"roles","image/png","custom.png",image,Date.now());
  const id=enqueueRoles(guildId,{roleChannel:channelId,roleTitle:"Wähle deine Rollen",roleText:"Deine Community",role0:roleId,roleEmoji0:"💜"});
  await runJobs({isReady:()=>true,guilds:{cache:new Map([[guildId,guild]])}},()=>{});
  assert.equal(sent.embeds[0].author.name,"KURAZAI BOT  /  COMMUNITY ROLES");
  assert.equal(sent.embeds[0].image.url,"attachment://reactionroles.png");
  assert.deepEqual(sent.files[0].attachment,image);
  assert.equal(db.prepare("SELECT status FROM tasks WHERE id=?").get(id).status,"Reactionrole-Embed veröffentlicht");
});
test("Reactionroles haben einen Sendebutton und legen hochgeladene Emojis im Server an",async()=>{
  const guildId="reaction-emoji-upload",channelId="reaction-emoji-channel",roleId="reaction-emoji-role";
  const guild={id:guildId,available:true,roles:{cache:new Collection()},channels:{cache:new Collection()},members:{me:{}},emojis:{create:async()=>({toString:()=>"<:kurazai_test:987654321>"})}};
  guild.roles.cache.set(roleId,{id:roleId,name:"Testrolle",guild,editable:true,managed:false,permissions:{bitfield:0n}});
  let sent,reacted;
  const channel={id:channelId,type:0,guild,permissionsFor:()=>({has:()=>true}),send:async payload=>(sent=payload,{id:"reaction-emoji-message",react:async value=>{reacted=value;}})};
  guild.channels.cache.set(channelId,channel);guild.channels.cache.some=fn=>[...guild.channels.cache.values()].some(fn);syncRoles(guild);
  db.prepare("INSERT OR REPLACE INTO servers VALUES(?,?,?,?)").run(guildId,"Reaction test",JSON.stringify([{id:channelId,name:"roles",voice:false}]),Date.now());
  const png=Buffer.from([137,80,78,71,13,10,26,10,0]);
  db.prepare("INSERT OR REPLACE INTO member_banners VALUES(?,?,?,?,?,?)").run(guildId,"roleEmoji0","image/png","custom-role.png",png,Date.now());
  const id=enqueueRoles(guildId,{roleChannel:channelId,roleTitle:"Wähle deine Rollen",roleText:"Deine Community",role0:roleId,roleEmoji0:"💜"});
  await runJobs({isReady:()=>true,guilds:{cache:new Map([[guildId,guild]])}},()=>{});
  assert.match(sent.embeds[0].description,/<:kurazai_test:987654321>\s+<@&reaction-emoji-role>/);
  assert.equal(reacted,"<:kurazai_test:987654321>");
  assert.equal(config(guildId).roleEmoji0,"<:kurazai_test:987654321>");
  assert.equal(db.prepare("SELECT 1 FROM member_banners WHERE g=? AND kind='roleEmoji0'").get(guildId),undefined);
  assert.equal(db.prepare("SELECT status FROM tasks WHERE id=?").get(id).status,"Reactionrole-Embed veröffentlicht");
  const {render}=await import("./panel.js"),html=render({g:guildId,name:"Test",channels:JSON.stringify([{id:channelId,name:"roles",voice:false}])},{csrf:"test"},"","Reactionroles");
  assert.match(html,/name="publishRoles" value="1"/);
  assert.match(html,/name="roleEmoji0File"/);
});
test("Nur die freigegebenen Anime und Spiele sind im Katalog", () => {
  for (const [t, names] of [
    [1, ["Call of Duty", "ROB RUN", "League of Legends"]],
    [
      3,
      [
        "Dragon Ball",
        "One Piece",
        "Naruto",
        "Attack on Titan",
        "Sword Art Online",
        "Pokémon",
        "Yu-Gi-Oh!",
      ],
    ],
  ]) {
    const pool = cards.filter((c) => c.t === t);
    assert.equal(pool.length, t === 3 ? 56 : 12);
    assert.deepEqual(new Set(pool.map((c) => c.info)), new Set(names));
  }
  const anime = cards.filter((c) => c.t === 3);
  for (const series of new Set(anime.map((c) => c.info))) {
    const pool = anime.filter((c) => c.info === series);
    assert.equal(pool.length, 8, `${series} hat acht Karten`);
    assert.deepEqual([0, 1, 2, 3].map((tier) => pool.filter((c) => c.rarity === tier).length), [2, 2, 2, 2]);
  }
  assert.equal(anime.filter((c) => c.id >= 413).length, 44);
  const cardOptions = (id) => {
    const form = new URLSearchParams();
    for (const [key, value] of Object.entries(defaults())) {
      if (Array.isArray(value) || value === null || (typeof value === "boolean" && !value)) continue;
      form.set(key, typeof value === "boolean" ? "on" : String(value));
    }
    form.append("dropTimes","00:00");
    form.append("hiddenCards", id);
    return readOptions(form, []);
  };
  assert.deepEqual(cardOptions("456").hiddenCards, ["456"]);
  assert.throws(() => cardOptions("457"), /Ungültige Kartennummer/);
  assert.ok(cards.some((c) => c.name === 'Johnny "Soap" MacTavish'));
  assert.ok(cards.some((c) => c.name === 'Kyle "Gaz" Garrick'));
  assert.ok(cards.some((c) => c.name === "Roronoa Zoro"));
  assert.ok(cards.some((c) => c.name === "Monkey D. Luffy"));
});
test("Admin-Server mit und ohne Bot, Vorauswahl und Zugriff", async () => {
  const { serverPicker } = await import("./servers.js");
  const html = serverPicker(
    [
      { id: "1", owner: true, name: "Mein Server" },
      { id: "2", permissions: "8", name: "Zwei <test>" },
      { id: "3", permissions: "32", name: "Unsichtbar" },
      { id: "4", permissions: "0", name: "Gast" },
    ],
    [{ g: "1" }, { g: "3" }],
    "123",
    "csrf",
  );
  assert.match(html, /server\?id=1"/);
  assert.match(html, /Zwei &lt;test&gt;/);
  assert.doesNotMatch(html, /Unsichtbar|Gast|guild_id=1|server\?id=2/);
  const u = new URL(
    html
      .match(/href="(https:\/\/discord.com\/oauth2\/authorize[^"]+)/)[1]
      .replaceAll("&amp;", "&"),
  );
  assert.equal(u.searchParams.get("guild_id"), "2");
  assert.equal(u.searchParams.get("disable_guild_select"), "true");
  assert.equal(u.searchParams.get("scope"), "bot applications.commands");
  assert.match(serverPicker([], [], "123", "csrf"), /Keine passenden Server/);
});
const {
  createOffer,
  createProposal,
  acceptProposal,
  available,
  finish,
  expire,
  spread,
  hub,
  publishHubs,
  handleHub,
} = await import("./market.js");
test("Handel: Reservierung, Ablehnung, atomarer Tausch, Punkte und Ablauf", async () => {
  const g = "trade",
    ch = "91";
  db.prepare("INSERT INTO hubs VALUES(?,?,?,?)").run(g, "market", ch, "post");
  const add = (u, id, n) =>
    db
      .prepare("INSERT INTO album VALUES(?,?,?,?,?)")
      .run(g, u, id, n, cards.find((x) => x.id === id).points);
  add("A", 111, 1);
  add("B", 201, 2);
  add("B", 111, 1);
  add("C", 201, 1);
  const x = createOffer(g, ch, "A", 111, 201);
  assert.equal(available(g, "A", 111), 0);
  assert.throws(() => createOffer(g, ch, "A", 111, 201));
  assert.throws(() => finish(g, x.id, "B", true));
  assert.throws(() => finish(g, x.id, "A"));
  assert.throws(() => finish("other", x.id, "B"));
  const locked = createOffer(g, ch, "C", 201, 111);
  assert.throws(() => finish(g, x.id, "C"));
  finish(g, locked.id, "C", true);
  finish(g, x.id, "B");
  assert.throws(() => finish(g, x.id, "C"));
  assert.equal(available(g, "B", 111), 2);
  assert.equal(available(g, "A", 111), 0);
  assert.equal(available(g, "A", 201), 1);
  assert.equal(available(g, "B", 201), 1);
  assert.equal(ranking(g, 10).find((x) => x.u === "B").score, 160);
  const y = createOffer(g, ch, "A", 201, 111);
  db.prepare("UPDATE offers SET ends=0 WHERE id=?").run(y.id);
  await expire({});
  assert.equal(
    db
      .prepare(
        "SELECT event FROM audit WHERE g=? AND category='Handel' ORDER BY id DESC LIMIT 1",
      )
      .get(g).event,
    "Angebot abgelaufen",
  );
  assert.equal(available(g, "A", 201), 1);
  assert.throws(() => finish(g, y.id, "B"));
  assert.equal(spread(collection(g, "B"), 0).readUInt32BE(16), 1000);
});
test("Dashboard und Discord: Kanalwahl und private Sammelbuch-Seite", async () => {
  const g = {
    g: "rooms",
    name: "Test",
    channels: JSON.stringify([{ id: "9", voice: false, name: "Chat" }]),
  };
  const params = new URLSearchParams({
    nonce: randomUUID(),
    action: "hubs",
    book: "9",
    market: "9",
    confirm: "on",
  });
  assert.throws(() => enqueue(g, params));
  params.set("market", "new");
  enqueue(g, params);
  const task = db.prepare("SELECT payload FROM tasks WHERE g=?").get(g.g);
  const cache = new Map(),
    posts = [];
  const create = async () => {
    const id = String(cache.size + 9),
      ch = {
        id,
        type: 0,
        permissionsFor: () => ({ has: () => true }),
        send: async (payload) => {
          posts.push(payload);
          return { id: "m" + id };
        },
      };
    cache.set(id, ch);
    return ch;
  };
  await create();
  const guild = { id: g.g, channels: { cache, create }, members: { me: {} } };
  await publishHubs(guild, JSON.parse(task.payload));
  assert.equal(hub(g.g, "market").ch, "10");
  assert.equal(hub(g.g, "book").ch, "9");
  assert.equal(posts.length, 2);
  const calls = [];
  await handleHub({
    guild,
    customId: "kz:album:0",
    user: { id: "1" },
    channelId: "9",
    deferReply: async (x) => calls.push(x),
    editReply: async (x) => calls.push(x),
  });
  assert.equal(calls[0].flags, 64);
  assert.equal(calls[1].components[0].components.length, 4);
  assert.match(
    studio(g, { csrf: "abc" }, new URLSearchParams("tab=cards")),
    /Kartengalerie[\s\S]*Sammelspiel einstellen/,
  );
});
test("Trading-Ausstellung erlaubt freie Tauschangebote und Annahme durch den Anbieter",async()=>{
  const g="integrated-trading",ch="game-menu-channel",seller="seller",buyer="buyer";
  save(g,{...config(g),gameChannel:ch});
  const add=(u,id)=>db.prepare("INSERT OR REPLACE INTO album VALUES(?,?,?,1,?)").run(g,u,id,cards.find(x=>x.id===id).points);
  add(seller,111);add(buyer,201);
  const {handleGame}=await import("./card-game.js"),payloads=[];
  await handleGame({customId:"game:trading",guildId:g,user:{id:seller},reply:async payload=>payloads.push(payload)});
  assert.deepEqual(payloads[0].components[0].components.map(x=>x.data.custom_id),["kz:new","kz:mine"]);
  const modal=[];
  await handleHub({guild:{id:g},channelId:ch,customId:"kz:new",user:{id:seller},showModal:async value=>modal.push(value)});
  assert.match(modal[0].title,/Karte ausstellen/);
  const offer=createOffer(g,ch,seller,111,0);
  assert.equal(offer.ch,ch);
  const proposalModal=[];
  await handleHub({guild:{id:g},channelId:ch,customId:`kz:propose:${offer.id}`,user:{id:buyer},showModal:async value=>proposalModal.push(value)});
  assert.equal(proposalModal[0].custom_id,`kz:proposal:${offer.id}`);
  const proposalReplies=[];
  await handleHub({guild:{id:g},channelId:ch,customId:`kz:proposal:${offer.id}`,user:{id:buyer},fields:{getTextInputValue:()=>"201"},deferReply:async()=>{},editReply:async value=>proposalReplies.push(value)});
  assert.match(proposalReplies[0].content,/wurde an/);
  const proposal=db.prepare("SELECT * FROM trade_proposals WHERE g=? AND listing=?").get(g,offer.id);
  assert.equal(proposal.give,201);
  const myOffers=[];
  await handleHub({guild:{id:g},channelId:ch,customId:"kz:mine",user:{id:seller},reply:async value=>myOffers.push(value)});
  assert.match(myOffers[0].content,/111/);
  const offers=[];
  await handleHub({guild:{id:g},channelId:ch,customId:`kz:offers:${offer.id}`,user:{id:seller},reply:async value=>offers.push(value)});
  assert.match(offers[0].content,/201/);
  const accepted=acceptProposal(g,proposal.id,seller);
  assert.equal(db.prepare("SELECT state FROM offers WHERE id=?").get(offer.id).state,"sold");
  assert.equal(db.prepare("SELECT state FROM offers WHERE id=?").get(offer.id).state,"sold");
  assert.equal(db.prepare("SELECT n FROM album WHERE g=? AND u=? AND id=201").get(g,seller).n,1);
  const cancelled=createOffer(g,ch,seller,201,0);
  const withdrawn=createProposal(g,cancelled.id,buyer,111);
  finish(g,cancelled.id,seller,true);
  assert.equal(db.prepare("SELECT state FROM trade_proposals WHERE id=?").get(withdrawn.id).state,"closed");
  db.prepare("DELETE FROM album WHERE g=?").run(g);
  db.prepare("DELETE FROM offers WHERE g=?").run(g);
  db.prepare("DELETE FROM trade_proposals WHERE g=?").run(g);
});
test("Discord Activity hat animierte Spielflows, zugängliche Modals und Reduced-Motion-Support",()=>{
  const ui=readFileSync("activity/main.js","utf8"),styles=readFileSync("activity/style.css","utf8");
  assert.match(ui,/function showDrop\(/);
  assert.match(ui,/function showPowerup\(/);
  assert.match(ui,/function showDeckPicker\(/);
  assert.doesNotMatch(ui,/\bprompt\s*\(/);
  assert.match(styles,/prefers-reduced-motion\s*:\s*reduce/);
  assert.match(styles,/@keyframes chest-open/);
  assert.match(styles,/\.drop-rewards \.card-art \{ height: auto; aspect-ratio: 3 \/ 4/);
  assert.match(styles,/\.drop-rewards \.card-art img \{ object-fit: contain/);
  assert.match(styles,/\.game-modal \{ scrollbar-color:/);
  assert.match(styles,/@keyframes card-reveal/);
  assert.match(styles,/@keyframes modal-in/);
});

test("Activity-Kampfarena nutzt Rundenlogik, Kampfassets und passende Gegnerfilter",()=>{
  const ui=readFileSync("activity/main.js","utf8"),styles=readFileSync("activity/style.css","utf8"),server=readFileSync("web.js","utf8");
  assert.match(ui,/function battleUnit\(/);
  assert.match(ui,/arena-battlefield/);
  assert.match(ui,/arena-combat-log/);
  assert.match(ui,/KRIEGSCHRONIK/);
  assert.match(ui,/data-themes/);
  assert.match(ui,/function wireBattlePolling\(/);
  assert.match(ui,/if\(previous!==next\)window\.scrollTo\(\{top:0,behavior:"instant"\}\)/);
  assert.match(styles,/battle-arena-bg\.png/);
  assert.match(styles,/Courier New/);
  assert.match(styles,/arena-hit/);
  assert.match(server,/battle_log/);
  assert.match(server,/lastMoves/);
  assert.match(server,/portrait/);
});
test("Sammlungsoberfläche hält Verzierungen außen, scrollt Karten innen und ordnet Filter responsiv",()=>{
  const ui=readFileSync("activity/main.js","utf8"),styles=readFileSync("activity/style.css","utf8");
  assert.match(ui,/data-only-owned/);
  assert.match(ui,/data-card-theme/);
  assert.match(ui,/data-card-rarity/);
  assert.match(ui,/placeholder="Karte oder Thema suchen"/);
  assert.match(ui,/data-card-count="\$\{state\.collection\.length\}"/);
  assert.match(ui,/grid\.dataset\.cardCount=String\(list\.length\)/);
  assert.match(styles,/collection-frame\.png/);
  assert.match(styles,/collection-toolbar-bg\.png/);
  assert.match(styles,/border-image:url\('\.\/assets\/collection-toolbar-bg\.png'\) 112 fill/);
  assert.match(styles,/overflow-y:\s*auto/);
  assert.match(styles,/grid-template-columns: repeat\(5,minmax\(0,1fr\)\)/);
  assert.match(styles,/data-card-count="4"\] \{ grid-template-columns: repeat\(4,minmax\(0,1fr\)\)/);
  assert.match(styles,/@media \(max-width: 560px\)/);
});
test("Discord Activity Startmenü hat Szenenbild, vertikale Texturkarte und genau drei Hauptaktionen",()=>{
  const ui=readFileSync("activity/main.js","utf8"),styles=readFileSync("activity/style.css","utf8"),home=ui.match(/function home\(\)\{([\s\S]*?)\nfunction collectionView\(/)?.[1]||"";
  assert.match(home,/home-menu-card/);
  assert.match(ui,/kurazai-main-logo\.png/);
  assert.match(home,/home-card-mark"><img src="\$\{mainLogo\}"/);
  assert.doesNotMatch(ui,/class="brand-mark">K<\/div>/);
  assert.equal((home.match(/data-tab=/g)||[]).length,3);
  assert.match(home,/data-action="drop"/);
  assert.match(styles,/ui-world\.png/);
  assert.match(styles,/ui-menu-card\.png/);
  assert.match(styles,/ui-button-texture\.png/);
  assert.match(styles,/home-menu-button:hover/);
});



