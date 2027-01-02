import { PALS, STYLES, paint, load, count, lettering, collage, suit } from './cover.js'
import { stage, bake, ready, LABEL } from './stage.js'
import boxy from './photos/boxy.webp'
import rounded from './photos/rounded.webp'
import disc from './photos/disc.webp'
import pocket from './photos/pocket.webp'
import wide from './photos/wide.webp'
import cartridge from './photos/cartridge.webp'
import sleeveSrc from './photos/sleeve.webp'
import microSrc from './photos/micro.webp'
import handSrc from './photos/hand.webp'
import plankSrc from './photos/plank.webp'
import { place, sheet, pdf, PAPER } from './print.js'
import { WORDS } from './words.js'
import { jingle, boot, shelfLink, shelfFrom, code as qr } from './extras.js'
import rearSrc from './photos/rear2.webp'
import driveSrc from './photos/drive.webp'
import dieSrc from './photos/die.webp'
import goodSrc from './photos/good.webp'
import badSrc from './photos/bad.webp'
import bookSrc from './photos/book.webp'
import giftSrc from './photos/gift.webp'
import phoneSrc from './photos/phone.webp'
import medalSrc from './photos/medal.webp'
import couchSrc from './photos/couch.webp'
import controllerSrc from './photos/controller.webp'
const SITE = 'https://fenerhotspur.github.io/fyr/games/kort/index.html'

const $ = s => document.querySelector(s), token = /^#[0-9a-f]{48}$/.test(location.hash) ? location.hash.slice(1) : ''
const el = (tag, at = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(at)) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && k != 'list') e[k] = v; else e.setAttribute(k, v === true ? '' : v) } e.append(...kids.flat().filter(x => x != null && x !== false)); return e }
const svg = d => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', d); s.append(p); return s }
const I = { x: 'M6 6l12 12M18 6L6 18', plus: 'M12 5v14M5 12h14', up: 'M6 14l6-6 6 6', card: 'M5 3h10l4 4v14H5zM9 3v4M12 3v4' }

// ---- where things are kept: the KORT program on Windows, or this browser ----
let S = { shelf: [], slots: [], settings: { lang: '', covers: true, intro: true, couch: false, auto: true, sound: true, paper: 'a4', labelW: 19.5, labelH: 25, roms: [], emu: { retroarch: '', own: {} } }, job: {}, scene: { n: 0 }, playing: '', systems: {}, version: '' }
const CONSOLES = { nes: 'NES', snes: 'Super Nintendo', n64: 'Nintendo 64', gb: 'Game Boy', gbc: 'Game Boy Color', gba: 'Game Boy Advance', nds: 'Nintendo DS', vb: 'Virtual Boy', sms: 'Master System', md: 'Mega Drive', gg: 'Game Gear', s32x: 'Mega Drive 32X', segacd: 'Mega-CD', saturn: 'Saturn', dc: 'Dreamcast', pce: 'PC Engine', ps1: 'PlayStation', psp: 'PSP', ngp: 'Neo Geo Pocket', ws: 'WonderSwan', lynx: 'Atari Lynx', a26: 'Atari 2600', a78: 'Atari 7800' }
const EXT = {'nes': 'nes', 'unf': 'nes', 'fds': 'nes', 'sfc': 'snes', 'smc': 'snes', 'n64': 'n64', 'z64': 'n64', 'v64': 'n64', 'gb': 'gb', 'gbc': 'gbc', 'gba': 'gba', 'nds': 'nds', 'vb': 'vb', 'sms': 'sms', 'gen': 'md', 'smd': 'md', 'gg': 'gg', '32x': 's32x', 'cdi': 'dc', 'pce': 'pce', 'cso': 'psp', 'ngp': 'ngp', 'ngc': 'ngp', 'ws': 'ws', 'wsc': 'ws', 'lnx': 'lynx', 'a26': 'a26', 'a78': 'a78'}, LOOSE = new Set(['zip', '7z', 'chd', 'cue', 'iso', 'pbp', 'bin', 'md'])
const pc = !!token, art = new Map, droid = !token && window.KortApp, app = pc || droid // droid: the Android app around this page
const waits = new Map; let waitNo = 0
const native = (what, q = {}) => new Promise(ok => { const id = String(++waitNo); waits.set(id, ok); KortApp.call(id, what, JSON.stringify(q)) })
const shortId = s => { let a = 7, b = 11; for (const c of s) { const x = c.codePointAt(0); a = Math.imul(a ^ x, 16777619) >>> 0; b = (Math.imul(b, 31) + x) >>> 0 } return 'g' + a.toString(36) + b.toString(36) }
const call = async (path, body) => { if (droid) return { json: async () => path == '/api/find' ? await native('find', body) || [] : path == '/api/gameart' ? { art: await native('art', { id: shortId([body.store, body.sys, body.title].join('|')), ...(body.art ? { data: body.art } : {}) }) } : [] }; const r = await fetch(path, { method: body ? 'POST' : 'GET', headers: { 'X-Kort': token }, body: body && JSON.stringify(body) }); if (!r.ok) throw r.status; return r }
const keep = { // the browser version
  read() { try { const d = JSON.parse(localStorage.kort || '{}'); if (Array.isArray(d.shelf)) S.shelf = d.shelf; Object.assign(S.settings, d.settings) } catch { } },
  write() { try { localStorage.kort = JSON.stringify({ shelf: S.shelf, settings: S.settings }); return true } catch { return false } }
}
async function act(path, body) { try { return (await (await call('/api/' + path, body)).json()).r } catch { return 'offline' } }
async function artOf(it) { if (!it.art) return null; if (droid && it.art === 1) { if (!art.has(it.id)) art.set(it.id, await native('art', { id: it.id })); return art.get(it.id) || null } if (!pc) return it.art; if (!art.has(it.id)) { try { const b = await (await call('/api/art/' + it.id)).blob(); art.set(it.id, await new Promise(r => { const f = new FileReader; f.onload = () => r(f.result); f.readAsDataURL(b) })) } catch { return null } } return art.get(it.id) }

const lang = () => WORDS[S.settings.lang] ? S.settings.lang : pick3(navigator.language)
const pick3 = l => ({ tr: 'tr', da: 'da', nb: 'da', nn: 'da' })[(l || '').slice(0, 2)] || 'en'
const t = (k, v = {}) => { const s = WORDS[lang()][k] ?? WORDS.en[k] ?? k; return typeof s == 'string' ? s.replace(/\{(\w)\}/g, (_, x) => v[x] ?? '') : s }
const size = b => { const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0; while (b >= 1000 && i < 4) { b /= 1024; i++ } return new Intl.NumberFormat(lang(), { maximumFractionDigits: b < 10 && i > 1 ? 1 : 0 }).format(b) + ' ' + u[i] }
const from = g => g.store == 'rom' || (g.store == 'own' && g.sys) ? CONSOLES[g.sys] || t('s_rom') : t('s_' + (g.store || 'name'))

// ---- sound: a card going home, made from noise and two notes ----
let ac; const click = () => { if (!S.settings.sound) return; try { ac ||= new AudioContext; const n = ac.currentTime, hit = (at, f, len, v) => { const b = ac.createBuffer(1, ac.sampleRate * len, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 6; const s = ac.createBufferSource(), q = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; q.type = 'bandpass'; q.frequency.value = f; q.Q.value = 1.1; g.gain.value = v; s.connect(q).connect(g).connect(ac.destination); s.start(n + at) }
  hit(0, 420, .12, 1.3); hit(.012, 2600, .05, .7); hit(.055, 1500, .04, .45); for (const [f, at] of [[392, .16], [587.3, .25]]) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0, n + at); g.gain.linearRampToValueAtTime(.13, n + at + .01); g.gain.exponentialRampToValueAtTime(.0001, n + at + .6); o.connect(g).connect(ac.destination); o.start(n + at); o.stop(n + at + .7) } } catch { } }

// ---- shelf on the table ----
let sel = '', mode = 'shelf', D = null, back = false, guest = null, faces = new Map, tab = 1, saying = null
const ST = stage($('#room'), { onPick(id, tap) { if (mode != 'shelf') return; if (id == sel && tap) { const it = cur(); if (it && !back) start(it) } else { sel = id; back = false; hero(); colours() } } })
const inSlot = id => S.slots.some(s => s.card && s.card.id == id)
const list = () => { const l = (droid && guest ? S.shelf.filter(x => x.id != guest.id) : [...S.shelf]).sort((a, b) => (b.last || 0) - (a.last || 0)); if (guest && !l.some(x => x.id == guest.id)) l.unshift(guest); return l }
const cur = () => list().find(x => x.id == sel)
// what stands on the spine: the console or the shop, when all games share it
const dress = it => { const s = new Set(it.games.map(g => g.store && g.store != 'name' ? from(g) : '')); return { title: it.title, games: it.games, cover: it.cover, tag: s.size == 1 ? [...s][0] : '' } }
const stamp = (c, a) => JSON.stringify([c.title, c.cover, dress(c).tag, c.games.length, lang(), a ? a.length : 0])

async function show() {
  const draft = mode == 'make' && D, l = draft ? [draft] : list(); if (!l.some(x => x.id == sel)) sel = l[0]?.id || ''
  const out = []
  for (const it of l) { const a = draft ? D.art : await artOf(it), k = stamp(it, a), v = !draft && live?.id == it.id && live; let f = faces.get(it.id); if (!f || f.k != k) { f = { k, canvas: bake(it.face || await paint(dress(it), 720, Math.round(720 / LABEL), a, lang()), 900) }; faces.set(it.id, f) } out.push({ id: it.id, canvas: v ? v.canvas : f.canvas, rev: v ? 'live' + v.i : k, in: !draft && inSlot(it.id) }) }
  if ((mode == 'make' && D) != draft) return
  ST.set(out, sel); colours()
}
function colours() {
  const it = mode == 'make' && D ? D : cur(), p = PALS[live && it && live.id == it.id && mode != 'make' ? live.pal : it ? it.cover.pal : 0] || PALS[0]; ST.colours(p[1]); ST.lamp((mode == 'shelf' || mode == 'info') && it && (inSlot(it.id) || S.playing == it.id))
}
// the cartridge on the screen wears the cover of the game that is chosen or played
let live = null, liveNo = 0
const gameId = g => [g.store, g.store == 'rom' ? g.sys : g.ref, g.title].join('|'), arts = new Map
function coverOf(g) { // the cover of one game: kept on this computer, otherwise looked up once
  const k = gameId(g); if (!arts.has(k)) arts.set(k, (async () => { const q = { store: g.store, ref: g.store == 'rom' ? '' : g.ref, sys: g.sys || '', title: g.title }; try { const had = (await (await call('/api/gameart', q)).json()).art; if (had) return had; if (!S.settings.covers) { arts.delete(k); return null } const a = (await ask1(g))[0]; if (a) await call('/api/gameart', { ...q, art: a }); else setTimeout(() => arts.delete(k), 6e5); return a || null } catch { arts.delete(k); return null } })()); return arts.get(k)
}
const seedOf = s => { let h = 7; for (const c of s) h = (h * 31 + c.codePointAt(0)) >>> 0; return h % 1e6 }
async function wear(it, i) {
  const g = it.games[i], no = ++liveNo; if (!app || !g || it.games.length < 2) return; if (live?.id == it.id && live.i == i) return
  const a = await coverOf(g), seed = seedOf(g.title), pal = a ? await suit(a) : seed % PALS.length; if (no != liveNo) return
  const c = bake(await paint({ ...dress({ title: g.title, games: [g], cover: { frame: 1, bare: true, style: a ? STYLES - 1 : seed % 7, pal, seed, sub: '', num: '' } }), tag: from(g) }, 720, Math.round(720 / LABEL), a, lang()), 900); if (no != liveNo) return
  live = { id: it.id, i, canvas: c, pal }; ST.face(it.id, c); colours(); if (mode == 'shelf' && !saying) hero()
}
function bareAgain(id) { liveNo++; if (live && (!id || live.id == id)) { const f = faces.get(live.id); if (f) ST.face(live.id, f.canvas); live = null; colours() } }
const turn = v => { back = v; ST.flip(v) }
const couch = () => !!S.settings.couch
function frameView() { const wide = innerWidth > 860, open = !['shelf', 'wall'].includes(mode), b = document.body.classList; if (saying == 'pick') innerWidth > 860 ? ST.view(0, couch() ? .37 : .33, couch() ? 1.75 : 1.5) : ST.view(0, .2, 1.45); else ST.view(open && wide ? -Math.min(.24, 260 / innerWidth) : 0, open && !wide ? .13 : 0, open && !wide ? 1.75 : 1); b.toggle('open', open); b.toggle('light', mode == 'wall'); b.toggle('couch', couch()); b.toggle('picking', saying == 'pick'); b.toggle('first', mode == 'shelf' && !list().length) }

