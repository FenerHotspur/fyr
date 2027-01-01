// The table, made of photographs: cartridges standing behind the dock, the chosen one hanging over its slot. When the real card is in, this one is in too. Nothing is drawn while nothing moves.
import dockSrc from './photos/dock.webp'
import lampSrc from './photos/lamp.webp'
import roomSrc from './photos/room.webp'
import frontSrc from './photos/front.webp'
import backSrc from './photos/back.webp'

const calm = matchMedia('(prefers-reduced-motion: reduce)')
const CARD = { w: 1201, h: 1622, x: 118, y: 214, lw: 966, lh: 1254, r: 62 } // the white label on the photograph
export const LABEL = CARD.lw / CARD.lh
const photo = src => { const i = new Image; i.src = src; return i }, front = photo(frontSrc)
export const ready = front.decode()

// bake: the cover, lying on the photographed card and lit like it.
export function bake(cover, w) {
  const k = document.createElement('canvas'), s = w / CARD.w, c = k.getContext('2d'); k.width = w; k.height = Math.round(CARD.h * s); c.imageSmoothingQuality = 'high'; c.drawImage(front, 0, 0, k.width, k.height); c.scale(s, s)
  c.save(); c.beginPath(); c.roundRect(CARD.x, CARD.y, CARD.lw, CARD.lh, CARD.r); c.clip(); c.globalCompositeOperation = 'multiply'; c.drawImage(cover, CARD.x, CARD.y, CARD.lw, CARD.lh); c.globalCompositeOperation = 'screen'
  const g = c.createLinearGradient(CARD.x, CARD.y, CARD.x + CARD.lw * .8, CARD.y + CARD.lh); g.addColorStop(0, '#ffffff2e'); g.addColorStop(.35, '#ffffff0c'); g.addColorStop(1, '#ffffff00'); c.fillStyle = g; c.fillRect(CARD.x, CARD.y, CARD.lw, CARD.lh); c.restore(); return k
}

