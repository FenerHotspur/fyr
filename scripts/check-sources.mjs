// Looks in the source repositories for files newer than the catalogue. Reports only; a person decides.
import { loadCatalog } from "./lib.mjs";
const H = { "user-agent": "fyr", ...(process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) }, out = [];
const cmp = (a, b) => a.localeCompare(b, "en", { numeric: true });
for (const a of loadCatalog()) for (const d of a.downloads.filter(d => d.source.path)) {
  const dir = d.source.path.split("/").slice(0, -1).join("/"), at = d.file.indexOf(d.version), r = await fetch(`https://api.github.com/repos/${d.source.repo}/contents/${dir}`, { headers: H });
  if (!r.ok) { console.error(`? ${a.id}: ${r.status}`); continue }
  const pre = d.file.slice(0, at), post = d.file.slice(at + d.version.length);
  const v = (await r.json()).map(f => f.name).filter(n => n.startsWith(pre) && n.endsWith(post)).map(n => n.slice(pre.length, n.length - post.length)).filter(x => /^\d+(\.\d+)*$/.test(x)).sort(cmp).pop();
  if (v && cmp(v, d.version) > 0) out.push(`- **${a.name}**: ${v} is in the source repository, the shop has ${d.version}. \`npm run bump -- ${a.id} ${v}\``);
}
console.log(out.length ? out.join("\n") : "");