// a cover seen at an angle: the four corners of a flat picture go to four points
function pin(e, W, H, q) { const [a, b, c, d] = q, S = (p, r) => p[0] * r[1] - p[1] * r[0], v = (p, r) => [p[0] - r[0], p[1] - r[1]], s = [a[0] - b[0] + c[0] - d[0], a[1] - b[1] + c[1] - d[1]], k = v(b, c), l = v(d, c), m = S(k, l), g = S(s, l) / m, h = S(k, s) / m; e.style.transformOrigin = '0 0'; e.style.transform = `matrix3d(${[(b[0] - a[0] + g * b[0]) / W, (b[1] - a[1] + g * b[1]) / W, 0, g / W, (d[0] - a[0] + h * d[0]) / H, (d[1] - a[1] + h * d[1]) / H, 0, h / H, 0, 0, 1, 0, a[0], a[1], 0, 1].join()})` }
const SAMPLE = { title: 'KORT', games: [{}], cover: { frame: 1, style: 3, pal: 10, seed: 7, sub: '', num: '' } }
async function first() { // nobody has made a cartridge yet: a hand, a card, a slot
  const f = $('#first'); if (f.firstChild) return; const box = el('div', { className: 'hand' }, el('img', { src: handSrc, alt: '' })); f.append(box); const c = await paint(SAMPLE, 463, 600, null, lang()); c.style.borderRadius = '24px'; pin(c, 463, 600, [[1172, 433], [1418, 441], [1408, 750], [1163, 742]]); box.append(el('div', { className: 'over' }, c)); const fit = () => { const s = Math.max(innerWidth / 2576, innerHeight / 1449); box.style.transform = `translate(-50%,-50%) scale(${s})`; box.style.left = innerWidth < 861 ? `calc(50% - ${20 * s}px)` : '50%' }; fit(); addEventListener('resize', fit)
}

// ---- all cartridges, on the walnut shelf ----
let fromPc = '' // the shelf this page was opened with
function wall() {
  const w = $('#wall'), l = list(), n = Math.max(2, Math.min(7, Math.floor((Math.min(innerWidth, 1500) - 40) / (innerWidth < 861 ? 150 : 205)))), rows = []; for (let i = 0; i < Math.max(l.length, 1); i += n) rows.push(l.slice(i, i + n)); while (rows.length < 2) rows.push([])
  w.replaceChildren(...rows.map(r => el('div', { className: 'row', style: `--n:${n}` }, el('div', { className: 'stand' }, r.map(it => el('button', { 'aria-label': it.title, className: inSlot(it.id) ? 'here' : '', onclick: () => { sel = it.id; go('shelf') } }, shrink(faces.get(it.id)?.canvas)))), el('img', { src: plankSrc, alt: '', className: 'plank' }))), pc && l.length ? el('button', { className: 'go phone', textContent: t('toPhone'), onclick: toPhone }) : '', droid ? el('button', { className: 'go phone', textContent: t('readCard'), onclick: readCard }) : '', fromPc && /Android/.test(navigator.userAgent) ? el('a', { className: 'inApp', href: `intent://shelf/${fromPc}#Intent;scheme=kort;package=dk.sefblood.kort;end`, textContent: t('inApp') }) : ''); w.hidden = false
}
const shrink = c => { const k = el('canvas', { width: 420, height: 567 }); if (c) { const x = k.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, 420, 567) } return k }
// every console has a picture of its own kind; a game from a store is a cartridge with its name on it
const KIND = { nes: boxy, sms: boxy, a26: boxy, a78: boxy, pce: boxy, snes: rounded, n64: rounded, md: rounded, s32x: rounded, segacd: disc, saturn: disc, dc: disc, ps1: disc, gb: pocket, gbc: pocket, gba: pocket, gg: pocket, ngp: pocket, ws: pocket, lynx: pocket, vb: wide, nds: pocket, psp: wide }
const thing = g => el('img', { className: 'thing', src: KIND[g.sys] || cartridge, alt: '', loading: 'lazy' })
function cassette(title, art) { // his big cartridge with the name of the game on its label
  const k = el('canvas', { width: 554, height: 226 }), c = k.getContext('2d'), l = lettering(c, title, 500, 176, lang()); c.fillStyle = '#1b2430'; c.textBaseline = 'alphabetic'; c.textAlign = 'center'; let y = (226 - l.use.length * l.size * .8) / 2 + l.size * .745; for (const [s, w] of l.use) { c.font = `800 ${w} ${l.size}px Archivo`; c.fillText(s, 277, y); y += l.size * .8 } const box = el('span', { className: 'cas' }, el('img', { src: cartridge, alt: '' }), k); box.cover = async a => { const i = await load(a); if (!i) return; c.clearRect(0, 0, 554, 226); const z = 554 / i.width; c.filter = 'blur(14px) saturate(1.2)'; c.drawImage(i, -20, (226 - i.height * z) / 2, 594, i.height * z * 1.07); c.filter = 'none'; c.fillStyle = '#0b1016b3'; c.fillRect(0, 0, 554, 226); const w = Math.min(226 * i.width / i.height, 300); c.drawImage(i, 0, (226 - w * i.height / i.width) / 2, w, w * i.height / i.width); const l = lettering(c, title, 554 - w - 36, 176, lang()); c.fillStyle = '#fff'; c.textAlign = 'left'; let y = (226 - l.use.length * l.size * .8) / 2 + l.size * .745; for (const [s, q] of l.use) { c.font = `800 ${q} ${l.size}px Archivo`; c.fillText(s, w + 18, y); y += l.size * .8 } box.classList.add('full') }; if (art) box.cover(art); return box
}

let booted = false
function hero() {
  if (!booted) return
  const h = $('#hero'), it = cur(); h.replaceChildren(); document.body.classList.toggle('first', mode == 'shelf' && !it); if (mode == 'wall') return wall(); $('#wall').hidden = true; if (mode != 'shelf' && innerWidth <= 860) return
  if (mode == 'make') return
  if (!it) { first(); h.append(el('div', {}, el('h1', { textContent: t('empty') }), el('p', { textContent: t(pc ? 'emptyPc' : droid ? 'emptyApp' : 'emptyWeb') })), el('div', { className: 'acts' }, el('button', { className: 'go', textContent: t('neu'), onclick: () => make() }), droid && el('button', { className: 'alt', textContent: t('readCard'), onclick: readCard }))); return }
  const g = it.games, one = g.length == 1, on = live?.id == it.id && g[live.i], where = on ? t(S.playing == it.id ? 'nowOn' : 'lastOn', { g: on.title }) : !pc ? one || !it.pc ? '' : `${count(g.length, lang())}: ${g.slice(0, 3).map(x => x.title).join(', ')}${g.length > 3 ? '…' : ''}` : one ? `${from(g[0])}, ${t(g[0].kind == 'key' ? 'key' : 'oncard')}` : `${count(g.length, lang())}: ${g.slice(0, 3).map(x => x.title).join(', ')}${g.length > 3 ? '…' : ''}`
  h.append(el('div', {}, el('h1', { textContent: it.title }), el('p', { textContent: [inSlot(it.id) ? t('inslot') : '', where || (one ? it.cover.sub : count(g.length, lang()))].filter(Boolean).join('. ') })),
    el('div', { className: 'deck' }, el('div', { className: 'acts' }, el('button', { className: 'alt', textContent: t('edit'), onclick: () => ours(it, () => make(cur())), hidden: it == guest && !(pc && inSlot(it.id)) }), el('button', { className: 'alt', textContent: t(back ? 'front' : 'back'), onclick: () => { turn(!back); hero() } }), pc && el('button', { className: 'alt', textContent: t('info'), onclick: () => go('info') }), droid && inSlot(it.id) && el('button', { className: 'alt', textContent: t('manage'), onclick: () => go('card') })),
      el('div', { className: 'keys' }, el('div', { className: 'pad' }, [['l', 'prev', () => step(-1)], ['r', 'next', () => step(1)], ['u', back ? 'front' : 'back', () => { turn(!back); hero() }], ['d', 'shelf', () => go('wall')]].map(([c, k, f]) => el('button', { className: c, 'aria-label': t(k), title: t(k), 'aria-hidden': c == 'u' ? 'true' : null, tabIndex: c == 'u' ? -1 : 0, onclick: f }))), pc || (droid && inSlot(it.id)) ? el('button', { className: 'amber', onclick: () => start(it) }, el('span', { textContent: t('play') })) : el('button', { className: 'go', textContent: t('print'), onclick: () => go('print') }))), ...[pc && el('div', { className: 'hints', 'aria-hidden': true }, ['A', 'X', 'Y'].map(k => (k != 'X' || g.length > 1) && el('span', {}, el('b', { textContent: k }), t('hint' + k))))].filter(Boolean))
}

const fold = s => s.toLocaleLowerCase(lang()).normalize('NFD').replace(/\p{M}/gu, '').replace(/ı/g, 'i')

