// release/KORT-<version>.zip: the program with its icon and version, the read-me and the licences. KIT is a folder with resedit in it.
// The same source gives the same file, byte for byte, on any computer; that is how the published file can be checked.
import { deflateRawSync, crc32 } from 'node:zlib'
import { createHash } from 'node:crypto'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync as run } from 'node:child_process'
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
process.chdir(fileURLToPath(new URL('.', import.meta.url)))
const R = await import(pathToFileURL(join(process.env.KIT, 'node_modules/resedit/dist/index.js')).href), v = readFileSync('main.go', 'utf8').match(/version = "([\d.]+)"/)[1]
const raw = join(tmpdir(), 'kort-raw.exe')
run('go', ['build', '-trimpath', '-buildvcs=false', '-ldflags', '-H windowsgui -s -w -buildid=', '-o', raw, '.'], { env: { ...process.env, GOOS: 'windows', GOARCH: 'amd64', CGO_ENABLED: '0', GOTOOLCHAIN: 'go1.24.7', GOAMD64: 'v1' } })
const exe = R.NtExecutable.from(readFileSync(raw)), res = R.NtExecutableResource.from(exe), icons = []
for (const s of [16, 20, 24, 32, 48, 64, 128, 256]) icons.push(R.Data.RawIconItem.from(readFileSync(`src/icons/${s}.png`), s, s, 32))
R.Resource.IconGroupEntry.replaceIconsForResource(res.entries, 1, 1033, icons)
const i = R.Resource.VersionInfo.createEmpty(), n = v.split('.').map(Number); i.setFileVersion(...n, 0, 1033); i.setProductVersion(...n, 0, 1033)
i.setStringValues({ lang: 1033, codepage: 1200 }, { FileDescription: 'KORT', ProductName: 'KORT', FileVersion: v, ProductVersion: v, CompanyName: 'SefBlood', OriginalFilename: 'KORT.exe', LegalCopyright: 'SefBlood' }); i.outputToResourceEntries(res.entries)
res.entries.push({ type: 24, id: 1, lang: 1033, codepage: 1200, bin: new TextEncoder().encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><assembly xmlns="urn:schemas-microsoft-com:asm.v1" manifestVersion="1.0"><dependency><dependentAssembly><assemblyIdentity type="win32" name="Microsoft.Windows.Common-Controls" version="6.0.0.0" processorArchitecture="*" publicKeyToken="6595b64144ccf1df" language="*"/></dependentAssembly></dependency><trustInfo xmlns="urn:schemas-microsoft-com:asm.v3"><security><requestedPrivileges><requestedExecutionLevel level="asInvoker" uiAccess="false"/></requestedPrivileges></security></trustInfo><application xmlns="urn:schemas-microsoft-com:asm.v3"><windowsSettings><dpiAwareness xmlns="http://schemas.microsoft.com/SMI/2016/WindowsSettings">PerMonitorV2</dpiAwareness><longPathAware xmlns="http://schemas.microsoft.com/SMI/2016/WindowsSettings">true</longPathAware></windowsSettings></application></assembly>').buffer })
res.outputResource(exe)

const parts = [], dir = []; let at = 0
for (const [name, b] of [['KORT.exe', Buffer.from(exe.generate())], ['OKU.txt', readFileSync('OKU.txt')], ['LICENSES.txt', readFileSync('LICENSES.txt')]]) {
  const z = deflateRawSync(b, { level: 9 }), h = Buffer.alloc(26); h.writeUInt16LE(20, 0); h.writeUInt16LE(8, 4); h.writeUInt16LE(((2027 - 1980) << 9) | (1 << 5) | 1, 8); h.writeUInt32LE(crc32(b), 10); h.writeUInt32LE(z.length, 14); h.writeUInt32LE(b.length, 18); h.writeUInt16LE(name.length, 22)
  const end = Buffer.alloc(14); end.writeUInt32LE(at, 10); parts.push(Buffer.from('PK\x03\x04'), h, Buffer.from(name), z); dir.push(Buffer.from('PK\x01\x02\x14\x00'), h, end, Buffer.from(name)); at += 30 + name.length + z.length
}
const d = Buffer.concat(dir), e = Buffer.alloc(18); e.writeUInt16LE(3, 4); e.writeUInt16LE(3, 6); e.writeUInt32LE(d.length, 8); e.writeUInt32LE(at, 12)
const zip = Buffer.concat([...parts, d, Buffer.from('PK\x05\x06'), e]); rmSync('release', { recursive: true, force: true }); mkdirSync('release'); writeFileSync(`release/KORT-${v}.zip`, zip)
console.log(`file=KORT-${v}.zip\nversion=${v}\nsha256=${createHash('sha256').update(zip).digest('hex')}`)
