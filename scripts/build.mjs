// Turns the catalogue into a static site in dist/. Every page works without JavaScript.
import fs from "node:fs";
import path from "node:path";
import { p, config, categories, collections, LANGS, loadCatalog, rawUrl, sha256, webpSize, releaseTag } from "./lib.mjs";
import { card, esc } from "../src/js/row.js";
import { SORT } from "../src/js/search.js";

const OUT = p("dist"), apps = loadCatalog(), byId = Object.fromEntries(apps.map(a => [a.id, a]));
const T = Object.fromEntries(LANGS.map(l => [l, JSON.parse(fs.readFileSync(p("src/i18n", l + ".json"), "utf8"))]));
const INSTALL = JSON.parse(fs.readFileSync(p("src/i18n/install.json"), "utf8")), ABOUT = JSON.parse(fs.readFileSync(p("src/i18n/about.json"), "utf8")), GUIDE = JSON.parse(fs.readFileSync(p("src/i18n/guide.json"), "utf8"));
const live = fs.existsSync(p("data/releases.json")) ? JSON.parse(fs.readFileSync(p("data/releases.json"), "utf8")) : { assets: {} };
const LOCALE = { en: "en-GB", tr: "tr-TR", da: "da-DK" };
fs.rmSync(OUT, { recursive: true, force: true });
const write = (f, s) => { const x = path.join(OUT, f); fs.mkdirSync(path.dirname(x), { recursive: true }); fs.writeFileSync(x, s) };

// ---- assets: css, scripts and fonts under a folder that changes with their content
const assets = {}; for (const d of ["css", "js", "fonts"]) for (const f of fs.readdirSync(p("src", d))) assets[`${d}/${f}`] = fs.readFileSync(p("src", d, f));
const V = sha256(Buffer.concat(Object.values(assets))).slice(0, 10), A = `assets/${V}/`;
for (const [f, b] of Object.entries(assets)) write(A + f, b);
for (const a of apps) for (const f of fs.readdirSync(path.join(a._dir, "media"))) write(`media/${a.id}/${f}`, fs.readFileSync(path.join(a._dir, "media", f)));
for (const a of apps.filter(a => a.play)) write(`games/${a.id}/index.html`, fs.readFileSync(p(".cache/play", a.id, "index.html")));

// ---- helpers
const dl = d => live.assets[d.sha256]?.url ?? rawUrl(d.source);
const count = a => a.downloads.reduce((n, d) => n + (live.assets[d.sha256]?.downloads ?? 0), 0);
const fmt = (l, d) => new Intl.DateTimeFormat(LOCALE[l], { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(d + "T00:00:00Z"));
const size = (l, n) => n < 1e6 ? `${Math.round(n / 1e3)} KB` : `${new Intl.NumberFormat(LOCALE[l], { maximumFractionDigits: 1 }).format(n / 1e6)} MB`;
const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]);
const lp = l => l === LANGS[0] ? "" : l + "/";
const img = (root, a, f, alt, o = "") => { const [w, h] = webpSize(path.join(a._dir, "media", f)); return `<img src="${root}media/${a.id}/${f}" alt="${esc(alt)}" width="${w}" height="${h}" ${o}>` };
const icon = a => `media/${a.id}/${a.media.icon}`;
const entry = (a, l) => ({ i: a.id, n: a.name, t: a.type, g: a.tagline[l], c: a.categories, k: [...a.tags, ...a.categories.map(c => LANGS.map(x => categories[a.type][c][x]).join(" ")), ...a.platforms, a.type, T[l][a.type === "game" ? "nav.games" : "nav.apps"], ...LANGS.map(x => a.tagline[x])].join(" "), p: a.platforms, s: a.status, f: a.price, u: a.updated, r: a.released, v: a.version, ic: icon(a), pl: a.play ? 1 : 0 });

function members(c) {
  if (c.ids) return c.ids.map(i => byId[i]);
  const out = apps.filter(a => a.status !== "preparing"), s = (a, b) => a.name.localeCompare(b.name);
  if (c.rule === "released") out.sort((a, b) => b.released.localeCompare(a.released) || s(a, b));
  if (c.rule === "updated") out.sort((a, b) => b.updated.localeCompare(a.updated) || s(a, b));
  if (c.rule === "free") return out.filter(a => a.price === "free").sort(s);
  if (c.rule === "downloads") return out.filter(a => count(a) > 0).sort((a, b) => count(b) - count(a)).slice(0, c.limit);
  return out.slice(0, c.limit);
}
const shown = collections.map(c => ({ ...c, list: members(c) })).filter(c => c.list.length);

