// The covers. All of it is drawn here from a few numbers: style, colours, seed. Nothing is taken from a real game's artwork.
export const PALS = [
  ['#1d2a3a', '#d94f28', '#f3a712', '#f4ead5', '#7fb7be'],
  ['#10312b', '#1f7a5c', '#f2c14e', '#f5efe0', '#e4572e'],
  ['#2b1b3d', '#7b3fa0', '#ff6f91', '#ffe8d6', '#ffc75f'],
  ['#0c2340', '#1768ac', '#06bee1', '#eef6f8', '#ffb400'],
  ['#3a1512', '#b23a2e', '#f08a4b', '#fbe6cf', '#3f83b5'],
  ['#14213d', '#3d5a80', '#98c1d9', '#f1f5f2', '#ee6c4d'],
  ['#22301c', '#5a7d3a', '#c8d96f', '#f4f3dc', '#d1495b'],
  ['#1b1b1e', '#55555c', '#a9a9b0', '#f2f2f0', '#ff3d2e'],
  ['#3b1c32', '#a0325a', '#f26a8d', '#fff0ea', '#46b5a7'],
  ['#102e3c', '#147d83', '#7ad3c5', '#fdf6e3', '#ff8552'],
  ['#1c1012', '#e4252c', '#ff8a5c', '#fff3ec', '#ffc53d'],
  ['#0c1b22', '#0aa3c2', '#ff5148', '#f2fbfd', '#ffd23f'],
]
export const STYLES = 8 // the last one is the owner's own picture

