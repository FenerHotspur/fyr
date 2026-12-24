import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import { loadCatalog, validate, config, rawUrl, LANGS, p } from "../scripts/lib.mjs";
import { fold, prepare, search, filter, SORT } from "../src/js/search.js"; import { card } from "../src/js/row.js";
const E = (i, n, k = "", g = "", o = {}) => ({ i, n, k, g, c: [], p: ["web"], s: "stable", f: "free", u: "2026-01-01", r: "2026-01-01", v: "1", ic: "x", ...o });

test("the catalogue is valid", () => assert.deepEqual(validate(loadCatalog()), []));

test("the check finds bad entries", () => {
  const apps = loadCatalog(), bad = (id, f, re) => { const c = structuredClone(apps), a = c.find(x => x.id === id); f(a); assert.match(validate(c).join("\n"), re) };
  bad("ghosting", a => a.play.sha256 = "0", /sha256/); bad("holte-station", a => a.downloads[0].source.repo = "someone/else", /not trusted/);
  bad("holte-station", a => a.downloads[0].source.commit = "main", /full 40/); bad("holte-station", a => a.downloads[0].source.path = "../x", /path is not allowed/);
  bad("holte-station", a => a.web = "http://fenerhotspur.github.io/", /https/); bad("holte-station", a => a.web = "https://evil.example/", /allowedHosts/);
  bad("holte-station", a => delete a.tagline.tr, /no text in "tr"/); bad("holte-station", a => a.version = "10", /differs|current version/);
  bad("voice-studio", a => a.web = "https://github.com/x", /may not offer/); bad("ghosting", a => a.rating = 5, /unknown field/); bad("ghosting", a => a.related = ["nope"], /does not exist/);
  bad("ghosting", a => a.categories = ["media"], /category/); bad("ghosting", a => a.updated = "yesterday", /date/);
});

test("release assets get a release address", () => assert.equal(rawUrl({ repo: "a/b", release: "v1", asset: "x.zip" }), "https://github.com/a/b/releases/download/v1/x.zip"));

test("search understands Turkish and Danish letters", () => {
  assert.equal(fold("KARINCA İĞÜŞÖÇ ı"), "karinca iguşoc ı".replace("ş", "s").replace("ı", "i")); assert.equal(fold("Sjælland Dør Ågade"), "sjaelland dor agade");
  const d = prepare([E("k", "KarıncaTube"), E("e", "Echoes of Sjælland"), E("h", "Holte Dør")]);
  for (const [q, i] of [["karinca", "k"], ["KARINCA", "k"], ["sjaelland", "e"], ["sjælland", "e"], ["dor", "h"], ["dør", "h"]]) assert.equal(search(d, q)[0]?.i, i, q);
});

test("search ranks names first and forgives a typo", () => {
  const d = prepare([E("a", "Radio", "ghost"), E("b", "GHOSTING"), E("c", "Other", "", "a ghost story")]);
  assert.deepEqual(search(d, "ghost").map(e => e.i), ["b", "a", "c"]); assert.equal(search(d, "gohsting")[0].i, "b"); assert.equal(search(d, "ghostng")[0].i, "b"); assert.equal(search(d, "zzz").length, 0);
});

test("every title is found by its own name, in every language", () => {
  for (const l of LANGS) { const idx = JSON.parse(fs.readFileSync(p("dist", l === LANGS[0] ? "" : l, "index.json"))), d = prepare(idx); for (const e of idx) assert.equal(search(d, e.n)[0].i, e.i, `${l} ${e.n}`) }
});

test("filters and sorting", () => {
  const l = [E("a", "B", "", "", { p: ["android"], u: "2026-02-01" }), E("b", "A", "", "", { s: "preparing", u: "2026-03-01" }), E("c", "C", "", "", { f: "paid" })];
  assert.deepEqual(filter(l, { platform: "android" }).map(e => e.i), ["a"]); assert.deepEqual(filter(l, { price: "paid" }).map(e => e.i), ["c"]);
  assert.deepEqual([...l].sort(SORT.name).map(e => e.i), ["b", "a", "c"]); assert.deepEqual([...l].sort(SORT.updated).map(e => e.i), ["a", "c", "b"]);
});

test("5000 titles are searched in well under a frame or two", () => {
  const w = "ember harbour signal tower fjord ghost radio studio pixel storm quiet lantern copper maple".split(" "), big = Array.from({ length: 5000 }, (_, i) => E("t" + i, `${w[i % 14]} ${w[(i * 7) % 14]} ${i}`, w.slice(i % 9, i % 9 + 5).join(" "), "a line of text about " + w[(i * 3) % 14])), d = prepare(big);
  search(d, "warm up"); const t = performance.now(); for (const q of ["g", "gho", "ghost", "lantern storm", "strom", "studio 49"]) search(d, q); const ms = (performance.now() - t) / 6; console.log(`  ${ms.toFixed(1)} ms per search`); assert.ok(ms < 60, ms + " ms");
});

test("text from the catalogue cannot become HTML", () => {
  const h = card(E("a", '<img src=x onerror="alert(1)">', "", "</a><script>"), { "p.web": "Web" }, "./", ""); assert.ok(!h.includes("<img src=x") && !h.includes("<script>"));
});

test("all languages have the same strings", () => {
  const k = LANGS.map(l => JSON.parse(fs.readFileSync(p("src/i18n", l + ".json")))); for (const o of k) { assert.deepEqual(Object.keys(o), Object.keys(k[0])); for (const [n, v] of Object.entries(o)) { assert.ok(v, n); assert.deepEqual((v.match(/\{\w+\}/g) ?? []).sort(), (k[0][n].match(/\{\w+\}/g) ?? []).sort(), n) } }
});

test("the weekly look at parts", async () => {
  const { isNewer, licenceChanged, open } = await import("../scripts/parts.mjs"), { parts, candidates, searches } = JSON.parse(fs.readFileSync(p("upkeep/parts.json"), "utf8"));
  assert.ok(isNewer("1.27.5", "1.26.12") && isNewer("0.3.6.post2", "0.3.6.post1") && isNewer("2.0", "1.9.9") && !isNewer("2.2.6", "2.2.6") && !isNewer("1.9", "1.10"));
  assert.deepEqual(open({ accepted: { A: "why" } }, [{ id: "A" }, { id: "B", aliases: ["A"] }, { id: "C" }]).map(x => x.id), ["C"]);
  for (const a of parts) for (const [k, why] of Object.entries(a.accepted ?? {})) assert.ok(why.length > 20, `${a.id}: ${k} needs a reason`);
  assert.ok(!licenceChanged("MIT", "MIT") && !licenceChanged("BSD-3-Clause", "NOASSERTION") && !licenceChanged("Apache-2.0", null) && !licenceChanged("BSD-2-Clause; ffmpeg itself GPL", "BSD-2-Clause") && licenceChanged("MIT", "BUSL-1.1") && licenceChanged("Apache-2.0", "AGPL-3.0"));
  for (const a of parts) for (const k of ["id", "name", "version", "licence", "kind", "job", "fallback"]) assert.ok(a[k], `${a.id}: ${k}`);
  assert.equal(new Set(parts.map(a => a.id)).size, parts.length); for (const c of candidates) assert.ok(c.github && c.waiting && Date.parse(c.seen)); for (const s of searches) assert.ok(s.licences.length && s.stars >= 100);
});
