import { Resvg } from "@resvg/resvg-js";
export function png(svg) {
  return new Resvg(svg, {
    font: {
      defaultFontFamily: process.platform === "win32" ? "Arial" : "DejaVu Sans",
    },
  })
    .render()
    .asPng();
}

const safe = (x) =>
  String(x)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replace(/[\x00-\x1f]/g, "");
export function board(title, sub, rows) {
  const h = 190 + Math.max(rows.length, 1) * 74;
  return png(`<svg xmlns="http://www.w3.org/2000/svg" width="920" height="${h}">
 <defs><linearGradient id="l"><stop stop-color="#57389b"/><stop offset="1" stop-color="#211942"/></linearGradient></defs>
 <rect width="920" height="${h}" rx="28" fill="#100f20"/><rect width="920" height="140" rx="26" fill="url(#l)"/>
 <path fill="#f3ce77" d="M780 91L765 41L794 60L815 28L836 60L865 41L850 91ZM780 99H850V109H780Z"/>
 <text x="35" y="46" fill="#d2c2ff" font-weight="bold" font-size="18">KURAZAI   /   ${safe(sub)}</text>
 <text x="34" y="107" fill="white" font-weight="bold" font-size="43">${safe(title)}</text>
 ${(rows.length ? rows : [["–", "Noch keine Einträge", ""]]).map(([a, b, c], i) => `<g transform="translate(22 ${160 + i * 74})"><rect rx="12" width="876" height="64" fill="${i % 2 ? "#1e1932" : "#24203c"}"/><g font-size="23" font-weight="bold"><text x="22" y="41" fill="${["#ffda78", "#c8d6ed", "#df9e75"][i] || "#b7a0ff"}">${safe(a)}</text><text x="132" y="41" fill="white">${safe(String(b).slice(0, 23))}</text><text x="855" text-anchor="end" y="41" fill="#93ebd1">${safe(c)}</text></g></g>`).join("")}</svg>`);
}