// ---- playing ----
async function start(it, n) {
  if (!app) return make(it)
  if (droid) { if (!inSlot(it.id)) return make(it); if (n == null && it.games.length > 1) return ask(it); return playHere(it, n ?? 0) }
  const far = S.slots.find(s => s.card?.id == it.id && !s.mine); if (far) return tell('ask', far.card, 0, far.root)
  if (n == null && it.games.length > 1) return pickOf(it)
  n ??= 0; const slot = S.slots.find(s => s.card && s.card.id == it.id)
  if (slot && !slot.mine) return tell('ask', slot.card, n, slot.root)
  hush(); const r = slot ? await act('playcard', { root: slot.root, id: it.id, n }) : await act('play', { id: it.id, n })
  if (r == 'insert' || r == 'playing') tell(r, it, n); else if (r == 'gone' || r == 'offline') toast(t('e_' + r))
  // everything else arrives as a scene
}
let rolling = false
async function pickOf(it) { ask(it); try { const a = await (await call('/api/about', { id: it.id })).json(); if (saying == 'pick') a.forEach((x, i) => { const s = $('.menu')?.children[i]?.querySelector('.cap span'), v = spent(x.log); if (s && v) s.textContent = `${from(it.games[i])}, ${v}` }) } catch { } }
function ask(it) {
  const menu = el('div', { className: 'menu' }, it.games.map((g, i) => { const c = el('span', { className: 'cas' }), b = el('button', { title: g.title, onclick: () => { if (!rolling) start(it, i) }, onfocus: () => { b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: rolling || calm() ? 'auto' : 'smooth' }); wear(it, i) }, onpointerenter: e => { if (e.pointerType == 'mouse' && !rolling) b.focus({ preventScroll: true }) } }, c, el('span', { className: 'cap' }, el('b', { textContent: `${i < 9 ? i + 1 + '. ' : ''}${g.title}` }), el('span', { textContent: [from(g)].join() }))); b.look = () => { const k = cassette(g.title); c.replaceWith(k); coverOf(g).then(a => a && k.cover(a)) }; return b }))
  say('pick', el('div', { className: 'pickTop' }, el('h2', { textContent: t('pick') }), it.games.length > 12 && el('input', { type: 'search', id: 'seekGame', placeholder: t('find'), 'aria-label': t('find'), oninput: e => { const w = fold(e.target.value.trim()).split(/\s+/); [...menu.children].forEach((b, i) => b.hidden = !w.every(x => fold(it.games[i].title).includes(x))); menu.scrollLeft = 0 }, onkeydown: e => { if (e.key == 'Enter') { e.preventDefault(); menu.querySelector('button:not([hidden])')?.focus() } } }), el('button', { className: 'die', onclick: () => roll(it) }, el('img', { src: dieSrc, alt: '' }), el('span', { textContent: t('roll') })), el('button', { className: 'alt', textContent: t('close'), onclick: () => { hush(); if (S.playing != it.id) bareAgain(it.id) } })), menu)
  const see = new IntersectionObserver(l => { for (const x of l) if (x.isIntersecting) { see.unobserve(x.target); x.target.look() } }, { root: menu, rootMargin: '0px 400px' }); for (const b of menu.children) see.observe(b)
  menu.children[Math.max(0, live?.id == it.id ? live.i : 0)].focus(); menu.addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { menu.scrollLeft += e.deltaY; e.preventDefault() } }, { passive: false })
}
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches, pause = ms => new Promise(r => setTimeout(r, ms))
async function roll(it) { // the die decides
  const b = [...$('.menu').children].filter(x => !x.hidden); if (rolling || b.length < 2) return; rolling = true; $('.die').classList.add('roll'); let i = b.indexOf(document.activeElement)
  for (let n = 0, all = calm() ? 1 : 13; n < all; n++) { let j; do j = Math.random() * b.length | 0; while (j == i); i = j; b[i]?.focus(); tick(); await pause(calm() ? 0 : 60 + n * n * 2.2); if (saying != 'pick') { rolling = false; return } }
  await pause(calm() ? 0 : 500); rolling = false; if (saying == 'pick') start(it, [...$('.menu').children].indexOf(b[i]))
}
const tick = () => { if (!S.settings.sound) return; try { ac ||= new AudioContext; const o = ac.createOscillator(), g = ac.createGain(), n = ac.currentTime; o.type = 'triangle'; o.frequency.value = 900; g.gain.setValueAtTime(.07, n); g.gain.exponentialRampToValueAtTime(.0001, n + .05); o.connect(g).connect(ac.destination); o.start(n); o.stop(n + .06) } catch { } }
const spent = l => !l || !l.secs ? '' : l.secs < 60 ? t('min', { n: 1 }) : l.secs < 3600 ? t('min', { n: Math.round(l.secs / 60) }) : t('hour', { h: Math.floor(l.secs / 3600), n: Math.round(l.secs % 3600 / 60) })
function say(k, ...kids) { saying = k; const s = $('#say'); s.replaceChildren(...kids.filter(x => x instanceof Node)); s.hidden = false; s.className = k; document.body.classList.add('saying'); frameView(); s.setAttribute('role', k == 'started' ? 'status' : 'dialog'); clearTimeout(say.t) }
function hush() { const was = saying; saying = null; $('#say').hidden = true; document.body.classList.remove('saying'); if (was) frameView() }
function tell(what, c, n = 0, root) {
  const g = c.games[n] || c.games[0], v = { g: g.title, s: from(g), y: S.systems[g.sys]?.name }
  if (what == 'pick') return pickOf(c)
  const acts = [], b = (k, f, main) => acts.push(el('button', { className: main ? 'go' : 'alt', textContent: t(k), onclick: f }))
  if (what == 'ask') { b('trust', async () => { hush(); await act('trust', { root, id: c.id, n: -1 }) }, 1); b('no', hush) }
  else if (what == 'missing' && g.store == 'steam') { b('install', () => { hush(); act('install', { id: g.ref }) }, 1); b('close', hush) }
  else if (what == 'emulator') { b('toset', () => { hush(); go('set') }, 1); b('close', hush) }
  else if (what != 'started') b('ok', hush, 1)
  say(what, el('h2', { textContent: t(what, v) }), what != 'started' && el('p', { textContent: t(what == 'ask' && c.by == 'phone' ? 'askPhone' : what + 't', v) }), acts.length && el('div', { className: 'acts' }, acts)); $('#say .go')?.focus()
  if (what == 'started') say.t = setTimeout(() => { if (saying == 'started') hush() }, 6000)
}
async function scene(s) {
  const c = s.card; if (!c) return
  if (s.what == 'out') { if (guest?.id == c.id) guest = null; if (['pick', 'ask', 'missing', 'started', 'letter'].includes(saying)) hush(); bareAgain(c.id); await show(); hero(); return }
  if (s.what == 'outplaying') return tell(s.what, c, s.game)
  if (mode == 'make' && S.job.state == 'work') return
  if (!s.shelf) guest = { ...c }
  if (mode != 'shelf') { if (s.what == 'ready' && mode != 'wall') return; D = null; mode = 'shelf'; nav(); $('#side').replaceChildren(); frameView() }
  turn(false); sel = c.id; const was = inSlot(c.id)
  await show(); hero(); if (was || s.what == 'started') { ST.lamp(false); ST.drop(c.id, () => { click(); ST.lamp(true); if (!was) setTimeout(() => show(), 2600) }) }
  if (live && live.id != c.id) bareAgain()
  const game = S.playing == c.id || s.what == 'started' ? s.game : 0
  if (s.in && ['pick', 'started', 'ready'].includes(s.what) && S.settings.intro && !calm() && !document.hidden) { await pause(1000); if (S.scene.n != s.n) return; if (S.settings.sound) try { ac ||= new AudioContext; jingle(ac, c.games[game]?.sys) } catch { } if (s.what == 'started') await wear(c, game); const f = live?.id == c.id ? live.canvas : faces.get(c.id)?.canvas; if (f) await boot($('#boot'), live?.id == c.id ? live.pal : c.cover.pal, f, live?.id == c.id ? c.games[live.i].title : c.title); if (S.scene.n != s.n) return } else if (s.what == 'started') wear(c, game)
  if (s.note && c.note) { act('read', { root: s.root, id: c.id }); await letter(c); if (S.scene.n != s.n) return }
  if (s.what != 'ready') tell(s.what, c, s.game, s.root)
}
// a note that came with the card
const letter = c => new Promise(ok => { const done = () => { hush(); ok() }; say('letter', el('div', { className: 'paper' }, el('img', { src: giftSrc, alt: '' }), el('div', {}, el('p', { textContent: c.note }), c.from && el('p', { className: 'sig', textContent: c.from }))), el('div', { className: 'acts' }, el('button', { className: 'go', textContent: t('thanks'), onclick: done }))); $('#say .go').focus() })

// ---- on the phone: a card in it, and the shelf of the computer ----
function readCard() { guide('readCard', 'chooseCard') }
function guide(head, go) { say('nocard', el('h2', { textContent: t(head) }), el('p', { textContent: t('nocardT') }), el('div', { className: 'acts' }, el('button', { className: 'go', textContent: t(go), onclick: async () => { hush(); if (await native('pick') == 'nocard') guide('nocard', 'tryAgain') } }), el('button', { className: 'alt', textContent: t('close'), onclick: hush }))) }
let cardBusy = null
async function manage() { // what is on the card in this phone
  const c = S.slots[0]?.card; if (!c) return go('shelf'); const b = el('div', { className: 'body', 'data-tab': 'c' }), list = el('ul', {}), y = $('.body')?.dataset.tab == 'c' ? $('.body').scrollTop : 0
  if (cardBusy) b.append(el('h3', { textContent: t('working', { g: cardBusy.now }) }), el('div', { className: 'bar' }, el('i', { style: `transform:scaleX(${cardBusy.total ? cardBusy.done / cardBusy.total : 0})` })), el('p', { textContent: t('keepIn') }))
  else b.append(el('button', { className: 'go', textContent: t('addDump'), onclick: addDumps }), el('p', { className: 'small', style: 'margin:10px 0', textContent: t('addDumpT') }))
  if (said) b.append(el('p', { className: 'err', role: 'status', textContent: said }))
  b.append(el('h3', { textContent: `${t('on')} (${count(c.games.length, lang())})` }), c.games.length > 15 && el('input', { type: 'search', id: 'onfind', value: onq, placeholder: t('findOn'), oninput: e => { onq = e.target.value; fill() } }) || '', list)
  const fill = () => list.replaceChildren(...c.games.map((g, i) => [g, i]).filter(([g]) => c.games.length <= 15 || fold(g.title).includes(fold(onq.trim()))).slice(0, 150).map(([g, i]) => el('li', { className: 'g' }, thing(g), el('div', {}, el('b', { textContent: g.title }), el('span', { textContent: [from(g), g.size ? size(g.size) : ''].filter(Boolean).join(', ') })), el('button', { className: 'ic', 'aria-label': t('rem', { g: g.title }), disabled: !!cardBusy, onclick: () => offHere(c, i) }, svg(I.x))))); fill(); side(t('manage'), b); $('.body').scrollTop = y
}
function offHere(c, n) {
  const g = c.games[n], last = c.games.length == 1, lib = g.kind == 'lib', no = el('button', { className: 'go', textContent: t(last || lib ? 'ok' : 'rmKeep'), onclick: hush })
  say('remove', el('h2', { textContent: t(last ? 'offLast' : lib ? 'offLib' : 'offQ', { g: g.title }) }), el('p', { textContent: t(last ? 'offLastT' : lib ? 'offLibT' : g.kind == 'key' ? 'offKey' : 'offT', { s: size(g.size || 0) }) }), el('div', { className: 'acts' }, no, !last && !lib && el('button', { className: 'alt', textContent: t('offCard'), onclick: async () => { hush(); cardBusy = { now: g.title, done: 0, total: 0 }; said = ''; bareAgain(); manage(); const r = await native('off', { n, dir: g.dir || '', title: g.title }); cardBusy = null; said = t(r == 'ok' ? 'offDone' : 'e_' + (r || 'write')); if (mode == 'card') manage() } }))); no.focus()
}
async function addDumps() {
  said = ''; const l = await native('files'); if (!Array.isArray(l) || !l.length) return
  const cue = l.some(f => /\.cue$/i.test(f.name)), what = cue ? l.filter(f => /\.cue$/i.test(f.name)) : l, ext = f => f.name.split('.').pop().toLowerCase(), sys = new Map(what.map(f => [f, EXT[ext(f)] || ''])), ask = what.filter(f => !sys.get(f)), bad = ask.filter(f => !LOOSE.has(ext(f)))
  if (bad.length) { said = t('notDump', { g: bad[0].name }); return manage() }
  if (ask.length) { const s = await new Promise(ok => { const pick = el('select', { id: 'which' }, Object.entries(CONSOLES).sort((a, b) => a[1].localeCompare(b[1])).map(([k, v]) => el('option', { value: k, textContent: v }))); say('which', el('h2', { textContent: t('whichC') }), el('p', { textContent: ask.slice(0, 4).map(f => f.name).join(', ') + (ask.length > 4 ? '…' : '') }), pick, el('div', { className: 'acts' }, el('button', { className: 'go', textContent: t('add'), onclick: () => { const v = pick.value; hush(); ok(v) } }), el('button', { className: 'alt', textContent: t('cancel'), onclick: () => { hush(); ok('') } }))) }); if (!s) return; for (const f of ask) sys.set(f, s) }
  cardBusy = { now: what[0].name, done: 0, total: 1 }; manage(); const r = await native('add', { games: what.map(f => ({ title: nameOf(f.name), sys: sys.get(f), file: f.name, parts: cue ? l.filter(x => what.length == 1 || x == f || x.name.startsWith(f.name.replace(/\.cue$/i, ''))) : [f] })) })
  cardBusy = null; said = t(r == 'ok' ? 'addDone' : 'e_' + (r || 'write')); if (mode == 'card') manage()
}
const nameOf = f => { let s = f.replace(/\.[^.]*$/, '').replace(/\s*[([][^)\]]*[)\]]/g, '').trim(); const i = s.lastIndexOf(', The'); if (i > 0) s = 'The ' + s.slice(0, i) + s.slice(i + 5); return s.replace(/_/g, ' ').replace(/\s+/g, ' ').trim() || f }
async function playHere(it, n) { hush(); await wear(it, n); const r = await native('play', { n }), g = it.games[n]; if (r == 'ok') return; say('no', el('h2', { textContent: t(r == 'pc' ? 'needsPc' : r == 'retroarch' ? 'needsRa' : 'failedRa', { g: g.title }) }), el('p', { textContent: t(r == 'pc' ? 'needsPcT' : r == 'retroarch' ? 'needsRaT' : 'failedRaT') }), el('div', { className: 'acts' }, el('button', { className: 'go', textContent: t('ok'), onclick: () => { hush(); if (it.games.length > 1) ask(it) } }))) }
async function cardHere(c) { // called by the app whenever a card goes in or out
  const was = S.slots[0]?.card?.id, same = c && c.id == was; if (!c && !was) return; if (same && JSON.stringify([c.title, c.games]) == S.slots[0].raw) return
  if (!c) { S.slots = []; guest = null; if (['pick', 'no', 'letter'].includes(saying)) hush(); bareAgain(was); await show(); hero(); return }
  const cut = (s, m) => String(s ?? '').slice(0, m), n = (x, m) => Math.max(0, Math.min(m, x | 0)), v = c.cover || {}, k = { id: c.id, title: cut(c.title, 80) || 'KORT', note: cut(c.note, 600), from: cut(c.from, 60), art: null, cover: { frame: n(v.frame, 1), bare: !!v.bare, style: n(v.style, STYLES - 1), pal: n(v.pal, PALS.length - 1), seed: n(v.seed, 1e6), sub: cut(v.sub, 60), num: cut(v.num, 8) }, games: c.games.slice(0, 1e5).map(g => ({ kind: cut(g.kind, 8), store: cut(g.store, 10), sys: cut(g.sys, 10), ref: cut(g.ref, 200), title: cut(g.title, 120) || '…', file: cut(g.file, 200), dir: cut(g.dir, 40), size: +g.size || 0 })) }
  guest = k; S.slots = [{ root: 'card', mine: true, card: k, raw: JSON.stringify([c.title, c.games]) }]; const mineToo = S.shelf.find(x => x.id == k.id); if (mineToo) { mineToo.games = k.games; keep.write() }
  if (c.png) { const i = await load(c.png), f = i && el('canvas', { width: 720, height: Math.round(720 / LABEL) }); if (f) { f.getContext('2d').drawImage(i, 0, 0, f.width, f.height); k.face = f } }
  if (same) { faces.delete(k.id); await show(); if (mode == 'card') manage(); else hero(); return }
  if (mode == 'make') return; if (mode != 'shelf') go('shelf'); turn(false); sel = k.id; await show(); hero(); ST.lamp(false); ST.drop(k.id, () => { click(); ST.lamp(true) })
  if (S.settings.intro && !calm() && document.visibilityState == 'visible') { await pause(1000); if (S.settings.sound) try { ac ||= new AudioContext; jingle(ac, k.games[0]?.sys) } catch { } const f = faces.get(k.id)?.canvas; if (f) await boot($('#boot'), k.cover.pal, f, k.title) }
  if (S.slots[0]?.card != k) return; if (k.note && !(S.settings.notes || []).includes(k.id)) { S.settings.notes = [...(S.settings.notes || []).slice(-50), k.id]; keep.write(); await letter(k) } if (k.games.length > 1) ask(k)
}
function addShelf(l) { const ids = new Set(l.map(x => x.id)); S.shelf = [...S.shelf.filter(x => !x.pc && !ids.has(x.id)), ...l]; keep.write(); if (l[0]) sel = l[0].id; return l.length > 1 ? 'wall' : 'shelf' }

