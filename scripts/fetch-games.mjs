// Fetches the browser games from their own repositories at a fixed commit and checks every byte.
import fs from "node:fs";
import { loadCatalog, p, rawUrl, sha256, download } from "./lib.mjs";
for (const a of loadCatalog().filter(a => a.play)) {
  const dir = p(".cache/play", a.id), f = dir + "/index.html";
  if (fs.existsSync(f) && sha256(fs.readFileSync(f)) === a.play.sha256) { console.log(`= ${a.id}`); continue }
  const b = await download(rawUrl(a.play.source));
  if (sha256(b) !== a.play.sha256 || b.length !== a.play.size) throw Error(`${a.id}: the file differs from the catalogue. Nothing was published.`);
  fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(f, b); console.log(`+ ${a.id} ${b.length}`);
}