const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; frame-src 'self'; base-uri 'none'; form-action 'self'";

const urls = [];
function page(l, where, o, body) {
  const t = T[l], depth = (lp(l) + where).split("/").length - 1, root = o.root ?? ("../".repeat(depth) || "./"), here = lp(l) + where, full = x => config.url + x;
  const nav = [["apps/", "nav.apps"], ["games/", "nav.games"], ["collections/", "nav.collections"], ["library/", "nav.library"], ["install/", "n.install"]], cur = u => where.startsWith(u) || o.sec === u ? ' aria-current="page"' : "";
  const langs = `<nav class="langs" aria-label="${esc(t.language)}">${LANGS.map(x => `<a href="${root}${lp(x)}${where === "404/" ? "" : where}" lang="${x}" hreflang="${x}"${x === l ? ' aria-current="true"' : ""}>${T[x].lang}</a>`).join("")}</nav>`;
  if (!o.noindex) urls.push([here, where]);
  const R = root + lp(l);
  write(here + "index.html", `<!doctype html>
<html lang="${l}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="strict-origin-when-cross-origin">
<title>${esc(o.title ? `${o.title} – ${config.name}` : `${config.name} – ${t.slogan}`)}</title>
<meta name="description" content="${esc(o.desc ?? t.slogan)}">
${o.noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${full(here)}">
${LANGS.map(x => `<link rel="alternate" hreflang="${x}" href="${full(lp(x) + where)}">`).join("\n")}
<link rel="alternate" hreflang="x-default" href="${full(where)}">`}
<meta property="og:title" content="${esc(o.title ?? config.name)}"><meta property="og:description" content="${esc(o.desc ?? t.slogan)}"><meta property="og:type" content="website"><meta property="og:url" content="${full(here)}">${o.image ? `<meta property="og:image" content="${full(o.image)}">` : ""}
<meta name="theme-color" content="#f3f1ec">
<link rel="icon" href="${root}icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="${root}icon-192.png">
<link rel="manifest" href="${root}manifest.webmanifest">
<link rel="alternate" type="application/atom+xml" title="${config.name}" href="${R}feed.xml">
<link rel="preload" href="${root}${A}fonts/serif-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${root}${A}fonts/sans-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${root}${A}css/site.css">
<script src="${root}${A}js/theme.js"></script>
<script type="module" src="${root}${A}js/app.js"></script>
${o.ld ? `<script type="application/ld+json">${JSON.stringify(o.ld).replace(/</g, "\\u003c")}</script>` : ""}
</head>
<body data-root="${root}" data-lang="${lp(l)}">
<a class="skip" href="#main">${esc(t.skip)}</a>
<header class="top"><div class="wrap">
<a class="brand" href="${R}" aria-label="${config.name}, ${esc(t["nav.home"])}">FYR</a>
<nav class="nav" aria-label="${esc(t["nav.main"])}">${nav.map(([u, k]) => `<a href="${R}${u}"${cur(u)}>${esc(t[k])}</a>`).join("")}<a href="${R}search/" data-find>${esc(t.search)}</a></nav>
<button class="menu" type="button" data-menu>${esc(t["nav.menu"])}</button></div></header>
<dialog class="sheet" aria-label="${esc(t["nav.menu"])}"><div class="wrap"><div class="sheet-top"><span class="brand">FYR</span><button type="button" data-close>${esc(t.close)}</button></div>
<nav aria-label="${esc(t["nav.menu"])}">${[...nav, ["about/", "n.about"]].map(([u, k]) => `<a href="${R}${u}"${cur(u)}>${esc(t[k])}</a>`).join("")}<a href="${R}search/" data-find>${esc(t.search)}</a></nav>${langs}<button type="button" data-theme-btn>${esc(t.theme)}</button></div></dialog>
<main id="main" tabindex="-1">
${body(root, R)}
</main>
<footer><div class="wrap"><p class="brand">FYR</p><nav aria-label="${esc(t["n.about"])}"><a href="${R}about/">${esc(t["n.about"])}</a><a href="${R}install/">${esc(t["n.install"])}</a><a href="${R}feed.xml">${esc(t["home.feed"])}</a><a href="https://github.com/${config.repo}">GitHub</a><button data-theme-btn type="button">${esc(t.theme)}</button></nav>${langs}<p class="fine">${esc(t["n.privacy"])}</p></div></footer>
</body>
</html>
`);
}

const E = (l, list) => list.map(a => entry(a, l));
const cards = (list, l, root, cls = "") => `<ul class="grid ${cls}">${E(l, list).map(e => card(e, T[l], root, lp(l))).join("")}</ul>`;
const exhibit = (c, l, root, R, h = "h2") => `<li class="show"><a href="${R}collections/${c.id}/"><span class="wall">${c.list.slice(0, 3).map(a => `<img src="${root}media/${a.id}/art.svg" alt="" width="1536" height="1536" loading="lazy">`).join("")}</span><${h}>${esc(c.name[l])}</${h}><span class="line">${esc(c.about[l])}</span><span class="state">${esc(fill(T[l]["c.count"], { n: c.list.length }))}</span></a></li>`;
// ---- the installation guide: a step is text, or text with a menu path or an address to type
const GUIDE_ANCHOR = { "android-tv": "#tv", android: "#phone", web: "#computer", browser: "#computer" };
const step = s => typeof s === "string" ? esc(s) : `${esc(s.t)}${s.path ? `<span class="path">${s.path.map(x => `<kbd>${esc(x)}</kbd>`).join('<span aria-hidden="true">›</span>')}</span>` : ""}${s.type ? `<code class="type">${esc(s.type).replace(/\//g, "/<wbr>")}</code>` : ""}`;
const parts = ps => ps.map(([h, note, steps]) => `<h3>${esc(h)}</h3>${note ? `<p class="soft">${esc(note)}</p>` : ""}<ol class="steps">${steps.map(s => `<li>${step(s)}</li>`).join("")}</ol>`).join("");
const guide = (l, t) => { const g = GUIDE[l], D = Object.keys(g.devices); return `<div class="wrap page guide"><h1>${esc(t["n.install"])}</h1><p class="intro">${esc(g.lead)}</p>
<h2 id="pick">${esc(g.pick)}</h2><ul class="devices">${D.map(k => `<li><a href="#${k}"><strong>${esc(g.devices[k][0])}</strong><span class="line">${esc(g.devices[k][1])}</span></a></li>`).join("")}</ul>
<h2>${esc(g.words_title)}</h2><dl class="facts words">${g.words.map(([w, d]) => `<dt>${esc(w)}</dt><dd>${esc(d)}</dd>`).join("")}</dl>
${D.map(k => { const x = g[k]; return `<section class="device" id="${k}"><h2>${esc(g.devices[k][0])}</h2><p class="state">${esc(g.time)}: ${esc(x.time)}</p>${x.check ? `<p class="note">${esc(x.check)}</p>` : ""}${x.note ? `<p class="note">${esc(x.note)}</p>` : ""}${parts(x.parts)}${x.after ? `<p class="soft after">${step(x.after)}</p>` : ""}${x.other ? `<h3>${esc(x.other_title)}</h3><ul class="bullets">${x.other.map(o => `<li>${esc(o)}</li>`).join("")}</ul>` : ""}</section>` }).join("")}
<section class="device" id="update"><h2>${esc(g.update_title)}</h2><ul class="bullets">${g.update.map(o => `<li>${esc(o)}</li>`).join("")}</ul></section>
<section class="device faq" id="faq"><h2>${esc(g.faq_title)}</h2>${g.faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("")}</section>
<section class="device"><h2>${esc(t["v.title"])}</h2><p>${esc(t["home.trust.about"])}</p><p>${esc(g.help)} <a href="https://github.com/${config.repo}/issues">${esc(g.help_link)}</a></p></section></div>` };
// A page for the TV's own browser (Downloader): big rows, one per TV app, each a direct download.
const tvPage = (l, t, root) => { const g = GUIDE[l], list = apps.filter(a => a.status !== "preparing" && a.downloads.some(d => d.platform === "android-tv")).sort((a, b) => a.name.localeCompare(b.name));
  return `<div class="wrap page tv"><h1>${esc(g.tv_title)}</h1><p class="intro">${esc(g.tv_intro)}</p><ul class="tvlist">${list.map(a => { const d = a.downloads.find(d => d.platform === "android-tv"); return `<li><a class="tvapp" href="${esc(dl(d))}" data-download="android-tv" rel="noopener"><img class="icon" src="${root}${icon(a)}" alt="" width="88" height="88"><span><strong>${esc(a.name)}</strong><span class="line">${esc(a.tagline[l])}</span><span class="state">${esc([`${t["d.version"]} ${a.version}`, size(l, d.size), ...(a.status === "stable" ? [] : [t["s." + a.status]])].join(", "))}</span></span></a></li>` }).join("")}</ul><p class="soft">${esc(g.tv_setup)}</p></div>` };
const main = (a, l, R, root) => a.play ? `<a class="btn" href="${R}play/${a.id}/">${esc(T[l][a.type === "app" ? "use" : "play"])}</a>` : a.web ? `<a class="btn" href="${esc(a.web)}">${esc(T[l].open)}</a>` : "";

for (const l of LANGS) {
  const t = T[l];
  // ---- front page
  // The front page is all the apps and nothing else: drawing and name, and a note on those without a download yet. Games and collections have their own pages in the menu.
  const first = ["retrovision-danmark", "holte-station", "bbliotek"], place = a => (first.indexOf(a.id) + 1 || 9), home = apps.filter(a => a.type === "app").sort((a, b) => place(a) - place(b) || (a.status === "preparing") - (b.status === "preparing") || (b.status === "stable") - (a.status === "stable") || a.name.localeCompare(b.name));
  page(l, "", { desc: t["home.intro"], image: `media/${home[0].id}/share.webp` }, root => `<div class="wrap home"><h1 class="hide">${esc(t["nav.apps"])}</h1><ul class="grid">${E(l, home).map((e, i) => card(e, t, root, lp(l), "", i < 3)).join("")}</ul></div>`);

  // ---- lists with filters
  const all = apps.map(a => entry(a, l)).sort(SORT.updated);
  write(lp(l) + "index.json", JSON.stringify(all));
  const browse = (where, title, about, type, extra = {}) => {
    const list = all.filter(e => !type || e.t === type), cats = Object.entries(type ? categories[type] : { ...categories.app, ...categories.game }).filter(([c]) => list.some(e => e.c.includes(c)));
    const opt = (k, v) => v.map(([x, n]) => `<option value="${x}">${esc(n)}</option>`).join(""), sel = (k, n, v, h) => `<select class="field" name="${k}" aria-label="${esc(n)}"${h ? " hidden" : ""}><option value="">${esc(n)}</option>${opt(k, v)}</select>`;
    page(l, where, { title, desc: about, ...extra }, (root, R) => `<div class="wrap page"><h1>${esc(where === "search/" ? t["search.lead"] : title)}</h1>${about ? `<p class="intro">${esc(about)}</p>` : ""}
<div data-browse data-type="${type ?? ""}"><form class="filters" role="search" action="${R}search/"><div class="q"><input class="field" type="search" name="q" autocomplete="off" aria-label="${esc(t.search)}" placeholder="${esc(t["search.hint"])}"></div>
${sel("category", t["b.category"], cats.map(([c, n]) => [c, n[l]]))}${sel("platform", t["b.platform"], [...new Set(list.flatMap(e => e.p))].sort().map(x => [x, t["p." + x]]))}${sel("price", t["b.price"], [["free", t.free], ["paid", t.paid]], !apps.some(a => a.price === "paid"))}<select class="field" data-sort aria-label="${esc(t["b.sort"])}"><option value="updated">${esc(t["b.sort.updated"])}</option><option value="released">${esc(t["b.sort.released"])}</option><option value="name">${esc(t["b.sort.name"])}</option></select></form>
<div><p class="count" role="status" data-count>${fill(t["b.count"], { n: list.length })}</p>
<ul class="grid" data-rows>${list.slice(0, 60).map((e, i) => card(e, t, root, lp(l), "", i < 3)).join("")}</ul><div class="empty" data-empty hidden><p>${esc(t["b.none"])}</p><button class="btn btn-quiet" type="button" data-reset>${esc(t["b.reset"])}</button></div><p><button class="btn btn-quiet" type="button" data-more hidden>${esc(t["b.more"])}</button></p></div></div></div>`);
  };
  browse("apps/", t["nav.apps"], t["b.apps.about"], "app"); browse("games/", t["nav.games"], t["b.games.about"], "game"); browse("search/", t.search, "", null, { noindex: true });

  // ---- collections and categories
  page(l, "collections/", { title: t["nav.collections"], desc: t["c.about"] }, (root, R) => `<div class="wrap page"><h1>${esc(t["nav.collections"])}</h1><p class="intro">${esc(t["c.about"])}</p><ul class="shows many">${shown.map(c => exhibit(c, l, root, R)).join("")}</ul></div>`);
  for (const c of shown) page(l, `collections/${c.id}/`, { title: c.name[l], desc: c.about[l], image: `media/${c.list[0].id}/share.webp` }, (root, R) => `<div class="wrap page"><p class="crumb"><a href="${R}collections/">${esc(t["nav.collections"])}</a></p><h1>${esc(c.name[l])}</h1><p class="intro">${esc(c.about[l])}</p>${cards(c.list, l, root, "first-big")}</div>`);
  for (const ty of ["app", "game"]) for (const [c, n] of Object.entries(categories[ty])) {
    const list = apps.filter(a => a.type === ty && a.categories.includes(c)); if (!list.length) continue; const sec = ty + "s/";
    page(l, `${sec}${c}/`, { title: n[l], sec }, (root, R) => `<div class="wrap page"><p class="crumb"><a href="${R}${sec}">${esc(t["nav." + ty + "s"])}</a></p><h1>${esc(n[l])}</h1>${cards(list, l, root)}</div>`);
  }

  // ---- one page per title
  for (const a of apps) {
    const dev = config.developers[a.developer], sec = a.type + "s/", kinds = [...new Set(a.platforms)].filter(x => INSTALL[l][x] && a.status !== "preparing");
    const list = x => `<ul class="dots">${x.map(s => `<li>${esc(s)}</li>`).join("")}</ul>`;
    const ld = { "@context": "https://schema.org", "@type": a.type === "game" ? "VideoGame" : "SoftwareApplication", name: a.name, description: a.tagline[l], softwareVersion: a.version, operatingSystem: a.platforms.map(x => T.en["p." + x]).join(", "), applicationCategory: a.type === "game" ? "GameApplication" : "MultimediaApplication", author: { "@type": "Person", name: dev.name, url: dev.url }, ...(a.status === "preparing" ? {} : { offers: { "@type": "Offer", price: "0", priceCurrency: "DKK" } }) };
    const rel = [...new Set([...a.related, ...apps.filter(b => b.id !== a.id && b.type === a.type && b.status !== "preparing").map(b => [b.categories.filter(c => a.categories.includes(c)).length * 2 + b.tags.filter(c => a.tags.includes(c)).length, b.id]).filter(x => x[0]).sort((x, y) => y[0] - x[0]).map(x => x[1])])].slice(0, 3).map(i => byId[i]);
    page(l, `app/${a.id}/`, { title: a.name, desc: a.tagline[l], image: `media/${a.id}/share.webp`, sec, ld }, (root, R) => `<div class="wrap page"><div class="plate"><img src="${root}media/${a.id}/art.svg" alt="" width="1536" height="1536" fetchpriority="high"></div>
<div class="name"><div><h1>${esc(a.name)}</h1><p>${esc(a.tagline[l])}</p></div>
<div class="get"><div class="btns">${main(a, l, R, root)}${a.downloads.map(d => `<a class="btn${a.web || a.play ? " btn-quiet" : ""}" href="${esc(dl(d))}" data-download="${d.platform}" rel="noopener">${esc(fill(t["download.for"], { p: t["p." + d.platform] }))}</a>`).join("")}<button class="btn-text" type="button" data-save="${a.id}" data-version="${esc(a.version)}" aria-pressed="false" hidden>${esc(t["f.save"])}</button></div>
<p class="state"><i class="dot ${a.status}"></i>${a.status === "preparing" ? esc(t["d.preparing"]) : [t["s." + a.status], ...a.platforms.map(x => t["p." + x]), `${t["d.version"]} ${a.version}`, ...a.downloads.map(d => `${size(l, d.size)}, ${fill(t["d.min"], { o: d.minOs })}`), ...(a.play ? [size(l, a.play.size)] : [])].map(esc).join(", ")}</p></div></div>
<div class="story"><div class="text">${a.description[l].map(x => `<p>${esc(x)}</p>`).join("")}</div><div class="does"><h2>${esc(t["d.features"])}</h2>${list(a.features[l])}</div></div>
${a.media.screenshots ? `<section class="closer"><h2>${esc(t["d.gallery"])}</h2><div class="shots" data-shots role="group" aria-label="${esc(t["d.shots"])}">${Array.from({ length: a.media.screenshots }, (_, i) => `<button type="button" data-full="${root}media/${a.id}/s${i + 1}.webp">${img(root, a, `s${i + 1}.webp`, fill(t["d.shot"], { n: a.name, i: i + 1, t: a.media.screenshots }), 'loading="lazy"')}</button>`).join("")}</div></section>` : ""}
<div class="more">${[
  a.controls && [t["d.controls"], `<table class="keys"><tbody>${a.controls[l].map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join("")}</tbody></table>`],
  a.knownIssues && [t["d.issues"], list(a.knownIssues[l])],
  kinds.length && [t["d.install"], `${a.requirements ? `<h3>${esc(t["d.requirements"])}</h3>${list(a.requirements[l])}` : ""}${kinds.map(k => `<h3>${esc(t["p." + k])}</h3><ol class="steps">${INSTALL[l][k].map(s => `<li>${esc(s)}</li>`).join("")}</ol>`).join("")}<p><a href="${R}install/${GUIDE_ANCHOR[kinds[0]] ?? ""}">${esc(GUIDE[l].full)}</a></p>${a.downloads.length ? `<p class="soft">${esc(t["d.manual"])}</p>` : ""}${a.saveData ? `<h3>${esc(t["d.save"])}</h3><p>${esc(a.saveData[l])}</p>` : ""}`],
  ...a.downloads.map(d => { const s = config.signers[d.signer]; return [t["v.title"], `<div class="verify" data-verify="${d.sha256}"><p>${esc(t["v.about"])}</p><label class="btn btn-quiet"><input class="hide" type="file">${esc(t["v.choose"])}</label><output></output></div>
<h3>${esc(t["v.sha"])}</h3><p class="hash">${d.sha256}</p><button class="btn-text" type="button" data-copy="${d.sha256}">${esc(t["v.copy"])}</button>${d.permissions ? `<h3>${esc(t["d.permissions"])}</h3>${d.permissions.length ? list(d.permissions.map(x => t["perm." + x] ?? x)) : `<p>${esc(t["g.none"])}</p>`}` : ""}${s ? `<h3>${esc(t["g.signer"])}</h3><p>${esc(fill(t[s.kind === "debug" ? "g.debug" : "g.release"], { s: s.subject }))}</p><h3>${esc(t["g.cert"])}</h3><p class="hash">${s.sha256}</p>` : ""}`] }),
  a.changelog.length && [t["d.changes"], a.changelog.map(c => `<h3>${esc(c.version)}<time datetime="${c.date}">${fmt(l, c.date)}</time></h3>${list(c.notes[l])}`).join("")],
  [t["d.facts"], `<dl class="facts"><dt>${esc(t["d.developer"])}</dt><dd><a href="${dev.url}">${esc(dev.name)}</a></dd><dt>${esc(t["d.stage"])}</dt><dd>${esc(t["s." + a.status])}</dd><dt>${esc(t["d.updated"])}</dt><dd>${fmt(l, a.updated)}</dd>${a.released ? `<dt>${esc(t["d.released"])}</dt><dd>${fmt(l, a.released)}</dd>` : ""}<dt>${esc(t["d.works"])}</dt><dd>${a.platforms.map(x => esc(t["p." + x])).join(", ")}</dd>${a.downloads.map(d => `<dt>${esc(t["g.package"])}</dt><dd>${esc(d.package ?? d.file)}</dd>`).join("")}<dt>${esc(t["d.price"])}</dt><dd>${esc(t[a.price])}</dd><dt>${esc(t["d.languages"])}</dt><dd>${a.languages.map(x => { const n = new Intl.DisplayNames([LOCALE[l]], { type: "language" }).of(x); return esc(n[0].toLocaleUpperCase(LOCALE[l]) + n.slice(1)) }).join(", ")}</dd><dt>${esc(t["b.category"])}</dt><dd>${a.categories.map(c => `<a href="${R}${sec}${c}/">${esc(categories[a.type][c][l])}</a>`).join(", ")}</dd><dt>${esc(t["d.licence"])}</dt><dd>${esc(a.license)}</dd>${count(a) ? `<dt>GitHub</dt><dd>${esc(fill(t["d.downloads"], { n: count(a) }))}</dd>` : ""}${a.repo ? `<dt>${esc(t["d.source"])}</dt><dd><a href="${a.repo}">GitHub</a>, <a href="${a.repo}/issues">${esc(t["d.report"])}</a></dd>` : ""}${a.credits ? `<dt>${esc(t["d.credits"])}</dt><dd>${esc(a.credits[l])}</dd>` : ""}</dl>`]
].filter(Boolean).map(([h, b]) => `<details><summary><h2>${esc(h)}</h2></summary><div class="in">${b}</div></details>`).join("")}</div>
${rel.length ? `<section class="part related"><h2>${esc(t[a.type === "game" ? "d.related.games" : "d.related"])}</h2>${cards(rel, l, root)}</section>` : ""}</div>`);

    if (a.play) page(l, `play/${a.id}/`, { title: a.type === "app" ? a.name : `${t.play}: ${a.name}`, desc: a.tagline[l], sec, noindex: true }, (root, R) => `<div class="wrap"><div class="playbar"><h1>${esc(a.name)}</h1><a href="${R}app/${a.id}/">${esc(fill(t["y.back"], { n: a.name }))}</a><button class="btn" type="button" data-fullscreen hidden>${esc(t["y.full"])}</button></div></div>
<div class="cabinet r-${a.play.ratio.replace("/", "-")}" data-cabinet><iframe src="${root}games/${a.id}/index.html" title="${esc(a.name)}" sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-downloads" allow="fullscreen; gamepad; autoplay"></iframe></div>
<div class="wrap page"><p class="soft">${esc(t[a.type === "app" ? "y.focus.app" : "y.focus"])}</p><h2>${esc(t["d.controls"])}</h2><table class="keys"><tbody>${a.controls[l].map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join("")}</tbody></table></div>`);
  }

  // ---- library, help, about
  page(l, "library/", { title: t["nav.library"], noindex: true }, (root, R) => `<div class="wrap page"><h1>${esc(t["nav.library"])}</h1><p class="intro">${esc(t["l.about"])}</p><div data-library><noscript><p>${esc(t["l.js"])}</p></noscript></div><div class="empty" data-lib-empty hidden><p>${esc(t["l.empty"])}</p><a class="btn" href="${R}apps/">${esc(t["nav.apps"])}</a></div></div>`);
  page(l, "install/", { title: t["n.install"], desc: GUIDE[l].lead }, () => guide(l, t));
  page(l, "tv/", { title: GUIDE[l].tv_title, desc: GUIDE[l].tv_intro }, root => tvPage(l, t, root));
  page(l, "about/", { title: t["n.about"] }, () => `<div class="wrap page about"><h1>${esc(t["n.about"])}</h1>${ABOUT[l].map(([h, b]) => `<h2>${esc(h)}</h2><p>${esc(b)}</p>`).join("")}<p><a href="https://github.com/${config.repo}/issues">${esc(t["d.report"])}</a></p></div>`);

  // ---- feed
  const news = apps.flatMap(a => a.changelog.map(c => ({ a, c }))).sort((x, y) => y.c.date.localeCompare(x.c.date) || x.a.name.localeCompare(y.a.name)).slice(0, 50);
  write(lp(l) + "feed.xml", `<?xml version="1.0" encoding="utf-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="${l}"><title>${config.name}</title><id>${config.url}${lp(l)}</id><link rel="self" href="${config.url}${lp(l)}feed.xml"/><link href="${config.url}${lp(l)}"/><updated>${news[0].c.date}T00:00:00Z</updated>${news.map(({ a, c }) => `<entry><title>${esc(`${a.name} ${c.version}`)}</title><id>${config.url}app/${a.id}/#${esc(c.version)}</id><link href="${config.url}${lp(l)}app/${a.id}/"/><updated>${c.date}T00:00:00Z</updated><author><name>${esc(config.developers[a.developer].name)}</name></author><summary>${esc(c.notes[l].join(". "))}</summary></entry>`).join("")}</feed>\n`);
  write(lp(l) + "strings.json", JSON.stringify(t));
}

