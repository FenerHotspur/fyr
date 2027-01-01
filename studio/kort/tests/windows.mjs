// On a real Windows machine, with the finished KORT.exe and a virtual disk that is plugged in and pulled out like a card.
import { execFileSync, spawn } from 'node:child_process'
import { writeFileSync, mkdirSync, existsSync, readFileSync, rmSync, readdirSync } from 'node:fs'
const D = 'C:\\korttest', H = D + '\\home', P = D + '\\played.txt', L = 'X:', KORT = process.argv[2], PLAYER = process.argv[3]; mkdirSync(H, { recursive: true })
let bad = 0; const ok = (n, v, x = '') => { console.log(v ? 'ok  ' : 'FAIL', n, v ? '' : x); if (!v) bad++ }, wait = ms => new Promise(r => setTimeout(r, ms))
const until = async (f, ms = 20000) => { const e = Date.now() + ms; for (;;) { try { const v = await f(); if (v) return v } catch { } if (Date.now() > e) return null; await wait(150) } }
const ps = s => execFileSync('powershell', ['-NoProfile', '-Command', s], { encoding: 'utf8' }), put = (p, s) => { mkdirSync(p.replace(/\\[^\\]*$/, ''), { recursive: true }); writeFileSync(p, s) }, reg = (...a) => execFileSync('reg', a), copy = to => put(to, readFileSync(PLAYER))
const disk = (...l) => { writeFileSync(D + '\\dp.txt', l.join('\r\n')); execFileSync('diskpart', ['/s', D + '\\dp.txt']) }
const VHD = D + '\\card.vhdx', out = () => disk(`select vdisk file=${VHD}`, 'detach vdisk'), into = () => disk(`select vdisk file=${VHD}`, 'attach vdisk')
let n = 0; const shot = async name => { const f = `${D}\\${name}.jpg`; try { ps(`Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $i=New-Object System.Drawing.Bitmap $b.Width,$b.Height; [System.Drawing.Graphics]::FromImage($i).CopyFromScreen(0,0,0,0,$i.Size); $i.Save('${f}',[System.Drawing.Imaging.ImageFormat]::Jpeg)`); const b = readFileSync(f).toString('base64'); for (let i = 0; i < b.length; i += 3000) console.log(`SHOT ${name} ${b.slice(i, i + 3000)}`) } catch (e) { console.log('no screenshot:', String(e).slice(0, 200)) } }

// a small world: three stores, one dump, RetroArch
const S = D + '\\Steam', G = D + '\\GOG\\Retro'
put(S + '\\steamapps\\appmanifest_1001.acf', '"AppState" { "appid" "1001" "name" "Nordlys" "StateFlags" "4" "installdir" "x" }')
reg('add', 'HKCU\\Software\\Valve\\Steam', '/v', 'SteamPath', '/d', S.replace(/\\/g, '/'), '/f'); reg('add', 'HKCU\\Software\\Valve\\Steam', '/v', 'RunningAppID', '/t', 'REG_DWORD', '/d', '0', '/f')
copy(D + '\\fakesteam.exe'); reg('add', 'HKCU\\Software\\Classes\\steam', '/v', 'URL Protocol', '/d', '', '/f'); reg('add', 'HKCU\\Software\\Classes\\steam\\shell\\open\\command', '/ve', '/d', `"${D}\\fakesteam.exe" "%1"`, '/f')
copy(G + '\\bin\\retro.exe'); put(G + '\\data.bin', 'x'.repeat(12e6)); put(G + '\\goggame-1207658924.info', '{"playTasks":[{"isPrimary":true,"type":"FileTask","path":"bin\\\\retro.exe","arguments":"-fullscreen \\"a b\\"","workingDir":"bin"}]}')
for (const [k, v] of [['gameID', '1207658924'], ['gameName', 'Retro Racer'], ['path', G]]) reg('add', 'HKLM\\SOFTWARE\\WOW6432Node\\GOG.com\\Games\\1207658924', '/v', k, '/d', v, '/f')
put(D + '\\Roms\\gba\\Mit Spil Æøå (E).gba', 'x'.repeat(3e6)); copy('C:\\RetroArch-test\\retroarch.exe'); put('C:\\RetroArch-test\\cores\\mgba_libretro.dll', 'x')
put(H + '\\shelf.json', JSON.stringify({ settings: { lang: 'tr', auto: true, sound: true, paper: 'a4', labelW: 20, labelH: 24, roms: [D + '\\Roms'] }, shelf: [] }))
disk(`create vdisk file=${VHD} maximum=300 type=expandable`, `select vdisk file=${VHD}`, 'attach vdisk', 'create partition primary', 'format fs=exfat label=KART quick', 'assign letter=X')

