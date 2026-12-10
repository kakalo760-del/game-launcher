# Game Launcher — User Guide

One window for every game on this PC: standalone PC games, Steam, Riot, and PlayStation games (PS1, PS2, PS3, PS4, PSP) through emulators, plus a store for free PlayStation homebrew.
Everything (the app, the library, playtime, covers, emulators, BIOS files) lives on **G:**, so it survives a Windows reinstall that wipes C:.

---

## 1. Starting the launcher

| How | When |
|---|---|
| Double-click **`G:\Game Launcher\Start Game Launcher.cmd`** | Normal use. Works without Node.js installed. |
| `npm start` in `G:\Game Launcher` | When developing. |

On every start the launcher **rescans the drives**, then shows the library. Cover art for new games downloads in the background; a small progress box in the bottom-left corner shows how far it is.

---

## 2. Where games come from

The launcher finds games on its own. Nothing has to be imported by hand.

| Source | Looks in | How a game is started |
|---|---|---|
| **PC** | every folder inside `D:\Games` and `H:\Games` | the game's `.exe`, picked automatically |
| **Steam** | `D:\SteamLibrary`, `H:\SteamLibrary`, `C:\Program Files (x86)\Steam`, plus every library listed in Steam's `libraryfolders.vdf` | through Steam (`steam://rungameid/<id>`) |
| **Riot** | `D:\Games\Riot Games`, `H:\Games\Riot Games` | Riot Client with the right product (League of Legends, VALORANT, Legends of Runeterra, 2XKO) |
| **PS1** | `G:\ROMs\ps1` | DuckStation, full screen |
| **PS2** | `G:\ROMs\ps2` | PCSX2, full screen |
| **PS3** | `G:\ROMs\ps3` | RPCS3 |
| **PS4** | `G:\ROMs\ps4` | shadPS4, full screen |
| **PSP** | `G:\ROMs\psp` | PPSSPP, full screen |
| **Your own** | **＋ Add** button → pick any `.exe`, `.bat`, `.lnk` or `.url` | that file |

### PlayStation file types

| Console | Files the launcher lists |
|---|---|
| PS1 | `.cue` `.chd` `.pbp` `.m3u` `.iso` `.img` `.ecm` `.mds` |
| PS2 | `.iso` `.chd` `.cso` `.zso` `.gz` `.bin` `.mdf` `.nrg` `.elf` `.001` |
| PS3 | game folders containing `PS3_GAME\USRDIR\EBOOT.BIN` (or `USRDIR\EBOOT.BIN`), and `.iso` |
| PS4 | dumped game folders (e.g. `CUSA12345`) containing `eboot.bin`, directly in `ps4` or one level deeper |
| PSP | `.iso` `.cso` `.chd` `.pbp` `.elf` |

Rules that keep the list clean:
- Files can sit directly in the console folder or in sub-folders (up to 3 levels).
- If a folder has a `.cue`, its `.bin` track files are not listed separately.
- If a folder has an `.m3u` playlist (multi-disc games), only the playlist is listed.
- Names are tidied: `Driver 2 (USA) (Disc 1) (Rev 1).cue` shows as **Driver 2** with a **USA** tag.
- PS3 and PS4 folder games use the real title from `PARAM.SFO` / `sce_sys\param.sfo` when it exists.

### Folders that are skipped
Some folders in `D:\Games` are tools, not games. These are ignored by default (editable in Settings):
`_…` (anything starting with an underscore, e.g. `_SaveBackups`), `Riot Games`, `3CXPhone…`, `Chiaki…`, `PS4…`, `pppwn…`, `pcsx2…`, `WPS Dune Launcher…`.

---

## 3. The main window

```
┌ GAME LAUNCHER ─────────────── [Search] [Tag] [Sort] [+Add] [Rescan] [⚙] [🎮 Couch mode] ┐
│ All · ★ Favorites · Recent · PC · Steam · Riot · PS1 · PS2 · PS3 · PS4 · PSP · (Hidden) · (Missing) · 🛒 Store │
├──────────────────────────────────────────────────────────────┬────────────────────┤
│  Continue playing  ▢ ▢ ▢ ▢                                    │   Details panel    │
│  ▢ ▢ ▢ ▢ ▢ ▢ ▢   cover grid                                   │   (when a game is  │
│  ▢ ▢ ▢ ▢ ▢ ▢ ▢                                                │    selected)       │
└──────────────────────────────────────────────────────────────┴────────────────────┘
```

- **Category tabs** (with a count on each): *All, Favorites, Recent, PC, Steam, Riot, PS1, PS2, PS3, PS4, PSP*, and **🛒 Store** at the end.
  *Hidden* and *Missing* only appear when something is hidden or missing.
