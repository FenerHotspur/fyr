// New version of a title:  npm run bump -- <id> <version> [--repo-ref main]
// Finds the file in the source repository, measures it and writes size, SHA-256 and commit into the catalogue.
import fs from "node:fs"; import { execFileSync as run } from "node:child_process"; import { loadCatalog, rawUrl, sha256, LANGS } from "./lib.mjs";
const [id, version] = process.argv.slice(2), a = loadCatalog().find(x => x.id === id);
if (!a || !/^[\w.-]+$/.test(version ?? "")) { console.error("Usage: npm run bump -- <id> <version>"); process.exit(1) }
const f = a._dir + "/app.json", o = JSON.parse(fs.readFileSync(f, "utf8")), old = o.version, today = new Date().toISOString().slice(0, 10);
const head = r => run("git", ["ls-remote", `https://github.com/${r}`, "HEAD"], { encoding: "utf8" }).slice(0, 40);
for (const d of [...o.downloads, ...(o.play ? [o.play] : [])]) {
  if (d.file) { d.file = d.file.replace(old, version); d.version = version }
  if (d.source.release) { d.source.release = d.source.release.replace(old, version); d.source.asset = d.source.asset.replace(old, version) }
  else { d.source.commit = head(d.source.repo); if (d.file) d.source.path = d.source.path.replace(old, version) }
  const r = await fetch(rawUrl(d.source)); if (!r.ok) { console.error(`${rawUrl(d.source)} answered ${r.status}. Nothing was changed.`); process.exit(1) }
  const b = Buffer.from(await r.arrayBuffer()); d.size = b.length; d.sha256 = sha256(b);
}
o.version = version; o.updated = today; o.changelog.unshift({ version, date: today, notes: Object.fromEntries(LANGS.map(l => [l, []])) });
fs.writeFileSync(f, JSON.stringify(o, null, 2) + "\n");
console.log(`${o.name} ${old} -> ${version}. Now write what changed under "changelog" in ${LANGS.join(", ")}, then run: npm run check`);
