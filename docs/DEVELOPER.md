# Game Launcher — Developer Guide

How the launcher is built, how the pieces talk to each other, and where to change things.
For how to *use* it, see [USER-GUIDE.md](USER-GUIDE.md).

---

## 1. Stack

| Part | Choice |
|---|---|
| Shell | Electron 39 (`devDependencies` only; no other runtime dependencies) |
| Main process | Node.js, CommonJS, no framework |
| UI | Plain HTML/CSS/JS in `renderer/` (no bundler, no build step) |
| Storage | JSON files in `data/` |
| External calls | Steam store / image CDN, SteamGridDB (optional), nothing else |

`npm install` then `npm start`. `Start Game Launcher.cmd` runs `node_modules\electron\dist\electron.exe` directly, so Node.js is only needed for development.

---

## 2. Project layout

```
G:\Game Launcher
├─ main.js                 Electron main process: window, IPC handlers, rescan/merge, art queue
├─ preload.js              Exposes window.api (a fixed list of IPC calls) to the page
├─ lib/
│  ├─ store.js             Paths, default settings, JSON load/save (atomic write)
│  ├─ scanner.js           Finds games: PC folders, Steam, Riot, ROMs; finds emulators
│  ├─ launcher.js          Starts a game per platform; returns the folder to watch
│  ├─ tracker.js           Playtime: polls for processes running from a folder
│  ├─ art.js               Cover/background download (Steam CDN, store search, SteamGridDB)
│  └─ saves.js             Save backup/restore using D:\Games\_SaveBackups layout + manifest
├─ renderer/
│  ├─ index.html           Page skeleton + CSP
│  ├─ style.css            Theme (CSS variables), grid, details panel, couch mode
│  └─ app.js               State, filtering/sorting, rendering, details, settings dialog,
│                          keyboard + gamepad navigation
├─ scripts/
│  ├─ scan-check.js        Prints what the scanner finds (no window)
│  └─ helpers-check.js     Checks save-path tokens and the process watcher
├─ docs/                   This documentation
├─ emulators/<name>/       Portable emulators (git-ignored except .keep)
├─ data/                   library.json, settings.json, art/ (git-ignored)
└─ Start Game Launcher.cmd
```

---

## 3. How it fits together

```
 renderer/app.js  ──window.api.*──▶  preload.js  ──ipcRenderer.invoke──▶  main.js (ipcMain.handle)
        ▲                                                                   │
        │  'games' / 'toast' / 'progress' / 'fullscreen' events             ├─ lib/scanner.js
        └────────────────────────────────────────────────────────────────── ├─ lib/launcher.js ─▶ game / Steam / Riot / emulator
                                                                            ├─ lib/tracker.js  ─▶ powershell Get-Process (every 10 s)
                                                                            ├─ lib/art.js      ─▶ Steam / SteamGridDB
                                                                            ├─ lib/saves.js    ─▶ D:\Games\_SaveBackups
                                                                            └─ lib/store.js    ─▶ data\*.json
```

- The main process owns all state (`library`, `settings`). The renderer keeps a copy and re-renders when it receives a `games` event.
- Every change goes through an IPC call; main persists to disk and pushes the full game list back (`pushGames()`).

### Start-up sequence
1. `main.js` loads `settings.json` and `library.json` (defaults if missing).
2. Window opens; renderer calls `api.state()` and shows the saved library at once.
3. On `did-finish-load`, main runs `rescan()`, then `fetchMissingArt()` in the background.

---

## 4. Data model

### `data/library.json`
```jsonc
{
  "lastScan": "2026-12-10T20:25:00.000Z",
  "games": [ /* Game */ ]
}
```

### Game record

| Field | Set by | Notes |
|---|---|---|
| `id` | scanner | Stable per source: `pc-<slug of folder>`, `steam-<appid>`, `riot-<product>`, `ps1-<slug of relative path>`, `manual-<slug of exe>` |
| `platform` | scanner | `pc` `steam` `riot` `ps1` `ps2` `ps3` `psp` `manual` |
| `title`, `scanTitle` | scanner | `scanTitle` is the raw scanned title, used to re-match moved games |
| `dir` | scanner | Game folder (also the default playtime watch folder) |
| `exe`, `exeCandidates` | scanner | PC: chosen `.exe` + up to 15 others (largest first). Riot: path to Riot Client |
| `appid`, `installed` | scanner | Steam only |
| `product` | scanner | Riot only |
| `rom`, `region` | scanner | PlayStation only |
| `missing` | rescan | `true` when not found on the last scan |
| `favorite`, `hidden`, `tags[]` | user | |
| `args` | user | PC launch options, or per-game emulator options (overrides the default) |
| `titleOverride`, `exeOverride` | user | Keep user's title/exe across rescans |
| `playtimeSec`, `playCount`, `lastPlayed` | tracker/launch | |
| `cover`, `hero`, `artTried` | art | Local file paths; `artTried` stops repeat searches for games with no art |
| `saves[]` | user / suggestions | Save folders as `%TOKEN%\rest` strings |
| `addedAt` | rescan | First time the game was seen |