- **Continue playing** row: the 10 most recently played games, shown on *All* when no search or tag filter is active.
- **Search** (press `/`): matches title, tags, or a platform name (typing `ps2` shows PS2 games).
- **Tag filter**: appears once at least one game has a tag.
- **Sort**: A–Z, Last played, Most played, Recently added.
- **Tiles**: cover art with a platform badge, ★ for favorites, and a green **● Playing** bar while the game runs.
  Games without art get a coloured tile with the title on it. Missing games are greyed out.
- **Click** a tile → details panel. **Double-click** → play.
- The blurred background follows the selected game's artwork.

### Console home screens
Opening a console tab (PS1, PS2, PS3, PS4, PSP) shows that console's own home screen above its games, and the whole window takes on that console's colours:

| Console | Look |
|---|---|
| PS1 | warm grey, CRT scan-lines, typewriter-style title |
| PS2 | deep night blue with glowing light columns |
| PS3 | charcoal with silver sheen bands |
| PS4 | navy blue with soft light circles |
| PSP | glossy black with a chrome reflection |

The designs are the launcher's own (no console logos or copies of Sony's menus). Each home screen shows:
- the console's name, launch year and a one-line description;
- **▶ Continue <last game>**, **⚙ Emulator settings** (opens the emulator on its own), **📁 Game folder** (opens `G:\ROMs\<console>`), **🛒 Homebrew** (opens the store on that console);
- number of games (and how many are homebrew), total time played, most played, last played;
- system status: whether the emulator is installed, whether the BIOS / firmware is in place, and where game files go.

---

## 4. The details panel

| Section | What it does |
|---|---|
| **Play** | Starts the game. Turns green (**● Playing**) while it runs. Greyed out if the game can't start (no `.exe`, emulator missing, game not on disk). |
| **Stats** | Time played, last played, number of launches. |
| **★ Favorite / 📁 Folder / ✎ Rename / Hide** | Rename keeps your title even after rescans. Hidden games move to the *Hidden* tab. |
| **Remove** | Only for games you added yourself or games that are missing. Never deletes files. |
| **Tags** | Type and press Enter to add; ✕ to remove. Tags you already use are suggested. |
| **Launch** | PC: the `.exe` path, a list of other `.exe` files found in the folder, **Browse…**, and launch options (e.g. `-dx12 -skipintro`). PlayStation: the game file, which emulator runs it, and per-game emulator options. Steam/Riot: how it starts. |
| **Artwork** | **Find cover** (search online again), **Choose cover…**, **Choose background…** (your own image files). |
| **Saves** | Save folders for this game, whether each exists, when it was last backed up. **Back up**, **Restore**, **＋ Save folder…**, ✕ to stop tracking a folder. |

---

## 5. Homebrew store (🛒)

The last tab, **🛒 Store**, is a small store of **free homebrew**: games and apps made by fans and shared for free by their authors. Each item downloads one file from the project's own GitHub release page.

| Console | Item | What it is |
|---|---|---|
| PS1 | **Cave Story (PSX port)** | The freeware classic Cave Story, ported to the original PlayStation. Uses the USA disc image. |
| PS2 | **wLaunchELF** | PS2 file manager / launcher (an app). In PCSX2 it may only show a black screen. |
| PSP | **Spelunky PSP** | Open-source remake of the freeware Spelunky Classic. |
| PS3 / PS4 | none yet | Almost all PS3/PS4 homebrew needs a modded real console or files from another game. |

