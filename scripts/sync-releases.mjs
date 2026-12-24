// Writes data/releases.json: addresses and real download counts from GitHub Releases, matched by SHA-256.
import fs from "node:fs"; import { execFileSync as run } from "node:child_process"; import { loadCatalog, config, p } from "./lib.mjs";
const known = new Set(loadCatalog().flatMap(a => a.downloads.map(d => d.sha256))), assets = {};
const list = JSON.parse(run("gh", ["api", "--paginate", "--slurp", `repos/${config.repo}/releases?per_page=100`], { encoding: "utf8", maxBuffer: 1 << 28 })).flat();
for (const r of list) if (!r.draft) for (const a of r.assets) { const h = a.digest?.replace("sha256:", ""); if (known.has(h) && a.state === "uploaded") assets[h] = { url: a.browser_download_url, downloads: a.download_count, tag: r.tag_name } }
fs.mkdirSync(p("data"), { recursive: true }); fs.writeFileSync(p("data/releases.json"), JSON.stringify({ assets }, null, 2) + "\n");
console.log(`${Object.keys(assets).length} of ${known.size} files are served from releases`);
