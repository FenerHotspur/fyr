# FYR

A shop window for independent apps and browser games. *Fyr* is Danish for lighthouse.

One JSON file per title goes in, plain HTML in English, Turkish and Danish comes out. The site has no server, no database, no cookies and no runtime dependencies. It is hosted on GitHub Pages, and program files are hosted on GitHub Releases.

```
npm run build     check the catalogue, fetch the games, build dist/
npm run serve     look at it: http://127.0.0.1:4173/fyr/
npm test          catalogue, search and link tests
npm ci && npx playwright install && npm run test:browser
```

Building needs Node 22 or newer and nothing else.

| I want to | Read |
|---|---|
| add a title or publish a new version | [docs/PUBLISHING.md](docs/PUBLISHING.md) |
| understand how it is built | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| know what is protected, and what is not | [docs/SECURITY.md](docs/SECURITY.md) |
| set up the repository from nothing | [docs/SETUP.md](docs/SETUP.md) |
| plan the desktop launcher | [docs/LAUNCHER.md](docs/LAUNCHER.md) |

The titles in the shop keep their own licences, shown on their pages. The shop's own code is all rights reserved by its owner. The typefaces are Hedvig Letters Serif and Sans (SIL Open Font License, `src/fonts/OFL.txt`).