// ---- 404 is served for any path, so it needs absolute addresses
{ const base = new URL(config.url).pathname; page("en", "404/", { title: T.en["e.title"], noindex: true, root: base }, (root) => `<div class="wrap page"><h1>${esc(T.en["e.title"])}</h1><p class="intro">${esc(T.en["e.about"])}</p><p><a class="btn" href="${root}">${esc(T.en["e.home"])}</a></p></div>`); fs.renameSync(path.join(OUT, "404/index.html"), path.join(OUT, "404.html")); fs.rmdirSync(path.join(OUT, "404")) }

// ---- machine-readable catalogue for a future launcher
const pub = ({ _dir, _folder, ...a }) => ({ ...a, page: `${config.url}app/${a.id}/`, icon: config.url + icon(a), downloads: a.downloads.map(d => ({ ...d, url: dl(d) })) });
write("api/v1/catalog.json", JSON.stringify({ schema: 1, name: config.name, url: config.url, signers: config.signers, developers: config.developers, titles: apps.map(pub) }));
write("api/v1/updates.json", JSON.stringify({ schema: 1, titles: Object.fromEntries(apps.filter(a => a.status !== "preparing").map(a => [a.id, { version: a.version, updated: a.updated, downloads: a.downloads.map(d => ({ platform: d.platform, package: d.package, url: dl(d), sha256: d.sha256, size: d.size })) }])) }));
write("SHA256SUMS", apps.flatMap(a => a.downloads.map(d => `${d.sha256}  ${d.file}`)).join("\n") + "\n");

