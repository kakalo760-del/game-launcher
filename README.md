# Game Launcher

A personal launcher that puts every game on the PC in one window: standalone PC games, Steam, Riot, and PlayStation games (PS1, PS2, PS3, PS4, PSP) through emulators, with a themed home screen per console and a store for free homebrew.
Dark cover grid for the desk, full-screen **couch mode** for the controller. Built with Electron (plain HTML/CSS/JS).

## Documentation
- **[User guide](docs/USER-GUIDE.md)**: where games come from, the window, couch mode and controls, playtime, covers, save backups, settings, emulators, after a Windows reinstall, troubleshooting.
- **[Developer guide](docs/DEVELOPER.md)**: architecture, data model, scanner rules, launching, playtime tracker, cover art, saves, IPC reference, testing, how to extend it.

## Quick start
```powershell
npm install
npm start
```
Or double-click **`Start Game Launcher.cmd`** (runs the bundled Electron; Node.js not needed).
On every start it scans the drives and downloads missing cover art in the background. The library is stored in `data\`.

## What it finds
| Source | Where | How it starts |
|---|---|---|
| PC games | each folder in `D:\Games`, `H:\Games` | the game's `.exe`, picked automatically |
| Steam | `D:\SteamLibrary`, `H:\SteamLibrary`, and every library Steam lists | `steam://rungameid/<id>` |
| Riot | `D:\Games\Riot Games` | Riot Client `--launch-product` |
| PS1 / PS2 / PSP | `G:\ROMs\ps1`, `ps2`, `psp` | DuckStation / PCSX2 / PPSSPP, full screen |
| PS3 | `G:\ROMs\ps3` | RPCS3 |
| PS4 | `G:\ROMs\ps4` (game folders with `eboot.bin`) | shadPS4 |
| Anything else | **＋ Add** → pick an `.exe` | that `.exe` |

## Features
- Cover grid, categories, search, tags, favorites, sorting, *Continue playing* row.
- Details panel: playtime, last played, launches, rename, hide, launch options, cover/background picker.
- **Playtime tracking** for every kind of game (watches processes running from the game's folder).
- **Cover art** from Steam automatically; SteamGridDB (free API key) for PlayStation and non-Steam games.
- **Save backup / restore** compatible with `D:\Games\_SaveBackups` and its `manifest.json`; restores keep a copy of the current saves.
- **Couch mode**: full screen, big tiles, Xbox/PlayStation controller navigation.
- Moved or renamed games keep their playtime and tags.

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
Portable copies live in `emulators\<name>` (not in git): DuckStation (PS1), PCSX2 2.8.2 (PS2), RPCS3 0.0.44 (PS3), shadPS4 0.21.0 (PS4), PPSSPP 2.0 (PSP).
BIOS and firmware files must come from your own consoles and are never committed. Setup details are in the [user guide](docs/USER-GUIDE.md#10-emulators).

## Dev
- `npm run check`: print what the scanner finds without opening the window.
- `node scripts/helpers-check.js`: check save paths and the playtime watcher.
- F12 in the app opens DevTools. More in the [developer guide](docs/DEVELOPER.md#14-testing).
