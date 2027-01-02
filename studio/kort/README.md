# KORT
SD cards as game cartridges for Windows. Put a card in and its game starts; with several games on a card, a menu opens.

- **On a card**: games from Steam, GOG, Epic and Amazon Games, copied to the card (or only a key, with the game staying on the PC), and the owner's own cartridge dumps for 23 consoles, opened in his own RetroArch or another emulator. As many games as fit; single games go off or on again at any time.
- **Covers**: seven drawn styles, the real cover found by the program, or the owner's own picture, printed in real size as a label or a folded sleeve.
- **While playing**: the cartridge on the screen wears the cover of the chosen game, RetroArch keeps its saves on the card (`saves.go`), a log counts time and starts, a die picks a game, a note comes with a gift, and couch mode works by controller.
- **Health** (`health.go`): every copied file has a hash in `\KORT\check.json`; a check reads past the Windows cache, and damage is repaired from the PC.
- **On Android** (`android/`): the same page in a small app. Finds covers, keeps the shelf of the computer, reads a card through Android's own folder permission, starts dumps in RetroArch, takes games off and puts dumps on. It can't sign a card, so the computer asks once after that. `tests/android.mjs` runs it on an emulator; the APK itself is built and signed on the owner's laptop.
- **In the browser**: `ui/index.html` also works alone, as the cover and printing part for phones.

## How it is built
One Go program without outside packages (`main.go` the watcher and its local server, `card.go` the card, `games.go` the stores, `roms.go` the dumps, `win_windows.go` Windows) and one page (`src/`, photographs for the table: `photos.py` cuts them out of the originals), shown in an Edge window.

```
KIT=<folder with esbuild @fontsource-variable/archivo qrcode-generator resedit>
node build.mjs        # ui/index.html
go test ./...         # the core
NODE_TOOLS=<package.json next to playwright> node tests/window.mjs   # the whole program with folders as cards
node build-exe.mjs    # release/KORT-<version>.zip
```
`.github/workflows/kort.yml` builds the zip, runs it on a real Windows with a virtual disk as the card and stand-ins for the games, and only then publishes it as the release `kort-<version>`. A version that is already published is never replaced.

## Rules it keeps
- Games from no store (`extra.go`): he picks one .exe or dump in a Windows dialog and gives it a name and a console. The folder of an .exe is copied whole; folders that hold other things too are refused, and his own files are never deleted from the PC.
- It only writes in `\KORT` on the card, its own program as `\KORT.exe` (`carry.go`; a stranger's file of that name is left alone), and in `\SteamLibrary` for Steam games it put there itself, never formats, and never touches other files.
- A card can only ask for three things: a game by its store number, a GOG, Epic or Amazon program inside its own folder (checked by hash), or a dump of a known kind. The PC's own emulators come first. The RetroArch on a card is only used when the PC has none, the card was accepted, and every program file of it still has the hash that was signed with the card.
- Cards carry a signature from the PC that made them. Any other card asks before the first start; starting the `KORT.exe` on the card is the same yes, and holds for that session. The hash covers the program that starts, not every file next to it, so that question matters.
- To find covers it asks only the hosts listed in `find.go`, only with the name or number of a game, and only while that is switched on. No cover comes with the program.
- The local server answers only to this computer, with a new key at every start.
- A game is only taken off the PC after a clear yes, and only when every file there is the same as what was copied to the card and the copy can be read back. GOG and Amazon games go through their own uninstaller when there is one. Exactly the compared files are deleted, never a whole folder blindly.
- No games, firmware, covers of real games or download links come with it, and no protection is removed.

## Not tried yet
A physical card reader, the real Steam, Epic, GOG, Amazon Games and RetroArch, and a real phone. The tests use stand-ins; the saves were tried once with a real RetroArch 1.18 on Linux.