export function stage(room, { onPick }) {
  const div = (c, p) => { const e = document.createElement('div'); e.className = c; p.append(e); return e }, img = (src, c, p) => { const e = new Image; e.src = src; e.className = c; e.alt = ''; e.draggable = false; p.append(e); return e }
  const back = img(roomSrc, 'photo', room), tint = div('tint', room), set = div('set', room); div('ground', set)
  img(dockSrc, 'dock', set); const lamp = img(lampSrc, 'lamp', set), lip = div('lip', set); img(dockSrc, '', lip); const shade = div('shade', lip); lip.append(lamp)
  let items = [], sel = 0, flipped = false, D = 600
  const els = new Map
  function el(it) {
    const k = div('kc', set), t = div('turn', k), f = div('front', t); img(backSrc, 'rear', t); k.dataset.id = it.id; k.style.setProperty('--o', 1)
    const e = { k, t, f, rev: null, in: !!it.in }; els.set(it.id, e); return e
  }
  function place(e, o) {
    const a = Math.abs(o), s = Math.sign(o), on = a < .5; e.k.classList.toggle('on', on); e.k.classList.toggle('in', on && e.in); e.k.style.zIndex = on ? 2 : 0
    e.k.style.visibility = a > 4.5 ? 'hidden' : ''
    e.k.style.transform = on ? `translate3d(-50%,${e.in ? 15 : -15}%,0)` : `translate3d(calc(-50% + ${s * (.45 + (a - 1) * .2) * D}px),${25 - a * 3}%,0) scale(${.9 - a * .07})`
    e.t.style.transform = on ? `rotateX(calc(var(--my)*-5deg)) rotateY(calc(var(--mx)*11deg + ${flipped ? 180 : 0}deg))` : `rotateY(${-s * 30}deg)`; e.k.style.setProperty('--dim', on ? 1 : Math.max(.3, .72 - a * .1))
  }
  function all() { items.forEach((it, i) => { const e = els.get(it.id) || el(it); if (e.rev != it.rev) { e.rev = it.rev; e.f.replaceChildren(it.canvas) } place(e, i - sel) }); shade.style.opacity = items[sel] ? (els.get(items[sel].id).in ? .9 : .35) : 0 }
  function size() {
    const W = room.clientWidth, H = room.clientHeight, tall = W < 861; if (!W || !H) return; D = Math.min(W * 1.36, H * (tall ? .62 : .78)); set.style.setProperty('--d', D + 'px'); set.style.top = H * (tall ? .665 : .885) + 'px'
    const s = Math.max(W / 2576, H * (tall ? 1.3 : 1) / 1449) * 1.03, y = H * (tall ? .5 : .665); back.style.width = 2576 * s + 'px'; back.style.left = (W - 2576 * s) / 2 + 'px'; back.style.top = y - 1017 * s + 'px'; all()
  }
  new ResizeObserver(size).observe(room)
  addEventListener('pointermove', e => { if (e.pointerType == 'mouse' && !calm.matches) { set.style.setProperty('--mx', (e.clientX / innerWidth * 2 - 1).toFixed(3)); set.style.setProperty('--my', (e.clientY / innerHeight * 2 - 1).toFixed(3)) } })
  let down = null; const to = i => { i = Math.max(0, Math.min(items.length - 1, i)); if (i != sel && items[i]) { sel = i; flipped = false; all(); onPick(items[i].id, false) } }
  room.addEventListener('pointerdown', e => { if (e.button) return; down = { x: e.clientX, sel, far: 0 }; room.setPointerCapture(e.pointerId) })
  room.addEventListener('pointermove', e => { if (!down) return; const dx = e.clientX - down.x; down.far = Math.max(down.far, Math.abs(dx)); to(down.sel - Math.round(dx / 110)) })
  room.addEventListener('pointerup', e => { if (down && down.far < 8) { const k = document.elementsFromPoint(e.clientX, e.clientY).map(x => x.closest('.kc')).find(Boolean); if (k) { const id = k.dataset.id, i = items.findIndex(x => x.id == id); if (i == sel) onPick(id, true); else to(i) } } down = null }); room.addEventListener('pointercancel', () => down = null)
  let wl = 0; room.addEventListener('wheel', e => { const n = performance.now(), v = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; if (n - wl < 160 || Math.abs(v) < 4) return; wl = n; to(sel + Math.sign(v)) }, { passive: true })
  return {
    set(l, id) { const keep = new Set(l.map(i => i.id)); for (const [k, e] of els) if (!keep.has(k)) { e.k.remove(); els.delete(k) } items = l; sel = Math.max(0, l.findIndex(x => x.id == id)); for (const it of l) { const e = els.get(it.id); if (e && !e.busy) e.in = !!it.in } all() },
    view(x, y, z) { set.style.setProperty('--vx', x * 100 + 'vw'); set.style.setProperty('--vy', -y * 100 + 'vh'); set.style.setProperty('--vz', 1 / z) },
    face(id, c) { const e = els.get(id); if (!e || e.f.firstChild == c) return; e.f.replaceChildren(c); if (!calm.matches) e.f.animate([{ opacity: .25 }, { opacity: 1 }], 260) },
    colours(c) { tint.style.setProperty('--c', c) }, lamp(v) { lamp.style.opacity = v ? 1 : 0 }, flip(v) { flipped = v; all() },
    drop(id, hit) { // from above into the slot, with weight
      const e = els.get(id), i = items.findIndex(x => x.id == id); if (!e) return hit && hit(); sel = i; e.in = true; e.busy = true; all(); const end = () => { e.busy = false; hit && hit() }
      if (calm.matches) return end(); const T = y => `translate3d(-50%,${y}%,0)`
      e.k.animate([{ transform: T(-150), easing: 'cubic-bezier(.2,.7,.3,1)' }, { transform: T(-26), offset: .5, easing: 'linear' }, { transform: T(-24), offset: .62, easing: 'cubic-bezier(.6,0,.95,.5)' }, { transform: T(17), offset: .84, easing: 'ease-out' }, { transform: T(13.6), offset: .92, easing: 'ease-in-out' }, { transform: T(15) }], { duration: 1150 }); setTimeout(end, 950)
    }
  }
}
