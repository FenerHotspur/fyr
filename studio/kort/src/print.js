// A4 or Letter in real size: labels for the card, and a paper sleeve to cut out and fold.
import { face, load, PALS, count } from './cover.js'
const PX = 300 / 25.4
export const PAPER = { a4: [210, 297], letter: [215.9, 279.4] }
const SLEEVE = { w: 28, h: 36, s: 3.6, flap: 7 } // fits an SD card (24 × 32 × 2.1) or a microSD in its adapter

export const sizeOf = (kind, set) => kind == 'sleeve' ? [SLEEVE.w * 2 + SLEEVE.s + SLEEVE.flap, SLEEVE.h + SLEEVE.s + SLEEVE.flap] : [set.labelW, set.labelH]

function wrap(c, s, w) { const o = []; let l = ''; for (const x of s.split(' ')) { const n = l ? l + ' ' + x : x; if (c.measureText(n).width > w && l) { o.push(l); l = x } else l = n } if (l) o.push(l); return o }

function sleeve(c, card, img, lang) {
  const { w, h, s, flap } = SLEEVE, p = PALS[card.cover.pal] || PALS[0], b = 1
  c.fillStyle = p[0]; c.fillRect(-b, -b, w * 2 + s + b, h + b); c.fillRect(0, h - .01, w, s + flap) // colour runs over the edge, so a crooked cut shows no white
  face(c, w, h, card, img, lang)
  c.save(); c.translate(w + s, 0); c.fillStyle = p[3]; c.textBaseline = 'alphabetic'
  let y = 5; c.font = '800 semi-condensed 3.1px Archivo'; for (const l of wrap(c, card.title, w - 5).slice(0, 3)) { c.fillText(l, 2.5, y); y += 3.5 }
  const g = card.games, fit = Math.floor((h - y - 4) / 2.1); c.font = '500 semi-condensed 1.65px Archivo'; y += 1
  if (g.length > 1) g.slice(0, g.length > fit ? fit - 1 : fit).forEach((e, i) => { let t = `${i + 1}  ${e.title}`; while (c.measureText(t).width > w - 5) t = t.slice(0, -2).trimEnd() + '…'; c.fillText(t, 2.5, y); y += 2.1 })
  if (card.info) { // the back of the box, in small print
    const i = card.info, m = [i.year, i.by, i.genre].filter(Boolean).join(', '); c.font = '600 semi-condensed 1.65px Archivo'; for (const l of wrap(c, m, w - 5).slice(0, 2)) { c.fillText(l, 2.5, y); y += 2.1 } y += .7; c.font = '500 semi-condensed 1.6px Archivo'; const L = wrap(c, i.text, w - 5), f = Math.max(0, Math.floor((h - y - 5) / 2.05)); L.slice(0, f).forEach((l, n) => { c.fillText(n == f - 1 && L.length > f ? l.replace(/\s?\S*$/, '…') : l, 2.5, y); y += 2.05 }) }
  if (g.length > fit) c.fillText('+ ' + count(g.length - fit + 1, lang), 2.5, y)
  c.font = '800 expanded 2px Archivo'; c.fillText('KORT', 2.5, h - 2); c.restore()
  c.save(); c.translate(w + s / 2, h / 2); c.rotate(Math.PI / 2); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = p[3]; let z = 2.1; c.font = `800 semi-condensed ${z}px Archivo`; z *= Math.min(1, (h - 4) / c.measureText(card.title).width); c.font = `800 semi-condensed ${z}px Archivo`; c.fillText(card.title, 0, .1); c.restore()
  // folds: short dashes outside the picture and thin lines on it
  c.strokeStyle = p[3]; c.lineWidth = .1; c.setLineDash([.8, .8]); c.globalAlpha = .6; c.beginPath(); for (const x of [w, w + s]) { c.moveTo(x, 0); c.lineTo(x, h) } for (const q of [h, h + s]) { c.moveTo(0, q); c.lineTo(w, q) } c.stroke(); c.globalAlpha = 1
  c.strokeStyle = '#888'; c.beginPath(); c.moveTo(w * 2 + s, 0); c.lineTo(w * 2 + s, h); c.stroke(); c.setLineDash([])
  c.lineWidth = .12; c.strokeStyle = '#999'; c.beginPath(); c.moveTo(w * 2 + s, 0); c.lineTo(w * 2 + s + flap, 3); c.lineTo(w * 2 + s + flap, h - 3); c.lineTo(w * 2 + s, h); c.lineTo(w, h); c.lineTo(w, h + s + flap); c.lineTo(0, h + s + flap); c.lineTo(0, h); c.stroke()
}

