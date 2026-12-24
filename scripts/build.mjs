// Turns the catalogue into a static site in dist/. Every page works without JavaScript.
import fs from "node:fs";
import path from "node:path";
import { p, config, categories, collections, LANGS, loadCatalog, rawUrl, sha256, webpSize, releaseTag } from "./lib.mjs";
import { row, esc } from "../src/js/row.js";
import { SORT } from "../src/js/search.js";

const OUT = p("dist"), apps = loadCatalog(), byId = Object.fromEntries(apps.map(a => [a.id, a]));
const T = Object.fromEntries(LANGS.map(l => [l, JSON.parse(fs.readFileSync(p("src/i18n", l + ".json"), "utf8"))]));
const INSTALL = JSON.parse(fs.readFileSync(p("src/i18n/install.json"), "utf8")), ABOUT = JSON.parse(fs.readFileSync(p("src/i18n/about.json"), "utf8"));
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
const PIX = new Set(["ghosting", "hygge-hattrick"]);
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
  const nav = [["apps/", "nav.apps"], ["games/", "nav.games"]];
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
<meta name="theme-color" content="#ffffff">
<link rel="icon" href="${root}icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="${root}icon-192.png">
<link rel="manifest" href="${root}manifest.webmanifest">
<link rel="alternate" type="application/atom+xml" title="${config.name}" href="${R}feed.xml">
<link rel="preload" href="${root}${A}fonts/jost-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${root}${A}css/site.css">
<script src="${root}${A}js/theme.js"></script>
<script type="module" src="${root}${A}js/app.js"></script>
${o.ld ? `<script type="application/ld+json">${JSON.stringify(o.ld).replace(/</g, "\\u003c")}</script>` : ""}
</head>
<body data-root="${root}" data-lang="${lp(l)}">
<a class="skip" href="#main">${esc(t.skip)}</a>
<header class="top"><div class="wrap">
<a class="brand" href="${R}" aria-label="${config.name}, ${esc(t["nav.home"])}">${config.name}</a>
<nav class="nav" aria-label="${esc(t["nav.main"])}">${nav.map(([u, k]) => `<a href="${R}${u}"${where.startsWith(u) || o.sec === u ? ' aria-current="page"' : ""}>${esc(t[k])}</a>`).join("")}<a href="${R}search/" data-find>${esc(t.search)}</a></nav>
</div></header>
<main id="main" tabindex="-1">
${body(root, R)}
</main>
<footer><div class="wrap"><a href="${R}library/">${esc(t["nav.library"])}</a><a href="${R}collections/">${esc(t["nav.collections"])}</a><a href="${R}about/">${esc(t["n.about"])}</a><a href="https://github.com/${config.repo}">GitHub</a><button data-theme-btn type="button">${esc(t.theme)}</button>
<nav class="langs" aria-label="${esc(t.language)}">${LANGS.map(x => `<a href="${root}${lp(x)}${where === "404/" ? "" : where}" lang="${x}" hreflang="${x}"${x === l ? ' aria-current="true"' : ""}>${T[x].lang}</a>`).join("")}</nav></div></footer>
</body>
</html>
`);
}

const rows = (list, l, root, cls = "") => `<ul class="rows ${cls}">${list.map(a => row(entry(a, l), T[l], root, lp(l))).join("")}</ul>`;
const cover = (root, a, small, o = "") => a.media.cover ? img(root, a, small ? "cover-s.webp" : "cover.webp", "", o) : `<img src="${root}${icon(a)}" alt="" width="256" height="256" ${o}>`;
const main = (a, l, R, root) => a.play ? `<a class="btn" href="${R}play/${a.id}/">${esc(T[l].play)}</a>` : a.web ? `<a class="btn" href="${esc(a.web)}">${esc(T[l].open)}</a>` : "";

for (const l of LANGS) {
  const t = T[l];
  // ---- front page
  const lead = byId[config.featured[0]], others = apps.filter(a => a.type === "game" && a.play && a !== lead).sort((a, b) => (b.status === "stable") - (a.status === "stable") || a.name.localeCompare(b.name));
  const ready = apps.filter(a => a.type === "app" && a.status !== "preparing").sort((a, b) => SORT.updated({ s: a.status, u: a.updated, n: a.name }, { s: b.status, u: b.updated, n: b.name }));
  const work = (root, R, a, big) => `<a class="work${big ? " big" : ""}" href="${R}app/${a.id}/">${cover(root, a, false, `${big ? 'fetchpriority="high"' : 'loading="lazy"'}${PIX.has(a.id) ? ' class="pixel"' : ""}`)}<strong>${esc(a.name)}</strong><span>${esc(a.tagline[l])}</span></a>`;
  page(l, "", { image: `media/${lead.id}/cover.webp` }, (root, R) => `<div class="wrap first"><h1>${esc(t.slogan)}</h1>
