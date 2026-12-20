import { readFileSync } from "node:fs";
import { home as serverHome } from "./panel.js";

export const logo = readFileSync("mark.svg");

export const page = (body) =>
  `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Kurazai bot · Discord</title><link rel="icon" href="/mark.svg"><link rel="stylesheet" href="/site.css"></head><body><header><a href="/" class="brand"><img src="/mark.svg" width="43" alt="">Kurazai<span>bot</span></a><a href="/dashboard">Dashboard ↗</a></header><main>${body}</main><footer>Kurazai bot <a href="/privacy">Datenschutz</a></footer></body></html>`;

export const serverDashboardPage = (g, s, note = "") =>
  page(serverHome(g, s, note));
