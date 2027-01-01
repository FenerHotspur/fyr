// Puts the window together in one file: ui/index.html. Needs esbuild and @fontsource-variable/archivo; KIT is the folder where they are installed.
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
const kit = (process.env.KIT || process.cwd()) + '/', need = createRequire(kit + 'x.js'), at = f => new URL('src/' + f, import.meta.url)
const out = await need('esbuild').build({ entryPoints: [at('main.js').pathname], bundle: true, minify: true, format: 'iife', target: 'es2022', write: false, nodePaths: [kit + 'node_modules'], legalComments: 'none', loader: { '.webp': 'dataurl' }, charset: 'utf8' })
const font = (n, r) => `@font-face{font-family:Archivo;src:url(data:font/woff2;base64,${readFileSync(`${kit}node_modules/@fontsource-variable/archivo/files/archivo-${n}-standard-normal.woff2`).toString('base64')}) format("woff2");font-weight:100 900;font-stretch:62% 125%;unicode-range:${r}}`
const css = font('latin', 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215') + font('latin-ext', 'U+0100-0130,U+0132-0151,U+0154-02BA,U+1E00-1E9F,U+1EF2-1EFF') + readFileSync(at('style.css'), 'utf8').replace(/photo\((\w+)\)/g, (_, n) => `url(data:image/webp;base64,${readFileSync(at(`photos/${n}.webp`)).toString('base64')})`)
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
writeFileSync(new URL('ui/index.html', import.meta.url), readFileSync(at('index.html'), 'utf8').replace('/*CSS*/', () => css).replace('/*JS*/', () => js + '\n/* Archivo, SIL Open Font License 1.1, The Archivo Project Authors. */'))
