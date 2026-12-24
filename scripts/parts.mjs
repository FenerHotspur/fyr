// Weekly look at everything the apps are built from. Reads upkeep/parts.json and reports, never changes anything:
// security holes (OSV), parts nobody maintains any more, changed licences, newer versions, and new projects worth a look.
// Usage: GITHUB_TOKEN=… node scripts/parts.mjs [--json]     A finding is a reason to look, not permission to upgrade.
import fs from "node:fs"; import { p } from "./lib.mjs";
const { parts, candidates, searches } = JSON.parse(fs.readFileSync(p("upkeep/parts.json"), "utf8"));
const urgent = [], newer = [], look = [], failed = [], day = 864e5, now = Date.now();
export const num = v => (String(v).match(/\d+/g) ?? []).map(Number);
export const isNewer = (a, b) => { const x = num(a), y = num(b); for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0); return false };
const get = async (u, o = {}) => { for (let i = 0; ; i++) { try { const r = await fetch(u, { ...o, signal: AbortSignal.timeout(20000), headers: { "User-Agent": "fyr-watch", ...(u.startsWith("https://api.github.com/") && process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}), ...o.headers } }); if (r.ok) return r.json(); if (r.status < 500 && r.status !== 429) throw Error(`${r.status} from ${new URL(u).host}`); throw Error("again") } catch (e) { if (i >= 2 || /^4\d\d/.test(e.message)) throw e; await new Promise(f => setTimeout(f, 2000 * (i + 1))) } } };
const step = async (name, f) => { try { await f() } catch (e) { failed.push(`${name}: ${e.message}`) } };
const osv = async (name, ecosystem, version) => (await get("https://api.osv.dev/v1/query", { method: "POST", body: JSON.stringify({ package: { name, ecosystem }, version }) })).vulns ?? [];
const report = (a, all) => { const v = open(a, all); if (v.length) urgent.push(`**${a.name} ${a.version}** has ${v.length} known security ${v.length > 1 ? "holes" : "hole"}: ${v.slice(0, 6).map(x => `[${x.aliases?.find(y => y.startsWith("CVE")) ?? x.id}](https://osv.dev/vulnerability/${x.id})`).join(", ")}${v.length > 6 ? " and more" : ""}. Used by ${a.apps.join(", ")}.`) };
/** Holes that are not on the list of accepted ones. Each accepted one carries its reason in parts.json. */
export const open = (a, v) => v.filter(x => !a.accepted?.[x.id] && !x.aliases?.some(y => a.accepted?.[y]));
export const licenceChanged = (known, seen) => !!seen && seen !== "NOASSERTION" && !known.toLowerCase().split(/[;, ]+/).some(k => k && (k === seen.toLowerCase() || seen.toLowerCase().startsWith(k) || k.startsWith(seen.toLowerCase())));

async function repo(a, candidate) {
  const r = await get(`https://api.github.com/repos/${a.github}`), out = candidate ? look : urgent;
  if (r.archived && a.archived) { /* known, the decision is in ROADMAP.md */ }
  else if (r.archived) out.push(`**${a.name}**: the project is archived. ${candidate ? "Drop it from the list." : `Fallback: ${a.fallback}.`}`);
  else if (now - Date.parse(r.pushed_at) > 730 * day && !a.finished) look.push(`**${a.name}**: no work on it since ${r.pushed_at.slice(0, 10)}. ${a.fallback ? `Fallback: ${a.fallback}.` : ""}`);
  if (licenceChanged(a.codeLicence ?? a.licence, r.license?.spdx_id)) out.push(`**${a.name}**: GitHub now says the licence is ${r.license.spdx_id}, the list says ${a.licence}. Read it before the next update.`);
  if (candidate && a.seen) { const t = (await get(`https://api.github.com/repos/${a.github}/releases?per_page=1`))[0]; if (t && Date.parse(t.published_at) > Date.parse(a.seen)) look.push(`**${a.name}**: new release [${t.tag_name}](${t.html_url}) since the last look. ${a.waiting}`) }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const a of parts) {
    if (a.kind === "pypi") await step(a.name, async () => { const j = await get(`https://pypi.org/pypi/${a.package ?? a.id}/json`), f = j.releases[a.version]; if (!f?.length) urgent.push(`**${a.name} ${a.version}** is gone from PyPI. Fallback: ${a.fallback}.`); else if (f.every(x => x.yanked)) urgent.push(`**${a.name} ${a.version}** was withdrawn by its makers: ${f[0].yanked_reason || "no reason given"}.`); if (isNewer(j.info.version, a.version)) newer.push(`${a.name}: ${a.version} → ${j.info.version}${a.note ? ` (${a.note})` : ""}`); report(a, await osv(a.package ?? a.id, "PyPI", a.version)) });
    if (a.kind === "npm") await step(a.name, async () => { const j = await get(`https://registry.npmjs.org/${a.id}/latest`); if (isNewer(j.version, a.version)) newer.push(`${a.name}: ${a.version} → ${j.version}`); report(a, await osv(a.id, "npm", a.version)) });
    if (a.kind === "go") await step(a.name, async () => { const l = (await get("https://go.dev/dl/?mode=json")).filter(x => x.stable).map(x => x.version.slice(2)), same = l.find(v => num(v)[1] === num(a.version)[1]); if (!same) urgent.push(`**Go ${a.version}** no longer gets security fixes. Supported: ${l.join(", ")}. Rebuild ${a.apps.join(", ")}.`); else if (isNewer(same, a.version)) newer.push(`Go: ${a.version} → ${same} (rebuild ${a.apps.join(", ")})`); report(a, await osv("stdlib", "Go", a.version)) });
    if (a.github) await step(a.name, () => repo(a, false));
  }
  for (const c of candidates) await step(c.name, () => repo(c, true));
  const known = new Set([...parts, ...candidates].map(x => x.github?.toLowerCase())), since = new Date(now - 120 * day).toISOString().slice(0, 10), found = [];
  for (const s of searches) await step(`search ${s.slot}`, async () => {
    const j = await get(`https://api.github.com/search/repositories?per_page=15&sort=stars&q=${encodeURIComponent(`${s.query} created:>${since} stars:>${s.stars} archived:false`)}`);
    for (const r of j.items.filter(r => !known.has(r.full_name.toLowerCase()) && s.licences.includes(r.license?.spdx_id)).slice(0, 2)) { known.add(r.full_name.toLowerCase()); found.push(`${s.slot}: [${r.full_name}](${r.html_url}), ${r.license.spdx_id}, ${r.stargazers_count} stars`) }
  });
  const part = (h, l) => l.length ? `## ${h}\n${l.map(x => `- ${x}`).join("\n")}\n\n` : "";
  if (process.argv.includes("--json")) console.log(JSON.stringify({ urgent, look, newer, found, failed }, null, 2));
  else process.stdout.write(part("Needs action", urgent) + part("Worth a look", look) + part("New projects (found by search, not checked)", found) + part("Newer versions of parts", newer) + part("Could not be checked", failed));
}
