import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

export const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const p = (...x) => path.join(ROOT, ...x);
export const json = f => JSON.parse(fs.readFileSync(p(f), "utf8"));
export const config = json("store.config.json");
export const categories = json("catalog/categories.json");
export const collections = json("catalog/collections.json");
export const LANGS = config.languages;
export const sha256 = b => crypto.createHash("sha256").update(b).digest("hex");
// A file is either in a repository at a fixed commit, or an asset of a GitHub release.
export const rawUrl = s => s.release ? `https://github.com/${s.repo}/releases/download/${encodeURIComponent(s.release)}/${encodeURIComponent(s.asset)}` : `https://raw.githubusercontent.com/${s.repo}/${s.commit}/${s.path.split("/").map(encodeURIComponent).join("/")}`;
export const releaseTag = (a, d) => `${a.id}-${d.version}`;

export function loadCatalog(dir = p("catalog")) {
  return fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => {
    const f = path.join(dir, d.name, "app.json");
    return { ...JSON.parse(fs.readFileSync(f, "utf8")), _dir: path.join(dir, d.name), _folder: d.name };
  }).sort((a, b) => a.id.localeCompare(b.id));
}

export const STATUS = ["stable", "beta", "experimental", "preparing"];
export const PLATFORMS = ["android", "android-tv", "web", "browser", "windows"];
const KEYS = ["schema", "id", "name", "type", "developer", "categories", "tags", "status", "price", "version", "released", "updated", "added", "platforms", "languages", "accent", "media", "tagline", "description", "features", "web", "play", "downloads", "requirements", "controls", "saveData", "knownIssues", "changelog", "repo", "license", "credits", "related"];
const day = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const HEX = /^[0-9a-f]{64}$/;