export function rng(s) { let a = (s * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))
export const mix = (a, b, t) => { const x = hex(a), y = hex(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('') }

const art = [
  // 0 horizon: a low sun behind ridges
  (c, W, H, p, r) => {
    const g = c.createLinearGradient(0, 0, 0, H * .7); g.addColorStop(0, p[0]); g.addColorStop(.55, p[1]); g.addColorStop(1, p[2]); c.fillStyle = g; c.fillRect(0, 0, W, H)
    c.fillStyle = mix(p[3], p[0], .2); for (let i = 0; i < 60; i++) { c.globalAlpha = r() * .7; const s = W * (.002 + r() * .003); c.fillRect(r() * W, r() * H * .3, s, s) } c.globalAlpha = 1
    const x = W * (.3 + r() * .4), y = H * (.34 + r() * .08), R = W * (.2 + r() * .1)
    const h = c.createRadialGradient(x, y, R * .9, x, y, R * 2.4); h.addColorStop(0, p[3] + '66'); h.addColorStop(1, p[3] + '00'); c.fillStyle = h; c.fillRect(0, 0, W, H)
    c.fillStyle = p[3]; c.beginPath(); c.arc(x, y, R, 0, 7); c.fill()
    for (let k = 0; k < 5; k++) {
      const b = H * (.44 + k * .075), a = H * (.1 - k * .009), q = [r() * 6, r() * 6, r() * 6], n = 1.2 + r() * 1.6
      c.fillStyle = mix(mix(p[2], p[1], Math.min(1, k * .5)), p[0], k / 4.4); c.beginPath(); c.moveTo(0, H)
      for (let i = 0; i <= 160; i++) { const t = i / 160, m = Math.sin(t * 6.3 * n + q[0]) * .5 + Math.abs(Math.sin(t * 13 * n + q[1])) * .35 + Math.sin(t * 41 + q[2]) * .09; c.lineTo(t * W, b - a * m) }
      c.lineTo(W, H); c.fill()
    }
  },
  // 1 speed: beams from one point
  (c, W, H, p, r) => {
    c.fillStyle = p[0]; c.fillRect(0, 0, W, H)
    const x = W * (.1 + r() * .8), y = H * (.22 + r() * .25), n = 26, col = [p[1], p[2], p[0], p[4], p[0], p[3]]
    let a = r() * 6.28; const end = a + 6.28
    while (a < end) { const w = 6.28 / n * (.35 + r() * 1.3); c.fillStyle = col[r() * col.length | 0]; c.beginPath(); c.moveTo(x, y); c.arc(x, y, H * 1.6, a, a + w); c.fill(); a += w }
    const g = c.createRadialGradient(x, y, 0, x, y, H * .9); g.addColorStop(0, p[3]); g.addColorStop(.09, p[3]); g.addColorStop(.1, p[3] + '55'); g.addColorStop(.35, p[3] + '00'); c.fillStyle = g; c.fillRect(0, 0, W, H)
  },
  // 2 orbit: a planet with rings and moons
  (c, W, H, p, r) => {
    const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, mix(p[0], '#000000', .35)); g.addColorStop(1, p[0]); c.fillStyle = g; c.fillRect(0, 0, W, H)
    c.fillStyle = p[3]; for (let i = 0; i < 140; i++) { c.globalAlpha = r() ** 2; const s = W * (.002 + r() * .005); c.beginPath(); c.arc(r() * W, r() * H, s, 0, 7); c.fill() } c.globalAlpha = 1
    const x = W * (.35 + r() * .3), y = H * .36, R = W * (.25 + r() * .07), tilt = -.5 + r() * .9
    const ring = front => { c.save(); c.translate(x, y); c.rotate(tilt); for (let i = 0; i < 7; i++) { c.strokeStyle = [p[2], p[4], p[3], p[1]][i % 4]; c.lineWidth = W * (.006 + ((i * 7 + 3) % 5) * .004); c.beginPath(); c.ellipse(0, 0, R * (1.3 + i * .11), R * (.3 + i * .028), 0, front ? 0 : Math.PI, front ? Math.PI : 6.2832); c.stroke() } c.restore() }
    ring(false)
    c.save(); c.beginPath(); c.arc(x, y, R, 0, 7); c.clip(); c.translate(x, y); c.rotate(tilt)
    for (let i = -8; i < 9; i++) { c.fillStyle = [p[1], p[2], mix(p[1], p[2], .5), mix(p[1], p[0], .3)][(i + 8 + (r() * 2 | 0)) % 4]; c.beginPath(); c.ellipse(0, i * R / 7, R * 1.3, R / 5.5, 0, 0, 7); c.fill() }
    c.restore(); const s = c.createRadialGradient(x - R * .45, y - R * .5, R * .2, x - R * .2, y - R * .2, R * 1.45); s.addColorStop(0, '#ffffff44'); s.addColorStop(.4, '#00000000'); s.addColorStop(1, '#000000cc'); c.fillStyle = s; c.beginPath(); c.arc(x, y, R * 1.004, 0, 7); c.fill()
    ring(true)
  },
  // 3 city: blocks seen from above
  (c, W, H, p, r) => {
    const g = c.createLinearGradient(0, 0, 0, H * .8); g.addColorStop(0, p[4]); g.addColorStop(1, p[3]); c.fillStyle = g; c.fillRect(0, 0, W, H)
    const a = W / 7, b = a * .5, q = (f, ...z) => { c.fillStyle = f; c.beginPath(); z.forEach(([x, y]) => c.lineTo(x, y)); c.fill() }
    for (let s = -2; s < 24; s++) for (let i = -6; i < 7; i++) {
      if ((s + i) & 1) continue
      const x = W / 2 + i * a, y = H * .32 + s * b, h = a * (.3 + r() ** 2 * 3.6), t = y - h, k = [p[1], p[2], p[0], mix(p[1], p[3], .3)][r() * 4 | 0], L = mix(k, p[0], .25), D = mix(k, p[0], .62)
      q(mix(k, p[3], .38), [x, t - b], [x + a, t], [x, t + b], [x - a, t]); q(L, [x - a, t], [x, t + b], [x, y + b], [x - a, y]); q(D, [x + a, t], [x, t + b], [x, y + b], [x + a, y])
      if (r() > .3) for (let v = .3 * a; v < h - .1 * a; v += .32 * a) for (let u = .2; u < .9; u += .3) if (r() > .35) { const e = a * .15, f = a * .17, yy = t + v; q(p[2] === k ? p[3] : p[2], [x - a + u * a, yy + u * b], [x - a + u * a + e, yy + u * b + e / 2], [x - a + u * a + e, yy + u * b + e / 2 + f], [x - a + u * a, yy + u * b + f]) }
    }
  },
  // 4 maze of arcs
  (c, W, H, p, r) => {
    c.fillStyle = p[1]; c.fillRect(0, 0, W, H); const n = 5 + (r() * 3 | 0), s = W / n
    for (let y = -1; y * s < H; y++) for (let x = 0; x < n; x++) {
      c.save(); c.translate((x + .5) * s, (y + .5) * s); c.rotate((r() * 2 | 0) * Math.PI / 2); c.beginPath(); c.rect(-s / 2 - .5, -s / 2 - .5, s + 1, s + 1); c.clip()
      for (const [k, w, f] of [[0, .62, p[0]], [1, .4, p[2]], [2, .14, p[3]]]) { c.strokeStyle = f; c.lineWidth = s * w; for (const q of [-1, 1]) { c.beginPath(); c.arc(q * s / 2, q * s / 2, s / 2, 0, 7); c.stroke() } }
      c.restore()
    }
    for (let i = 0; i < 3; i++) { const x = ((r() * n | 0) + .5) * s, y = ((r() * n * .6 | 0) + 1) * s; c.fillStyle = p[4]; c.beginPath(); c.arc(x, y, s * .2, 0, 7); c.fill(); c.fillStyle = p[3]; c.beginPath(); c.arc(x - s * .05, y - s * .05, s * .06, 0, 7); c.fill() }
  },
  // 5 a creature made of blocks; every seed is another one
  (c, W, H, p, r) => {
    c.fillStyle = p[2]; c.fillRect(0, 0, W, H); const s = W / 24
    for (let y = 0; y * s < H; y++) for (let x = 0; x < 24; x++) if ((x + y) % 2 && r() > y / 46) { c.fillStyle = mix(p[2], p[1], .18 + y / 60); c.fillRect(x * s, y * s, s + .5, s + .5) }
    const n = 7, m = 11, u = W * .76 / (n * 2 - 1), ox = W * .12, oy = H * .13, on = []
    for (let y = 0; y < m; y++) { on[y] = []; for (let x = 0; x < n; x++) { const d = Math.hypot((n - 1 - x) / n, (y - m * .48) / (m * .56)); on[y][x] = r() > d * d * 1.02 } }
    const at = (x, y) => on[y] && on[y][x < n ? x : 2 * n - 2 - x]
    for (const [dx, dy, f] of [[.35, .35, p[0] + '55'], [0, 0, null]]) for (let y = 0; y < m; y++) for (let x = 0; x < 2 * n - 1; x++) if (at(x, y)) { const edge = !at(x, y - 1); c.fillStyle = f || (edge ? mix(p[1], p[3], .35) : !at(x, y + 1) ? mix(p[1], p[0], .45) : p[1]); c.fillRect(ox + (x + dx) * u, oy + (y + dy) * u, u + .6, u + .6) }
    const ey = m * .36 | 0; for (const x of [n - 3, n + 1]) { c.fillStyle = p[3]; c.fillRect(ox + x * u, oy + ey * u, u, u * 2); c.fillStyle = p[0]; c.fillRect(ox + x * u, oy + (ey + 1) * u, u, u) }
  },
  // 6 waves: lines that bend around something unseen
  (c, W, H, p, r) => {
    c.fillStyle = p[3]; c.fillRect(0, 0, W, H); const n = 34, b = [...Array(3)].map(() => [r() * W, H * (.12 + r() * .45), W * (.13 + r() * .16), r() > .5 ? 1 : -1])
    for (let i = -6; i < n + 8; i++) { c.fillStyle = i % 9 == 4 ? p[1] : i % 9 == 0 ? p[4] : p[0]; c.beginPath(); const e = []; for (let k = 0; k <= 120; k++) { const x = k / 120 * W, y = i / n * H; let d = 0; for (const [bx, by, br, q] of b) d += q * br * .62 * Math.exp(-((x - bx) ** 2 + (y - by) ** 2) / (2 * br * br)) * ((y - by) / br + .4); e.push([x, y + d + Math.sin(x / W * 6.28 + i * .1) * H * .008]) } const t = H / n * .5; e.forEach(([x, y]) => c.lineTo(x, y)); e.reverse().forEach(([x, y]) => c.lineTo(x, y + t)); c.fill() }
  },
]