// ---- what there is to know about a cartridge ----
let about = null, infos = new Map, openGame = 0, said = ''
async function details(keepOpen) {
  const it = cur(); if (!it) return go('shelf'); if (!keepOpen) { about = null; openGame = live?.id == it.id ? live.i : 0; said = '' } drawDetails(); try { const a = await (await call('/api/about', { id: it.id })).json(); if (mode == 'info' && cur()?.id == it.id) { about = a; drawDetails() } } catch { }
}
const day = ms => ms ? new Intl.DateTimeFormat(lang(), { day: 'numeric', month: 'long', year: 'numeric' }).format(ms) : '–'
function infoOf(it, n) { const k = lang() + gameId(it.games[n]); if (!infos.has(k)) infos.set(k, call('/api/info', { id: it.id, n, lang: lang() }).then(r => r.json()).catch(() => null)); return infos.get(k) }
function drawDetails() {
  const it = cur(), y = $('.body')?.scrollTop || 0, f = document.activeElement?.id, b = el('div', { className: 'body', 'data-tab': 'i' }), slot = S.slots.find(s => s.card?.id == it.id), job = S.job.state == 'work' && (S.job.kind != 'make' || taking), A = about || [], logs = A.map(x => x.log || {}), sum = k => logs.reduce((n, l) => n + (l[k] || 0), 0)
  b.append(el('div', { className: 'book' }, el('img', { src: bookSrc, alt: '' }), el('dl', {}, [['played', spent({ secs: sum('secs') }) || '–'], ['times', String(sum('n') || it.played || 0)], ['finished', `${logs.filter(l => l.done).length} / ${it.games.length}`], ['lastT', day(it.last)]].map(([k, v]) => el('div', {}, el('dt', { textContent: t(k) }), el('dd', { textContent: v }))))))
  if (slot && !job) b.append(el('button', { className: 'go', style: 'margin-top:16px', textContent: t('addGame'), onclick: () => ours(it, () => make(cur(), 1)) }), el('p', { className: 'small', style: 'margin-top:8px', textContent: t('roomLeft', { s: size(slot.free) }) }))
  if (it.note) b.append(el('button', { className: 'alt', style: 'margin-top:14px', textContent: t('noteRead'), onclick: () => letter(it) }))
  if (said) b.append(el('p', { className: 'err', role: 'status', style: 'margin-top:14px', textContent: said }))
  if (job) b.append(el('h3', { textContent: t('j_' + (taking ? 'off' : S.job.kind), { g: S.job.now || '' }) }), el('div', { className: 'bar', role: 'progressbar', 'aria-valuenow': S.job.total ? Math.round(S.job.done / S.job.total * 100) : 0, 'aria-valuemin': 0, 'aria-valuemax': 100 }, el('i', { style: `transform:scaleX(${S.job.total ? S.job.done / S.job.total : 0})` })), el('p', { textContent: `${size(S.job.done)} / ${size(S.job.total)}. ${t('keepIn')}` }), el('button', { className: 'alt', style: 'margin-top:10px', textContent: t('cancel'), onclick: () => act('cancel', {}) }))
  const ul = el('div', { className: 'games' }); b.append(ul)
  it.games.forEach((g, n) => {
    const l = logs[n] || {}, x = A[n] || {}, open = openGame == n || it.games.length == 1
    ul.append(el('button', { className: 'gt', id: 'gt' + n, 'aria-expanded': String(open), onclick: () => { openGame = open ? -1 : n; drawDetails(); if (!open) wear(it, n) } }, l.done ? el('img', { src: medalSrc, alt: t('finished1'), className: 'medal' }) : thing(g), el('span', {}, el('b', { textContent: g.title }), el('span', { textContent: [from(g), spent(l)].filter(Boolean).join(', ') }))))
    if (!open) return
    const lab = el('div', { className: 'rl' }, el('b', { textContent: g.title }), el('span', { textContent: from(g) })), txt = el('p', { className: 'small', style: 'margin:12px 0' }), box = el('div', { className: 'gx' }, el('div', { className: 'rear2' }, el('img', { src: rearSrc, alt: '' }), lab), txt); ul.append(box)
    infoOf(it, n).then(i => { if (!i) return; lab.lastChild.textContent = [i.year, i.by].filter(Boolean).join(', ') || from(g); for (const s of [i.genre, i.players]) if (s) lab.append(el('span', { textContent: s })); txt.textContent = i.text ? `${i.text} (${i.from})` : '' })
    box.append(el('p', { textContent: l.n ? t('logLine', { n: l.n, d: day(l.last) }) : t('logNone') }))
    if (g.store == 'rom') box.append(el('p', { className: 'small', style: 'margin-top:6px', textContent: t(!slot ? 'savesIn' : x.saves ? 'savesOn' : 'savesNo') }))
    if (S.shelf.some(s => s.id == it.id)) box.append(el('label', { className: 'sw' }, el('span', {}, el('b', { textContent: t('finished1') })), el('input', { type: 'checkbox', id: 'fin' + n, checked: !!l.done, onchange: async e => { await act('done', { id: it.id, n, on: e.target.checked }); details(1) } })))
    if (slot) box.append(el('button', { className: 'alt', id: 'off' + n, style: 'margin-top:12px', disabled: !!job, textContent: t('offCard'), onclick: () => ours(it, () => askOff(cur(), n, slot)) }))
    if (x.here) box.append(el('div', { className: 'here' }, el('img', { src: driveSrc, alt: '' }), el('div', {}, el('p', { textContent: t('hereT', { s: size(x.here.size) }) }), el('button', { className: 'alt', id: 'rm' + n, disabled: job || !slot, textContent: t('rmGame'), onclick: () => ours(it, () => askRemove(cur(), n, x.here, slot)) }))))
  })
  if (it.games.some(g => g.kind != 'key')) {
    const h = S.healthID == it.id && S.health, bad = h && h.some(x => x.state == 'bad'), old = h && h.some(x => x.state == 'old'), all = h && h.filter(x => x.state == 'ok' || x.state == 'bad'), run = k => { said = ''; act(k, { root: slot.root, id: it.id }).then(r => { if (r != 'ok') { said = t('e_' + r); drawDetails() } }) }
    b.append(el('h3', { textContent: t('health') }), el('div', { className: 'here' }, el('img', { src: bad ? badSrc : goodSrc, alt: '', style: h ? '' : 'filter:saturate(0)' }), el('div', {}, el('p', { textContent: !slot ? t('insertHealth') : !h ? t('healthT') : bad ? t('healthBad', { n: h.reduce((n, x) => n + x.bad.length, 0) }) : all.length ? t('healthOk', { n: all.reduce((n, x) => n + x.files, 0) }) : '' }), h && h.some(x => x.changed) && el('p', { className: 'small', textContent: t('healthMoved', { n: h.reduce((n, x) => n + x.changed, 0) }) }), old && el('p', { className: 'small', textContent: t('healthOld') }),
      bad && el('ul', { className: 'small' }, h.filter(x => x.state == 'bad').flatMap(x => x.bad.slice(0, 6).map(f => el('li', { style: 'overflow-wrap:anywhere', textContent: `${x.title}: ${f}` })))), slot && el('div', { className: 'acts', style: 'margin-top:12px' }, h && h.some(x => x.fix) && el('button', { className: 'alt', disabled: job, textContent: t('fix'), onclick: () => run('fix') }), el('button', { className: 'alt', id: 'chk', disabled: job, textContent: t(h ? 'checkAgain' : 'check'), onclick: () => ours(it, () => run('check')) })), bad && !h.some(x => x.fix) && el('p', { className: 'small', textContent: t('noFix') }))))
  }
  side(it.title, b); b.scrollTop = y; if (f) document.getElementById(f)?.focus()
}
// one game off the card; the others stay as they are
let taking = false
// a card another KORT made: changing it needs a yes, once. Before 0.8.1 the buttons were just missing.
function ours(it, then) {
  const s = S.slots.find(s => s.card?.id == it.id); if (!pc || !s || s.mine) return then()
  say('own', el('h2', { textContent: t('ownQ') }), el('p', { textContent: t('ownT') }), el('div', { className: 'acts' }, el('button', { className: 'go', textContent: t('ownY'), onclick: async () => { hush(); const r = await act('trust', { root: s.root, id: it.id, n: -2 }); if (r != 'ok') { said = t('e_' + (r == 'playing' ? 'busy' : r)); if (mode != 'info') go('info'); else drawDetails(); return } const now = S.slots.find(x => x.root == s.root); if (now) now.mine = true; then() } }), el('button', { className: 'alt', textContent: t('cancel'), onclick: hush }))); $('#say .go').focus()
}
async function empty(it, slot) { hush(); said = ''; taking = true; if (live?.id == it.id) bareAgain(); const r = await act('empty', { root: slot.root, id: it.id }); if (r != 'ok') { taking = false; said = t('e_' + r); drawDetails() } else if (guest?.id == it.id) guest = null }
function askOff(it, n, slot) {
  const g = it.games[n], last = it.games.length == 1, no = el('button', { className: 'go', textContent: t('rmKeep'), onclick: hush })
  say('remove', el('h2', { textContent: t('offQ', { g: g.title }) }), el('p', { textContent: t(last ? 'emptyT' : g.kind == 'key' ? 'offKey' : 'offT', { s: size(g.size || 0) }) }), el('div', { className: 'acts' }, no, el('button', { className: 'alt', textContent: t('offCard'), onclick: async () => {
    if (last) return empty(it, slot); hush(); said = ''; taking = true; if (live?.id == it.id) bareAgain(); const games = it.games.filter((_, i) => i != n), title = it.title == t('mix', { n: it.games.length }) ? games.length > 1 ? t('mix', { n: games.length }) : games[0].title : it.title
    const r = await act('make', { root: slot.root, id: it.id, title, want: it.games.map((_, i) => ({ Keep: i + 1 })).filter((_, i) => i != n), cover: it.cover, note: it.note || '', from: it.from || '', png: await png({ ...it, title, games }, await artOf(it)), art: '' }); if (r != 'ok') { taking = false; said = t('e_' + r); drawDetails() } else openGame = -1
  } }))); no.focus()
}
function askRemove(it, n, h, slot) {
  const g = it.games[n], no = el('button', { className: 'go', textContent: t('rmKeep'), onclick: hush })
  say('remove', el('div', { className: 'here' }, el('img', { src: driveSrc, alt: '' }), el('div', {}, el('h2', { textContent: t('rmQ', { g: g.title }) }), el('p', { style: 'overflow-wrap:anywhere;font-weight:650', textContent: `${h.dir} (${size(h.size)})` }), el('p', { textContent: t('rmFirst') }), el('p', { textContent: t(h.how == 'store' ? 'rmStore' : g.store == 'steam' ? 'rmSteam' : g.store == 'epic' ? 'rmEpic' : 'rmT') }), el('p', { textContent: t('rmOnly') }))), el('div', { className: 'acts' }, no, el('button', { className: 'alt', textContent: t('rmYes'), onclick: async () => { hush(); said = ''; const r = await act('remove', { root: slot.root, id: it.id, n }); if (r != 'ok') { said = t('e_' + r); drawDetails() } } }))); no.focus()
}