${work(root, R, lead, true)}<div class="pair">${others.map(a => work(root, R, a)).join("")}</div>
<section class="part"><h2>${esc(t["nav.apps"])}</h2>${rows(ready, l, root, "two")}</section></div>`);

  // ---- lists with filters
  const index = apps.map(a => entry(a, l)).sort(SORT.updated);
  write(lp(l) + "index.json", JSON.stringify(index));
  const browse = (where, title, about, type, extra = {}) => {
    const list = index.filter(e => !type || e.t === type), cats = Object.entries(type ? categories[type] : { ...categories.app, ...categories.game }).filter(([c]) => list.some(e => e.c.includes(c)));
    const opt = (k, v) => v.map(([x, n]) => `<option value="${x}">${esc(n)}</option>`).join(""), sel = (k, n, v, h) => `<select class="field" name="${k}" aria-label="${esc(n)}"${h ? " hidden" : ""}><option value="">${esc(n)}</option>${opt(k, v)}</select>`;
    page(l, where, { title, desc: about, ...extra }, (root, R) => `<div class="wrap page"><h1>${esc(title)}</h1>${about ? `<p class="lead soft">${esc(about)}</p>` : ""}
<div data-browse data-type="${type ?? ""}"><form class="filters" role="search" action="${R}search/"><div class="q"><input class="field" type="search" name="q" autocomplete="off" aria-label="${esc(t.search)}" placeholder="${esc(t.search)}"></div>
${sel("category", t["b.category"], cats.map(([c, n]) => [c, n[l]]))}${sel("platform", t["b.platform"], [...new Set(list.flatMap(e => e.p))].sort().map(x => [x, t["p." + x]]))}${sel("price", t["b.price"], [["free", t.free], ["paid", t.paid]], !apps.some(a => a.price === "paid"))}<select class="field" data-sort aria-label="${esc(t["b.sort"])}"><option value="updated">${esc(t["b.sort.updated"])}</option><option value="released">${esc(t["b.sort.released"])}</option><option value="name">${esc(t["b.sort.name"])}</option></select></form>
<div><p class="count" role="status" data-count>${fill(t["b.count"], { n: list.length })}</p>
<ul class="rows two" data-rows>${list.slice(0, 60).map(e => row(e, t, root, lp(l))).join("")}</ul><div class="empty" data-empty hidden><p>${esc(t["b.none"])}</p><button class="btn btn-quiet" type="button" data-reset>${esc(t["b.reset"])}</button></div><p><button class="btn btn-quiet" type="button" data-more hidden>${esc(t["b.more"])}</button></p></div></div></div>`);
  };
  browse("apps/", t["nav.apps"], t["b.apps.about"], "app"); browse("games/", t["nav.games"], t["b.games.about"], "game"); browse("search/", t.search, "", null, { noindex: true });

  // ---- collections and categories
  page(l, "collections/", { title: t["nav.collections"] }, (root, R) => `<div class="wrap page"><h1>${esc(t["nav.collections"])}</h1>${shown.map(c => `<section class="part"><div class="head"><div><h2><a href="${R}collections/${c.id}/">${esc(c.name[l])}</a></h2><p>${esc(c.about[l])}</p></div></div>${rows(c.list.slice(0, 4), l, root, "two")}</section>`).join("")}</div>`);
  for (const c of shown) page(l, `collections/${c.id}/`, { title: c.name[l], desc: c.about[l] }, (root, R) => `<div class="wrap page"><p class="crumb"><a href="${R}collections/">${esc(t["nav.collections"])}</a></p><h1>${esc(c.name[l])}</h1><p class="lead soft">${esc(c.about[l])}</p><section class="part">${rows(c.list, l, root, "two")}</section></div>`);
  for (const ty of ["app", "game"]) for (const [c, n] of Object.entries(categories[ty])) {
    const list = apps.filter(a => a.type === ty && a.categories.includes(c)); if (!list.length) continue; const sec = ty + "s/";
    page(l, `${sec}${c}/`, { title: n[l], sec }, (root, R) => `<div class="wrap page"><p class="crumb"><a href="${R}${sec}">${esc(t["nav." + ty + "s"])}</a></p><h1>${esc(n[l])}</h1><section class="part">${rows(list, l, root, "two")}</section></div>`);
  }

  // ---- one page per title
  for (const a of apps) {
    const dev = config.developers[a.developer], sec = a.type + "s/", kinds = [...new Set(a.platforms)].filter(x => INSTALL[l][x] && a.status !== "preparing");
    const list = x => `<ul class="dots">${x.map(s => `<li>${esc(s)}</li>`).join("")}</ul>`;
    const ld = { "@context": "https://schema.org", "@type": a.type === "game" ? "VideoGame" : "SoftwareApplication", name: a.name, description: a.tagline[l], softwareVersion: a.version, operatingSystem: a.platforms.map(x => T.en["p." + x]).join(", "), applicationCategory: a.type === "game" ? "GameApplication" : "MultimediaApplication", author: { "@type": "Person", name: dev.name, url: dev.url }, ...(a.status === "preparing" ? {} : { offers: { "@type": "Offer", price: "0", priceCurrency: "DKK" } }) };
    const rel = [...new Set([...a.related, ...apps.filter(b => b.id !== a.id && b.type === a.type && b.status !== "preparing").map(b => [b.categories.filter(c => a.categories.includes(c)).length * 2 + b.tags.filter(c => a.tags.includes(c)).length, b.id]).filter(x => x[0]).sort((x, y) => y[0] - x[0]).map(x => x[1])])].slice(0, 2).map(i => byId[i]);
    page(l, `app/${a.id}/`, { title: a.name, desc: a.tagline[l], image: a.media.cover ? `media/${a.id}/cover.webp` : icon(a), sec, ld }, (root, R) => `<div class="wrap page"><div class="title"><img class="icon" src="${root}${icon(a)}" alt="" width="112" height="112"><div><h1>${esc(a.name)}</h1><p>${esc(a.tagline[l])}</p></div></div>
