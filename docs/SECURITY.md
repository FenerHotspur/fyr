# Security

**What is done**
- Every download has a size and SHA-256 in the catalogue. The build, the mirror and the weekly check compare the real file with it and stop at a difference.
- Sources are pinned to a full commit hash or a release, and only from owners we list.
- New files are scanned with ClamAV before they are published. A clean scan is not proof that a file is harmless.
- Pages have a strict content security policy: no inline code, nothing from other sites. All catalogue text is escaped, and SVG icons with active content are refused.
- Title pages show signing certificate, package name and permissions.
- Workflows are pinned to commit hashes and get only the rights each job needs. The site itself has no dependencies; Playwright and axe-core are used only for tests and are audited.
- No keys, passwords or program files belong in this repository. `.gitignore` and a test keep program files out.

**What is not protected**
- GitHub Pages cannot send its own security headers, so `frame-ancestors` is not possible. Other sites can show this one in a frame. There is no login to steal.
- Browser games run in a frame on the same address as the shop, because they need to save. The frame blocks pop-ups and leaving the page, but it does not separate a hostile game. Only publish games whose source we control.
- Sites under `fenerhotspur.github.io` share browser storage. Keys here start with `fyr.`.
- Several apps are signed with a key named “Android Debug”. It is stable, but its standard password is publicly known, so guard the key file. Moving to a named key means users must uninstall the old app once.

**Reporting:** open an issue, or use *Report a vulnerability* under the Security tab for anything that should not be public.