Before sending to the renderer, `view()` adds `coverUrl`, `heroUrl` (file URLs with `?v=<mtime>` cache-busting) and `running`.

### `data/settings.json`
See `DEFAULT_SETTINGS` in `lib/store.js`. Keys: `gameFolders`, `steamLibraries`, `riotFolders`, `romRoot`, `emulatorRoot`, `saveBackupRoot`, `ignore` (regex strings), `steamGridDbKey`, `emulators.{ps1,ps2,ps3,psp}.{exe,args}`.
`loadSettings()` deep-merges saved values over defaults, so new defaults appear automatically.

Writes are atomic (`*.tmp` then rename).

---

## 5. Scanner (`lib/scanner.js`)

`scanAll(settings)` runs four scanners in parallel and concatenates the results.

### PC folders — `scanPcFolders`
- Each direct sub-folder of each `gameFolders` entry is one game, unless its name matches an `ignore` regex.
- `findExes()` walks up to 4 levels, skipping folders matching `BAD_DIR` (redist, DirectX, `_CommonRedist`, Engine, EasyAntiCheat, …) and `.exe` names matching `BAD_EXE` (uninstallers, setup, crash reporters, updaters, editors, diag tools, …). Max ~400 files.
- `pickExe()` scores each candidate:
  `log10(size)*10 − depth*6 + 12 per folder-name word in the exe name + 10 if it starts with the folder's initials − launcher/shipping penalties − 20 if < 300 KB`.
- **Unreal rule:** if the winner is `<Name>-Win64-Shipping.exe`, prefer the root stub `<Name>.exe` (or the only root `.exe`), because the stub sets up the game correctly.
- `cleanTitle()` turns release-style names into titles: `Plague.Inc.Evolved.v1.22.1.5-P2P` → `Plague Inc Evolved`, `S.T.A.L.K.E.R. 2.Heart.of…-Group` → `S.T.A.L.K.E.R. 2 Heart of …`, strips ` - SteamGG.NET`, known group suffixes.

### Steam — `scanSteam`
- Libraries = `settings.steamLibraries` + every `"path"` in `libraryfolders.vdf` found under `C:\Program Files (x86)\Steam`, `C:\Program Files\Steam`, `G:\Steam`.
- Reads each `steamapps\appmanifest_*.acf` with a small regex parser (`appid`, `name`, `installdir`).
- Skips redistributables, Steamworks, Proton, Steam Linux Runtime. `installed` = install folder exists.

### Riot — `scanRiot`
- Known product folders: `League of Legends` → `league_of_legends`, `VALORANT` → `valorant`, `Legends of Runeterra` → `bacon`, `2XKO` → `lion` (the 2XKO id is unverified).
- Riot Client path from `%ProgramData%\Riot Games\RiotClientInstalls.json` (`rc_default`), falling back to `<riotFolder>\Riot Client\RiotClientServices.exe`.

### ROMs — `scanRoms`
- `ROM_EXT` lists the extensions per console. Walks `romRoot\<console>` up to 3 levels.
- Per folder: `.m3u` wins over everything; otherwise `.cue` hides `.bin/.img/.iso` in the same folder.
- `romTitle()` strips the extension and trailing `.7z/.zip/.rar`, pulls the region from the first `(USA)`-style tag, and removes all `(...)`/`[...]` tags.
- PS3: sub-folders with `PS3_GAME\USRDIR\EBOOT.BIN` or `USRDIR\EBOOT.BIN` (the `EBOOT.BIN` is what RPCS3 gets), plus `.iso` files. `readSfoTitle()` parses `PARAM.SFO` for the `TITLE` key.

### Emulators — `findEmulator` / `emulatorStatus`
`EMULATORS` maps console → name, folder and `.exe` regex. Lookup order: the path set in Settings → `emulatorRoot\<folder>` (2 levels deep) → fallbacks (PS2: `D:\Games\pcsx2-2-1-141`).

---