<div class="get"><div class="btns">${main(a, l, R, root)}${a.downloads.map(d => `<a class="btn${a.web || a.play ? " btn-quiet" : ""}" href="${esc(dl(d))}" data-download="${d.platform}" rel="noopener">${esc(fill(t["download.for"], { p: t["p." + d.platform] }))}</a>`).join("")}<button class="btn btn-small" type="button" data-save="${a.id}" data-version="${esc(a.version)}" aria-pressed="false" hidden>${esc(t["f.save"])}</button></div>
<small>${a.status === "preparing" ? esc(t["d.preparing"]) : [`${t["d.version"]} ${a.version}`, ...a.downloads.map(d => `${size(l, d.size)}, ${fill(t["d.min"], { o: d.minOs })}`), ...(a.play ? [size(l, a.play.size)] : []), ...(a.status === "stable" ? [] : [t["s." + a.status]])].map(esc).join(", ")}</small></div>
${a.media.screenshots ? `<div class="shots" data-shots tabindex="0" role="group" aria-label="${esc(t["d.shots"])}">${Array.from({ length: a.media.screenshots }, (_, i) => `<button type="button" data-full="${root}media/${a.id}/s${i + 1}.webp">${img(root, a, `s${i + 1}.webp`, fill(t["d.shot"], { n: a.name, i: i + 1, t: a.media.screenshots }), i ? 'loading="lazy"' : "")}</button>`).join("")}</div>` : ""}
<div class="text">${a.description[l].map(x => `<p>${esc(x)}</p>`).join("")}</div>
<div class="more">${[
  [t["d.features"], list(a.features[l])],
  a.controls && [t["d.controls"], `<table class="keys"><tbody>${a.controls[l].map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join("")}</tbody></table>`],
  a.knownIssues && [t["d.issues"], list(a.knownIssues[l])],
  kinds.length && [t["d.install"], `${a.requirements ? `<h3>${esc(t["d.requirements"])}</h3>${list(a.requirements[l])}` : ""}${kinds.map(k => `<h3>${esc(t["p." + k])}</h3><ol class="steps">${INSTALL[l][k].map(s => `<li>${esc(s)}</li>`).join("")}</ol>`).join("")}${a.downloads.length ? `<p class="soft">${esc(t["d.manual"])}</p>` : ""}${a.saveData ? `<h3>${esc(t["d.save"])}</h3><p>${esc(a.saveData[l])}</p>` : ""}`],
  ...a.downloads.map(d => { const s = config.signers[d.signer]; return [t["v.title"], `<div class="verify" data-verify="${d.sha256}"><p>${esc(t["v.about"])}</p><label class="btn btn-quiet"><input class="hide" type="file">${esc(t["v.choose"])}</label><output></output></div>
<h3>${esc(t["v.sha"])}</h3><p class="hash">${d.sha256}</p><button class="btn btn-small" type="button" data-copy="${d.sha256}">${esc(t["v.copy"])}</button>${d.permissions ? `<h3>${esc(t["d.permissions"])}</h3>${d.permissions.length ? list(d.permissions.map(x => t["perm." + x] ?? x)) : `<p>${esc(t["g.none"])}</p>`}` : ""}${s ? `<h3>${esc(t["g.signer"])}</h3><p>${esc(fill(t[s.kind === "debug" ? "g.debug" : "g.release"], { s: s.subject }))}</p><h3>${esc(t["g.cert"])}</h3><p class="hash">${s.sha256}</p>` : ""}`] }),
  a.changelog.length && [t["d.changes"], a.changelog.map(c => `<h3>${esc(c.version)}<time datetime="${c.date}">${fmt(l, c.date)}</time></h3>${list(c.notes[l])}`).join("")],
  [t["d.facts"], `<dl class="facts"><dt>${esc(t["d.developer"])}</dt><dd><a href="${dev.url}">${esc(dev.name)}</a></dd><dt>${esc(t["d.stage"])}</dt><dd>${esc(t["s." + a.status])}</dd><dt>${esc(t["d.updated"])}</dt><dd>${fmt(l, a.updated)}</dd>${a.released ? `<dt>${esc(t["d.released"])}</dt><dd>${fmt(l, a.released)}</dd>` : ""}<dt>${esc(t["d.works"])}</dt><dd>${a.platforms.map(x => esc(t["p." + x])).join(", ")}</dd>${a.downloads.map(d => `<dt>${esc(t["g.package"])}</dt><dd>${esc(d.package ?? d.file)}</dd>`).join("")}<dt>${esc(t["d.price"])}</dt><dd>${esc(t[a.price])}</dd><dt>${esc(t["d.languages"])}</dt><dd>${a.languages.map(x => { const n = new Intl.DisplayNames([LOCALE[l]], { type: "language" }).of(x); return esc(n[0].toLocaleUpperCase(LOCALE[l]) + n.slice(1)) }).join(", ")}</dd><dt>${esc(t["b.category"])}</dt><dd>${a.categories.map(c => `<a href="${R}${sec}${c}/">${esc(categories[a.type][c][l])}</a>`).join(", ")}</dd><dt>${esc(t["d.licence"])}</dt><dd>${esc(a.license)}</dd>${count(a) ? `<dt>GitHub</dt><dd>${esc(fill(t["d.downloads"], { n: count(a) }))}</dd>` : ""}${a.repo ? `<dt>${esc(t["d.source"])}</dt><dd><a href="${a.repo}">GitHub</a>, <a href="${a.repo}/issues">${esc(t["d.report"])}</a></dd>` : ""}${a.credits ? `<dt>${esc(t["d.credits"])}</dt><dd>${esc(a.credits[l])}</dd>` : ""}</dl>`]
].filter(Boolean).map(([h, b]) => `<details><summary><h2>${esc(h)}</h2></summary><div class="in">${b}</div></details>`).join("")}</div>
${rel.length ? `<section class="part"><h2>${esc(t[a.type === "game" ? "d.related.games" : "d.related"])}</h2>${rows(rel, l, root, "two")}</section>` : ""}</div>`);

    if (a.play) page(l, `play/${a.id}/`, { title: `${t.play}: ${a.name}`, desc: a.tagline[l], sec, noindex: true }, (root, R) => `<div class="wrap"><div class="playbar"><h1>${esc(a.name)}</h1><a href="${R}app/${a.id}/">${esc(fill(t["y.back"], { n: a.name }))}</a><button class="btn btn-small" type="button" data-fullscreen hidden>${esc(t["y.full"])}</button></div></div>
