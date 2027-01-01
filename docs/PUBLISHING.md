# Publishing

## A new version of a title already in the shop
1. Put the new file in the title's own repository, as always.
2. `npm run bump -- holte-station 9.0.2` finds the file, measures it and writes version, size, SHA-256 and commit into `catalog/holte-station/app.json`.
3. Write what changed under `changelog`, in all three languages.
4. `npm run check`, then commit to `main`.

GitHub does the rest: it checks everything, scans the file, creates the release `holte-station-9.0.2`, rebuilds the site, puts it online and tests the live page. If one step fails, the old site stays.

A browser game works the same way. The file is taken from the newest commit of its repository.

## A new title
1. `npm run new -- my-title app "My Title"` creates the folder.
2. Add `media/icon.svg` (the drawing at launcher size), `media/art.svg` (the same drawing with 25% more ground on each side) and `media/share.webp` (1200×630, for links shared elsewhere). Screenshots are optional: `s1.webp`, `s2.webp` … with `s1-s.webp` … (560 wide).
3. Fill in the texts. `npm run check` lists what is missing, in plain words.
4. Leave `status` at `preparing` until there is something to download. Such a title may not have a download button.

### Where a file may come from
```json
"source": {"repo": "FenerHotspur/anttube", "commit": "<40 characters>", "path": "download/App.apk"}
"source": {"repo": "FenerHotspur/Voice-Studio", "release": "v1.0.0", "asset": "Voice-Studio-1.0.0.zip"}
```
Use the first for files in a repository and the second for large Windows packages. Only owners listed in `allowedSourceOwners` are accepted.

### Small browser apps made for the shop
Their source is in `studio/<id>/index.html`: one file each, no libraries, three languages. Commit the file first, then put that commit, its size and its SHA-256 under `play` in `catalog/<id>/app.json`.

### Before a title goes from `preparing` to released
- It starts on a clean machine or device.
- It does what its page says. Known faults are listed under `knownIssues`.
- An Android file is not debuggable and is signed with the same key as last time.
- We have the right to distribute everything inside it, and the licence is stated.

## Taking a title away
Delete its folder and its name in `related`, `collections.json` and `featured`. `npm run check` finds the leftovers. Releases stay until someone deletes them by hand on GitHub.
