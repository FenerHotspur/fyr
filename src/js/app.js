import { prepare, search, filter, SORT } from "./search.js";
import { row, esc } from "./row.js";

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.body.dataset.root, lang = document.body.dataset.lang, home = root + lang;
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem("fyr." + k)) ?? d } catch { return d } },
  set(k, v) { try { localStorage.setItem("fyr." + k, typeof v === "string" ? v : JSON.stringify(v)); return true } catch { return false } }
};
const get = f => fetch(home + f).then(r => { if (!r.ok) throw Error(r.status); return r.json() });
let loading; const load = () => loading ??= Promise.all([get("index.json"), get("strings.json")]).then(([index, t]) => ({ index, docs: prepare(index), t })).catch(e => { loading = null; throw e });
const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]);
const toast = m => { $(".toast")?.remove(); const d = document.createElement("div"); d.className = "toast"; d.setAttribute("role", "status"); d.textContent = m; document.body.append(d); setTimeout(() => d.remove(), 3200) };
const calm = matchMedia("(prefers-reduced-motion:reduce)");

// ---- theme and menu
$("[data-theme-btn]").onclick = () => {
  const el = document.documentElement, dark = el.dataset.theme ? el.dataset.theme === "dark" : matchMedia("(prefers-color-scheme:dark)").matches;
  el.dataset.theme = dark ? "light" : "dark"; store.set("theme", el.dataset.theme);
};
const menu = $("[data-menu]");
menu.onclick = () => menu.setAttribute("aria-expanded", $("#nav").classList.toggle("open"));
$("#nav").addEventListener("keydown", e => { if (e.key === "Escape") { $("#nav").classList.remove("open"); menu.setAttribute("aria-expanded", "false"); menu.focus() } });

// ---- the lighthouse: pick a title and the beam swings over to it
const buoys = $("[data-buoys]");
if (buoys) buoys.addEventListener("click", e => {
  const a = e.target.closest("a"); if (!a || e.ctrlKey || e.metaKey || e.shiftKey || a.getAttribute("aria-current")) return;
  e.preventDefault();
  $$("a", buoys).forEach(x => x === a ? x.setAttribute("aria-current", "true") : x.removeAttribute("aria-current"));
  const lit = $("[data-lit]"), show = () => $$("article", lit).forEach(x => x.hidden = x.id !== a.dataset.for);
  if (calm.matches) return show();
  for (const x of [$("[data-beam]"), lit]) { x.classList.remove("turn"); void x.offsetWidth; x.classList.add("turn") }
  setTimeout(show, 400);
});

// ---- search window: click, "/" or Ctrl+K
let finder;
async function openFinder() {
  if (!finder) {
    finder = document.createElement("dialog"); finder.className = "finder";
    const label = $("[data-find]").getAttribute("aria-label");
    finder.innerHTML = `<form action="${home}search/" role="search"><input name="q" type="search" autocomplete="off" role="combobox" aria-expanded="true" aria-controls="hits" aria-label="${esc(label)}"><button class="tool" type="button" data-x>✕</button></form><ul id="hits" role="listbox" aria-label="${esc(label)}"></ul><p class="msg" role="status" hidden></p>`;
    document.body.append(finder);
    const input = $("input", finder), ul = $("ul", finder), msg = $(".msg", finder); let at = -1;
    $("[data-x]", finder).onclick = () => finder.close();
    finder.onclick = e => { if (e.target === finder) finder.close() };
    const mark = n => { const li = $$("li", ul); if (!li.length) return; at = (n + li.length) % li.length; li.forEach((x, i) => x.setAttribute("aria-selected", i === at)); input.setAttribute("aria-activedescendant", li[at].id); li[at].scrollIntoView({ block: "nearest" }) };
    const draw = async () => {
      try {
        const { index, docs, t } = await load(); $("[data-x]", finder).setAttribute("aria-label", t.close); input.placeholder = t["search.hint"];
        const q = input.value.trim(), hits = (q ? search(docs, q) : index).slice(0, 8); at = -1; input.removeAttribute("aria-activedescendant");
        ul.innerHTML = hits.map((e, i) => `<li role="option" id="hit-${i}" aria-selected="false"><a href="${home}app/${e.i}/" tabindex="-1"><img class="icon" src="${root}${e.ic}" alt="" width="46" height="46"><span><strong>${esc(e.n)}</strong><small>${esc(e.g)}</small></span></a></li>`).join("");
        msg.hidden = hits.length > 0; msg.textContent = hits.length ? "" : fill(t["search.none"], { q });
      } catch { msg.hidden = false; msg.textContent = document.documentElement.lang === "tr" ? "Katalog yüklenemedi. Bağlantını kontrol et." : document.documentElement.lang === "da" ? "Kataloget kunne ikke hentes. Tjek forbindelsen." : "The catalogue could not be loaded. Check your connection." }
    };
    input.oninput = draw;
    input.onkeydown = e => { if (e.key === "Escape") { e.preventDefault(); finder.close() } else if (e.key === "ArrowDown") { e.preventDefault(); mark(at + 1) } else if (e.key === "ArrowUp") { e.preventDefault(); mark(at - 1) } else if (e.key === "Enter" && at >= 0) { e.preventDefault(); $$("li a", ul)[at].click() } };
    finder.draw = draw;
  }
  finder.showModal(); const i = $("input", finder); i.select(); i.focus(); finder.draw();
}
$("[data-find]").addEventListener("click", e => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); openFinder() });
addEventListener("keydown", e => { if ((e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) || (e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey))) { e.preventDefault(); openFinder() } });