<div class="cabinet r-${a.play.ratio.replace("/", "-")}" data-cabinet><iframe src="${root}games/${a.id}/index.html" title="${esc(a.name)}" sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-downloads" allow="fullscreen; gamepad; autoplay"></iframe></div>
<div class="wrap page"><p class="soft">${esc(t["y.focus"])}</p><h2>${esc(t["d.controls"])}</h2><table class="keys"><tbody>${a.controls[l].map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join("")}</tbody></table></div>`);
  }

  // ---- library, help, about
  page(l, "library/", { title: t["nav.library"], noindex: true }, (root, R) => `<div class="wrap page"><h1>${esc(t["nav.library"])}</h1><p class="lead soft">${esc(t["l.about"])}</p><div data-library><noscript><p>${esc(t["l.js"])}</p></noscript></div><div class="empty" data-lib-empty hidden><p>${esc(t["l.empty"])}</p><a class="btn" href="${R}apps/">${esc(t["nav.apps"])}</a></div></div>`);
  page(l, "install/", { title: t["n.install"] }, () => `<div class="wrap page about"><h1>${esc(t["n.install"])}</h1>${["android-tv", "android", "web", "browser"].map(k => `<h2>${esc(t["p." + k])}</h2><ol class="steps">${INSTALL[l][k].map(s => `<li>${esc(s)}</li>`).join("")}</ol>`).join("")}<h2>${esc(t["v.title"])}</h2><p>${esc(t["home.trust.about"])}</p></div>`);
  page(l, "about/", { title: t["n.about"] }, () => `<div class="wrap page about"><h1>${esc(t["n.about"])}</h1>${ABOUT[l].map(([h, b]) => `<h2>${esc(h)}</h2><p>${esc(b)}</p>`).join("")}<p><a href="https://github.com/${config.repo}/issues">${esc(t["d.report"])}</a></p></div>`);

  // ---- feed
  const news = apps.flatMap(a => a.changelog.map(c => ({ a, c }))).sort((x, y) => y.c.date.localeCompare(x.c.date) || x.a.name.localeCompare(y.a.name)).slice(0, 50);
  write(lp(l) + "feed.xml", `<?xml version="1.0" encoding="utf-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="${l}"><title>${config.name}</title><id>${config.url}${lp(l)}</id><link rel="self" href="${config.url}${lp(l)}feed.xml"/><link href="${config.url}${lp(l)}"/><updated>${news[0].c.date}T00:00:00Z</updated>${news.map(({ a, c }) => `<entry><title>${esc(`${a.name} ${c.version}`)}</title><id>${config.url}app/${a.id}/#${esc(c.version)}</id><link href="${config.url}${lp(l)}app/${a.id}/"/><updated>${c.date}T00:00:00Z</updated><author><name>${esc(config.developers[a.developer].name)}</name></author><summary>${esc(c.notes[l].join(". "))}</summary></entry>`).join("")}</feed>\n`);
  write(lp(l) + "strings.json", JSON.stringify(t));
}

