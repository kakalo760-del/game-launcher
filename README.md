# Game Launcher

A personal launcher for this PC's games in one window: standalone PC games, Steam, Riot and PlayStation games through emulators (PS1, PS2, PS3, PSP).
Built with Electron (HTML/CSS/JS).

## Start it
Double-click **`Start Game Launcher.cmd`**, or run `npm start` in this folder.
On first start it scans the drives and fetches cover art. The library is saved in `data\` (on G:, so it survives a Windows reinstall).

## What it finds
| Source | Where | How it starts |
|---|---|---|
| PC games | each folder in `D:\Games`, `H:\Games` | the game's `.exe` (picked automatically; change it in the details panel) |
| Steam | `D:\SteamLibrary`, `H:\SteamLibrary`, and any library Steam lists | `steam://rungameid/<id>` |
| Riot | `D:\Games\Riot Games` | Riot Client with `--launch-product` |
| PS1 / PS2 / PSP | `G:\ROMs\ps1`, `ps2`, `psp` (`.cue/.chd/.iso/.pbp/.m3u/.cso`…) | DuckStation / PCSX2 / PPSSPP, full screen |
| PS3 | `G:\ROMs\ps3` (game folders with `PS3_GAME\USRDIR\EBOOT.BIN`, or `.iso`) | RPCS3 |
| Anything else | **＋ Add** → pick an `.exe` | that `.exe` |

Folders, skip-list and emulator options are all in **⚙ Settings**.

## Features
- Cover grid with a details panel: playtime, last played, launches, tags, favorites, hide, rename, launch options.
- **Playtime tracking**: after a launch it watches for any process running from the game's folder (also works for Steam/Riot/emulators).
- **Covers**: from Steam's image CDN automatically. For PlayStation and non-Steam games add a free SteamGridDB API key in Settings, or pick an image.
- **Save backup / restore** per game, using the same layout and `manifest.json` as `D:\Games\_SaveBackups`. Save folders already in that manifest are filled in automatically. A restore first copies the current saves to `_SaveBackups\_before-restore\<time>`.
- **Couch mode** (🎮 button, F11, or Start on a controller): full screen, big tiles, controller navigation.

## Controls
| Controller | Keyboard | Action |
|---|---|---|
| D-pad / left stick | arrows | move |
| A (Cross) | Enter | play |
| X (Square) | I | details |
| Y (Triangle) | F | favorite |
| LB / RB | Q / E | previous / next category |
| B (Circle) | Esc | back |
| Start | F11 | couch mode on/off |
| | / | search |

## Emulators
Put **portable** copies in `emulators\` so their settings, memory cards and saves stay on G::
- `emulators\duckstation` — DuckStation (PS1). Add an empty `portable.txt` next to the exe. PS1 BIOS files go in its `bios` folder.
- `emulators\pcsx2` — PCSX2 (PS2), portable build (add `portable.ini` if the build doesn't have it). PS2 BIOS in its `bios` folder.
- `emulators\rpcs3` — RPCS3 (PS3), always portable. Install the PS3 firmware once from RPCS3's File menu.
- `emulators\ppsspp` — PPSSPP (PSP), the zip version.

Until DuckStation/PCSX2 are there, PS2 falls back to the old copy in `D:\Games\pcsx2-2-1-141`.
BIOS and firmware files have to be dumped from your own consoles; the launcher doesn't include any.

## Dev
- `npm run check` — print what the scanner finds without opening the window.
- `node scripts/helpers-check.js` — check save paths and the playtime watcher.
- F12 in the app opens DevTools.