export function place(list, set) { // → pages of {it, x, y}
  const [PW, PH] = PAPER[set.paper] || PAPER.a4, M = 10, G = 5, pages = [[]]; let x = M, y = M, row = 0
  for (const it of list) { const [w, h] = sizeOf(it.kind, set); if (x + w > PW - M) { x = M; y += row + G; row = 0 } if (y + h > PH - M - 6) { pages.push([]); x = y = M; row = 0 } pages.at(-1).push({ it, x, y, w, h }); x += w + G; row = Math.max(row, h) }
  return pages.filter(p => p.length)
}
export async function sheet(page, set, lang, scale, note) {
  const [PW, PH] = PAPER[set.paper] || PAPER.a4, k = document.createElement('canvas'); k.width = Math.round(PW * scale); k.height = Math.round(PH * scale)
  const c = k.getContext('2d'); c.scale(scale, scale); c.fillStyle = '#fff'; c.fillRect(0, 0, PW, PH)
  for (const { it, x, y, w, h } of page) {
    const img = await load(it.art); c.save(); c.translate(x, y)
    if (it.kind == 'sleeve') sleeve(c, it.card, img, lang)
    else { face(c, w, h, it.card, img, lang); c.strokeStyle = '#777'; c.lineWidth = .1; c.beginPath(); for (const [a, b, q, v] of [[0, 0, -1, -1], [w, 0, 1, -1], [0, h, -1, 1], [w, h, 1, 1]]) { c.moveTo(a + q * .6, b); c.lineTo(a + q * 2.3, b); c.moveTo(a, b + v * .6); c.lineTo(a, b + v * 2.3) } c.stroke() }
    c.restore()
  }
  c.fillStyle = '#555'; c.font = '500 normal 2.6px Archivo'; c.textBaseline = 'alphabetic'; c.fillText(note, 10, PH - 6); c.strokeStyle = '#555'; c.lineWidth = .2; c.beginPath(); c.moveTo(PW - 60, PH - 7); c.lineTo(PW - 10, PH - 7); for (const q of [PW - 60, PW - 10]) { c.moveTo(q, PH - 8); c.lineTo(q, PH - 6) } c.stroke(); c.textAlign = 'right'; c.fillText('50 mm', PW - 62, PH - 6.1)
  return k
}
export async function pdf(pages, set, lang, note) {
  const [PW, PH] = PAPER[set.paper] || PAPER.a4, pt = v => (v * 72 / 25.4).toFixed(2), enc = new TextEncoder, parts = [], at = []; let n = 0
  const put = s => { const b = typeof s == 'string' ? enc.encode(s) : s; parts.push(b); n += b.length }, obj = (i, s, d) => { at[i] = n; put(`${i} 0 obj\n${s}`); if (d) { put('\nstream\n'); put(d); put('\nendstream') } put('\nendobj\n') }
  put('%PDF-1.4\n'); obj(1, '<</Type/Catalog/Pages 2 0 R/ViewerPreferences<</PrintScaling/None>>>>'); obj(2, `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => 3 + i * 3 + ' 0 R').join(' ')}]>>`)
  for (let i = 0; i < pages.length; i++) {
    const k = await sheet(pages[i], set, lang, PX, note), j = new Uint8Array(await (await new Promise(r => k.toBlob(r, 'image/jpeg', .94))).arrayBuffer()), a = 3 + i * 3, s = enc.encode(`q ${pt(PW)} 0 0 ${pt(PH)} 0 0 cm /I Do Q`)
    obj(a, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${pt(PW)} ${pt(PH)}]/Contents ${a + 1} 0 R/Resources<</XObject<</I ${a + 2} 0 R>>>>>>`); obj(a + 1, `<</Length ${s.length}>>`, s)
    obj(a + 2, `<</Type/XObject/Subtype/Image/Width ${k.width}/Height ${k.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${j.length}>>`, j); k.width = 0
  }
  const x = n, m = at.length; put(`xref\n0 ${m}\n0000000000 65535 f \n${at.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${m}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`)
  return new Blob(parts, { type: 'application/pdf' })
}