// ---- 404 is served for any path, so it needs absolute addresses
{ const base = new URL(config.url).pathname; page("en", "404/", { title: T.en["e.title"], noindex: true, root: base }, (root) => `<div class="wrap page"><h1>${esc(T.en["e.title"])}</h1><p class="lead soft">${esc(T.en["e.about"])}</p><p><a class="btn" href="${root}">${esc(T.en["e.home"])}</a></p></div>`); fs.renameSync(path.join(OUT, "404/index.html"), path.join(OUT, "404.html")); fs.rmdirSync(path.join(OUT, "404")) }

// ---- machine-readable catalogue for a future launcher
const pub = ({ _dir, _folder, ...a }) => ({ ...a, page: `${config.url}app/${a.id}/`, icon: config.url + icon(a), downloads: a.downloads.map(d => ({ ...d, url: dl(d) })) });
write("api/v1/catalog.json", JSON.stringify({ schema: 1, name: config.name, url: config.url, signers: config.signers, developers: config.developers, titles: apps.map(pub) }));
write("api/v1/updates.json", JSON.stringify({ schema: 1, titles: Object.fromEntries(apps.filter(a => a.status !== "preparing").map(a => [a.id, { version: a.version, updated: a.updated, downloads: a.downloads.map(d => ({ platform: d.platform, package: d.package, url: dl(d), sha256: d.sha256, size: d.size })) }])) }));
write("SHA256SUMS", apps.flatMap(a => a.downloads.map(d => `${d.sha256}  ${d.file}`)).join("\n") + "\n");

