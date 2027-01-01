// The table: cartridges standing in a row, and the slot in the middle. The chosen one hangs over the slot; when the real card is in, this one is in too.
import * as T from 'three'
const w = 2.4, h = 3.2, d = .2, N = .42
const calm = matchMedia('(prefers-reduced-motion: reduce)')

function outline() {
  const s = new T.Shape, r = .1, x = w / 2, y = h / 2
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - N); s.lineTo(x - N, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r)
  s.lineTo(-x, y - .7); s.lineTo(-x + .07, y - .74); s.lineTo(-x + .07, y - 1.16); s.lineTo(-x, y - 1.2); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y); return s
}
function round(W, H, r) { const s = new T.Shape, x = W / 2, y = H / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y); return s }

export function stage(canvas, { onPick, onLeave }) {
  const R = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.toneMapping = T.NoToneMapping
  const S = new T.Scene, cam = new T.PerspectiveCamera(27, 1, .1, 60)
  { // light panels of a photo studio, only seen in the reflections
    const e = new T.Scene, p = (x, y, z, a, b, i) => { const m = new T.Mesh(new T.PlaneGeometry(a, b), new T.MeshBasicMaterial({ color: new T.Color(i, i, i), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); e.add(m) }
    e.background = new T.Color(.16, .16, .17); p(0, 9, 3, 12, 5, 5); p(-8, 3, 5, 2, 9, 7); p(8, 2, 3, 3, 7, 2.2); p(0, 2, -9, 14, 3, 1.4)
    const g = new T.PMREMGenerator(R); S.environment = g.fromScene(e, .03).texture; S.environmentIntensity = .9; g.dispose()
  }
  const key = new T.DirectionalLight('#fff4e6', 2.5); key.position.set(-4, 8, 6); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 7; key.shadow.bias = -.0004; key.shadow.normalBias = .02; Object.assign(key.shadow.camera, { left: -9, right: 9, top: 7, bottom: -5, near: 1, far: 24 }); S.add(key)
  const rim = new T.DirectionalLight('#fff', .9); rim.position.set(6, 4, -5); S.add(rim)
  const glow = new T.PointLight('#fff', 0, 7, 1.6); glow.position.set(0, 1.5, 2.3); S.add(glow)
  const floor = new T.Mesh(new T.PlaneGeometry(60, 30), new T.ShadowMaterial({ opacity: .34 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; S.add(floor)

  const body = new T.ExtrudeGeometry(outline(), { depth: d - .05, bevelThickness: .025, bevelSize: .025, bevelOffset: -.025, bevelSegments: 4, curveSegments: 10 }); body.translate(0, 0, -(d - .05) / 2)
  const gold = new T.MeshStandardMaterial({ color: '#e6bb62', metalness: .55, roughness: .3, emissive: '#5a3f12' })
  const pins = new T.InstancedMesh(new T.BoxGeometry(.17, .5, .012), gold, 9); { const m = new T.Matrix4; for (let i = 0; i < 9; i++) pins.setMatrixAt(i, m.makeTranslation(-.98 + i * .235, h / 2 - (i > 7 ? .62 : .34), -d / 2 - .002)) }
  const labels = new Map
  const labelGeo = (a, b) => { const k = a + 'x' + b; if (!labels.has(k)) { const W = Math.min(a / 10, w - .12), H = Math.min(b / 10, h - .5), g = new T.ShapeGeometry(round(W, H, .07), 8), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / W + .5, p.getY(i) / H + .5); g.translate(0, -(h - H) / 2 + .14, 0); labels.set(k, g) } return labels.get(k) }

  // the slot
  const dock = new T.Group, shell = new T.MeshPhysicalMaterial({ color: '#333', roughness: .42, clearcoat: .5, clearcoatRoughness: .35 })
  { const s = round(3.7, 1.9, .5), hole = round(w + .14, d + .12, .05); s.holes.push(hole); const g = new T.ExtrudeGeometry(s, { depth: .3, bevelThickness: .1, bevelSize: .1, bevelOffset: -.1, bevelSegments: 8, curveSegments: 24 }); g.rotateX(-Math.PI / 2); const m = new T.Mesh(g, shell); m.castShadow = m.receiveShadow = true; m.position.y = .1; dock.add(m)
    const inner = new T.Mesh(new T.BoxGeometry(w + .2, .1, .4), new T.MeshBasicMaterial({ color: '#050505' })); inner.position.y = .08; dock.add(inner) }
  const lamp = new T.Mesh(new T.CapsuleGeometry(.035, .5, 6, 12), new T.MeshBasicMaterial({ color: '#222' })); lamp.rotation.z = Math.PI / 2; lamp.position.set(0, .25, .955); dock.add(lamp); S.add(dock)

  let items = [], sel = 0, pos = 0, view = { x: 0, y: 0, z: 1 }, V = { ...view }, col = null, last = 0, wakeTill = 0, raf = 0, mx = 0, my = 0, turn = 0, turnTo = 0, lampOn = 0, lampTo = 0, spin = 0
  const tmp = new T.Color
  function card(it) {
    const g = new T.Group, m = new T.MeshPhysicalMaterial({ color: it.body, roughness: .48, clearcoat: .25, clearcoatRoughness: .5 }), b = new T.Mesh(body, m), t = new T.CanvasTexture(it.canvas); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8
    const l = new T.Mesh(labelGeo(it.size[0], it.size[1]), new T.MeshPhysicalMaterial({ map: t, roughness: .5, clearcoat: .5, clearcoatRoughness: .28 })); l.position.z = d / 2 + .004; b.castShadow = true; b.receiveShadow = l.receiveShadow = true
    const p = pins.clone(); g.add(b, l, p); g.userData = { id: it.id, m, t, l, drop: it.in ? 1 : 0, dropTo: it.in ? 1 : 0, kick: 0 }; S.add(g); return g
  }
  const meshes = new Map
  function set(list, id) {
    const keep = new Set(list.map(i => i.id)); for (const [k, m] of meshes) if (!keep.has(k)) { S.remove(m); m.userData.t.dispose(); m.userData.m.dispose(); m.userData.l.material.dispose(); meshes.delete(k) }
    items = list; const i = Math.max(0, list.findIndex(x => x.id == id)); if (Math.abs(i - pos) > 6) pos = i; sel = i; wake()
  }
  const sync = it => { let m = meshes.get(it.id); if (!m) { m = card(it); meshes.set(it.id, m); m.userData.rev = it.rev } const u = m.userData; if (u.rev != it.rev) { u.rev = it.rev; u.t.dispose(); u.t = new T.CanvasTexture(it.canvas); u.t.colorSpace = T.SRGBColorSpace; u.t.anisotropy = 8; u.l.material.map = u.t; u.l.geometry = labelGeo(it.size[0], it.size[1]); u.m.color.set(it.body) } u.dropTo = it.in ? 1 : 0; return m }
  function wake(ms = 2500) { wakeTill = Math.max(wakeTill, performance.now() + ms); if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame) } }
  const ease = (a, b, k, t) => a + (b - a) * (1 - Math.exp(-k * t))

  function frame(now) {
    raf = 0; if (document.hidden) return
    const t = Math.min(.05, (now - last) / 1000); last = now
    for (const k in V) V[k] = ease(V[k], view[k], 7, t)
    pos = ease(pos, sel, 9, t); turn = ease(turn, turnTo, 6, t); lampOn = ease(lampOn, lampTo, 10, t)
    const A = cam.aspect, dist = Math.max(13.2, 8.2 / Math.max(A, .3)) * V.z
    cam.position.set(mx * .5, 3.5 + my * .25, dist); cam.lookAt(0, 1.95, 0); { const W = canvas.clientWidth || 1, H = canvas.clientHeight || 1; cam.setViewOffset(W, H, -V.x * W, V.y * H, W, H) }
    let busy = Math.abs(pos - sel) > .002 || Math.abs(lampOn - lampTo) > .01 || Math.abs(turn - turnTo) > .004
    items.forEach((it, i) => {
      const o = i - pos, a = Math.abs(o); if (a > 5.5) { const m = meshes.get(it.id); if (m) m.visible = false; return }
      const m = sync(it), u = m.userData, s = Math.sign(o), q = Math.min(1, a); m.visible = true
      const was = u.drop; if (u.dropTo > u.drop) { u.v = (u.v || 0) + 26 * t; u.drop += u.v * t; if (u.drop >= 1) { u.drop = 1; u.v = 0; u.kick = 1; u.hit && u.hit(); u.hit = null } } else { u.v = 0; u.drop = ease(u.drop, u.dropTo, 9, t) }
      u.kick = ease(u.kick, 0, 9, t); if (Math.abs(was - u.dropTo) > .002 || u.kick > .01) busy = true
      const sway = calm.matches ? 0 : Math.sin(now / 1400) * .05, up = 2.8 + sway - u.drop * (.9 + sway) - Math.sin(u.kick * 9) * u.kick * .05
      const side = s * (2.55 + (a - 1) * 1.5), e = q * q * (3 - 2 * q)
      m.position.set(a < 1 ? s * 2.55 * e : side, up * (1 - e) + (h / 2 + .01) * e, (a < 1 ? -.9 * e : -.9 - (a - 1) * .75))
      m.rotation.set((1 - e) * (1 - u.drop) * (my * .14 - .02), (1 - e) * ((1 - u.drop) * (mx * .42 + sway * 1.6) + turn) - s * e * .62, (1 - e) * (1 - u.drop) * -sway * .25)
    })
    dock.position.y = ease(dock.position.y, 0, 8, t)
    if (col) { shell.color.lerp(tmp.set(col.dock), 1 - Math.exp(-5 * t)); glow.color.set(col.glow) } lamp.material.color.set('#1b1b1b').lerp(tmp.set(col ? col.glow : '#fff'), lampOn); glow.intensity = lampOn * 3.2
    R.render(S, cam)
    if (busy || now < wakeTill || (document.hasFocus() && !calm.matches)) raf = requestAnimationFrame(frame)
  }
  const size = () => { const b = canvas.parentElement.getBoundingClientRect(), W = b.width | 0, H = b.height | 0; if (!W || !H) return; R.setPixelRatio(Math.min(devicePixelRatio, 2)); R.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); wake() }
  new ResizeObserver(size).observe(canvas.parentElement); size()
  document.addEventListener('visibilitychange', () => wake()); addEventListener('focus', () => wake())
  addEventListener('pointermove', e => { if (e.pointerType == 'mouse') { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; wake(600) } })
  const ray = new T.Raycaster; let down = null
  canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, sel, far: 0 }; canvas.setPointerCapture(e.pointerId) })
  canvas.addEventListener('pointermove', e => { if (!down) return; const dx = e.clientX - down.x; down.far = Math.max(down.far, Math.abs(dx)); const i = Math.max(0, Math.min(items.length - 1, down.sel - Math.round(dx / 110))); if (i != sel && items[i]) { sel = i; onPick(items[i].id, false); wake() } })
  canvas.addEventListener('pointerup', e => { if (down && down.far < 8) { const b = canvas.getBoundingClientRect(); ray.setFromCamera(new T.Vector2((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1), cam); const x = ray.intersectObjects([...meshes.values()].filter(m => m.visible), true)[0]; if (x) onPick(x.object.parent.userData.id, true) } down = null })
  canvas.addEventListener('pointercancel', () => down = null)
  let wl = 0; canvas.addEventListener('wheel', e => { const n = performance.now(); if (n - wl < 160) return; const v = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; if (Math.abs(v) < 4) return; wl = n; const i = Math.max(0, Math.min(items.length - 1, sel + Math.sign(v))); if (i != sel) { sel = i; onPick(items[i].id, false); wake() } }, { passive: true })
  return {
    set, wake, view(x, y, z) { view = { x, y, z }; wake() }, colours(c) { col = c; wake() }, lamp(v) { lampTo = v ? 1 : 0; wake() }, flip(v) { turnTo = v ? Math.PI : 0; wake() },
    drop(id, on, hit) { const it = items.find(i => i.id == id); if (!it) return; it.in = on; const m = sync(it); if (on && m.userData.drop < 1) m.userData.hit = hit; wake(4000) },
    lift(id) { const m = meshes.get(id); if (m) m.userData.drop = 0 }, info: () => ({ calls: R.info.render.calls, sel, n: items.length })
  }
}