// Poster lettering: every line fills the width. Archivo has a width axis, so short words get wide letters and long ones narrow letters.
const WIDTHS = ['expanded', 'semi-expanded', 'normal', 'semi-condensed', 'condensed', 'extra-condensed']
export function lettering(c, text, W, H, lang) {
  const t = text.toLocaleUpperCase(/[ıİğĞşŞçÇöÖüÜ]/.test(text) && lang === 'tr' ? 'tr' : 'en').split(/\s+/).filter(Boolean); let best
  for (let n = 1; n <= Math.min(4, t.length || 1); n++) {
    const cuts = (from, k) => k == 1 ? [[t.slice(from).join(' ')]] : [...Array(Math.max(0, t.length - from - k + 1)).keys()].flatMap(i => cuts(from + i + 1, k - 1).map(x => [t.slice(from, from + i + 1).join(' '), ...x]))
    for (const l of (t.length > 12 ? cuts(0, 1) : cuts(0, n)).slice(0, 400)) {
      let size = H / l.length / .8, use = []
      for (const s of l) { c.font = `800 extra-condensed 100px Archivo`; size = Math.min(size, W / c.measureText(s).width * 100) }
      let gap = 0
      for (const s of l) { let k = 0, w; for (; k < 6; k++) { c.font = `800 ${WIDTHS[k]} 100px Archivo`; w = c.measureText(s).width * size / 100; if (w <= W * 1.001) break } k = Math.min(k, 5); use.push([s, WIDTHS[k]]); gap += 1 - Math.min(1, w / W) }
      const score = size * l.length * .8 / H * 1.4 + size / H * .5 - gap / l.length * .5
      if (!best || score > best.score) best = { score, size, use }
    }
  }
  return best
}

