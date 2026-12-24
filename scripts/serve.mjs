// Local preview at the same path as the real site: http://127.0.0.1:4173/fyr/
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { p, config } from "./lib.mjs";
const base = new URL(config.url).pathname, M = { html: "text/html; charset=utf-8", js: "text/javascript", css: "text/css", json: "application/json", svg: "image/svg+xml", webp: "image/webp", png: "image/png", xml: "application/xml", woff2: "font/woff2", webmanifest: "application/manifest+json" };
export const start = (port = 4173, dir = p("dist")) => new Promise(ok => { const s = http.createServer((q, r) => {
  let u = decodeURIComponent(new URL(q.url, "http://x").pathname), f = u.startsWith(base) ? path.join(dir, u.slice(base.length)) : null;
  if (f?.startsWith(dir) && fs.existsSync(f) && fs.statSync(f).isDirectory()) { if (!u.endsWith("/")) { r.writeHead(301, { Location: u + "/" }); return r.end() } f = path.join(f, "index.html") }
  const ok = f?.startsWith(dir) && fs.existsSync(f); r.writeHead(ok ? 200 : 404, { "Content-Type": ok ? M[f.split(".").pop()] ?? "application/octet-stream" : M.html }); r.end(fs.readFileSync(ok ? f : path.join(dir, "404.html")));
}).listen(port, "127.0.0.1", () => ok({ url: `http://127.0.0.1:${s.address().port}${base}`, close: () => s.close() })) });
if (process.argv[1]?.endsWith("serve.mjs")) console.log((await start()).url);
