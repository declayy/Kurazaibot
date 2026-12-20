import { png } from "./graphics.js";
export const themes = [
  [
    "Neon City",
    "#88f7fb",
    "#9655ff",
    "#120f34",
    "Signal",
    "Arcade",
    "Frequenzen",
    "lobby",
    "highscores",
    "Neon Crew",
    "Speedrunner",
    "Night Shift",
    "Verbindung hergestellt",
    "Stell dich in der Lobby vor und finde dein Team für die nächste Runde.",
  ],
  [
    "Sakura",
    "#ffdfbb",
    "#f783a5",
    "#381c4c",
    "Schreintor",
    "Teegarten",
    "Pavillon",
    "teehaus",
    "fanart",
    "Kirschblüte",
    "Kranich",
    "Mondkatze",
    "Willkommen im Teegarten",
    "Hol dir einen Tee, entdecke Fanart und teile deinen aktuellen Lieblingsanime.",
  ],
  [
    "Nordlicht",
    "#9bf9c5",
    "#258e99",
    "#0b1835",
    "Kompass",
    "Basislager",
    "Gipfel",
    "lagerfeuer",
    "reisebilder",
    "Pfadfinder",
    "Polarstern",
    "Bergfuchs",
    "Dein Basislager wartet",
    "Zeig uns deinen Lieblingsort und lerne die Crew am Lagerfeuer kennen.",
  ],
  [
    "Matchday",
    "#eaff87",
    "#339670",
    "#091c27",
    "Stadiontor",
    "Fanblock",
    "Kabine",
    "fan-talk",
    "spieltag",
    "Heimkurve",
    "Auswärtsfans",
    "Taktikteam",
    "Anpfiff im Fanblock",
    "Sag uns, für wen dein Herz schlägt, und gib deinen Tipp zum nächsten Spiel ab.",
  ],
];
export function plan(t, v) {
  const [name, color, mid, dark, a, b, c, x, y, ...rest] = themes[t];
  const roles = rest.slice(0, 3),
    intro = rest[3],
    text = rest[4];
  const prefix = ["✦", "◇", "✧"][v];
  const groups = [
    [a, ["willkommen", "regeln", "rollen"]],
    [b, [x, y, ["sammelkarten", "daily-drops", "kartenalbum"][v]]],
    [c, ["Lounge", "Team 01", "Team 02"]],
  ].map(([label, channels], i) => ({
    label: prefix + " " + label,
    channels,
    voice: i === 2,
  }));
  return {
    name,
    color,
    mid,
    dark,
    groups,
    roles,
    embeds: [
      { title: intro, text },
      {
        title: "Unsere Spielregeln",
        text: "Bleib respektvoll, schütze private Daten und verzichte auf Spam. Bei Problemen hilft dir das Team.",
      },
      {
        title: "Wähle deine Gruppe",
        text: roles.map((x, j) => ["💜", "⭐", "🌙"][j] + "  " + x).join("\n"),
      },
    ],
  };
}
const many = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
export function banner(t, v, icon = false, variant = 0) {
  const { color: a, mid: b, dark: d } = plan(t, v);
  let seed = 105 + t * 330 + v * 194 + variant * 17;
  const r = (n) =>
    Math.floor(((seed = (seed * 16807) % 2147483647) / 2147483647) * n);
  const stars = many(
    120,
    () =>
      `<circle cx="${r(1200)}" cy="${r(300)}" r="${r(3) + 0.4}" fill="white" opacity=".${r(8) + 1}"/>`,
  );
  const ridge = (bottom, range, n = 14) =>
    "M0 400 " +
    many(n + 1, (i) => "L" + (i * 1200) / n + " " + (bottom - r(range)) + " ") +
    "V400Z";
  const sun = `<circle cx="${[745, 550, 850][v]}" cy="160" r="115" fill="${a}"/>`;
  const scene = [
    sun +
      many(
        2,
        (j) =>
          `<g opacity="${j ? 1 : 0.6}">` +
          many(23, (i) => {
            const x = i * 54,
              y = 130 + r(160) + j * 30;
            return (
              `<rect x="${x}" y="${y}" width="51" height="300" fill="${d}"/><path stroke="${a}" d="M${x + 8} ${y}v-28"/>` +
              many(
                8,
                (k) =>
                  `<rect x="${x + 7 + r(3) * 14}" y="${y + 9 + k * 13}" width="9" height="4" fill="${r(2) ? b : a}"/>`,
              )
            );
          }) +
          "</g>",
      ) +
      `<path fill="${d}" d="M0 322H1200V400H0Z"/><g stroke="${b}">` +
      many(21, (i) => `<path d="M600 318L${(i - 10) * 180 + 600} 400"/>`) +
      `<path d="M0 340H1200M0 365H1200M0 395H1200"/></g>`,
    sun +
      `<path d="${ridge(320, 130)}" fill="${d}" opacity=".55"/><path d="${ridge(410, 110)}" fill="${d}"/><path d="M-20 240Q180 80 350 110L470 20M140 145L80 35M1100 0L985 104L1200 200" stroke="${d}" stroke-width="24" fill="none"/>` +
      many(
        360,
        () =>
          `<circle cx="${r(2) ? r(420) : 960 + r(260)}" cy="${r(150) - 25}" r="${3 + r(17)}" fill="${r(2) ? b : a}" opacity=".88"/>`,
      ) +
      many(
        72,
        () =>
          `<ellipse cx="${r(1200)}" cy="${r(400)}" rx="6" ry="3" fill="${a}"/>`,
      ) +
      `<path fill="${d}" d="M480 400L490 189H460L430 157Q600 180 770 157L740 189H710L720 400H690L680 230H520L510 400ZM520 192V213H680V192Z" fill-rule="evenodd"/>`,
    many(
      30,
      (i) =>
        `<path d="M0 ${100 + i * 3}Q260 ${400 - i * 5} 600 ${120 - i * 2}T1200 150" fill="none" stroke="${a}" opacity=".1" stroke-width="6"/>`,
    ) +
      `<path d="${ridge(340, 200)}" fill="${a}" opacity=".6"/><path d="${ridge(360, 190)}" fill="${d}"/>` +
      many(50, (i) => {
        const h = 60 + r(130);
        return `<path transform="translate(${i * 25} 400)" d="M-40 0L0 -${h}L40 0" fill="${d}"/>`;
      }),
    `<path fill="${d}" d="M0 100Q600 380 1200 100V400H0Z"/>` +
      many(450, () => {
        let x = r(1200);
        return `<circle cx="${x}" cy="${255 - (x - 600) ** 2 / 2600 + r(60)}" r="2" fill="${a}"/>`;
      }) +
      `<path fill="${b}" d="M0 320H1200V400H0Z"/><ellipse cx="600" cy="370" rx="185" ry="28" fill="none" stroke="white" stroke-width="4"/><path d="M600 320V400" stroke="white" stroke-width="4"/><circle cx="600" cy="175" r="105" fill="${a}"/><path d="M600 130L646 163L628 214H572L554 163Z" fill="${d}"/>` +
      many(
        5,
        (i) =>
          `<path transform="rotate(${i * 72} 600 175)" d="M600 130V84M565 76L600 97L635 76" stroke="${d}" stroke-width="6" fill="${d}"/>`,
      ),
  ][t];
  if (icon)
    return png(
      `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><defs><linearGradient id="l" x2="1" y2="1"><stop stop-color="${b}"/><stop offset="1" stop-color="${d}"/></linearGradient></defs><rect width="400" height="400" fill="url(#l)"/><circle cx="200" cy="200" r="167" stroke="${a}" fill="none" stroke-width="4"/><g fill="${a}">${many(8 + v * 4, (i) => '<path transform="rotate(' + (i * 360) / (8 + v * 4) + ' 200 200)" d="M200 45L207 66L200 78L193 66Z"/>')}</g><text x="200" y="273" font-weight="bold" text-anchor="middle" fill="white" font-size="200">${["N", "S", "N", "M"][t]}</text></svg>`,
    );
  return png(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="400" viewBox="0 0 1200 400"><defs><linearGradient id="bg" x2="0" y2="1"><stop stop-color="${d}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="1200" height="400" fill="url(#bg)"/>${stars}${scene}</svg>`,
  );
}