// ---- the shelf on the phone ----
async function toPhone() {
  const l = list().filter(x => x != guest), r = await shelfLink(SITE, l); if (!r) return
  window.KORT.link = r.url; const k = el('canvas', { width: 532, height: 1180 }), c = k.getContext('2d'); l.slice(0, 6).forEach((it, i) => { const f = faces.get(it.id)?.canvas; if (f) c.drawImage(f, 42 + i % 2 * 236, 90 + (i / 2 | 0) * 330, 212, 286) })
  say('phone', el('div', { className: 'toPhone' }, qr(r.url), el('div', {}, el('h2', { textContent: t('phoneQ') }), el('p', { textContent: t('phoneT') }), r.n < l.length && el('p', { textContent: t('phonePart', { n: r.n, m: l.length }) }), el('div', { className: 'acts' }, el('button', { className: 'go', textContent: t('ok'), onclick: hush }))), el('div', { className: 'ph' }, el('img', { src: phoneSrc, alt: '' }), k))); $('#say .go').focus()
}

// ---- couch mode: large, full screen, all by controller ----
async function sofa(on) {
  if (on && !calm()) { const e = $('#tv'), W = innerWidth, H = innerHeight, s = Math.max(W / 2576, H / 1449), i = el('img', { src: couchSrc, alt: '' }); i.style.cssText = `width:${2576 * s}px;left:${(W - 2576 * s) / 2}px;top:${(H - 1449 * s) / 2}px;transform-origin:${1288 * s}px ${699 * s}px`; e.replaceChildren(i); e.hidden = false; const z = Math.max(W / (1305 * s), H / (758 * s)) * 1.02; i.animate([{ transform: 'none' }, { transform: 'none', offset: .35, easing: 'cubic-bezier(.6,0,.2,1)' }, { transform: `translate(${W / 2 - (W - 2576 * s) / 2 - 1288 * s}px,${H / 2 - (H - 1449 * s) / 2 - 699 * s}px) scale(${z})` }], { duration: 1900, fill: 'both' }); setTimeout(() => { e.animate([{ opacity: 1 }, { opacity: 0 }], 450).onfinish = () => { e.hidden = true; e.replaceChildren() } }, 1900) }
  try { if (on && !document.fullscreenElement) await document.documentElement.requestFullscreen(); else if (!on && document.fullscreenElement) await document.exitFullscreen() } catch { } // without a click Windows keeps the window as it is
  await settings({ couch: on }); if (on && mode != 'shelf') go('shelf'); frameView(); hero(); if (mode == 'set') setup()
}

// ---- making a cartridge ----
let lib = null, q = '', filt = '', onq = ''
const fresh = () => ({ frame: 1, bare: false, style: Math.random() * 7 | 0, pal: Math.random() * PALS.length | 0, seed: Math.random() * 1e6 | 0, sub: '', num: '' })
function make(it, at) {
  hush(); turn(false); mode = 'make'; S.job = pc ? { ...S.job, seen: S.job.id + S.job.state } : {}
  const slot = it && S.slots.find(s => s.card && s.card.id == it.id)
  D = it ? { id: 'draft', was: it.id, title: it.title, note: it.note || '', from: it.from || '', typed: true, cover: { ...it.cover }, art: null, artNew: false, root: slot?.root || '', locked: pc && !(slot && slot.mine), add: false, games: it.games.map((g, i) => ({ ...g, keep: i + 1 })) } : { id: 'draft', was: '', note: '', from: '', title: '', typed: false, cover: fresh(), auto: true, art: null, games: [], root: '', add: false, locked: false }
  if (it?.art) artOf(it).then(a => { if (D && D.was == it.id && !D.artNew) { D.art = a; show() } })
  tab = at || (D.locked || it ? 2 : 1); err = ''; q = onq = ''; if (it && it.games.length > 1 && it.title == t('mix', { n: it.games.length })) D.typed = false; nav(); frameView(); panel(); show(); hero(); if (pc) books()
}
async function books(f) { try { lib = await (await call('/api/games' + (f ? '?fresh=1' : ''))).json() } catch { lib = [] } if (mode == 'make' && tab == 1) panel() }
function leave(id) { D = null; mode = 'shelf'; if (id) sel = id; $('#side').replaceChildren(); nav(); frameView(); faces.delete('draft'); show(); hero() }
let err = ''
const retitle = () => { if (!D.typed) D.title = D.games.length == 1 ? D.games[0].title : D.games.length ? t('mix', { n: D.games.length }) : '' }
const redraw = (() => { let h; return () => { clearTimeout(h); h = setTimeout(show, 60) } })()

function panel() {
  const old = $('.body'), y = old && old.dataset.tab == tab ? old.scrollTop : 0, f = document.activeElement?.id, b = el('div', { className: 'body', 'data-tab': tab }), foot = el('div', { className: 'foot' })
  const working = S.job.state == 'work' && D.sent
  const s = el('section', { className: 'sheet', 'aria-label': t(D.was ? 'edit' : 'neu') }, el('div', { className: 'top' }, el('div', { className: 'tabs', role: 'tablist' }, [1, 2, 3].map(i => el('button', { role: 'tab', 'aria-selected': String(tab == i), textContent: t(i == 3 && !pc ? 't3w' : 't' + i), disabled: working, onclick: () => { tab = i; panel() } }))), el('button', { className: 'x', textContent: t('cancel'), disabled: working, onclick: () => leave(D.was) })), b, foot)
  s.style.animation = old ? 'none' : ''
  ;[tabGames, tabCover, tabCard][tab - 1](b, foot, working); $('#side').replaceChildren(s); b.scrollTop = y; if (f) { const e = document.getElementById(f); if (e) { e.focus(); if (e.type == 'search' || e.type == 'text') e.setSelectionRange(e.value.length, e.value.length) } }
}
const nextTab = (foot, i) => foot.append(el('button', { className: 'go', textContent: t(i == 3 && !pc ? 't3w' : 't' + i), disabled: !D.games.length, onclick: () => { tab = i; panel() } }))

function tabGames(b, foot) {
  nextTab(foot, 2)
  if (D.locked) b.append(el('p', { className: 'err', textContent: t('notIn') }))
  const change = () => { retitle(); panel(); redraw(); seek() }
  b.append(...[el('h3', { textContent: t('on') + (D.games.length > 1 ? ` (${count(D.games.length, lang())})` : ''), style: 'margin-top:4px' }), D.games.length > 15 && el('input', { type: 'search', id: 'onfind', value: onq, placeholder: t('findOn'), 'aria-label': t('findOn'), oninput: e => { onq = e.target.value; panel() } }), D.games.length ? el('ul', {}, D.games.map((g, i) => [g, i]).filter(([g]) => D.games.length <= 15 || fold(g.title).includes(fold(onq.trim()))).slice(0, 150).map(([g, i]) => el('li', { className: 'g' }, el('div', {}, el('b', { textContent: g.title }), el('span', { textContent: pc ? [from(g), g.kind == 'key' || (!g.keep && !g.on && g.store != 'rom') ? t('key') : t('oncard') + (g.size ? ' ' + size(g.size) : '')].join(', ') : '' })), !g.keep && g.full && g.store != 'rom' && !D.locked && el('input', { type: 'checkbox', className: 'mini', 'aria-label': `${t('putOn')}: ${g.title}`, title: t('putOn'), checked: !!g.on, onchange: e => { g.on = e.target.checked; panel() } }), i > 0 && el('button', { className: 'ic', 'aria-label': t('up', { g: g.title }), disabled: D.locked, onclick: () => { D.games.splice(i - 1, 0, D.games.splice(i, 1)[0]); change() } }, svg(I.up)), el('button', { className: 'ic', 'aria-label': t('rem', { g: g.title }), disabled: D.locked, onclick: () => { D.games.splice(i, 1); change() } }, svg(I.x))))) : el('p', { className: 'small', textContent: t('none') }), D.games.length > 150 && el('p', { className: 'small', style: 'margin:12px 0', textContent: t('manyOn', { m: D.games.length, n: 150 }) })].filter(Boolean))
  const can = D.games.filter(g => !g.keep && g.full && g.store != 'rom'); if (can.length && !D.locked) b.append(el('p', { className: 'small', style: 'margin-top:12px', textContent: [t('putOnT'), can.some(g => g.on && g.store == 'steam') ? t('putSteam') : '', can.some(g => g.on && g.store == 'epic') ? t('putEpic') : ''].filter(Boolean).join(' ') }))
  if (D.locked) return
  if (!pc) {
    const i = el('input', { type: 'text', id: 'typed', maxLength: 120, placeholder: t('typed'), 'aria-label': t('typed') }), add = () => { const v = i.value.trim(); if (!v) return; D.games.push({ kind: 'name', store: 'name', title: v }); change(); $('#typed').value = ''; $('#typed').focus() }
    b.append(el('form', { style: 'display:flex;gap:10px;margin-top:18px', onsubmit: e => { e.preventDefault(); add() } }, i, el('button', { className: 'alt', style: 'min-height:48px', textContent: t('add') }))); return
  }
  const all = lib || [], kinds = [...new Set(all.map(g => g.store == 'rom' ? 'rom:' + g.sys : g.store))]
  b.append(el('div', { className: 'acts', style: 'margin-top:20px' }, el('button', { className: 'alt', textContent: t('addRoms'), onclick: async () => { if (await act('pick', { what: 'roms' }) == 'ok') books() } }), el('button', { className: 'alt', id: 'addone', textContent: t('addOne'), onclick: addOne }), el('button', { className: 'alt', textContent: t('fresh'), onclick: () => books(1) })))
  b.append(el('input', { type: 'search', id: 'find', value: q, placeholder: t('find'), 'aria-label': t('find'), style: 'margin-top:22px', oninput: e => { q = e.target.value; panel() } }))
  if (kinds.length > 1) b.append(el('div', { className: 'chips' }, ['', ...kinds].map(k => el('button', { 'aria-pressed': String(filt == k), textContent: k ? k.startsWith('rom:') ? S.systems[k.slice(4)]?.name : t('s_' + k) : t('all'), onclick: () => { filt = k; panel() } }))))
  const want = fold(q.trim()).split(/\s+/)
  const has = new Set(D.games.map(g => g.store + ':' + (g.store == 'rom' ? g.title : g.ref))), hit = all.filter(g => (!filt || filt == g.store || filt == 'rom:' + g.sys) && want.every(x => fold(g.title).includes(x)))
  if (lib && !all.length) b.append(el('p', { className: 'small', style: 'margin:14px 0', textContent: t('noGames') })); else if (lib && !hit.length) b.append(el('p', { className: 'small', style: 'margin:14px 0', textContent: t('noHit') }))
  const rest = hit.filter(g => !has.has(g.store + ':' + (g.store == 'rom' ? g.title : g.ref))); if (rest.length > 1) b.append(el('button', { className: 'alt', style: 'margin:12px 0 4px', textContent: t('addAll', { n: rest.length, s: size(rest.reduce((n, g) => n + (g.size || 0), 0)) }), onclick: () => { D.games.push(...rest.map(g => ({ ...g, on: !!g.full }))); change() } }))
  b.append(el('ul', {}, hit.slice(0, 120).map(g => { const on = has.has(g.store + ':' + (g.store == 'rom' ? g.title : g.ref)); return el('li', { className: 'g' }, thing(g), el('div', {}, el('b', { textContent: g.title }), el('span', { textContent: [from(g), g.size ? size(g.size) : ''].filter(Boolean).join(', ') })), el('button', { className: 'ic', disabled: on, 'aria-label': `${t('add')}: ${g.title}`, onclick: () => { D.games.push({ ...g, on: !!g.full }); change() } }, svg(on ? 'M5 12l5 5 9-10' : I.plus))) })))
  if (hit.length > 120) b.append(el('p', { className: 'small', style: 'margin:14px 0', textContent: t('manyHit', { n: 120, m: hit.length }) }))
}

