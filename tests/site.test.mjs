// Reads every generated page and follows every internal link.
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import path from "node:path"; import { p, config, loadCatalog, sha256 } from "../scripts/lib.mjs";
const D = p("dist"), base = new URL(config.url).pathname, all = fs.readdirSync(D, { recursive: true }).map(String), pages = all.filter(f => f.endsWith(".html") && !f.startsWith("games/"));
const html = Object.fromEntries(pages.map(f => [f, fs.readFileSync(path.join(D, f), "utf8")]));
const un = s => s.replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"');

test("every internal link, image and script exists", () => {
  let n = 0; for (const [f, h] of Object.entries(html)) for (const [, , u0] of h.matchAll(/\s(href|src|action|data-full)="([^"]*)"/g)) {
    const u = un(u0); if (/^(https?:|data:|mailto:)/.test(u)) continue; n++;
    const [pth, hash] = u.split("#"); let t = pth.startsWith(base) ? path.join(D, pth.slice(base.length)) : path.join(D, path.dirname(f), pth.split("?")[0]); if (!pth) t = path.join(D, f);
    assert.ok(t.startsWith(D), `${f}: ${u} leaves the site`); if (fs.existsSync(t) && fs.statSync(t).isDirectory()) t = path.join(t, "index.html"); assert.ok(fs.existsSync(t), `${f}: ${u} does not exist`);
    if (hash) assert.ok(fs.readFileSync(t, "utf8").includes(`id="${hash}"`), `${f}: #${hash} does not exist`);
  } console.log(`  ${pages.length} pages, ${n} internal links`);
});

test("outside links are https and on the list", () => { for (const [f, h] of Object.entries(html)) for (const [, u] of h.matchAll(/<a [^>]*href="(https?:[^"]*)"/g)) { const x = new URL(un(u)); assert.ok(x.protocol === "https:" && config.allowedHosts.includes(x.host), `${f}: ${u}`) } });

test("pages are well formed for readers and search engines", () => {
  for (const [f, h] of Object.entries(html)) {
    assert.equal((h.match(/<h1[ >]/g) ?? []).length, 1, f + ": one h1"); assert.match(h, /<html lang="(en|tr|da)">/, f); assert.match(h, /<title>[^<]{3,}<\/title>/, f); assert.ok(!/undefined|\[object|NaN|>null</.test(h), f + ": stray value");
    for (const [i] of h.matchAll(/<img [^>]*>/g)) { assert.match(i, /\salt="/, f + i); assert.match(i, /width="\d+" height="\d+"/, f + i) }
    const ids = [...h.matchAll(/\sid="([^"]+)"/g)].map(x => x[1]); assert.equal(new Set(ids).size, ids.length, f + ": repeated id");
  }
});

test("the security policy covers every page, with no inline code", () => { for (const [f, h] of Object.entries(html)) { assert.match(h, /Content-Security-Policy" content="default-src 'none'/, f); assert.ok(!/<script(?![^>]*(src=|ld\+json))/.test(h) && !/\son\w+="/.test(h) && !/<style|\sstyle="/.test(h), f + ": inline code") } });

test("no invented numbers or ratings", () => { for (const [f, h] of Object.entries(html)) assert.ok(!/aggregateRating|ratingValue|★/.test(h), f) });

test("games are the exact published files and use no other site", () => { for (const a of loadCatalog().filter(a => a.play)) { const b = fs.readFileSync(path.join(D, "games", a.id, "index.html")); assert.equal(sha256(b), a.play.sha256); assert.ok(!/<(script|link|img)[^>]+(src|href)=["']https?:/i.test(b.toString()), a.id) } });

test("no programs in the site or the repository", () => { const bad = /\.(apk|exe|msi|zip|7z|aab|dmg|jks|keystore|pem)$/i; assert.deepEqual(all.filter(f => bad.test(f)), []); assert.deepEqual(fs.readdirSync(p(), { recursive: true }).map(String).filter(f => !/^(\.cache|node_modules|dist|\.git)\b/.test(f) && bad.test(f)), []) });

test("machine-readable files", () => {
  const c = JSON.parse(fs.readFileSync(D + "/api/v1/catalog.json")), u = JSON.parse(fs.readFileSync(D + "/api/v1/updates.json")); assert.equal(c.titles.length, loadCatalog().length); assert.ok(!JSON.stringify(c).includes("_dir"));
  for (const t of Object.values(u.titles)) for (const d of t.downloads) assert.match(d.url, /^https:\/\/(raw\.githubusercontent\.com|github\.com)\//); for (const f of ["feed.xml", "tr/feed.xml", "da/feed.xml", "sitemap.xml"]) { const x = fs.readFileSync(path.join(D, f), "utf8"); assert.equal((x.match(/<(entry|url)>/g) ?? []).length, (x.match(/<\/(entry|url)>/g) ?? []).length); assert.ok(!/&(?!amp;|lt;|gt;|quot;|#39;)/.test(x), f) }
});