## 6. Rescan and merge (`main.js → rescan`)

1. Scan everything.
2. For each found game:
   - Same `id` as before → copy the user-owned fields (`USER_FIELDS`), plus title/exe if overridden.
   - **Moved game** (new id): `takeOrphan()` looks for an old entry with the same platform whose key matches (ROM file name, or normalised `scanTitle`/`title`) and isn't found anymore. Its user data is carried over. If both the old and the new entry already have stats, playtime and launches are added together, tags/saves combined, favorite OR-ed.
   - Brand-new game → save folders suggested from the backup manifest.
3. Old entries that weren't found stay in the library with `missing: true` (manual games stay valid if their `.exe` still exists), so playtime isn't lost when a drive is unplugged.
4. Save, push to the renderer, start the art queue.

---

## 7. Launching (`lib/launcher.js`)

| Platform | How | Watch folder (for playtime) |
|---|---|---|
| `steam` | `shell.openExternal('steam://rungameid/<appid>')` | Steam install folder |
| `riot` | spawn Riot Client `--launch-product=<id> --launch-patchline=live` | product folder |
| `ps1/ps2/ps3/psp` | spawn emulator with `splitArgs(game.args ‖ settings.emulators[p].args, rom)` | emulator folder |
| `pc` / `manual` | spawn `exe` (cwd = its folder) with `splitArgs(game.args)` | game folder |

- Processes are spawned `detached` + `unref()`, so closing the launcher doesn't close the game.
- `splitArgs` honours quotes and replaces `{file}`.
- If spawning a PC game fails (e.g. it requires elevation, error 740) and it has no options, it falls back to `shell.openPath`, which shows the UAC prompt.

---

## 8. Playtime tracker (`lib/tracker.js`)

- `runningUnder(dir)` runs PowerShell: `Get-Process | Where-Object { $_.Path -like '<dir>\*' }` and returns whether anything matched.
- `Tracker.start(id, dir)`: first check after 4 s, then every 10 s (`POLL_MS`).
  - Not seen yet → keep waiting up to 3 minutes (`START_GRACE_MS`), then give up.
  - Seen → add the seconds since the last check.
  - Gone for 2 checks → session ends (`ended: true`).
- Each tick calls back into `main.js`, which updates `playtimeSec`/`lastPlayed`, saves and pushes.
- Limitation: elevated processes don't expose `Path` to a normal user, so their time may not be counted.

---

## 9. Cover art (`lib/art.js`)

`fetchArt(game, settings)` → `{ cover?, hero? }` (file paths in `data/art/<id>-cover.jpg` / `-hero.jpg`).

1. **App id**: Steam games have one. Other non-PlayStation games: `steamSearch(title)` calls `store.steampowered.com/api/storesearch` for each `titleVariants()` (alias → original → without "… Edition" → `" - "` as `": "` → part before `" - "`), drops DLC/soundtrack/pack results, and accepts an exact or prefix name match only.
2. **Images**: `library_600x900_2x.jpg` → `library_600x900.jpg` → `header.jpg` for the cover; `library_hero.jpg` for the background; tried on `shared.fastly.steamstatic.com` then `cdn.cloudflare.steamstatic.com`. Only `image/*` responses over 2 KB are kept.
3. **SteamGridDB** (only with a key, only if no cover yet): autocomplete search → first 600×900 static grid + first static hero.
- `fetchJson` retries 4 times with growing waits on errors/429 and then **throws**; main then skips the game *without* setting `artTried`, so it's retried next start. 404 returns `null`.
- The background queue (`fetchMissingArt`) waits 500 ms between games and reports progress via the `progress` event.
- **Manual picks** (`use-cover-candidate`, `paste-image`, `pick-image`) set `coverManual` / `heroManual`; the queue skips those games, even with *Re-fetch all*.
- **Cover picker** (`renderer/coverpicker.js`, `#picker` dialog): `cover-candidates` loads Bing Images (`qft=+filterui:aspect-tall`) in a hidden sandboxed window (partition `persist:cover-search`), reads the first 10 `a.iusc` results (`m` attribute JSON: `murl` full image, `turl` thumbnail), and returns thumbnails as `data:` URLs so the launcher page never loads web content. `use-cover-candidate` saves the full image, falling back to the thumbnail if the image's site refuses.
- `saveImageFrom(id, kind, src)` accepts an http(s) URL, a `data:image/…` URL or a PNG buffer (clipboard), checks the content type is an image (2 KB–25 MB), removes older files of that kind and saves `<id>-<kind>.<ext>`.

