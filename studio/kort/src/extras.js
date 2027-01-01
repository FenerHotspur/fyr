// The little show when a card goes in, its sounds, and the code a phone can read.
import qrcode from 'qrcode-generator'
import { PALS, STYLES } from './cover.js'

// ---- sounds, made from waves; every kind of console has its own ----
const FAMILY = { nes: 'chip', sms: 'chip', a26: 'chip', a78: 'chip', pce: 'chip', gb: 'chip', gbc: 'chip', gba: 'bell', gg: 'chip', ngp: 'chip', ws: 'chip', lynx: 'chip', nds: 'bell', vb: 'bell', snes: 'bell', n64: 'bell', md: 'metal', s32x: 'metal', segacd: 'air', saturn: 'air', dc: 'air', ps1: 'air', psp: 'air' }
const SOUND = { // wave, notes (half tones above A3), step between them, length, loudness
  chip: ['square', [3, 10, 15, 22, 27], .075, .2, .045], metal: ['sawtooth', [-9, 3, 10, 15], .11, .45, .05], bell: ['sine', [10, 17, 22, 29, 26], .12, .9, .09], air: ['triangle', [-9, -2, 3, 7, 14], .2, 1.7, .08], warm: ['triangle', [3, 10, 19, 15], .15, 1.1, .1]
}
export function jingle(ac, sys) {
  const [wave, notes, step, len, v] = SOUND[FAMILY[sys] || 'warm'], out = ac.createGain(), lp = ac.createBiquadFilter(), now = ac.currentTime + .05; lp.frequency.value = wave == 'sawtooth' ? 1800 : 5200; out.connect(lp).connect(ac.destination)
  notes.forEach((n, i) => { const o = ac.createOscillator(), g = ac.createGain(), at = now + i * step, l = len * (i == notes.length - 1 ? 1.6 : 1); o.type = wave; o.frequency.value = 220 * 2 ** (n / 12); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + .012); g.gain.exponentialRampToValueAtTime(.0001, at + l); o.connect(g).connect(out); o.start(at); o.stop(at + l + .05); if (wave == 'sine') { const p = ac.createOscillator(), q = ac.createGain(); p.frequency.value = o.frequency.value * 3.01; q.gain.setValueAtTime(v * .25, at); q.gain.exponentialRampToValueAtTime(.0001, at + l * .4); p.connect(q).connect(out); p.start(at); p.stop(at + l) } })
}

// boot: the colours of the cover open up, the cartridge comes forward. Any key or click skips it.
export function boot(box, pal, canvas, title) {
  const p = PALS[pal] || PALS[0]; box.replaceChildren(); box.hidden = false
  const ring = (c, d) => { const e = document.createElement('i'); e.style.background = c; box.append(e); return e.animate([{ clipPath: 'circle(0% at 50% 50%)' }, { clipPath: 'circle(76% at 50% 50%)' }], { duration: 620, delay: d, easing: 'cubic-bezier(.3,0,.1,1)', fill: 'both' }) }
  ring(p[2], 0); ring(p[1], 110); ring(p[0], 230)
  const k = document.createElement('canvas'), h = document.createElement('b'); k.width = canvas.width; k.height = canvas.height; k.getContext('2d').drawImage(canvas, 0, 0); h.textContent = title; h.style.color = p[3]; box.append(k, h)
  k.animate([{ transform: 'translateY(60vh) rotate(-7deg) scale(.8)' }, { transform: 'none', offset: .7, easing: 'ease-out' }, { transform: 'scale(1.04)' }], { duration: 1750, delay: 260, easing: 'cubic-bezier(.15,.9,.25,1)', fill: 'both' })
  h.animate([{ opacity: 0, transform: 'translateY(24px)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 780, easing: 'ease-out', fill: 'both' })
  return new Promise(ok => { let t; const end = () => { clearTimeout(t); removeEventListener('keydown', skip, true); box.onclick = null; box.animate([{ opacity: 1 }, { opacity: 0 }], 280).onfinish = () => { box.hidden = true; box.replaceChildren() }; ok() }, skip = e => { e.stopPropagation(); e.preventDefault(); end() }; t = setTimeout(end, 2250); box.onclick = end; addEventListener('keydown', skip, true); box.end = end })
}

// ---- the shelf in a link. It stands behind the #, so it goes from this screen to the phone and to no server. ----
const b64 = b => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const pipe = async (b, s) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(s)).arrayBuffer())
export async function shelfLink(site, list) {
  for (const most of [200, 40, 15, 6, 3, 0]) for (const cards of most ? [list] : [list, list.slice(0, 40), list.slice(0, 20)]) {
    const s = JSON.stringify(cards.map(c => [c.id, c.title, c.cover.style == STYLES - 1 ? c.cover.seed % 7 : c.cover.style, c.cover.pal, c.cover.seed, c.cover.frame || 0, c.cover.sub, c.cover.num, c.games.length, c.games.slice(0, most).map(g => g.title)])), u = site + '#shelf=' + b64(await pipe(new TextEncoder().encode(s), new CompressionStream('deflate-raw')))
    if (u.length < 1900) return { url: u, n: cards.length }
  }
}
export async function shelfFrom(hash) {
  const raw = Uint8Array.from(atob(hash.slice(7).replace(/-/g, '+').replace(/_/g, '/')), x => x.charCodeAt(0)), a = JSON.parse(new TextDecoder().decode(await pipe(raw, new DecompressionStream('deflate-raw')))), n = (x, m) => Math.max(0, Math.min(m, x | 0)), s = (x, m) => String(x ?? '').slice(0, m)
  return a.slice(0, 300).filter(c => /^[0-9a-f]{16}$/.test(c[0])).map(([id, title, st, pal, seed, frame, sub, num, count, games]) => { const g = (Array.isArray(games) ? games : []).slice(0, 200).map(t => ({ kind: 'name', store: 'name', title: s(t, 120) })); while (g.length < n(count, 200)) g.push({ kind: 'name', store: 'name', title: '…' }); return { id, title: s(title, 80), pc: true, art: null, last: 0, cover: { style: n(st, STYLES - 2), pal: n(pal, PALS.length - 1), seed: n(seed, 1e6), frame: n(frame, 1), sub: s(sub, 60), num: s(num, 6), bare: false }, games: g.length ? g : [{ kind: 'name', store: 'name', title: s(title, 80) }] } })
}
export function code(text, px = 8) {
  const q = qrcode(0, 'L'); q.addData(text); q.make(); const n = q.getModuleCount(), k = document.createElement('canvas'), c = k.getContext('2d'); k.width = k.height = (n + 8) * px; c.fillStyle = '#fff'; c.fillRect(0, 0, k.width, k.height); c.fillStyle = '#10161e'
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) c.fillRect((x + 4) * px, (y + 4) * px, px, px); return k
}
