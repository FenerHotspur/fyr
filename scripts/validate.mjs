import { loadCatalog, validate } from "./lib.mjs";
const apps = loadCatalog(), out = validate(apps);
for (const m of out) console.error("✗ " + m);
console.log(out.length ? `${out.length} problem(s)` : `Catalogue is fine: ${apps.length} titles`);
process.exit(out.length ? 1 : 0);