// ---- one game of his own: a program, or a single dump ----
async function addOne() {
  const p = await (await call('/api/pick', { what: 'game' })).json().catch(() => ({ r: 'other' })); if (p.r == 'none') return
  if (p.r != 'ok') { say('extra', el('h2', { textContent: t('e_' + p.r, { f: p.folder || p.file || '' }) }), el('div', { className: 'acts' }, el('button', { className: 'go', textContent: t('ok'), onclick: hush }))); return $('#say .go').focus() }
  const n = el('input', { type: 'text', id: 'exname', maxLength: 120, value: p.title, 'aria-label': t('exT') }), k = el('select', { id: 'exsys', 'aria-label': t('exAs') }, p.exe ? el('option', { value: '', textContent: t('exPC') }) : p.sys ? '' : el('option', { value: '', textContent: '…' }), ...Object.entries(CONSOLES).sort((a, b) => a[1].localeCompare(b[1])).map(([v, c]) => el('option', { value: v, textContent: c }))), bad = el('p', { className: 'err', role: 'alert', hidden: true }); k.value = p.exe ? '' : p.sys
  say('extra', el('h2', { textContent: t('exT') }), p.exe ? el('p', { textContent: t('exFolder', { f: p.folder, s: size(p.size) }) }) : el('p', { textContent: p.file }), el('div', { className: 'two', style: 'margin-top:14px;align-items:end' }, n, k), bad, el('div', { className: 'acts' }, el('button', { className: 'go', textContent: t('exAdd'), onclick: async () => {
    if (!p.exe && !k.value) { bad.textContent = t('e_nosys'); bad.hidden = false; return k.focus() }
    const r = await (await call('/api/extra', { title: n.value.trim() || p.title, sys: k.value })).json(); if (r.r != 'ok') { bad.textContent = t('e_' + r.r); bad.hidden = false; return } hush(); await books(); const g = (lib || []).find(g => g.key == r.key); if (g && D && !D.games.some(x => x.key == g.key)) { D.games.push({ ...g, on: true }); retitle(); redraw(); seek() } if (mode == 'make') { panel(); const b = $('.body'); if (b) b.scrollTop = 0 }
  } }), el('button', { className: 'alt', textContent: t('cancel'), onclick: hush }))); n.focus(); n.select()
}

// ---- the real cover of the game, looked up by the program on this computer ----
const known = new Map, small = async u => { const i = await load(u); if (!i) return null; const z = Math.min(1, 1100 / Math.max(i.width, i.height)), k = el('canvas', { width: i.width * z | 0, height: i.height * z | 0 }), c = k.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(i, 0, 0, k.width, k.height); return k.toDataURL('image/jpeg', .88) }
const ask1 = g => { const k = [g.store, g.sys, g.title].join('|'); if (!known.has(k)) known.set(k, call('/api/find', { store: g.store, ref: g.store == 'rom' ? '' : g.ref, title: g.title, sys: g.sys || '', file: g.store == 'rom' ? (g.ref || g.file || '').split(/[\\/]/).pop() : '' }).then(r => r.json()).then(l => { noNet = l[0] == 'offline'; if (noNet) { known.delete(k); return [] } return Promise.all(l.map(small)) }).then(l => l.filter(Boolean)).catch(() => { known.delete(k); return [] })); return known.get(k) }
let noNet = false, hunt = null // his own search: { q, sys, l }
async function search(q, sys) { q = q.trim(); if (!q) return; const h = hunt = { d: D, q, sys, l: null }; panel(); let l = []; try { l = await (await call('/api/find', { title: q, sys, on: true })).json() } catch { } h.off = l[0] == 'offline'; l = h.off ? [] : (await Promise.all(l.map(small))).filter(Boolean); if (hunt != h || D != h.d) return; h.l = l; if (mode == 'make' && tab == 2) panel() }
async function seek() {
  if (!app || !S.settings.covers || !D || !D.games.length) return; const d = D, k = d.games.map(g => g.title).join('|'); if (d.sought == k) return; d.sought = k; d.finds = null
  const l = await Promise.all(d.games.slice(0, 4).map(ask1)); if (D != d || d.sought != k) return; const f = l.map(x => x[0]).filter(Boolean); d.finds = d.games.length == 1 ? l[0] : f.length > 1 ? [await collage(f), ...f.slice(0, 3)] : f
  if (d.auto && d.finds.length) await use(d.finds[0]); else if (tab == 2 && !document.activeElement?.matches('input')) panel()
}
async function use(u) { D.art = u; D.artNew = true; D.cover.style = STYLES - 1; D.cover.bare = true; if (!D.palSet) D.cover.pal = await suit(u); if (tab == 2 && !document.activeElement?.matches('input')) panel(); show() }

async function own(file) { // his own picture: made small enough to keep
  const u = URL.createObjectURL(file), i = await load(u); URL.revokeObjectURL(u); if (!i) return; const z = Math.min(1, 1000 / Math.max(i.width, i.height)), k = el('canvas', { width: i.width * z | 0, height: i.height * z | 0 }); k.getContext('2d').drawImage(i, 0, 0, k.width, k.height); D.art = k.toDataURL('image/jpeg', .86); D.artNew = true; D.auto = false; D.cover.bare = false; D.cover.style = STYLES - 1; panel(); show()
}
function tabCover(b, foot) {
  nextTab(foot, 3)
  const c = D.cover, inp = (id, k, max, get, set) => el('label', { className: 'f' }, t(k), el('input', { type: 'text', id, maxLength: max, value: get(), autocomplete: 'off', oninput: e => { set(e.target.value); redraw() } }))
  b.append(inp('ti', 'title', 80, () => D.title, v => { D.title = v; D.typed = !!v.trim() }), el('div', { className: 'two', style: 'grid-template-columns:2fr 1fr' }, inp('su', 'sub', 60, () => c.sub, v => c.sub = v), inp('nu', 'num', 6, () => c.num, v => c.num = v)))
  seek()
  b.append(el('h3', { textContent: t('found') })); const f = D.finds
  if (!app) b.append(el('p', { className: 'small', textContent: t('foundWeb') }))
  else if (!S.settings.covers) b.append(el('p', { className: 'small', textContent: t('coversT') }), el('button', { className: 'alt', style: 'margin-top:10px', textContent: t('foundOn'), onclick: async () => { await settings({ covers: true }); D.sought = ''; panel() } }))
  else if (!f) b.append(el('p', { className: 'small', role: 'status', textContent: t('seeking') }))
  else if (!f.length) b.append(el('p', { className: 'small', textContent: t(noNet ? 'offline' : 'notFound') }))
  else b.append(el('div', { className: 'arts finds' }, f.map((u, i) => el('button', { 'aria-label': `${t('found')} ${i + 1}`, 'aria-pressed': String(c.style == STYLES - 1 && D.art == u), onclick: () => { D.auto = false; use(u) } }, el('img', { src: u, alt: '' })))))
  if (pc && S.settings.covers) {
    if (hunt?.d != D) hunt = null; const g = D.games[0], h = hunt, i = el('input', { type: 'search', id: 'hunt', maxLength: 120, value: h ? h.q : g?.title || D.title, 'aria-label': t('seekT') }), w = el('select', { id: 'huntin', 'aria-label': t('seekIn') }, el('option', { value: '', textContent: t('seekPC') }), ...Object.entries(CONSOLES).sort((a, b) => a[1].localeCompare(b[1])).map(([v, c]) => el('option', { value: v, textContent: c }))); w.value = h ? h.sys : g?.sys || ''
    b.append(el('h3', { textContent: t('seekT') }), el('form', { className: 'hunt', onsubmit: e => { e.preventDefault(); search(i.value, w.value) } }, i, el('div', {}, w, el('button', { className: 'alt', textContent: t('seekGo') }))))
    if (h) b.append(h.l?.length ? el('div', { className: 'arts finds', id: 'hits', style: 'margin-top:14px' }, h.l.map((u, n) => el('button', { 'aria-label': `${h.q} ${n + 1}`, 'aria-pressed': String(c.style == STYLES - 1 && D.art == u), onclick: () => { D.auto = false; use(u).then(() => panel()) } }, el('img', { src: u, alt: '' })))) : el('p', { className: 'small', role: 'status', style: 'margin-top:12px', textContent: t(!h.l ? 'seeking' : h.off ? 'offline' : 'seekNo') }))
  }
  b.append(el('h3', { textContent: t('frame') }), el('div', { className: 'chips' }, [1, 0].map(i => el('button', { 'aria-pressed': String((c.frame || 0) == i), textContent: t('frames')[i], onclick: () => { c.frame = i; panel(); show() } }))))
  if (c.style == STYLES - 1 && c.frame) b.append(el('label', { className: 'sw' }, el('span', {}, el('b', { textContent: t('over1') })), el('input', { type: 'checkbox', checked: !c.bare, onchange: e => { c.bare = !e.target.checked; show() } })))
  const arts = el('div', { className: 'arts' })
  for (let i = 0; i < STYLES; i++) {
    const last = i == STYLES - 1, bt = el('button', { 'aria-pressed': String(c.style == i), onclick: () => { if (last && !D.art) return file.click(); D.auto = false; c.style = i; panel(); show() } })
    if (last && !D.art) bt.append(el('div', { className: 'pic' }, svg(I.plus))); else { const k = el('canvas', { width: 180, height: 216 }); bt.append(k); paint({ ...dress(D), title: D.title || 'KORT', cover: { ...c, style: i } }, 180, 216, last ? D.art : null, lang()).then(x => k.getContext('2d').drawImage(x, 0, 0)) }
    bt.append(el('span', { textContent: t('styles')[i] })); arts.append(bt)
  }
  const file = el('input', { type: 'file', accept: 'image/*', hidden: true, onchange: e => e.target.files[0] && own(e.target.files[0]) })
  b.append(el('h3', { textContent: t('art') }), arts, file, el('div', { className: 'acts', style: 'margin-top:16px' }, el('button', { className: 'alt', textContent: t('dice'), onclick: () => { D.auto = false; c.seed = Math.random() * 1e6 | 0; if (c.style == STYLES - 1) c.style = Math.random() * 7 | 0; panel(); show() } }), D.art && el('button', { className: 'alt', textContent: t('ownHave'), onclick: () => file.click() })))
  b.append(el('h3', { textContent: t('colours') }), el('div', { className: 'pal' }, PALS.map((p, i) => el('button', { 'aria-pressed': String(c.pal == i), 'aria-label': `${t('colours')} ${i + 1}`, onclick: () => { D.palSet = true; c.pal = i; panel(); show() } }, [0, 1, 2, 3, 4].map(k => el('i', { style: `background:${p[k]}` }))))))
  const code = el('input', { type: 'text', id: 'code', placeholder: 'KORT1:…', 'aria-label': t('codeIn'), oninput: e => { const v = e.target.value.trim(); if (!v) return; try { const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(v.replace(/^KORT1:/, '').replace(/-/g, '+').replace(/_/g, '/')), x => x.charCodeAt(0)))), n = (x, m) => Math.max(0, Math.min(m, x | 0)); D.auto = false; D.palSet = true; D.cover = { frame: n(o.f, 1), bare: false, style: n(o.s, STYLES - 2), pal: n(o.p, PALS.length - 1), seed: n(o.d, 1e6), sub: String(o.b || '').slice(0, 60), num: String(o.n || '').slice(0, 6) }; if (o.t) { D.title = String(o.t).slice(0, 80); D.typed = true } e.target.blur(); panel(); show() } catch { if (v.length > 30) toast(t('codeBad')) } } })
  b.append(el('h3', { textContent: t('codeIn') }), el('p', { className: 'small', style: 'margin-bottom:10px', textContent: t('codeT') }), code, el('button', { className: 'alt', style: 'margin-top:10px', textContent: t('code'), onclick: async () => { const s = 'KORT1:' + btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify({ t: D.title, s: Math.min(c.style, STYLES - 2), p: c.pal, d: c.seed, b: c.sub, n: c.num, f: c.frame || 0 })))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); try { await navigator.clipboard.writeText(s); toast(t('codeOk')) } catch { code.value = s; code.select() } } }))
}