- Filter by console with the chips at the top right.
- **⤓ Install** shows download progress, saves the file into `G:\ROMs\<console>\Homebrew\<name>\`, rescans, and adds the game to your library tagged **Homebrew**.
- Once installed: **▶ Play** and **Remove** (asks first; deletes only that item's Homebrew folder). Playtime is kept if you install it again.
- **Project page ↗** opens the project on GitHub.
- Controller: move between cards, **A** install/play, **Y** project page, **B** back to *All*, **LB/RB** switch tabs.
- The list comes from `G:\Game Launcher\store\catalog.json`. You can add entries there (see the developer guide). Only add software its authors share for free.

## 6. Couch mode (controller)

Press **🎮 Couch mode**, **F11**, or **Start (☰)** on a controller.
The window goes full screen, tiles get bigger, the background shows the selected game's art, and a hint bar along the bottom shows the selected game and the buttons.

### Controls

| Controller (Xbox / PlayStation) | Keyboard | In the grid | In the details panel |
|---|---|---|---|
| D-pad / left stick | Arrow keys | Move | Move between buttons |
| **A** / Cross | Enter | Play | Press the highlighted button |
| **B** / Circle | Esc | Close details / clear search | Close |
| **X** / Square | I | Open details | Close |
| **Y** / Triangle | F | Favorite | Favorite |
| **LB / RB** | Q / E | Previous / next category | — |
| **Start (☰)** | F11 | Couch mode on/off | — |
| — | `/` | Search | — |

Holding a direction repeats the move. The first time a controller button is pressed outside couch mode, the launcher suggests turning it on.

### Inside a game
DuckStation and PCSX2 are set up so that the controller's **Guide / Home** button (or **Esc**) opens the emulator's pause menu. Choose **Exit** there to go back to the launcher.

---

## 7. Playtime tracking

When you press Play, the launcher watches for **any program running from that game's folder** (for emulators: the emulator's folder).

- It checks every 10 seconds and adds the time while the game runs.
- It waits up to 3 minutes for the game to appear (Steam updates and the Riot Client can be slow).
- After the game has been gone for two checks in a row, the session ends and *last played* is updated.

It works for direct `.exe` games, Steam, Riot and emulators alike.
**Limit:** games that run as administrator may hide their path from the check; then the launch is counted but the time may not be.

If a game file or folder moves (renamed folder, ROM moved out of a sub-folder), the next scan recognises it and keeps its playtime, launches, favorites, tags and save folders.

---

## 8. Cover art

1. **Steam games** get their art directly from Steam (portrait cover + wide background).
2. **Other PC games** are looked up in the Steam store by name. Edition words are tried with and without (*"The Witcher 3 - Complete Edition"* → *"The Witcher 3"* → matches *"The Witcher 3: Wild Hunt"*). Only close name matches are accepted so the wrong game's art isn't used.
3. **PlayStation games, and anything not on Steam** (FIFA 12–17, GTA VI, League…): add a free **SteamGridDB API key** in Settings (steamgriddb.com → Preferences → API). Then **⚙ → Re-fetch all covers**.
4. **Pick one yourself** (details panel → Artwork):
   - **🖼 Pick cover…** shows the top 10 pictures from a web image search (*"<game> <console> cover"*, tall pictures only) right inside the launcher. **Click one and it's set.** Change the words and press Search for other results, or switch to **Background** to pick a wide background picture.
   - **↓ Auto** runs the automatic search (Steam / SteamGridDB) again.
   - **📋 Paste cover**: in any browser, right-click a picture → *Copy image* (or copy an image link), then press Paste cover.
   - **Choose file…** uses an image already on your PC.

   Covers you pick yourself are never replaced by *Re-fetch all covers*.

If the Steam store rate-limits the launcher, it waits and retries; games it couldn't reach are tried again on the next start.
Art is saved in `G:\Game Launcher\data\art`.

---

## 9. Save backups

Backups use the same folder layout and `manifest.json` as **`D:\Games\_SaveBackups`**, so the backups made before the Windows reinstall keep working.

```
%DOCUMENTS%\FIFA 17                 ⇄  D:\Games\_SaveBackups\DOCUMENTS\FIFA 17
%USERPROFILE%\Saved Games\CD Projekt Red  ⇄  D:\Games\_SaveBackups\USERPROFILE\Saved Games\CD Projekt Red
%LOCALAPPDATA%\Stalker2             ⇄  D:\Games\_SaveBackups\LOCALAPPDATA\Stalker2
```

- **Automatic suggestions:** when a game is first found, save folders already in `manifest.json` under a matching game name are attached to it.
- **＋ Save folder…**: pick any folder; it is stored with a `%TOKEN%` (`%DOCUMENTS%`, `%APPDATA%`, `%LOCALAPPDATA%`, `%USERPROFILE%`, `%PUBLIC%`, `%ProgramData%`) so it still works after a reinstall with a different user path.
- **Back up**: copies each save folder into the backup folder and updates `manifest.json` (size, date).
- **Restore**: asks first, then copies the **current** saves to `D:\Games\_SaveBackups\_before-restore\<date-time>\…` before copying the backup over them. Nothing is lost if you restore by mistake.
- **Emulator saves** (memory cards, save states) are inside the emulator folders on G:, so they don't need backing up for a reinstall.

---

## 10. Settings (⚙)

| Setting | Default |
|---|---|
| PC game folders | `D:\Games`, `H:\Games` |
| Steam libraries | `D:\SteamLibrary`, `H:\SteamLibrary`, `C:\Program Files (x86)\Steam` |
| Riot Games folders | `D:\Games\Riot Games`, `H:\Games\Riot Games` |
| Skip these folder names | regular expressions, one per line (see §2) |
| ROM folder | `G:\ROMs` (with `ps1`, `ps2`, `ps3`, `psp` inside) |
| Emulators folder | `G:\Game Launcher\emulators` |
| Save backup folder | `D:\Games\_SaveBackups` |
| SteamGridDB API key | empty |
| Emulators | per console: program (empty = auto-detect) and options, where `{file}` is replaced by the game file |

Default emulator options:

| Console | Options |
|---|---|
| PS1 (DuckStation) | `-batch -fullscreen -- "{file}"` |
| PS2 (PCSX2) | `-batch -fullscreen -- "{file}"` |
| PS3 (RPCS3) | `--no-gui "{file}"` |
| PS4 (shadPS4) | `-f true -g "{file}"` |
| PSP (PPSSPP) | `--fullscreen "{file}"` |

`-batch` makes DuckStation/PCSX2 close completely when you exit the game, which returns you to the launcher.
**Save & rescan** applies the changes and scans again.

---

## 11. Emulators

All four are **portable** copies inside `G:\Game Launcher\emulators` (installed 2026-12-10, not stored in git):

| Folder | Emulator | Version | Portable via | Setup done |
|---|---|---|---|---|
| `duckstation` | DuckStation (PS1) | latest build | `portable.txt` | BIOS `SCPH1001.BIN` in `bios\`; setup wizard skipped; gamepad mapped (A/B/X/Y = Cross/Circle/Square/Triangle, D-pad, sticks, triggers, Start/Back); Guide = pause menu |
| `pcsx2` | PCSX2 (PS2) | 2.8.2 | `portable.ini` | BIOS v2.00 USA/Europe/Japan in `bios\`, **Europe** selected; setup wizard skipped; gamepad mapped the same way; Guide = pause menu |
| `rpcs3` | RPCS3 (PS3) | 0.0.44-20769 | always portable | Sony PS3 firmware installed |
| `shadps4` | shadPS4 (PS4) | 0.21.0 | `user\` folder next to the exe | ready; some games need system modules from your own PS4 in `user\sys_modules` |
| `ppsspp` | PPSSPP (PSP) | 2.0 | zip build, saves in `memstick\` | ready |

Tested: Driver 2 and Cave Story (PS1), FIFA 13 (PS2). PS3, PS4 and PSP have not been tested with a commercial game yet. PS4 emulation is still early, so many PS4 games won't run.

To change emulator settings (graphics, resolution, controller), start the emulator's `.exe` directly from its folder; the launcher uses the same settings.
BIOS and firmware files must come from your own consoles.

---

## 12. Your data

| What | Where |
|---|---|
| Library (games, playtime, tags, favorites, save folders) | `G:\Game Launcher\data\library.json` |
| Settings | `G:\Game Launcher\data\settings.json` |
| Installed homebrew (store) | `G:\Game Launcher\data\homebrew-installed.json` |
| Cover / background images | `G:\Game Launcher\data\art\` |
| Emulators, their settings, memory cards, save states | `G:\Game Launcher\emulators\` |
| PlayStation game files | `G:\ROMs\` |
| PC save backups | `D:\Games\_SaveBackups\` |

Back up `data\` if you want to keep your library and playtime safe. Deleting `library.json` resets the library (it is rebuilt on the next scan, without playtime).

---

## 13. After a Windows reinstall

1. Install the **Microsoft Visual C++ 2015–2022 Redistributable (x64)** (RPCS3 and PCSX2 need it).
2. Install **Steam** to `C:\Program Files (x86)\Steam` and add the libraries `D:\SteamLibrary` and `H:\SteamLibrary` in Steam's settings.
3. Install the **Riot Client** (or run the one in `D:\Games\Riot Games\Riot Client` once).
4. Start the launcher. Library, playtime, covers, emulators and BIOS files are already there.
5. Restore PC saves from each game's details panel (**Restore**).

---

## 14. Troubleshooting

| Problem | Fix |
|---|---|
| A PC game starts the wrong program | Details → pick another `.exe` from the list, or **Browse…** |
| A game needs admin rights | The launcher hands it to Windows, which shows the UAC prompt. |
| Play is greyed out on a PS game | The emulator wasn't found: check the yellow note in the details panel, or set the program in ⚙ Settings. |
| An emulator shows its setup wizard instead of the game | Run that emulator's `.exe` once and finish the wizard, then Play again. |
| A game is missing from the list | Check its folder is under a folder in Settings and not matched by the skip-list, then **Rescan**. |
| A game shows as *Missing* | Its folder/drive isn't there. Plug the drive in and rescan, or **Remove** it. |
| Wrong or no cover | **Find cover**, **Choose cover…**, or add a SteamGridDB key. |
| Steam game shows "Not installed in this library" | Steam lists it but its folder is gone; install it again in Steam. |
| Playtime didn't count | The game may run as administrator, or from a different folder than the one it was launched from. |
| Something else | Press **F12** in the launcher to open the developer console and look for errors. |
