// Copies each download to this repository's GitHub Releases: fetch, compare with the catalogue, scan, publish.
// Runs in GitHub Actions with GITHUB_TOKEN. Existing releases are never changed or deleted.
import fs from "node:fs"; import { execFileSync as run } from "node:child_process";
import { loadCatalog, config, rawUrl, sha256, releaseTag, p } from "./lib.mjs";
const dry = process.argv.includes("--dry-run"), gh = (...a) => run("gh", a, { encoding: "utf8", maxBuffer: 1 << 28 });
const releases = dry ? [] : JSON.parse(gh("api", "--paginate", "--slurp", `repos/${config.repo}/releases?per_page=100`)).flat();
const have = new Set(releases.flatMap(r => r.assets.map(a => a.digest?.replace("sha256:", ""))));
const dir = p(".cache/mirror"); fs.rmSync(dir, { recursive: true, force: true });
const scan = f => { if (dry && !process.env.CLAMSCAN) return "not scanned (dry run)"; run(process.env.CLAMSCAN ?? "clamscan", ["--no-summary", f], { stdio: "inherit" }); return "ClamAV: clean" };
let made = 0;
for (const a of loadCatalog()) for (const d of a.downloads) {
  if (have.has(d.sha256)) { console.log(`= ${a.id} ${d.version}`); continue }
  const tag = releaseTag(a, d), old = releases.find(r => r.tag_name === tag);
  if (old?.assets.some(x => x.name === d.file)) throw Error(`${tag} already holds a different ${d.file}. Give the new file a new version number.`);
  const r = await fetch(rawUrl(d.source)); if (!r.ok) throw Error(`${a.id}: ${r.status} from ${rawUrl(d.source)}`);
  const b = Buffer.from(await r.arrayBuffer());
  if (b.length !== d.size || sha256(b) !== d.sha256) throw Error(`${a.id}: ${d.file} differs from the catalogue. Nothing was published.`);
  const at = `${dir}/${a.id}`; fs.mkdirSync(at, { recursive: true }); fs.writeFileSync(`${at}/${d.file}`, b); fs.writeFileSync(`${at}/${d.file}.sha256`, `${d.sha256}  ${d.file}\n`);
  const result = scan(`${at}/${d.file}`), signer = config.signers[d.signer];
  const notes = `${a.tagline.en}\n\n${(a.changelog.find(c => c.version === d.version)?.notes.en ?? []).map(n => "- " + n).join("\n")}\n\n| | |\n|---|---|\n| Page | ${config.url}app/${a.id}/ |\n| Source | https://github.com/${d.source.repo} ${d.source.commit ? "at " + d.source.commit.slice(0, 12) : "release " + d.source.release} |\n| SHA-256 | \`${d.sha256}\` |\n${signer ? `| Signing certificate | \`${signer.sha256}\` (${signer.subject}) |\n` : ""}| Scan | ${result} |\n`;
  if (dry) { console.log(`+ ${tag} ${d.file} (dry run)`); continue }
  fs.writeFileSync(`${at}/notes.md`, notes);
  const files = [`${at}/${d.file}`, `${at}/${d.file}.sha256`];
  if (old) gh("release", "upload", tag, ...files, "--repo", config.repo);
  else gh("release", "create", tag, ...files, "--repo", config.repo, "--title", `${a.name} ${d.version}`, "--notes-file", `${at}/notes.md`, "--latest=false", ...(["beta", "experimental"].includes(a.status) ? ["--prerelease"] : []));
  console.log(`+ ${tag}`); made++;
}
console.log(`${made} release(s) published`);