let noise
function grain(c, W, H, a) {
  if (!noise) { noise = document.createElement('canvas'); noise.width = noise.height = 256; const x = noise.getContext('2d'), d = x.createImageData(256, 256), r = rng(7); for (let i = 0; i < d.data.length; i += 4) { const v = r() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255 } x.putImageData(d, 0, 0) }
  c.save(); c.globalCompositeOperation = 'overlay'; c.globalAlpha = a; c.fillStyle = c.createPattern(noise, 'repeat'); c.fillRect(0, 0, W, H); c.restore()
}

// The modern frame: the picture runs from edge to edge, a bright spine on the left carries name, console and number, like a game on a shelf.
function modern(c, W, H, card, img, lang) {
  const v = card.cover, p = PALS[v.pal] || PALS[0], r = rng(v.seed + 1), sw = W * .146, aw = W - sw, own = v.style == STYLES - 1 && img, many = card.games.length > 1
  c.save(); c.beginPath(); c.rect(0, 0, W, H); c.clip(); c.save(); c.translate(sw, 0); c.beginPath(); c.rect(0, 0, aw, H); c.clip()
  if (own) {
    const q = Math.max(aw / img.width, H / img.height), b = Math.min(aw / img.width, H / img.height)
    if (img.width / img.height > .95) { // a wide box: whole, on its own soft colours
      c.filter = `blur(${W * .05}px) saturate(1.2)`; c.drawImage(img, (aw - img.width * q * 1.25) / 2, (H - img.height * q * 1.25) / 2, img.width * q * 1.25, img.height * q * 1.25); c.filter = 'none'; c.fillStyle = '#0004'; c.fillRect(0, 0, aw, H)
      const h = img.height * b, y = (H - h) * (v.bare ? .5 : .3); c.shadowColor = '#000a'; c.shadowBlur = W * .05; c.shadowOffsetY = W * .02; c.drawImage(img, 0, y, aw, h); c.shadowColor = 'transparent'
    } else c.drawImage(img, (aw - img.width * q) / 2, (H - img.height * q) / 2, img.width * q, img.height * q)
  } else { (art[v.style] || art[0])(c, aw, H, p, r); grain(c, aw, H, .12) }
  if (!own || !v.bare) {
    const m = aw * .07, foot = v.sub || (many ? count(card.games.length, lang) : ''), fh = foot ? H * .05 : 0, g = c.createLinearGradient(0, H * .45, 0, H); g.addColorStop(0, p[0] + '00'); g.addColorStop(.5, p[0] + 'd9'); g.addColorStop(1, p[0]); c.fillStyle = g; c.fillRect(0, H * .45, aw, H * .55)
    const l = lettering(c, card.title || 'KORT', aw - 2 * m, H * .25, lang), lh = l.size * .8; let y = H - m - fh * 1.3 - lh * (l.use.length - 1) - l.size * .03
    c.fillStyle = p[3]; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; for (const [s, w] of l.use) { c.font = `800 ${w} ${l.size}px Archivo`; c.fillText(s, m, y); y += lh }
    if (foot) { let z = fh * .8; c.font = `600 normal ${z}px Archivo`; z *= Math.min(1, (aw - 2 * m) / c.measureText(foot).width); c.font = `600 normal ${z}px Archivo`; c.fillText(foot, m, H - m * .85) }
  }
  c.restore()
  const g = c.createLinearGradient(0, 0, sw, 0), q = p[1]; g.addColorStop(0, mix(q, '#000000', .18)); g.addColorStop(.16, mix(q, '#ffffff', .12)); g.addColorStop(.3, q); g.addColorStop(1, q); c.fillStyle = g; c.fillRect(0, 0, sw, H); c.fillStyle = '#0005'; c.fillRect(sw, 0, W * .007, H)
  const top = v.num || (many ? '×' + card.games.length : ''), ph = sw * 1.05; c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'
  if (top) { let z = sw * .56; c.font = `800 condensed ${z}px Archivo`; z *= Math.min(1, sw * .8 / c.measureText(top).width); c.fillRect(0, 0, sw, ph); c.fillStyle = q; c.font = `800 condensed ${z}px Archivo`; c.fillText(top, sw / 2, ph * .54); c.fillStyle = '#fff' }
  const from = card.tag || 'KORT', long = H - (top ? ph : 0) - sw * .9; c.translate(sw / 2, H - sw * .45); c.rotate(-Math.PI / 2); c.textAlign = 'left'
  let z = sw * .6; c.font = `800 semi-condensed ${z}px Archivo`; const tw = c.measureText(card.title || 'KORT').width; c.font = `600 normal ${sw * .36}px Archivo`; const fw = c.measureText(from).width; z *= Math.min(1, (long - fw - sw * .6) / tw)
  c.font = `800 semi-condensed ${z}px Archivo`; c.fillText(card.title || 'KORT', 0, sw * .03); c.globalAlpha = .9; c.textAlign = 'right'; c.font = `600 normal ${sw * .36}px Archivo`; c.fillText(from, long, sw * .02); c.restore()
}