const bytes = () => D.games.reduce((n, g) => n + (!g.keep && (g.store == 'rom' || g.on) ? g.size || 0 : 0), 0)
function tabCard(b, foot, working) {
  if (!D.title.trim()) retitle(); if (!D.title.trim()) D.title = D.games[0]?.title || 'KORT'
  const forget = D.was && el('div', { style: 'margin-top:34px' }, el('button', { className: 'alt', textContent: t('forget'), disabled: working, onclick: () => say('forget', el('h2', { textContent: t('forgetQ', { t: D.title }) }), el('p', { textContent: pc ? t('forgetT') : '' }), el('div', { className: 'acts' }, el('button', { className: 'go', textContent: t('forget'), onclick: async () => { hush(); const id = D.was; if (pc) await act('forget', { id }); else { S.shelf = S.shelf.filter(x => x.id != id); keep.write(); if (droid) native('drop', { id }) } leave() } }), el('button', { className: 'alt', textContent: t('cancel'), onclick: hush }))) }))
  if (!pc) {
    b.append(el('h2', { textContent: D.title }), el('p', { style: 'margin-top:8px', textContent: count(D.games.length, lang()) }), el('p', { className: 'small', style: 'margin-top:18px', textContent: t(droid ? 'app' : 'web') }), forget || '')
    foot.append(el('button', { className: 'go', textContent: t('saveShelf'), disabled: !D.games.length, onclick: async () => { const id = D.was || [...crypto.getRandomValues(new Uint8Array(8))].map(x => x.toString(16).padStart(2, '0')).join(''), it = { id, title: D.title.trim(), games: D.games.map(({ title }) => ({ kind: 'name', store: 'name', title })), cover: D.cover, art: D.cover.style == STYLES - 1 ? D.art : null, last: Date.now() }; if (droid && it.art) { art.set(id, it.art); it.art = await native('art', { id, data: it.art }) == 'ok' ? 1 : null } S.shelf = [...S.shelf.filter(x => x.id != id), it]; if (!keep.write()) { S.shelf.at(-1).art = null; keep.write() } leave(id) } })); return
  }
  const fin = S.job.state == 'done' && S.job.kind != 'check' && D.sent
  if (fin) { b.append(el('h2', { textContent: t('done') }), S.job.total ? el('p', { style: 'margin-top:10px;font-weight:600', textContent: t('copied', { s: size(S.job.total) }) }) : '', el('p', { style: 'margin-top:10px', textContent: t(D.games.length > 1 ? 'doneMany' : 'doneT') }), el('p', { style: 'margin-top:10px', textContent: t('elsewhere') }), D.games.some(g => g.store == 'steam' && (g.on || g.kind == 'lib')) ? el('p', { style: 'margin-top:14px', textContent: t('steamlibt') }) : '', D.games.some(g => g.on && g.store != 'rom') ? el('div', { className: 'here' }, el('img', { src: driveSrc, alt: '' }), el('div', {}, el('p', { textContent: t('rmOffer') }), el('button', { className: 'alt', textContent: t('rmSee'), onclick: () => { leave(S.job.id); go('info') } }))) : ''); foot.append(el('button', { className: 'go', textContent: t('ok'), onclick: () => leave(S.job.id) })); return }
  if (working) {
    const { done = 0, total = 0, now } = S.job; b.append(el('h2', { textContent: t('working', { g: now || D.title }) }), el('div', { className: 'bar', role: 'progressbar', 'aria-valuenow': total ? Math.round(done / total * 100) : 0, 'aria-valuemin': 0, 'aria-valuemax': 100 }, el('i', { style: `transform:scaleX(${total ? done / total : 1})` })), el('p', { textContent: [total ? `${size(done)} / ${size(total)}` : '', t('keepIn')].filter(Boolean).join('. ') })); foot.append(el('button', { className: 'go', textContent: t('cancel'), onclick: () => act('cancel', {}) })); return
  }
  if (err) b.append(el('p', { className: 'err', role: 'alert', textContent: t('e_' + err) }))
  const gift = el('details', { className: 'gift', open: !!(D.note || D.giftOpen), ontoggle: e => D.giftOpen = e.target.open }, el('summary', {}, el('img', { src: giftSrc, alt: '' }), el('span', {}, el('b', { textContent: t('gift') }), el('span', { className: 'small', textContent: t('giftT') }))), el('label', { className: 'f' }, t('noteL'), el('textarea', { id: 'note', rows: 4, maxLength: 600, value: D.note, oninput: e => D.note = e.target.value })), el('label', { className: 'f' }, t('noteFrom'), el('input', { type: 'text', id: 'from', maxLength: 60, value: D.from, oninput: e => D.from = e.target.value })))
  if (D.locked) { b.append(el('p', { textContent: t('notIn') }), gift, forget || ''); foot.append(el('button', { className: 'go', textContent: t('saveCover'), onclick: saveCover })); return }
  const slots = D.was ? S.slots.filter(s => s.root == D.root) : S.slots; if (!slots.some(s => s.root == D.root)) D.root = slots[0]?.root || ''
  const s = slots.find(x => x.root == D.root)
  if (!s) b.append(el('img', { src: handSrc, alt: '', className: 'handcrop' }), el('h2', { textContent: t('slot') }), el('p', { style: 'margin-top:10px', textContent: t('slotT') }))
  else {
    b.append(...slots.map(x => el('button', { className: 'slot', 'aria-pressed': String(x.root == D.root), onclick: () => { D.root = x.root; err = ''; panel() } }, svg(I.card), el('span', {}, el('b', { textContent: `${x.label || 'SD'} (${x.root.replace(/[\\/]$/, '').split('/').pop()})` }), el('span', { className: 'small', textContent: t('free', { f: size(x.free), t: size(x.total) }) + (x.card && !D.was ? '. ' + t('has', { t: x.card.title, n: count(x.card.games.length, lang()) }) : '') })))))
    if (s.card && !D.was) { if (!s.mine) D.add = false; b.append(el('div', { className: 'chips' }, el('button', { 'aria-pressed': String(D.add), textContent: t('addTo'), onclick: () => ours(s.card, () => { D.add = true; panel() }) }), el('button', { 'aria-pressed': String(!D.add), textContent: t('over', { t: s.card.title }), onclick: () => { D.add = false; panel() } })), !D.add && el('p', { className: 'small', textContent: t(s.mine ? 'overT' : 'foreign') })) } else if (!s.card) b.append(el('p', { className: 'small', textContent: t('slotT') }))
    const n = bytes(); b.append(el('p', { className: n > s.free ? 'err' : '', style: 'margin-top:14px;font-weight:600', textContent: n > s.free ? t('e_space') + ' ' + t('need', { s: size(n) }) + '. ' + t('less') : n ? t('copies', { s: size(n) }) : D.games.some(g => !g.keep) ? t('onlyKey') : '' }))
  }
  if (s) b.append(gift); b.append(forget || '')
  foot.append(el('button', { className: 'go', textContent: t(D.was || (s?.card && D.add) ? 'makeUp' : 'make'), disabled: !s || s.busy || !D.games.length, onclick: () => write(s) }))
}
const png = async (c, a) => (await paint(dress(c), 600, Math.round(600 * S.settings.labelH / S.settings.labelW), a, lang())).toDataURL('image/png')
const newArt = () => D.artNew && D.cover.style == STYLES - 1 ? D.art : ''
async function write(s) {
  let games = D.games, was = D.was; if (!was && s.card && D.add) { was = s.card.id; games = [...s.card.games.map((g, i) => ({ ...g, keep: i + 1 })), ...D.games.map(g => ({ ...g, keep: 0 }))]; if (!D.typed) D.title = t('mix', { n: games.length }); D.games = games }
  const c = { title: D.title.trim(), games, cover: D.cover }; err = ''; D.sent = true; S.job = { state: 'work' }; panel()
  const r = await act('make', { root: s.root, id: was, title: c.title, want: games.map(g => g.keep ? { Keep: g.keep } : { Key: g.key, Full: !!g.on }), cover: D.cover, note: D.note, from: D.from, png: await png(c, D.art), art: newArt() })
  if (r != 'ok') { D.sent = false; S.job = {}; err = r; panel() } else if (was) { D.was = was; D.root = s.root }
}
async function saveCover() { const id = D.was, r = await act('cover', { id, title: D.title.trim(), cover: D.cover, note: D.note, from: D.from, png: await png(D, D.art), art: newArt() }); art.delete(id); if (r != 'ok') { err = r; return panel() } leave(id) }

// ---- printing ----
let P = new Map, url
function printing() {
  const l = list().filter(x => x != guest), b = el('div', { className: 'body', 'data-tab': 'p' }), foot = el('div', { className: 'foot' }), g = el('div', { className: 'pr' }), pages = el('div', { className: 'pages' })
  if (!P.size && l.length) P.set((cur() || l[0]).id + 'label', 1)
  for (const it of l) g.append(el('hr'), el('b', { textContent: it.title }), ...['label', 'sleeve'].map(k => el('label', {}, el('input', { type: 'checkbox', checked: P.has(it.id + k), onchange: e => { e.target.checked ? P.set(it.id + k, 1) : P.delete(it.id + k); draw() } }), t(k))))
  const num = (k, lo, hi) => el('label', { className: 'f' }, t(k == 'labelW' ? 'w' : 'h'), el('input', { type: 'number', id: k, min: lo, max: hi, step: .5, value: S.settings[k], onchange: async e => { const v = +e.target.value; if (v >= lo && v <= hi) { await settings({ [k]: v }); draw(); show() } else e.target.value = S.settings[k] } }))
  const save = el('button', { className: 'go', textContent: t('pdf') })
  b.append(el('p', { textContent: t(l.length ? 'pT' : 'pEmpty') })); if (l.length) b.append(el('div', { style: 'margin-top:16px' }, g), pages, el('h3', { textContent: t('lsize') }), el('p', { className: 'small', textContent: t('lsizeT') }), el('div', { className: 'two' }, num('labelW', 10, 24), num('labelH', 10, 32)), el('label', { className: 'f' }, t('paper'), el('select', { id: 'paper', onchange: async e => { await settings({ paper: e.target.value }); draw() } }, Object.entries({ a4: 'A4', letter: 'Letter' }).map(([k, v]) => el('option', { value: k, textContent: v, selected: S.settings.paper == k })))))
  const jobs = async () => { const o = []; for (const it of l) for (const k of ['label', 'sleeve']) if (P.has(it.id + k)) o.push({ kind: k, card: { ...dress(it), info: pc && k == 'sleeve' && it.games.length == 1 ? await infoOf(it, 0) : null }, art: await artOf(it) }); return place(o, S.settings) }
  let turnNo = 0; const draw = async () => { const n = ++turnNo, p = await jobs(), k = []; for (const x of p) k.push(await sheet(x, S.settings, lang(), 5, t('note'))); if (n != turnNo) return; pages.replaceChildren(...k); save.disabled = !p.length; save.textContent = p.length ? `${t('pdf')}, ${p.length > 1 ? t('pages', { n: p.length }) : t('page1')}` : t('pNone') }
  save.onclick = async () => { save.disabled = true; const f = await pdf(await jobs(), S.settings, lang(), t('note')); if (droid) { const d = await new Promise(r => { const x = new FileReader; x.onload = () => r(x.result.split(',')[1]); x.readAsDataURL(f) }), k = await native('pdf', { data: d }); save.disabled = false; return toast(t(k == 'ok' ? 'pdfOk' : k == 'none' ? 'pdfNo' : 'e_other')) } URL.revokeObjectURL(url); url = URL.createObjectURL(f); el('a', { href: url, download: 'KORT.pdf' }).click(); save.disabled = false }
  if (l.length) { // how the folded sleeve will look
    const it = cur() && cur() != guest ? cur() : l[0], box = el('div', { className: 'mock', 'aria-hidden': true }, el('img', { src: sleeveSrc, alt: '' })); b.insertBefore(el('div', { className: 'two mocks' }, box, el('img', { src: microSrc, alt: '', className: 'micro' })), pages)
    artOf(it).then(a => paint(dress(it), 480, 617, a, lang())).then(c => { pin(c, 480, 617, [[25, 121], [541, 152], [546, 857], [29, 804]]); box.append(el('div', { className: 'over cut' }, c)) })
  }
  if (l.length) foot.append(save)
  side(t('pTitle'), b, l.length && foot); if (l.length) draw()
}
function side(title, b, foot) { const had = $('.sheet'); const s = el('section', { className: 'sheet tall', 'aria-label': title }, el('div', { className: 'top' }, el('h2', { textContent: title }), el('button', { className: 'x', textContent: t('close'), onclick: () => go('shelf') })), b, foot || ''); if (had) s.style.animation = 'none'; $('#side').replaceChildren(s) }

