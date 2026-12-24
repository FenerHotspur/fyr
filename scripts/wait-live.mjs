// GitHub Pages can take a moment. Waits until build.json on the live site names this commit.
import { config } from "./lib.mjs"; const want = process.env.GITHUB_SHA;
for (let i = 0; i < 40; i++) { try { const j = await (await fetch(config.url + "build.json?" + Date.now(), { cache: "no-store" })).json(); if (j.commit === want) { console.log("Online: " + want); process.exit(0) } } catch { } await new Promise(r => setTimeout(r, 10000)) }
console.error("The live site does not show this commit yet"); process.exit(1);