// several covers on one label
export async function collage(list) {
  const I = (await Promise.all(list.slice(0, 4).map(load))).filter(Boolean), k = document.createElement('canvas'), c = k.getContext('2d'); k.width = 680; k.height = 1020
  const R = [[[0, 0, 680, 1020]], [[0, 0, 680, 508], [0, 512, 680, 508]], [[0, 0, 680, 508], [0, 512, 338, 508], [342, 512, 338, 508]], [[0, 0, 338, 508], [342, 0, 338, 508], [0, 512, 338, 508], [342, 512, 338, 508]]][I.length - 1] || []
  c.fillStyle = '#111'; c.fillRect(0, 0, 680, 1020); R.forEach(([x, y, w, h], i) => { const g = I[i], s = Math.max(w / g.width, h / g.height), sw = w / s, sh = h / s; c.drawImage(g, (g.width - sw) / 2, (g.height - sh) * .3, sw, sh, x, y, w, h) }); return k.toDataURL('image/jpeg', .88)
}
// the colours that go best with a picture
export async function suit(src) {
  const i = await load(src); if (!i) return 0; const k = document.createElement('canvas'); k.width = 20; k.height = 30; const c = k.getContext('2d'); c.drawImage(i, 0, 0, 20, 30); const d = c.getImageData(0, 0, 20, 30).data, hue = (r, g, b) => { const M = Math.max(r, g, b), m = Math.min(r, g, b), q = M - m; if (!q) return [0, 0]; const h = M == r ? (g - b) / q % 6 : M == g ? (b - r) / q + 2 : (r - g) / q + 4; return [h * 60, q / 255 * (M / 255)] }; let x = 0, y = 0, n = 0
  for (let j = 0; j < d.length; j += 4) { const [h, s] = hue(d[j], d[j + 1], d[j + 2]), w = s * s; x += Math.cos(h / 57.3) * w; y += Math.sin(h / 57.3) * w; n += w } if (n < 8) return 7
  const H = Math.atan2(y, x) * 57.3; let best = 0, far = 999; PALS.forEach((p, j) => { const [h, s] = hue(...hex(p[1])), q = Math.abs(((h - H) % 360 + 540) % 360 - 180) + (s < .2 ? 90 : 0) - s * 12; if (q < far) { far = q; best = j } }); return best
}