---

## 10. Saves (`lib/saves.js`)

- Tokens: `DOCUMENTS` (Electron's documents path), `LOCALAPPDATA`, `APPDATA`, `USERPROFILE`, `PUBLIC`, `ProgramData`. `expand()` and `tokenize()` convert between `%TOKEN%\rest` and real paths (longest base first, so `LOCALAPPDATA` wins over `USERPROFILE`).
- `backupPathFor(src)`: an existing manifest entry's `Backup` path wins; otherwise `<root>\<TOKEN>\<rest>` (or `<root>\OTHER\<drive>\…` for absolute paths).
- `backup()`: `fs.cp` recursive into the backup path, then upsert the manifest entry (`Game, Source, Backup, MB, Ok, Date`).
- `restore()`: copies the current folder to `<root>\_before-restore\<timestamp>\…` first, then the backup over it. The main process asks for confirmation with a native dialog.
- `suggestedSaves(title)`: manifest entries whose normalised `Game` name contains / is contained in the normalised title (min. 4 chars).

---

## 11. Renderer (`renderer/app.js`)

- **State `S`**: `games, settings, emulators, filter, sort, tag, search, focusId, detailOpen, couch, list`. `filter` and `sort` persist in `localStorage`.
- **Render flow**: `render()` → `renderFilters()` (tabs with counts, tag list) → `computeList()` (filter + search + sort) → grid HTML → backdrop + hints → details panel (skipped while you're typing in it).
- **Filters**: `FILTERS` array; a filter can have its own `match` (e.g. *PC* = `pc` + `manual`). Hidden games only appear in *Hidden*; missing/uninstalled ones only in *Missing*.
- **Navigation**: one `action(name)` vocabulary (`up/down/left/right/ok/back/details/fav/prev/next/couch`) used by both keyboard and gamepad. Grid columns are measured from tile positions.
- **Gamepad**: `navigator.getGamepads()` polled every animation frame; standard mapping (buttons 0–5, 9, 12–15; left stick with 0.5 dead-zone); directions repeat after 380 ms, then every 110 ms.
- **Couch mode**: toggles `body.couch` (CSS) and asks main for full screen. In the details panel, `.pad-btn` elements are cycled with up/down.
- **Escaping**: all game data goes through `esc()` before being put into HTML.

### Styling (`style.css`)
Colours and sizes are CSS variables in `:root` (`--accent` is the ember orange). Couch mode overrides are grouped at the end under `body.couch`. The header height is measured at runtime into `--top`.

---

## 12. IPC reference (`window.api`)

| Call | Does |
|---|---|
| `state()` | `{ games, settings, emulators, lastScan }` |
| `rescan()` | Rescan; returns the number of games |
| `fetchArt(id?)` | One game (with a toast if nothing found), or all games when no id |
| `launch(id)` | Start the game and the tracker |
| `updateGame(id, patch)` | Allowed keys: `title, favorite, hidden, tags, args, exe, saves` |
| `pickExe(id)`, `pickImage(id, 'cover'\|'hero')` | Native file pickers |
| `addGame()` | Pick an `.exe` → new `manual` game; returns its id |
| `removeGame(id)` | Remove from the library (files untouched) |
| `openFolder(id)`, `openPath(p)` | Explorer |
| `saveStatus(id)`, `addSaveFolder(id)`, `backupSaves(id)`, `restoreSaves(id)` | Saves |
| `saveSettings(s)` | Save + rescan; returns `{ settings, emulators }` |
| `pickFolder(title)`, `pickFile(title)` | Native pickers for the settings dialog |
| `fullscreen(on)`, `quit()` | Window |
| `on(channel, fn)` | Events: `games`, `toast`, `progress`, `fullscreen` |

---

## 13. Security

- `contextIsolation: true`, `nodeIntegration: false`; the page only sees the fixed `window.api` list.
- CSP in `index.html`: scripts and styles from the app only; images from the app, `file:` (cover art) and `data:`.
- The renderer never builds file paths or commands; launching, copying and deleting happen in the main process.
- Nothing leaves the PC except game titles sent to the Steam store search and SteamGridDB.

---

## 14. Testing

| Command | What it checks |
|---|---|
| `npm run check` | Runs the scanner against the real drives and prints every game + its exe/ROM, and the emulator status |
| `node scripts/helpers-check.js` | Save-path expansion/tokenising and the process watcher |
| `GL_SNAPSHOT=<png> [GL_WAIT=<ms>] [GL_JS=<code>] npx electron .` | Starts the app, waits `GL_WAIT` ms (default 12000), runs `GL_JS` in the page (awaits a returned promise), saves a screenshot to `GL_SNAPSHOT` and quits. Used for UI checks and end-to-end launch tests. |
| F12 in the app | DevTools |

Example end-to-end PS1 test (launch, wait 75 s, then check playtime in `data/library.json`):
```bash
GL_SNAPSHOT=shot.png GL_WAIT=8000 \
GL_JS="(async()=>{const g=S.games.find(x=>x.platform==='ps1');await api.launch(g.id);await new Promise(r=>setTimeout(r,75000))})()" \
npx electron .
```

---

## 15. Extending

**A new folder of PC games** — just add it in Settings.

**A new emulated console** (e.g. another Sony system):
1. `lib/scanner.js`: add extensions to `ROM_EXT`, the console to the loop in `scanRoms`, and an entry in `EMULATORS`.
2. `lib/store.js`: default `emulators.<id>` exe/args.
3. `renderer/app.js`: add to `PLATFORMS` and `FILTERS`; `renderer/style.css`: a `--<id>` colour.

**A new store/launcher source** (e.g. another PC client): add a `scanX(settings)` in `scanner.js` returning records with a new `platform`, include it in `scanAll`, and add a `case` in `launcher.js`.

**A new per-game field**: add it to `USER_FIELDS` (so rescans keep it) and to the allowed list in `update-game`.

---

## 16. Console home screens and homebrew store

### Fronts (`renderer/fronts.js`)
- `render()` in `app.js` sets `document.body.dataset.theme` to the console id (`ps1`…`psp`) or `store`. All theming is CSS: `body[data-theme="ps2"]` overrides `--accent`/`--accent-2` and sets `--front-bg` / `--front-pattern` on `#front`.
- `renderFront()` draws `#front` for console tabs only: stats from `S.games`, then system status from `api.consoleInfo()` (cached 5 s).
- `console-info` (main.js `consoleInfo()`): emulator status plus a system check per console — DuckStation/PCSX2 `bios\` has a BIOS file, RPCS3 `dev_flash\vsh\module\vsh.self` exists, shadPS4/PPSSPP report "optional"/"not needed".
- `open-emulator` starts the emulator exe with no game; `open-rom-folder` opens (and creates) `<romRoot>\<console>`.

### Store (`store/catalog.json`, `lib/homebrew.js`, `renderer/storeview.js`)
- Catalog entry fields: `id`, `name`, `platform`, `kind` (`game`/`app`), `genre`, `author`, `license`, `description`, `controls`, `homepage`, `github` (`owner/repo`), `tag` (release tag, or `latest` if the project uses that tag name), `asset` (regex for the release file), `file` (name to save as), `size` (bytes, shown before download).
- `install(id)`: GitHub API `releases/tags/<tag>` → matching asset → streams to `<file>.part` with progress (`store-progress` events) → renames. Saved in `<romRoot>\<platform>\Homebrew\<name>\`; recorded in `data/homebrew-installed.json`.
- After install main.js rescans, tags the game `Homebrew` and sets its title to the catalog name.
- `remove(id)` deletes only the folder the store recorded, and only if it equals the expected `Homebrew\<name>` path.
- `open-external` only opens `https://github.com/...` URLs.
- Only list software its authors distribute for free. Entries were checked by hand: Cave Story PSX (`fgsfdsfgs/doukutsupsx` v0.7), wLaunchELF (`ps2homebrew/wLaunchELF` `latest`), Spelunky PSP (`dbeef/spelunky-psp` v0.5).

### PS4
- Scanner: folders up to 2 levels under `<romRoot>\ps4` containing `eboot.bin`; title from `sce_sys\param.sfo`. Launch args `-f true -g "{file}"` where `{file}` is the `eboot.bin` path.

### Self-test screenshots
- With `GL_SNAPSHOT` set, the window renders off-screen (`show:false`, `offscreen:true`), so screenshots work when the window is covered. `GL_JS` results are printed as `GL_JS result:`.

## 17. Known limitations / ideas

- No packaged `.exe` yet (runs from `node_modules\electron`).
- The launcher doesn't come back to the front when a game closes.
- Playtime for games running as administrator may not be counted.
- RPCS3 is started without a full-screen flag; set "Start games in fullscreen" in RPCS3 itself.
- `.001` split files are listed for PS2 because PCSX2 booted FIFA 13 from one; other split archives may not work.
- PS3 and PSP have not been tested with a real game yet.