const env = { ...process.env, KORT_HOME: H, KORT_PLAYED: P }; spawn(KORT, [], { env, detached: true, stdio: 'ignore' }).unref()
const me = await until(() => JSON.parse(readFileSync(H + '\\running.json'))); ok('starts', me)
const api = async (p, b) => { const r = await fetch(`http://${me.Addr}/api/${p}`, { method: b ? 'POST' : 'GET', headers: { 'X-Kort': me.Token }, body: b && JSON.stringify(b) }); return r.json() }, state = () => api('state'), played = () => existsSync(P) && readFileSync(P, 'utf8'), stop = async () => { writeFileSync(P + '.stop', ''); const r = await until(async () => (await state()).playing === '', 15000); rmSync(P + '.stop', { force: true }); rmSync(P, { force: true }); return r }
try {
  const card = await until(async () => (await state()).slots.find(s => s.root == 'X:\\')); ok('sees the card, and only the card', card && (await state()).slots.length == 1, JSON.stringify((await state()).slots)); console.log('    ', JSON.stringify(card))
  const g = await api('games'); ok('finds the games', ['Nordlys', 'Retro Racer', 'Mit Spil Æøå'].every(t => g.some(x => x.title == t)), JSON.stringify(g)); const key = t => g.find(x => x.title == t).key
  await wait(9000); ok('the window is open', ps("(Get-Process | ? { $_.MainWindowTitle -eq 'KORT' }).Count -ge 1 -or [bool](Get-Process | ? MainWindowTitle -eq 'KORT')").includes('True')); await shot('1-open')
  let hit; for (let i = 0; i < 3 && !hit?.length; i++) hit = await api('find', { store: 'steam', ref: '620', title: 'Portal 2' }); ok('finds a real cover on the internet', hit?.length && hit[0].startsWith('data:image/')); const hit2 = await api('find', { store: 'rom', sys: 'gba', title: 'metroid fusion', file: 'x.gba' }); ok('and one for a dump', hit2.length)
  const cover = { style: 3, pal: 0, seed: 7, sub: '', num: '01' }
  const make = async (want, title) => { const r = await api('make', { root: 'X:\\', title, want, cover }); const d = r.r == 'ok' && await until(async () => { const s = await state(); return s.job.state != 'work' && s }, 60000); return r.r == 'ok' ? d.job.state : r.r }
  ok('makes a cartridge with three games', await make([{ Key: key('Retro Racer'), Full: true }, { Key: key('Mit Spil Æøå') }, { Key: key('Nordlys') }], 'Üç oyun') == 'done', JSON.stringify(await state())); ok('the files are on the card', readdirSync('X:\\KORT\\games').length == 2); ok('doesn’t start right after it was made', !played())
  out(); ok('notices that the card is gone', await until(async () => (await state()).scene.what == 'out'))
  into(); const sc = await until(async () => { const s = (await state()).scene; return s.what == 'pick' && s }); ok('card in: asks which game', sc); await wait(6000); await shot('2-pick'); const id = sc?.card.id
  ok('starts the game from the card', (await api('playcard', { root: 'X:\\', id, n: 0 })).r == 'started' && await until(played)); const p1 = played(); ok('right program, arguments and folder', /^X:\\KORT\\games\\g[0-9a-f]{16}\\bin\\retro\.exe\|-fullscreen\|a b\|X:\\KORT\\games\\g[0-9a-f]{16}\\bin$/i.test(p1), p1); ok('knows that it runs', (await state()).playing == id); ok('won’t start a second one', (await api('playcard', { root: 'X:\\', id, n: 2 })).r == 'playing'); ok('notices when it’s closed', await stop())
  await api('playcard', { root: 'X:\\', id, n: 1 }); const p2 = await until(played); ok('own dump opens in RetroArch', /retroarch\.exe\|-L\|C:\\RetroArch-test\\cores\\mgba_libretro\.dll\|X:\\KORT\\games\\g[0-9a-f]{16}\\Mit Spil Æøå \(E\)\.gba\|/i.test(p2), p2); await stop()
  ok('makes it a one-game key', await make([{ Key: key('Nordlys') }], 'Nordlys') == 'done'); ok('old games are off the card', readdirSync('X:\\KORT\\games').length == 0)
  out(); await until(async () => (await state()).scene.what == 'out'); into(); const p3 = await until(played); ok('card in: Steam gets the game by itself', p3 && p3.includes('|steam://rungameid/1001'), p3); await wait(5000); await shot('3-started')
  const s = (await state()).settings; try { reg('delete', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', '/f') } catch { } await api('settings', { settings: { ...s, login: true } }); const q = () => { try { return execFileSync('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', '/v', 'KORT'], { encoding: 'utf8', stdio: 'pipe' }) } catch { return '' } }; ok('start with Windows: on', q().includes('KORT.exe" --background')); await api('settings', { settings: { ...s, login: false } }); ok('start with Windows: off', !q())
  spawn(KORT, [], { env, stdio: 'ignore' }); await wait(3000); ok('a second start doesn’t make a second KORT', ps("(Get-Process KORT).Count; @(Get-Process KORT).Count").trim().split(/\s+/).pop() == '1')
  const cpu = () => +ps('(Get-Process KORT).CPU').trim().replace(',', '.'); const a = cpu(); await wait(10000); const b = cpu(); console.log(`     waiting costs ${((b - a) * 10).toFixed(2)} % of one core, ${(+ps('(Get-Process KORT).WorkingSet64') / 1e6).toFixed(0)} MB`); ok('waiting costs next to nothing', b - a < .3)
  await api('quit', {}); ok('quits', await until(() => ps('@(Get-Process KORT -ErrorAction SilentlyContinue).Count').trim() == '0'))
} catch (e) { ok(e.stack, 0) }
try { console.log(readFileSync(H + '\\kort.log', 'utf8')) } catch { } try { out() } catch { }
console.log(bad ? bad + ' failed' : 'All fine'); process.exit(bad ? 1 : 0)
