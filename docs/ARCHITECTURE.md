# Architecture

```
catalog/<id>/app.json + media/   the only thing you edit to change the shop
catalog/categories.json, collections.json
store.config.json                name, address, featured titles, developers, signing keys
        │  scripts/validate.mjs      refuses incomplete or suspicious entries
        │  scripts/fetch-games.mjs   gets browser games at a fixed commit, compares SHA-256
        │  scripts/sync-releases.mjs real addresses and download counts from Releases
        ▼
scripts/build.mjs  →  dist/          HTML per title and language, search index, feeds, API
```

**Every page is finished HTML.** Lists, title pages and links work without JavaScript. Scripts add search, filters, library, themes and the file check. `src/js/row.js` draws a list row both in the build and in the browser, so the two cannot drift apart.

**Search** runs in the visitor's browser on one index file per language. It folds Turkish and Danish letters (`sjaelland` finds *Sjælland*) and forgives one typo. A test searches 5000 titles. Lists show 60 rows at a time.

**Collections** are either picked by hand (`ids`) or by a rule (`released`, `updated`, `free`, `downloads`). *Most downloaded* stays hidden until GitHub has counted downloads. There is no way to type in a number.

**The name** is in `store.config.json`. To rename the shop, change `name`, `url` and `repo` there, and draw a new icon in `src/img`.

**The look** is a gallery: quiet walls (`--wall`, `--stone`), large works, small labels. Hedvig Letters Serif is for titles, Hedvig Letters Sans for everything else, both in one weight; size and space make the order. The one accent is the green of Copenhagen's copper roofs, used for status, focus and hover. The colour comes from the works. Every title has one drawing (`art.svg`), and the front page is only the apps, as drawing and name, with a note on those not released yet: the owner asked for nothing else there. Games and collections are in the menu; screenshots belong on the title's own page. A drawing bleeds 25% past the icon on each side, so it fits a frame of any proportion. Before adding something, remove something.

## Interfaces for other programs
- `api/v1/catalog.json`: everything, with final download addresses
- `api/v1/updates.json`: version, address, size and SHA-256 per title; small enough to ask daily
- `feed.xml`, `tr/feed.xml`, `da/feed.xml`: new versions
- `SHA256SUMS`

Fields may be added to v1. Removing or renaming one means `api/v2`.

## Prepared for later, and deliberately not built yet
| Idea | What is ready | What it would take |
|---|---|---|
| Database | One record per title with a stable `id` and `schema` number | Import the JSON files into one table; `loadCatalog()` is the only reader |
| Several developers | `developers` and `developer` | A review rule for pull requests per folder |
| Accounts, synced library | The library is `{id: version}` in the browser | A server; free static hosting cannot do it |
| Ratings and reviews | Nothing, on purpose | Accounts and moderation first, otherwise they can be faked |
| Notifications | Feed, library page, `updates.json` | The launcher, or web push with a server |
| Android companion | Package names and signing certificates are in the catalogue | An app that reads `updates.json` |
| Offline browsing | Service worker keeps visited pages and games | – |
| More languages | One file per language in `src/i18n` | Translate it and the catalogue texts, add it to `languages` |