// Returns a list of problems. An empty list means the catalogue may be published.
export function validate(apps, cfg = config) {
  const out = [], ids = new Set(apps.map(a => a.id));
  for (const a of apps) {
    const bad = m => out.push(`${a._folder ?? a.id}: ${m}`), need = (c, m) => c || bad(m);
    for (const k of KEYS) need(k in a, `field "${k}" is missing`);
    for (const k of Object.keys(a)) need(k.startsWith("_") || KEYS.includes(k), `unknown field "${k}"`);
    if (out.some(m => m.startsWith(`${a._folder ?? a.id}: field`))) continue;
    need(a.schema === 1, "schema must be 1");
    need(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(a.id) && a.id.length <= 60, "id may only use a-z, 0-9 and single hyphens");
    need(!a._folder || a._folder === a.id, "folder name and id differ");
    need(typeof a.name === "string" && a.name.trim() && a.name.length <= 60, "name is empty or longer than 60 characters");
    need(["app", "game"].includes(a.type), "type must be app or game");
    need(cfg.developers[a.developer], `developer "${a.developer}" is not in store.config.json`);
    need(a.categories.length, "needs at least one category");
    for (const c of a.categories) need(categories[a.type]?.[c], `category "${c}" does not exist for type ${a.type}`);
    need(STATUS.includes(a.status), `status "${a.status}" is unknown`);
    need(["free", "paid"].includes(a.price), "price must be free or paid");
    need(a.platforms.length, "needs at least one platform");
    for (const x of a.platforms) need(PLATFORMS.includes(x), `platform "${x}" is unknown`);
    for (const k of ["updated", "added"]) need(day(a[k]), `${k} is not a date (YYYY-MM-DD)`);
    need(a.released === null ? a.status === "preparing" : day(a.released), "released is not a date");
    need(/^#[0-9a-f]{6}$/i.test(a.accent), "accent must be a #rrggbb colour");
    for (const k of ["tagline", "description", "features", "requirements", "controls", "saveData", "knownIssues", "credits"]) {
      if (a[k] === null) { need(!["tagline", "description", "features"].includes(k), `${k} is empty`); continue }
      for (const l of cfg.languages) {
        need(a[k][l]?.length, `${k} has no text in "${l}"`);
        if (Array.isArray(a[k].en)) need(a[k][l]?.length === a[k].en.length, `${k} has a different number of items in "${l}"`);
      }
    }
    if (a._dir) {
      need(fs.existsSync(path.join(a._dir, "media", a.media.icon)), "icon file is missing");
      if (a.media.cover) for (const f of ["cover.webp", "cover-s.webp"]) need(fs.existsSync(path.join(a._dir, "media", f)), `${f} is missing`);
      for (let i = 1; i <= a.media.screenshots; i++) for (const f of [`s${i}.webp`, `s${i}-s.webp`]) need(fs.existsSync(path.join(a._dir, "media", f)), `${f} is missing`);
      for (const f of fs.readdirSync(path.join(a._dir, "media"))) {
        need(/\.(webp|svg)$/.test(f), `media/${f}: only .webp and .svg are allowed`);
        need(fs.statSync(path.join(a._dir, "media", f)).size < 600e3, `media/${f} is larger than 600 KB`);
        if (f.endsWith(".svg")) need(!/<script|\son\w+=|javascript:|<foreignObject|href=["']?(?!#)/i.test(fs.readFileSync(path.join(a._dir, "media", f), "utf8")), `media/${f} contains active content`);
      }
      for (const f of fs.readdirSync(a._dir)) need(["app.json", "media"].includes(f), `unexpected file "${f}"; binaries belong in GitHub Releases`);
    }
    const url = (u, what) => { try { const x = new URL(u); need(x.protocol === "https:", `${what} is not https`); need(cfg.allowedHosts.includes(x.host), `${what}: host ${x.host} is not in allowedHosts`) } catch { bad(`${what} is not a valid address`) } };
    if (a.web) url(a.web, "web");
    if (a.repo) url(a.repo, "repo");
    const source = (s, what) => {
      need(/^[\w.-]+\/[\w.-]+$/.test(s?.repo ?? ""), `${what}: repo must be owner/name`);
      need(cfg.allowedSourceOwners.includes(s?.repo?.split("/")[0]), `${what}: owner of ${s?.repo} is not trusted`);
      if (s?.release) return need(/^[\w.+-]+$/.test(s.release) && /^[\w.() -]+$/.test(s.asset ?? ""), `${what}: release or asset name is not allowed`);
      need(/^[0-9a-f]{40}$/.test(s?.commit ?? ""), `${what}: commit must be a full 40-character hash`);
      need(s?.path && !s.path.startsWith("/") && !s.path.split("/").includes(".."), `${what}: path is not allowed`);
    };
    if (a.play) { source(a.play.source, "play"); need(HEX.test(a.play.sha256), "play: sha256 is wrong"); need(a.play.size > 0, "play: size is missing"); need(/^\d+\/\d+$/.test(a.play.ratio), "play: ratio must look like 16/9") }
    for (const d of a.downloads) {
      const w = `download ${d.file}`;
      source(d.source, w); need(HEX.test(d.sha256), `${w}: sha256 is wrong`); need(Number.isInteger(d.size) && d.size > 0, `${w}: size is wrong`);
      need(/^[\w.() -]+$/.test(d.file), `${w}: file name has unusual characters`);
      need(d.version === a.version, `${w}: version ${d.version} differs from ${a.version}`);
      need(a.platforms.includes(d.platform), `${w}: platform is not listed`);
      if (d.kind === "apk") { need(cfg.signers[d.signer], `${w}: signer is unknown`); need(Array.isArray(d.permissions), `${w}: permissions are missing`); need(d.package, `${w}: package name is missing`) }
    }
    if (a.status === "preparing") need(!a.downloads.length && !a.play && !a.web, "a title in preparation may not offer downloads or a web version");
    else { need(a.downloads.length || a.play || a.web, "a released title needs a download, a web version or a playable build"); need(a.changelog[0]?.version === a.version, "the first changelog entry must be the current version") }
    for (const c of a.changelog) { need(day(c.date), `changelog ${c.version}: date is wrong`); for (const l of cfg.languages) need(c.notes[l]?.length, `changelog ${c.version} has no text in "${l}"`) }
    for (const r of a.related) need(ids.has(r) && r !== a.id, `related title "${r}" does not exist`);
    need(!/\b(rating|stars|reviews?)\b/i.test(Object.keys(a).join(" ")), "ratings and reviews are not part of the catalogue");
  }
  if (ids.size !== apps.length) out.push("two titles share the same id");
  for (const c of collections) for (const i of c.ids ?? []) if (!ids.has(i)) out.push(`collection ${c.id}: "${i}" does not exist`);
  for (const i of cfg.featured) if (!ids.has(i)) out.push(`featured title "${i}" does not exist`);
  return out;
}

export function webpSize(file) {
  const b = fs.readFileSync(file), k = b.toString("latin1", 12, 16);
  if (k === "VP8 ") return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (k === "VP8L") { const n = b.readUInt32LE(21); return [(n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1] }
  return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
}

// GitHub sometimes answers 429 or 5xx for a moment. Tries five times, waiting longer each time.
export async function download(url) {
  for (let i = 1; ; i++) {
    let why; try { const r = await fetch(url, { signal: AbortSignal.timeout(120000) }); if (r.ok) return Buffer.from(await r.arrayBuffer()); why = r.status; if (r.status !== 429 && r.status < 500) i = 5 } catch (e) { why = e.message }
    if (i >= 5) throw Error(`${why} from ${url}`); await new Promise(r => setTimeout(r, 4000 * i));
  }
}
