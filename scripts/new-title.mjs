// Starts a new title:  npm run new -- <id> <app|game> "Name"
import fs from "node:fs"; import { p, LANGS } from "./lib.mjs";
const [id, type, name] = process.argv.slice(2);
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id ?? "") || !["app", "game"].includes(type) || !name) { console.error('Usage: npm run new -- my-title app "My Title"'); process.exit(1) }
const d = p("catalog", id); if (fs.existsSync(d)) { console.error(`${id} already exists`); process.exit(1) }
const t = v => Object.fromEntries(LANGS.map(l => [l, v])), day = new Date().toISOString().slice(0, 10); fs.mkdirSync(d + "/media", { recursive: true });
fs.writeFileSync(d + "/app.json", JSON.stringify({ schema: 1, id, name, type, developer: "sefblood", categories: [type === "app" ? "utilities" : "indie"], tags: [], status: "preparing", price: "free", version: "0.1", released: null, updated: day, added: day, platforms: [type === "app" ? "windows" : "browser"], languages: ["en"], accent: "#1b5fe0", media: { icon: "icon.svg", cover: null, screenshots: 0 }, tagline: t(""), description: t([]), features: t([]), web: null, play: null, downloads: [], requirements: null, controls: null, saveData: null, knownIssues: null, changelog: [], repo: null, license: "", credits: null, related: [] }, null, 2) + "\n");
console.log(`catalog/${id}/app.json is ready. Add media/icon.svg, media/art.svg and media/share.webp, fill in the texts and run: npm run check`);