// ---- site files
for (const f of fs.readdirSync(p("src/img"))) write(f, fs.readFileSync(p("src/img", f)));
write("manifest.webmanifest", JSON.stringify({ name: config.name, short_name: config.name, description: T.en.slogan, start_url: "./", scope: "./", display: "standalone", background_color: "#ffffff", theme_color: "#ffffff", icons: [{ src: "icon-192.png", sizes: "192x192", type: "image/png" }, { src: "icon-512.png", sizes: "512x512", type: "image/png" }, { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }] }));
write("robots.txt", `User-agent: *\nAllow: /\nSitemap: ${config.url}sitemap.xml\n`);
write("sitemap.xml", `<?xml version="1.0" encoding="utf-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${urls.map(([u, w]) => `<url><loc>${config.url}${u}</loc>${LANGS.map(x => `<xhtml:link rel="alternate" hreflang="${x}" href="${config.url}${lp(x)}${w}"/>`).join("")}</url>`).join("")}</urlset>\n`);
write(".nojekyll", "");
const stamp = sha256(Buffer.from(JSON.stringify(apps.map(a => [a.id, a.version, a.updated])) + V + JSON.stringify(live.assets) + fs.readFileSync(p("scripts/build.mjs")) + JSON.stringify(T))).slice(0, 12);
write("sw.js", fs.readFileSync(p("src/sw.js"), "utf8").replace("__BUILD__", stamp).replace("__SHELL__", JSON.stringify(["./", ...Object.keys(assets).map(f => A + f), ...LANGS.flatMap(l => [lp(l) + "index.json", lp(l) + "strings.json", lp(l)]).filter(Boolean)])));
write("build.json", JSON.stringify({ build: stamp, commit: process.env.GITHUB_SHA ?? null, titles: apps.length }));
let n = 0, bytes = 0; (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) e.isDirectory() ? walk(path.join(d, e.name)) : (n++, bytes += fs.statSync(path.join(d, e.name)).size) })(OUT);
console.log(`dist/: ${n} files, ${(bytes / 1e6).toFixed(1)} MB, build ${stamp}`);
