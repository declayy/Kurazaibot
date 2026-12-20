import { admins } from "./core.js";
import { esc } from "./studio.js";

export function serverPicker(guilds, rows, appId, csrf) {
  const access = new Set(admins(guilds)),
    connected = new Set(rows.map((g) => g.g));
  const visible = guilds
    .filter((g) => access.has(g.id))
    .sort((a, b) => a.name.localeCompare(b.name, "de"));
  const active = visible.filter((g) => connected.has(g.id)),
    available = visible.filter((g) => !connected.has(g.id));
  function tile(g) {
    const has = connected.has(g.id);
    const icon =
      g.icon && /^[a-zA-Z0-9_]+$/.test(g.icon)
        ? `<img alt="" width="58" height="58" loading="lazy" src="https://cdn.discordapp.com/icons/${g.id}/${g.icon}.png?size=128">`
        : `<span>${esc([...g.name][0] || "?")}</span>`;
    const params = new URLSearchParams({
      client_id: appId,
      scope: "bot applications.commands",
      permissions: "286379088",
      integration_type: "0",
      guild_id: g.id,
      disable_guild_select: "true",
    });
    return `<article><div>${icon}<div><strong>${esc(g.name)}</strong><p>${g.owner ? "Inhaber" : "Administrator"}</p></div></div>
 ${has ? `<a class="btn" href="/server?id=${g.id}">Verwalten →</a>` : `<a class="btn alt" href="https://discord.com/oauth2/authorize?${esc(params.toString())}" target="_blank" rel="noopener noreferrer">+ Kurazai einladen</a>`}</article>`;
  }
  return `<div class="picker"><small>KURAZAI DASHBOARD</small><h1>Deine Server</h1>
 <p>Hier siehst du alle Server, die dir gehören oder auf denen du Administrator bist.</p>
 <a href="/dashboard">↻ Serverliste aktualisieren</a>
 ${
   visible.length
     ? `<h2>Mit Kurazai · ${active.length}</h2>${active.length ? '<div class="servers">' + active.map(tile).join("") + "</div>" : "<p>Kurazai ist auf keinem deiner Admin-Server aktiv.</p>"}
 <h2>Kurazai einladen · ${available.length}</h2>${available.length ? '<p>Bestätige die Einladung im Discord-Tab. Aktualisiere danach hier die Serverliste.</p><div class="servers">' + available.map(tile).join("") + "</div>" : "<p>Kurazai ist bereits auf allen deinen Admin-Servern aktiv.</p>"}`
     : "<p>Keine passenden Server gefunden. Prüfe dein Konto und deine Administratorrechte.</p>"
 }
 <form method="post" action="/logout"><input type="hidden" name="csrf" value="${csrf}"><button class="alt">Abmelden</button></form></div>`;
}