// ---- lists: filters live in the address, so a filtered list can be shared
const box = $("[data-browse]");
if (box) {
  const form = $("form", box), sort = $("[data-sort]", box), ul = $("[data-rows]", box), more = $("[data-more]", box), type = box.dataset.type, STEP = 60; let limit = STEP;
  const fields = ["q", "category", "platform", "status", "price"], url = new URLSearchParams(location.search);
  for (const k of fields) if (url.has(k) && form.elements[k]) form.elements[k].value = url.get(k);
  if (SORT[url.get("sort")]) sort.value = url.get("sort");
  const draw = async () => {
    const { index, docs, t } = await load(), f = Object.fromEntries(fields.map(k => [k, form.elements[k]?.value.trim() ?? ""]));
    let list = filter(f.q ? search(docs, f.q) : index, { ...f, type });
    if (!f.q || sort.dataset.touched) list = [...list].sort(SORT[sort.value]);
    ul.innerHTML = list.slice(0, limit).map(e => row(e, t, root, lang)).join("");
    more.hidden = list.length <= limit; $("[data-empty]", box).hidden = list.length > 0;
    $("[data-count]", box).textContent = list.length === 1 ? t["b.count1"] : fill(t["b.count"], { n: list.length });
    const u = new URLSearchParams(Object.entries(f).filter(([, v]) => v)); if (sort.value !== "updated") u.set("sort", sort.value);
    history.replaceState(null, "", location.pathname + (u.size ? "?" + u : ""));
  };
  const change = () => { limit = STEP; draw().catch(() => { }) };
  form.addEventListener("input", change); form.addEventListener("submit", e => { e.preventDefault(); change() });
  sort.onchange = () => { sort.dataset.touched = 1; change() }; more.onclick = () => { limit += STEP; draw() };
  $("[data-reset]", box).onclick = () => { for (const k of fields) if (form.elements[k]) form.elements[k].value = ""; change(); form.elements.q.focus() };
  if (url.size) change();
}

// ---- screenshots
const shots = $("[data-shots]");
if (shots) {
  const all = $$("button", shots); let d, at = 0;
  const show = n => { at = (n + all.length) % all.length; const i = $("img", d); i.src = all[at].dataset.full; i.alt = $("img", all[at]).alt };
  all.forEach((b, n) => b.onclick = () => {
    if (!d) {
      d = document.createElement("dialog"); d.className = "light"; d.setAttribute("aria-label", shots.getAttribute("aria-label"));
      d.innerHTML = `<img alt=""><div class="btns"><button class="tool" data-p aria-label="←">←</button><button class="tool" data-x aria-label="✕">✕</button><button class="tool" data-n aria-label="→">→</button></div>`; document.body.append(d);
      $("[data-p]", d).onclick = () => show(at - 1); $("[data-n]", d).onclick = () => show(at + 1); $("[data-x]", d).onclick = () => d.close();
      d.onclick = e => { if (e.target === d) d.close() }; d.onkeydown = e => { if (e.key === "ArrowLeft") show(at - 1); if (e.key === "ArrowRight") show(at + 1) };
      if (all.length < 2) $("[data-p]", d).hidden = $("[data-n]", d).hidden = true;
      load().then(({ t }) => $("[data-x]", d).setAttribute("aria-label", t.close)).catch(() => { });
    }
    show(n); d.showModal();
  });
}