// ---- site files
for (const f of fs.readdirSync(p("src/img"))) write(f, fs.readFileSync(p("src/img", f)));
write("manifest.webmanifest", JSON.stringify({ name: config.name, short_name: config.name, description: T.en.slogan, start_url: "./", scope: "./", display: "standalone", background_color: "#f3f1ec", theme_color: "#f3f1ec", icons: [{ src: "icon-192.png", sizes: "192x192", type: "image/png" }, { src: "icon-512.png", sizes: "512x512", type: "image/png" }, { src: "icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }] }));
write("robots.txt", `User-agent: *\nAllow: /\nSitemap: ${config.url}sitemap.xml\n`);
write("sitemap.xml", `<?xml version="1.0" encoding="utf-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${urls.map(([u, w]) => `<url><loc>${config.url}${u}</loc>${LANGS.map(x => `<xhtml:link rel="alternate" hreflang="${x}" href="${config.url}${lp(x)}${w}"/>`).join("")}</url>`).join("")}</urlset>\n`);
write(".nojekyll", "");
const stamp = sha256(Buffer.from(JSON.stringify(apps.map(a => [a.id, a.version, a.updated])) + V + JSON.stringify(live.assets) + fs.readFileSync(p("scripts/build.mjs")) + JSON.stringify([T, GUIDE, INSTALL]))).slice(0, 12);
write("sw.js", fs.readFileSync(p("src/sw.js"), "utf8").replace("__BUILD__", stamp).replace("__SHELL__", JSON.stringify(["./", ...Object.keys(assets).map(f => A + f), ...LANGS.flatMap(l => [lp(l) + "index.json", lp(l) + "strings.json", lp(l)]).filter(Boolean)])));
write("build.json", JSON.stringify({ build: stamp, commit: process.env.GITHUB_SHA ?? null, titles: apps.length }));
let n = 0, bytes = 0; (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) e.isDirectory() ? walk(path.join(d, e.name)) : (n++, bytes += fs.statSync(path.join(d, e.name)).size) })(OUT);
console.log(`dist/: ${n} files, ${(bytes / 1e6).toFixed(1)} MB, build ${stamp}`);
