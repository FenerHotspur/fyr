// Opens every outside address. With --files, downloads every file and compares size and SHA-256.
import { loadCatalog, config, rawUrl, sha256 } from "./lib.mjs";
const files = process.argv.includes("--files"), seen = new Map(), out = []; const add = (u, who) => u && seen.set(u, [...(seen.get(u) ?? []), who]);
const apps = loadCatalog(); for (const d of Object.values(config.developers)) { add(d.url, "developer"); add(d.github, "developer") }
for (const a of apps) { add(a.web, a.id); add(a.repo, a.id) }
const get = async u => { for (let i = 0; ; i++) try { const r = await fetch(u, { redirect: "follow", signal: AbortSignal.timeout(60000), headers: { "user-agent": "fyr-link-check" } }); if (r.status < 500 && r.status !== 429 || i > 2) return r; throw 0 } catch (e) { if (i > 2) throw e; await new Promise(r => setTimeout(r, 3000 * (i + 1))) } };
for (const [u, who] of seen) { try { const r = await get(u); await r.body?.cancel(); console.log(r.status, u); if (!r.ok) out.push(`${u} answered ${r.status} (${who.join(", ")})`) } catch (e) { out.push(`${u} cannot be reached (${who.join(", ")})`) } }
for (const a of apps) for (const d of [...a.downloads, ...(a.play ? [{ ...a.play, file: "browser game" }] : [])]) {
  try { const r = await get(rawUrl(d.source)); if (!r.ok) { out.push(`${a.id}: ${d.file} answered ${r.status}`); continue } if (!files) { await r.body?.cancel(); continue } const b = Buffer.from(await r.arrayBuffer()), ok = b.length === d.size && sha256(b) === d.sha256; console.log(ok ? "same" : "DIFFERENT", a.id, d.file); if (!ok) out.push(`${a.id}: ${d.file} has changed`) } catch { out.push(`${a.id}: ${d.file} cannot be reached`) }
}
for (const m of out) console.error("✗ " + m); console.log(out.length ? `${out.length} broken` : "All links work"); process.exit(out.length ? 1 : 0);