// ---- file check: the file is read here and never sent anywhere
for (const v of $$("[data-verify]")) {
  const out = $("output", v), check = async file => {
    if (!file) return; const { t } = await load(); out.className = ""; out.textContent = t["v.busy"];
    const h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()))].map(b => b.toString(16).padStart(2, "0")).join("");
    const ok = h === v.dataset.verify; out.className = ok ? "ok" : "bad"; out.textContent = t[ok ? "v.ok" : "v.bad"];
  };
  $("input", v).onchange = e => check(e.target.files[0]);
  v.ondragover = e => { e.preventDefault(); v.classList.add("over") }; v.ondragleave = () => v.classList.remove("over");
  v.ondrop = e => { e.preventDefault(); v.classList.remove("over"); check(e.dataTransfer.files[0]) };
}
for (const b of $$("[data-copy]")) b.onclick = async () => { const { t } = await load(); await navigator.clipboard.writeText(b.dataset.copy); toast(t["v.copied"]) };

// ---- library: kept in this browser, compared with the catalogue to tell about new versions
const lib = () => store.get("library", {});
const save = $("[data-save]");
if (save) {
  const id = save.dataset.save, draw = () => load().then(({ t }) => { const on = id in lib(); save.hidden = false; save.setAttribute("aria-pressed", on); save.textContent = t[on ? "f.saved" : "f.save"] }).catch(() => { });
  save.onclick = () => { const l = lib(); if (id in l) delete l[id]; else l[id] = save.dataset.version; store.set("library", l); draw() }; draw();
}
const shelf = $("[data-library]");
if (shelf) {
  const draw = async () => {
    const { index, t } = await load(), l = lib(), list = index.filter(e => e.i in l).sort(SORT.name);
    $("[data-lib-empty]").hidden = list.length > 0;
    shelf.innerHTML = list.map(e => { const fresh = l[e.i] !== e.v; return `<div class="lib-item"><a class="row-main" href="${home}app/${e.i}/"><img class="icon" src="${root}${e.ic}" alt="" width="64" height="64"><span class="row-text"><strong>${esc(e.n)}</strong><span>${esc(fill(t["l.have"], { v: l[e.i] }))}</span><small>${fresh ? `<em class="stage">${esc(fill(t["l.new"], { v: e.v }))}</em>` : esc(t["l.same"])}</small></span></a>${fresh ? `<button class="btn btn-small" data-got="${e.i}" data-v="${esc(e.v)}">${esc(t["l.got"])}</button>` : ""}<button class="btn btn-quiet btn-small" data-drop="${e.i}" aria-label="${esc(t["l.remove"])}: ${esc(e.n)}">${esc(t["l.remove"])}</button></div>` }).join("");
  };
  shelf.onclick = e => { const b = e.target.closest("button"); if (!b) return; const l = lib(); if (b.dataset.got) l[b.dataset.got] = b.dataset.v; else delete l[b.dataset.drop]; store.set("library", l); draw() };
  draw().catch(() => { });
}

// ---- playing
const cab = $("[data-cabinet]");
if (cab) {
  const f = $("iframe", cab), b = $("[data-fullscreen]"), focus = () => f.contentWindow?.focus();
  f.addEventListener("load", focus); if (f.contentDocument?.readyState === "complete") focus();
  if (cab.requestFullscreen) { b.hidden = false; b.onclick = () => cab.requestFullscreen().then(focus).catch(() => { }) }
}

if ("serviceWorker" in navigator && isSecureContext) navigator.serviceWorker.register(root + "sw.js").catch(() => { });
addEventListener("offline", () => load().then(({ t }) => toast(t.offline)).catch(() => { }));