export function face(c, W, H, card, img, lang) {
  if (card.cover.frame) return modern(c, W, H, card, img, lang)
  const v = card.cover, p = PALS[v.pal] || PALS[0], r = rng(v.seed + 1), m = W * .065
  c.save(); c.beginPath(); c.rect(0, 0, W, H); c.clip()
  const own = v.style == STYLES - 1 && img
  const band = H * .31, text = [p[3], p[0], p[3], p[3], p[0], p[3], p[0], p[3]][v.style] || p[3], ground = text == p[3] ? p[0] : p[3]
  c.save(); c.beginPath(); c.rect(0, 0, W, H - band + 1); c.clip()
  if (own) { const s = Math.max(W / img.width, (H - band) / img.height); c.drawImage(img, (W - img.width * s) / 2, (H - band - img.height * s) / 2, img.width * s, img.height * s) } else { (art[v.style] || art[0])(c, W, H, p, r); grain(c, W, H, .13) }
  c.restore()
  c.fillStyle = ground; c.fillRect(0, H - band, W, band); c.fillStyle = p[v.style == 1 || v.style == 6 ? 1 : 4]; c.fillRect(0, H - band, W, H * .012)
  const many = card.games.length > 1, foot = v.sub || (many ? count(card.games.length, lang) : ''), fh = foot ? H * .052 : 0
  const l = lettering(c, card.title || 'KORT', W - 2 * m, band - H * .012 - m * 1.5 - fh * 1.35, lang), lh = l.size * .8, th = lh * l.use.length
  c.fillStyle = text; c.textBaseline = 'alphabetic'; c.textAlign = 'left'
  let y = H - band + H * .012 + (band - H * .012 - th - fh * 1.35) / 2 + l.size * .745
  for (const [s, w] of l.use) { c.font = `800 ${w} ${l.size}px Archivo`; c.fillText(s, m, y); y += lh }
  if (foot) { c.font = `600 normal ${fh * .8}px Archivo`; c.globalAlpha = .82; const w = c.measureText(foot).width, z = Math.min(1, (W - 2 * m) / w); c.font = `600 normal ${fh * .8 * z}px Archivo`; c.fillText(foot, m, H - m * .8); c.globalAlpha = 1 }
  // number and mark sit on small plates, so they can be read on any picture
  const ph = H * .07, plate = (s, right) => { c.font = `800 expanded ${ph * .58}px Archivo`; const w = c.measureText(s).width + ph * .7, x = right ? W - w : 0; c.fillStyle = ground; c.fillRect(x, 0, w, ph); c.fillStyle = text; c.fillText(s, x + ph * .35, ph * .71) }
  if (v.num) plate(v.num); if (many) plate('×' + card.games.length, true)
  c.restore()
}
export const count = (n, l) => l == 'tr' ? n + ' oyun' : l == 'da' ? n + ' spil' : n + ' games'

const pics = new Map()
export function load(src) { if (!src) return Promise.resolve(null); if (!pics.has(src)) pics.set(src, new Promise(ok => { const i = new Image; i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src })); return pics.get(src) }
export async function paint(card, W, H, src, lang) { const k = document.createElement('canvas'); k.width = W; k.height = H; face(k.getContext('2d'), W, H, card, await load(src), lang); return k }
