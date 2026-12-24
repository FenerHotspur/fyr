# Desktop launcher (design, not built)

Until this exists, updates are manual, and the shop says so on every page.

**Job:** find installed titles, show newer versions, download and verify, start, uninstall.

**Shape:** a small Windows program with a local window. It reads `api/v1/updates.json` once a day at most, with `If-None-Match`, and `catalog.json` only when the visitor opens the list. It sends nothing about the user.

**What is installed:** the launcher keeps `library.json` (`id`, version, folder, SHA-256 of the main program). Titles unpack to `%LOCALAPPDATA%\FYR\titles\<id>\<version>\`. Programs the user installed in another way are shown only if he points to them.

**Update, step by step**
1. Download to a temporary file and continue after a break.
2. Compare size and SHA-256. On a difference: delete the temporary file, say so, stop.
3. Unpack beside the old version. Refuse paths that leave the folder.
4. Start the new version once. If it fails, the old one stays active.
5. Keep the previous version until the user removes it. Never touch the title's own data folder.

**Always asks first:** installing, updating, uninstalling. Uninstalling removes the program and asks separately about data. It never turns off SmartScreen or an antivirus.

**Trust:** SHA-256 over HTTPS protects against broken and swapped files, but not against someone who takes over the GitHub account. Before the launcher installs anything by itself, `updates.json` must be signed with a key kept off GitHub, and the launcher must carry the public half.

**Android:** the same file has package names and certificates, so a companion app can compare installed versions. Android itself asks the user before each installation.

**Order of work:** read-only list with versions → verified download → install and roll back → signed catalogue → background check.
