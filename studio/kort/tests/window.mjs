// Drives the real program (Linux build, folders instead of cards) through the real window.
import { createRequire } from 'node:module'
import { spawn, execSync } from 'node:child_process'
import { mkdirSync, writeFileSync, renameSync, rmSync, existsSync, readFileSync } from 'node:fs'
const { chromium } = createRequire(process.env.NODE_TOOLS)('playwright')
const D = '/tmp/kdev', OUT = process.env.OUT || '/tmp/kshots'; rmSync(D, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true })
const put = (p, s) => { mkdirSync(D + '/' + p.replace(/\/[^/]*$/, ''), { recursive: true }); writeFileSync(D + '/' + p, s) }
const steam = (id, n, s) => put(`Steam/steamapps/common/x${id}/game.exe`, 'MZ game') | put(`Steam/steamapps/appmanifest_${id}.acf`, `"AppState" { "appid" "${id}" "name" "${n}" "StateFlags" "4" "installdir" "x${id}" "SizeOnDisk" "${s}" }`)
steam(1001, 'Nordlys', 8e9); steam(1002, 'Son Otobüs', 3e9); steam(1003, 'The Long Ferry to Nowhere', 42e9); steam(1004, 'Iğdır 1999', 1e9)
put('Brick/b.exe', 'MZ'); put('Steam/steamapps/common/x1002/otobus.exe', 'MZ'); put('Brick/b.exe', 'MZ'); put('Steam/steamapps/common/x1002/big.pak', 'x'.repeat(6e6)); put('Manifests/a.item', '{"DisplayName":"Brickfall","AppName":"Brick","CatalogNamespace":"ab12","CatalogItemId":"cd34","LaunchExecutable":"b.exe","InstallLocation":"' + D + '/Brick","InstallSize":900000000,"AppCategories":["games"]}')
put('Amazon/Metal Dog 2/dog.exe', 'MZ'); put('Amazon/Metal Dog 2/fuel.json', '{"Main":{"Command":"dog.exe"}}'); put('GOG/Retro/retro.exe', 'MZ'); put('GOG/Retro/data.bin', 'x'.repeat(4e7)); put('GOG/Retro/goggame-1207658924.info', '{"playTasks":[{"isPrimary":true,"type":"FileTask","path":"retro.exe"}]}')
put('Roms/gba/My Quest (E).gba', 'x'.repeat(8e6)); put('Roms/snes/Space Taxi (DK).sfc', 'x'.repeat(2e6)); put('Roms/megadrive/Turbo Bus.zip', 'x')
for (const c of ['mgba', 'snes9x']) put(`RetroArch/cores/${c}_libretro.dll`, 'x'); put('RetroArch/retroarch.exe', 'x')
mkdirSync(D + '/slots/KART', { recursive: true }); put('slots/KART/DCIM/foto.jpg', 'mine'); mkdirSync(D + '/out')
execSync('go build -o /tmp/kort-dev .', { stdio: 'inherit' })
const p = spawn('/tmp/kort-dev', [], { env: { ...process.env, KORT_DEV: D } }); p.stderr.pipe(process.stderr)
const url = await new Promise(r => p.stdout.once('data', d => r(String(d).trim())))
let bad = 0; const ok = (n, v) => { console.log(v ? 'ok  ' : 'FAIL', n); if (!v) bad++ }
const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1280, height: 800 }, locale: 'tr-TR', reducedMotion: 'reduce' })
pg.on('pageerror', e => { ok('page error: ' + e.stack, 0) }); pg.on('console', m => m.type() == 'error' && ok('console: ' + m.text(), 0))
const shot = async (n, w = 900) => { await pg.waitForTimeout(w); await pg.screenshot({ path: `${OUT}/${n}.png` }) }, btn = (n, e = true) => pg.getByRole('button', { name: n, exact: e }), txt = () => pg.evaluate(() => document.body.innerText)
try {
  // a made-up cover, standing in for what the internet would give
  const cv = await b.newPage({ viewport: { width: 600, height: 900 } }); mkdirSync(D + '/covers', { recursive: true })
  for (const [n, h, s] of [['Nordlys', 205, '<div style="position:absolute;inset:0;background:conic-gradient(from 200deg at 50% 70%,#0b2b52,#36e0b0,#0b2b52 60%)"></div>'], ['My Quest', 30, ''], ['Space Taxi', 285, ''], ['Son Otobüs', 0, ''], ['Retro Racer', 120, '']]) { await cv.setContent(`<body style="margin:0;height:900px;overflow:hidden;position:relative;font:900 92px/0.95 sans-serif;color:#fff;background:radial-gradient(circle at 60% 35%,hsl(${h} 95% 65%) 0 18%,hsl(${h} 80% 42%) 19% 40%,hsl(${h + 30} 70% 18%))">${s}<div style="position:absolute;left:40px;right:40px;bottom:60px">${n.toUpperCase()}</div>`); await cv.screenshot({ path: `${D}/covers/${n}.jpg`, type: 'jpeg', quality: 92 }) } await cv.close()
  await pg.goto(url); await pg.waitForSelector('body[data-ready]'); await pg.waitForSelector('h1'); await shot('01-empty')
  ok('first start', (await txt()).includes('İlk kartuşun'))
  await pg.locator('nav').getByText('Yeni kartuş').click(); await pg.waitForSelector('li.g'); ok('finds Steam, GOG, Epic', await txt().then(s => ['Nordlys', 'Retro Racer', 'Brickfall', 'Metal Dog 2', 'Iğdır 1999'].every(x => s.includes(x))))
  await pg.fill('#find', 'igdir'); await pg.waitForTimeout(200); ok('search ignores Turkish letters', await pg.locator('.body ul li.g').count() == 1); await pg.fill('#find', '')
  await btn('Kendi dumplarının klasörünü ekle').click(); await pg.getByText('My Quest').waitFor(); ok('own dumps appear', (await txt()).includes('Game Boy Advance'))
  for (const g of ['Retro Racer', 'My Quest', 'Space Taxi', 'Son Otobüs']) await btn('Ekle: ' + g).click()
  ok('copying is on by itself', await pg.locator('.mini:checked').count() == 2); await shot('02-games')
  await pg.getByRole('tab', { name: 'Kapak' }).click(); await pg.fill('#ti', 'Pazar Karışık'); await pg.fill('#su', 'Dört oyun, tek kart'); await pg.fill('#nu', '01'); await pg.locator('.finds button').nth(3).waitFor({ timeout: 8000 }); ok('four covers and one of all together', await pg.locator('.finds button').count() == 4 && await pg.locator('.finds button').first().getAttribute('aria-pressed') == 'true'); await shot('03-cover', 1500)
  await pg.getByRole('tab', { name: 'Kart' }).click(); await shot('04-card'); ok('says how much room it needs', /kopyalanacak/.test(await txt()))
  await btn('Kartuşu hazırla').click(); await pg.getByText('Kartuş hazır').waitFor({ timeout: 20000 }); await shot('05-done', 300); await btn('Tamam').click()
  const card = JSON.parse(readFileSync(D + '/slots/KART/KORT/card.json')); ok('four games on the card', card.games.length == 4 && card.games.map(g => g.kind).join() == 'full,rom,rom,lib' && existsSync(D + '/slots/KART/SteamLibrary/steamapps/common/x1002/big.pak')); ok('photo untouched', readFileSync(D + '/slots/KART/DCIM/foto.jpg', 'utf8') == 'mine')
  await shot('06-shelf-in', 1500)
  renameSync(D + '/slots/KART', D + '/out/KART'); await shot('07-shelf-out', 2500)
  renameSync(D + '/out/KART', D + '/slots/KART'); await pg.locator('.menu button').first().waitFor({ timeout: 6000 }); await shot('08-menu', 1600); ok('card in: menu of four', await pg.locator('.menu button').count() == 4)
  await pg.keyboard.press('ArrowRight'); await pg.keyboard.press('Enter'); await pg.getByText('My Quest başlıyor').waitFor({ timeout: 5000 }); ok('own dump starts in RetroArch', readFileSync(D + '/launched.txt', 'utf8').includes('mgba_libretro.dll" "' + D + '/slots/KART/KORT/games/')); await shot('09-started', 300)
  // two more cards, then a card from somebody else
  for (const [n, g, st, pal] of [['K2', 'Nordlys', 0, 3], ['K3', 'The Long Ferry to Nowhere', 6, 9], ['K4', 'Brickfall', 2, 2]]) {
    mkdirSync(D + '/slots/' + n); await pg.locator('nav').getByText('Yeni kartuş').click(); await btn('Ekle: ' + g).click(); await pg.getByRole('tab', { name: 'Kapak' }).click(); if (n == 'K2') { await pg.locator('.finds [aria-pressed=true]').waitFor({ timeout: 8000 }); ok('the cover of the game is there by itself', 1); await shot('03b-found', 900) } else { await pg.locator('.arts:not(.finds) button').nth(st).click(); await pg.locator('.pal button').nth(pal).click() } await pg.getByRole('tab', { name: 'Kart' }).click(); await pg.locator('.slot', { hasText: n }).click(); await btn('Kartuşu hazırla').click(); await pg.getByText('Kartuş hazır').waitFor(); await btn('Tamam').click(); await pg.waitForTimeout(300); renameSync(D + '/slots/' + n, D + '/out/' + n); await pg.waitForTimeout(1200)
  }
  renameSync(D + '/out/K2', D + '/slots/K2'); await pg.getByText('Nordlys başlıyor').waitFor({ timeout: 6000 }); await pg.waitForTimeout(1500); ok('one game: starts by itself', readFileSync(D + '/launched.txt', 'utf8').startsWith('steam://rungameid/1001')); await shot('10-auto', 1200)
  renameSync(D + '/slots/K2', D + '/out/K2'); await pg.waitForTimeout(1600)
  rmSync(D + '/launched.txt'); const f = JSON.parse(readFileSync(D + '/out/K3/KORT/card.json')); f.id = 'feedfacefeedface'; f.title = 'Yabancı'; mkdirSync(D + '/out/K9/KORT', { recursive: true }); writeFileSync(D + '/out/K9/KORT/card.json', JSON.stringify(f)); renameSync(D + '/out/K9', D + '/slots/K9')
  await pg.getByText('başka bir bilgisayarda hazırlanmış').waitFor({ timeout: 6000 }); ok('a strange card asks first', !existsSync(D + '/launched.txt')); await shot('11-ask'); await btn('Aç').click(); await pg.getByText('Nowhere başlıyor').waitFor({ timeout: 5000 }); ok('and starts after a yes', existsSync(D + '/launched.txt'))
  renameSync(D + '/slots/K9', D + '/out/K9'); await pg.waitForTimeout(6500); await shot('12-row', 300)
  await pg.keyboard.press('ArrowRight'); await pg.waitForTimeout(700); await pg.keyboard.press('ArrowRight'); await shot('13-row2', 1300); await btn('Kartın arkası').click(); await shot('14-back', 1300)
  await btn('Kartın önü').click(); await pg.locator('nav').getByText('Raf').click(); await shot('18-wall'); ok('all four on the shelf', await pg.locator('.stand button').count() == 4); await pg.locator('.stand button').nth(1).click(); await pg.waitForTimeout(300); ok('a cartridge from the shelf goes to the table', await pg.locator('.keys').count() == 1)
  await pg.locator('nav').getByText('Yazdır').click(); for (const c of await pg.locator('.pr input').all()) await c.check(); await pg.waitForTimeout(1500); await shot('15-print'); await pg.locator('.pages canvas').first().scrollIntoViewIfNeeded(); await shot('16-sheet')
  const dl = pg.waitForEvent('download'); await pg.locator('.foot .go').click(); await (await dl).saveAs(OUT + '/KORT.pdf'); ok('PDF saved', readFileSync(OUT + '/KORT.pdf').length > 5e4)
  await pg.locator('nav').getByText('Ayarlar').isVisible(); await btn('Kapat').click(); await pg.locator('nav').getByText('Ayarlar').click(); await shot('17-settings'); await pg.selectOption('#lang', 'da'); await pg.waitForTimeout(400); ok('Danish', (await txt()).includes('Indstillinger')); await pg.selectOption('#lang', 'tr'); await btn('Kapat').click()
  // editing with the card in: take one game off, add another
  await pg.evaluate(() => { }); for (let i = 0; i < 5 && !(await txt()).includes('Pazar'); i++) { await pg.keyboard.press('ArrowRight'); await pg.waitForTimeout(300) } for (let i = 0; i < 5 && !(await pg.locator('h1').innerText()).includes('Pazar'); i++) { await pg.keyboard.press('ArrowLeft'); await pg.waitForTimeout(300) }
  await btn('Düzenle').click(); await pg.getByRole('tab', { name: 'Oyunlar' }).click(); await btn('Retro Racer oyununu çıkar').click(); await btn('Ekle: Iğdır 1999').click(); await pg.getByRole('tab', { name: 'Kart', exact: true }).click(); await btn('Kartı güncelle').click(); await pg.getByText('Kartuş hazır').waitFor(); await btn('Tamam').click()
  const c2 = JSON.parse(readFileSync(D + '/slots/KART/KORT/card.json')); ok('card updated, same cartridge', c2.id == card.id && c2.games.map(g => g.title).join() == 'My Quest,Space Taxi,Son Otobüs,Iğdır 1999')
  const r = await fetch(url.split('#')[0] + 'api/state'); ok('no answer without the key', r.status == 403)
  // the phone version: same file, no program behind it
  const ph = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, reducedMotion: 'reduce', locale: 'en-GB' }); ph.on('pageerror', e => ok('phone: ' + e.stack, 0)); await ph.goto('file://' + process.cwd() + '/ui/index.html'); await ph.waitForSelector('h1'); await ph.waitForTimeout(900); await ph.screenshot({ path: OUT + '/20-phone.png' })
  await ph.getByRole('button', { name: 'New cartridge' }).first().click(); await ph.fill('#typed', 'Lighthouse'); await ph.keyboard.press('Enter'); await ph.getByRole('tab', { name: 'Cover' }).click(); await ph.fill('#su', 'Odense, 1994'); await ph.locator('.arts button').nth(5).click(); await ph.waitForTimeout(1200); await ph.screenshot({ path: OUT + '/21-phone-cover.png' }); await ph.getByRole('tab', { name: 'Finish' }).click(); await ph.getByRole('button', { name: 'Put on the shelf' }).click(); await ph.waitForTimeout(1500); await ph.screenshot({ path: OUT + '/22-phone-shelf.png' }); await ph.reload(); await ph.waitForSelector('h1'); ok('phone keeps its shelf', (await ph.locator('h1').innerText()) == 'Lighthouse'); ok('phone page is not wider than the screen', await ph.evaluate(() => document.documentElement.scrollWidth) == 390)
} catch (e) { ok(e.stack, 0); await pg.screenshot({ path: OUT + '/fail.png' }).catch(() => 0) }
await b.close(); p.kill('SIGINT'); console.log(bad ? bad + ' failed' : 'All fine'); process.exit(bad ? 1 : 0)