// ---- settings ----
const pads = () => el('div', { className: 'ctl', 'aria-hidden': true }, el('img', { src: controllerSrc, alt: '' }), ...[['Y', 1794, 408], ['X', 1677, 522], ['B', 1910, 522], ['A', 1794, 637]].map(([c, x, y]) => el('b', { textContent: c, style: `left:${(x - 430) / 17.2}%;top:${(y - 190) / 11}%` })))
async function settings(x) { Object.assign(S.settings, x); if (!pc) return keep.write(); const r = await act('settings', { settings: S.settings }); if (r != 'ok') toast(t('e_' + (r == 'login' ? 'login' : 'other'))) }
function setup() {
  const s = S.settings, y = $('.body')?.scrollTop || 0, b = el('div', { className: 'body', 'data-tab': 's' }), sw = (k, sub) => el('label', { className: 'sw' }, el('span', {}, el('b', { textContent: t(k) }), sub && el('span', { className: 'small', textContent: t(sub) })), el('input', { type: 'checkbox', id: 's' + k, checked: !!s[k], onchange: async e => { await settings({ [k]: e.target.checked }); if (k == 'sound') click() } }))
  b.append(el('label', { className: 'f', style: 'margin:0 0 10px' }, t('lang'), el('select', { id: 'lang', onchange: async e => { await settings({ lang: e.target.value }); nav(); setup(); show(); hero() } }, Object.entries(WORDS).map(([k, v]) => el('option', { value: k, textContent: v.name, selected: lang() == k })))))
  if (pc) {
    b.append(sw('auto'), sw('login', 'loginT'), sw('covers', 'coversT'), sw('sound'), sw('intro', 'introT'), sw('carry', 'carryT'), el('div', { className: 'sofa' }, pads(), el('div', {}, el('b', { textContent: t('couch') }), el('p', { className: 'small', textContent: t('couchT') }), el('button', { className: 'alt', textContent: t(couch() ? 'couchOff' : 'couchOn'), onclick: () => sofa(!couch()) }))), el('h3', { textContent: t('romsT') }), el('ul', {}, (s.roms || []).map((r, n) => el('li', { className: 'g' }, el('div', {}, el('b', { textContent: r, style: 'overflow-wrap:anywhere' })), el('button', { className: 'ic', 'aria-label': t('rem', { g: r }), onclick: () => act('unroms', { n }) }, svg(I.x))))), el('button', { className: 'alt', style: 'margin-top:12px', textContent: t('addRoms'), onclick: () => act('pick', { what: 'roms' }) }), ...((s.extra || []).length ? [el('h3', { textContent: t('exT2') }), el('ul', {}, s.extra.map(x => el('li', { className: 'g' }, el('div', {}, el('b', { textContent: x.title }), el('span', { style: 'overflow-wrap:anywhere', textContent: x.path })), el('button', { className: 'ic', 'aria-label': t('rem', { g: x.title }), onclick: () => act('unextra', { ref: x.id }) }, svg(I.x)))))] : []),
      el('h3', { textContent: t('emu') }), el('ul', {}, el('li', { className: 'g' }, el('div', {}, el('b', { textContent: t('ra') }), el('span', { style: 'overflow-wrap:anywhere', textContent: s.emu.retroarch || t('raNo') })), el('button', { className: 'alt', textContent: t('choose'), onclick: () => act('pick', { what: 'retroarch' }) })),
        Object.entries(S.systems).sort((a, b) => a[1].name.localeCompare(b[1].name)).map(([id, y]) => { const o = s.emu.own?.[id]; return el('li', { className: 'g' }, thing({ sys: id }), el('div', {}, el('b', { textContent: y.name }), el('span', { textContent: o ? o.split(/[\\/]/).pop() : t(y.ok ? 'ready' : 'notReady') })), el('button', { className: 'alt', textContent: t(o ? 'stopUse' : 'other'), onclick: () => o ? act('unown', { sys: id }) : act('pick', { what: 'own', sys: id }) })) })),
      el('p', { className: 'small', style: 'margin:26px 0 14px', textContent: t('about', { v: S.version }) }), el('button', { className: 'alt', textContent: t('quit'), onclick: async () => { await act('quit', {}); close(); toast(t('e_offline')) } }))
  } else if (droid) b.append(sw('covers', 'coversA'), sw('sound'), sw('intro', 'introT'), el('button', { className: 'alt', style: 'margin-top:12px', textContent: t('readCard'), onclick: readCard }), el('p', { className: 'small', style: 'margin-top:20px', textContent: t('app') }))
  else b.append(sw('sound'), el('p', { className: 'small', style: 'margin-top:20px', textContent: t('web') }))
  side(t('set'), b); b.scrollTop = y
}

// ---- getting around ----
function nav() { document.documentElement.lang = lang(); $('nav').replaceChildren(...[['wall', 'shelf'], ['make', 'neu'], ['print', 'print'], ['set', 'set']].map(([m, k]) => el('button', { textContent: t(k), 'aria-current': mode == m ? 'page' : null, onclick: () => go(m) }))) }
function go(m) { hush(); if (m == 'make') return make(); D = null; mode = m; nav(); frameView(); turn(false); if (m == 'print') printing(); else if (m == 'set') setup(); else if (m == 'info') details(); else if (m == 'card') { said = ''; onq = ''; manage() } else $('#side').replaceChildren(); show().then(() => { if (mode == 'wall') wall() }); hero() }
function toast(s) { const e = $('#toast'); e.textContent = s; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => e.hidden = true, 4200) }
function step(d) { const l = list(), i = l.findIndex(x => x.id == sel) + d; if (mode != 'shelf' || !l[i]) return; sel = l[i].id; turn(false); show(); hero(); click1() }
const click1 = () => couch() && tick()
function move(d) { const m = [...document.querySelectorAll('#say:not([hidden]) ' + (saying == 'pick' ? '.menu button:not([hidden])' : 'button'))]; if (!m.length) return step(Math.sign(d)); if (rolling) return; const i = m.indexOf(document.activeElement); m[Math.max(0, Math.min(m.length - 1, i + d))].focus() }
const cols = () => 1
addEventListener('keydown', e => {
  if (e.target.matches('input,select,textarea')) { if (e.key == 'Escape') e.target.blur(); return } if (e.ctrlKey || e.altKey || e.metaKey) return
  if (e.key == 'Escape') { goBack() }
  else if (e.key == 'F11' && pc) { e.preventDefault(); sofa(!couch()) }
  else if (e.key == 'r' && saying == 'pick') $('.die').click()
  else if (saying && /^[1-9]$/.test(e.key) && $('.menu')) $('.menu').children[e.key - 1]?.click()
  else if (e.key == 'ArrowDown' && mode == 'shelf' && !saying && cur()) go('wall')
  else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key) && (saying || (mode == 'shelf' && e.key.length > 8))) { e.preventDefault(); move({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols(), ArrowDown: cols() }[e.key]) }
  else if (e.key == 'Enter' && mode == 'shelf' && !saying && document.activeElement == document.body) { e.preventDefault(); cur() ? start(cur()) : make() } // otherwise the same press would also choose the first game
})
// controller: A chooses, B goes back, X rolls the die, Y opens the details, Start is couch mode
const spots = () => [...document.querySelectorAll(saying ? '#say button:not(:disabled)' : mode == 'wall' ? '#wall button' : '#side button:not(:disabled):not([hidden]),#side input:not(:disabled),#side select,#side summary')].filter(e => e.offsetParent)
function hop(dx, dy) { // to the nearest thing in that direction
  const l = spots(), a = document.activeElement; if (!l.includes(a)) return l[0]?.focus(); const r = a.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; let best, far = 1e9
  for (const e of l) { if (e == a) continue; const q = e.getBoundingClientRect(), u = q.x + q.width / 2 - x, v = q.y + q.height / 2 - y, along = u * dx + v * dy, off = Math.abs(u * dy) + Math.abs(v * dx); if (along > 6 && along + off * 2.4 < far) { far = along + off * 2.4; best = e } } best?.focus(); best?.scrollIntoView({ block: 'nearest' })
}
const goBack = () => { if (rolling) return; if (saying) { const c = cur(), b = [...document.querySelectorAll('#say button')].find(x => x.textContent == t('close')) || $('#say .go'); saying == 'pick' || saying == 'letter' ? b?.click() : hush(); void c } else if (mode == 'make') { if (S.job.state != 'work') leave(D.was) } else if (mode != 'shelf') go('shelf') }
function press(k) {
  const d = { l: [-1, 0], r: [1, 0], u: [0, -1], d: [0, 1] }[k]; if (!$('#boot').hidden) return $('#boot').end?.()
  if (d) { if (rolling) return; if (!saying && mode == 'shelf') { if (d[0]) step(d[0]); else if (d[1] > 0 && cur()) go('wall'); else if (cur()) { turn(!back); hero() } } else if (saying == 'pick' && d[0]) move(d[0]); else hop(...d) }
  else if (k == 'a') { if (!saying && mode == 'shelf') cur() ? start(cur()) : make(); else if (spots().includes(document.activeElement)) document.activeElement.click(); else spots()[0]?.focus() }
  else if (k == 'b') goBack()
  else if (k == 'x') { const c = cur(); if (saying == 'pick') $('.die').click(); else if (!saying && mode == 'shelf' && c?.games.length > 1) pickOf(c).then(() => $('.die')?.click()) }
  else if (k == 'y') { if (!saying && mode == 'shelf' && cur() && pc) go('info') }
  else if (k == 's' && pc) sofa(!couch())
}
let pad = {}, held = {}; setInterval(() => {
  const g = document.hasFocus() && [...(navigator.getGamepads?.() || [])].find(Boolean); document.body.classList.toggle('held', !!g); if (!g) return
  const b = i => g.buttons[i]?.pressed, n = { l: b(14) || g.axes[0] < -.6, r: b(15) || g.axes[0] > .6, u: b(12) || g.axes[1] < -.6, d: b(13) || g.axes[1] > .6, a: b(0), b: b(1), x: b(2), y: b(3), s: b(9) }, now = performance.now()
  for (const k in n) { if (!n[k]) { held[k] = 0; continue } if (!pad[k]) { press(k); held[k] = now + 420 } else if ('lrud'.includes(k) && now > held[k]) { press(k); held[k] = now + 130 } } pad = n
}, 40)
addEventListener('resize', () => { frameView(); hero() })

async function listen() {
  let first = true, lost = 0
  for (;;) {
    try {
      const n = await (await call('/api/state?v=' + (first ? '' : S.v))).json(), o = S; lost = 0; if (!first && n.v == o.v) continue
      const before = n.settings; if (D?.sent === undefined && mode == 'make' && o.job.seen) n.job.seen = o.job.seen; S = n; S.settings = { ...o.settings, ...before }
      for (const id of art.keys()) if (!n.shelf.some(x => x.id == id)) art.delete(id)
      if (first) { first = false; nav(); frameView(); await show(); hero(); if (n.scene.n && Date.now() - performance.timeOrigin < 20000) scene(n.scene); continue }
      if (D?.sent && n.job.state != 'work' && n.job.state != 'done' && o.job.state == 'work') { err = n.job.state; D.sent = false; if (D.was) { const s = n.slots.find(x => x.root == D.root); if (s?.card?.id == D.was) { const now = s.card.games.map((g, i) => ({ ...g, keep: i + 1 })); D.games = [...now, ...D.games.filter(g => !g.keep)] } } }
      if (D?.was && !D.sent) { const s = n.slots.find(x => x.card?.id == D.was); D.locked = !(s && s.mine); if (s) D.root = s.root }
      if (n.scene.n != o.scene.n) { await scene(n.scene); if (mode == 'make') panel() } else if (mode == 'make') { if (tab == 3 || JSON.stringify(n.slots) != JSON.stringify(o.slots)) panel() } else { await show(); hero() }
      if (mode == 'info') { if (n.job.state != 'work' && (o.job.state == 'work' || n.job.seq != o.job.seq) && (n.job.kind != 'make' || taking)) { const off = taking; taking = false; said = off ? t(n.job.state == 'done' ? 'offDone' : 'e_' + n.job.state) : n.job.kind == 'remove' ? t(n.job.state == 'done' ? 'rmDone' : 'e_' + n.job.state) : n.job.state == 'done' ? '' : t('e_' + n.job.state); if (said) { const b = $('.body'); if (b) b.scrollTop = 0 } details(1) } else if (n.playing != o.playing || JSON.stringify(n.slots) != JSON.stringify(o.slots)) details(1); else drawDetails() }
      if (n.playing && n.playing != o.playing && n.scene.n == o.scene.n) { const c = list().find(x => x.id == n.playing); if (c) wear(c, n.playingGame) }
      if (mode == 'set' && !document.activeElement?.matches('input,select')) setup()
    } catch (e) { if (typeof e == 'object' && !(e instanceof TypeError)) console.error(e); if (++lost == 3) toast(t('e_offline')); await new Promise(r => setTimeout(r, Math.min(5000, 400 * lost))) }
  }
}
$('.logo').onclick = e => { e.currentTarget.blur(); if (mode != 'make') go('shelf') }
ready.then(() => document.fonts.load('800 40px Archivo')).then(() => document.fonts.ready).then(async () => {
  await Promise.all(['expanded', 'extra-condensed', 'normal'].map(w => document.fonts.load(`800 ${w} 20px Archivo`, 'Ağ'))); booted = true
  if (pc) { history.replaceState(null, '', location.pathname + location.hash); listen() } else { keep.read(); if (location.hash.startsWith('#shelf=')) { try { const h = location.hash, l = await shelfFrom(h); mode = addShelf(l); fromPc = h.slice(7) } catch { } history.replaceState(null, '', location.pathname) } nav(); frameView(); await show(); hero() }
  document.body.dataset.ready = 1
})
window.KORT = { manage: () => go('card'), busy(done, total, now) { if (!cardBusy) return; cardBusy = { done, total, now }; if (mode == 'card') manage() }, answer(id, v) { waits.get(id)?.(v); waits.delete(id) }, card: cardHere, async shelf(d) { try { const l = await shelfFrom('#shelf=' + d); hush(); D = null; go(addShelf(l)) } catch { } }, back() { if (rolling) return; if (!$('#boot').hidden) return $('#boot').end?.(); if (saying || mode != 'shelf') goBack(); else KortApp.leave() },
  ST, sofa, get S() { return S }, get mode() { return mode } }
