const { app, BrowserWindow, ipcMain, dialog, shell, clipboard } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const store = require('./lib/store');
const { scanAll, emulatorStatus, cleanTitle, slug } = require('./lib/scanner');
const { launch } = require('./lib/launcher');
const { Tracker } = require('./lib/tracker');
const art = require('./lib/art');
const saves = require('./lib/saves');
const homebrew = require('./lib/homebrew');

let win;
let settings = store.loadSettings();
let library = store.loadLibrary();

// Fields the user owns; a rescan never overwrites them.
const USER_FIELDS = ['favorite', 'hidden', 'tags', 'playtimeSec', 'lastPlayed', 'playCount', 'cover', 'hero', 'saves', 'args', 'addedAt', 'artTried', 'coverManual', 'heroManual'];

const byId = (id) => library.games.find((g) => g.id === id);
const persist = () => store.saveLibrary(library);

function fileUrl(p) {
  if (!p || !fs.existsSync(p)) return '';
  return pathToFileURL(p).href + '?v=' + Math.floor(fs.statSync(p).mtimeMs);
}

function view(g) {
  return { ...g, coverUrl: fileUrl(g.cover), heroUrl: fileUrl(g.hero), running: tracker.isRunning(g.id) };
}

function send(channel, payload) { if (win && !win.isDestroyed()) win.webContents.send(channel, payload); }
function pushGames() { send('games', library.games.map(view)); }
function toast(msg, kind = 'info') { send('toast', { msg, kind }); }

const tracker = new Tracker((id, ev) => {
  const g = byId(id);
  if (!g) return;
  g.playtimeSec = (g.playtimeSec || 0) + (ev.addSeconds || 0);
  if (ev.running || ev.ended) g.lastPlayed = new Date().toISOString();
  persist();
  pushGames();
});

async function rescan() {
  const found = await scanAll(settings);
  const old = new Map(library.games.map((g) => [g.id, g]));
  const now = new Date().toISOString();
  const next = [];
  const foundIds = new Set(found.map((f) => f.id));
  // A game that moved (renamed folder, ROM moved out of a subfolder…) gets a new id.
  // Find its old entry so playtime, favorites, tags and saves carry over.
  const key = (g) => (g.rom ? path.basename(g.rom).toLowerCase() : (g.scanTitle || g.title).toLowerCase().replace(/[^a-z0-9]/g, ''));
  const takeOrphan = (f) => {
    for (const o of old.values()) {
      if (foundIds.has(o.id) || o.platform !== f.platform || key(o) !== key(f)) continue;
      old.delete(o.id);
      return o;
    }
    return null;
  };
  for (const f of found) {
    let prev = old.get(f.id);
    const orphan = takeOrphan(f);
    if (orphan && prev) {
      // Both exist (it was already played from the new place): add the old stats into the new entry.
      prev = { ...prev,
        playtimeSec: (prev.playtimeSec || 0) + (orphan.playtimeSec || 0),
        playCount: (prev.playCount || 0) + (orphan.playCount || 0),
        lastPlayed: [prev.lastPlayed, orphan.lastPlayed].filter(Boolean).sort().pop(),
        favorite: prev.favorite || orphan.favorite,
        tags: [...new Set([...(prev.tags || []), ...(orphan.tags || [])])],
        saves: [...new Set([...(prev.saves || []), ...(orphan.saves || [])])],
        cover: prev.cover || orphan.cover, hero: prev.hero || orphan.hero };
    } else if (orphan) prev = orphan;
    const g = { ...f, scanTitle: f.title, addedAt: now, tags: [], saves: [] };
    if (prev) {
      for (const k of USER_FIELDS) if (prev[k] !== undefined) g[k] = prev[k];
      if (prev.titleOverride) { g.title = prev.title; g.titleOverride = true; }
      if (prev.exeOverride) { g.exe = prev.exe; g.exeOverride = true; }
      old.delete(f.id);
    } else {
      g.saves = saves.suggestedSaves(g.title, settings.saveBackupRoot);
    }
    g.missing = false;
    next.push(g);
  }
  // Keep games that disappeared (so playtime/tags survive a drive being unplugged), marked missing.
  for (const prev of old.values()) {
    const stillThere = prev.platform === 'manual' ? fs.existsSync(prev.exe || '') : false;
    next.push({ ...prev, missing: !stillThere });
  }
  library.games = next;
  library.lastScan = now;
  persist();
  pushGames();
  fetchMissingArt();
  return library.games.length;
}

let artBusy = false;
async function fetchMissingArt(force = false) {
  if (artBusy) return;
  artBusy = true;
  try {
    // Covers the user picked themselves are never replaced.
    const todo = library.games.filter((g) => !g.missing && !g.coverManual && (force || (!g.cover && !g.artTried)));
    let i = 0;
    for (const g of todo) {
      send('progress', { label: 'Cover art', done: i++, total: todo.length });
      let got;
      try { got = await art.fetchArt(g, settings); } catch { continue; } // network/rate limit: try again next time
      if (got.cover) g.cover = got.cover;
      if (got.hero && !g.heroManual) g.hero = got.hero;
      g.artTried = true;
      await new Promise((r) => setTimeout(r, 500)); // be gentle with the store
      persist();
      pushGames();
    }
  } finally {
    artBusy = false;
    send('progress', null);
  }
}

function createWindow() {
  win = new BrowserWindow({
    width: 1600, height: 950, minWidth: 960, minHeight: 600,
    backgroundColor: '#0b0d12',
    title: 'Game Launcher',
    autoHideMenuBar: true,
    // Self-tests render off-screen so screenshots work even when the window is covered or the screen is idle.
    ...(process.env.GL_SNAPSHOT ? { show: false } : {}),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false, offscreen: !!process.env.GL_SNAPSHOT },
  });
  win.removeMenu();
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F12') win.webContents.toggleDevTools();
  });
  win.on('enter-full-screen', () => send('fullscreen', true));
  win.on('leave-full-screen', () => send('fullscreen', false));
}

// ---- IPC ------------------------------------------------------------------
ipcMain.handle('state', () => ({ games: library.games.map(view), settings, emulators: emulatorStatus(settings), lastScan: library.lastScan }));
ipcMain.handle('rescan', () => rescan());
ipcMain.handle('fetch-art', (e, id) => {
  if (id) {
    const g = byId(id);
    return art.fetchArt(g, settings).catch(() => { toast('Cover search failed (network or rate limit). Try again in a minute.', 'warn'); return null; }).then((got) => {
      if (!got) return;
      if (got.cover) g.cover = got.cover;
      if (got.hero && !g.heroManual) g.hero = got.hero;
      g.artTried = true; persist(); pushGames();
      if (!got.cover) toast(`No cover found for ${g.title}. Pick an image instead${settings.steamGridDbKey ? '' : ', or add a SteamGridDB key in Settings'}.`, 'warn');
    });
  }
  return fetchMissingArt(true);
});

ipcMain.handle('launch', async (e, id) => {
  const g = byId(id);
  if (!g) return;
  try {
    const { watchDir } = await launch(g, settings);
    g.lastPlayed = new Date().toISOString();
    g.playCount = (g.playCount || 0) + 1;
    persist();
    tracker.start(g.id, watchDir);
    pushGames();
    toast(`Starting ${g.title}…`);
  } catch (err) {
    toast(`Couldn't start ${g.title}: ${err.message}`, 'error');
  }
});

ipcMain.handle('update-game', (e, id, patch) => {
  const g = byId(id);
  if (!g) return;
  const allowed = ['title', 'favorite', 'hidden', 'tags', 'args', 'exe', 'saves'];
  for (const k of allowed) if (k in patch) g[k] = patch[k];
  if ('title' in patch) g.titleOverride = true;
  if ('exe' in patch) g.exeOverride = true;
  persist();
  pushGames();
});

ipcMain.handle('pick-exe', async (e, id) => {
  const g = byId(id);
  const r = await dialog.showOpenDialog(win, { title: 'Choose the game .exe', defaultPath: g?.dir, filters: [{ name: 'Programs', extensions: ['exe', 'bat', 'lnk', 'url'] }], properties: ['openFile'] });
  if (r.canceled || !r.filePaths[0]) return;
  g.exe = r.filePaths[0]; g.exeOverride = true; persist(); pushGames();
});

ipcMain.handle('pick-image', async (e, id, kind) => {
  const r = await dialog.showOpenDialog(win, { title: kind === 'hero' ? 'Choose a background image' : 'Choose a cover image', filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp'] }], properties: ['openFile'] });
  if (r.canceled || !r.filePaths[0]) return;
  const g = byId(id);
  g[kind] = art.importImage(id, kind, r.filePaths[0]);
  g[kind === 'hero' ? 'heroManual' : 'coverManual'] = true;
  persist(); pushGames();
});

// ---- Covers picked by hand ----
const PLATFORM_NAMES = { ps1: 'PS1', ps2: 'PS2', ps3: 'PS3', ps4: 'PS4', psp: 'PSP' };
async function useImage(g, kind, src) {
  try {
    g[kind] = await art.saveImageFrom(g.id, kind, src);
    if (kind === 'cover') g.artTried = true;
    g[kind === 'hero' ? 'heroManual' : 'coverManual'] = true;
    persist(); pushGames();
    toast(`${kind === 'hero' ? 'Background' : 'Cover'} set for ${g.title}.`, 'ok');
    return true;
  } catch (err) {
    toast(`Couldn't use that image: ${err.message}`, 'error');
    return false;
  }
}

// ---- In-app cover picker: top 10 image results, shown inside the launcher ----
// Loads the image results page in a hidden window and reads the first results (thumbnail + full-size link).
async function searchCoverImages(query) {
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, partition: 'persist:cover-search', offscreen: true } });
  try {
    // Bing redirects to add its own parameters, which reports as an aborted load: ignore it and wait for results.
    await w.loadURL(`https://www.bing.com/images/search?q=${encodeURIComponent(query)}&qft=+filterui:aspect-tall&form=IRFLTR`).catch(() => {});
    const read = `[...document.querySelectorAll('a.iusc')].map((a) => { try { const m = JSON.parse(a.getAttribute('m')); return { full: m.murl, thumb: m.turl, title: m.t || '', page: m.purl || '' }; } catch { return null; } }).filter((x) => x && x.thumb)`;
    let items = [];
    for (let i = 0; i < 16 && items.length < 10; i++) {
      items = await w.webContents.executeJavaScript(read).catch(() => []);
      if (items.length < 10) await new Promise((r) => setTimeout(r, 500));
    }
    return items.slice(0, 10);
  } finally { w.destroy(); }
}

// Thumbnails come back as data: URLs so the launcher page never loads web content itself.
async function toDataUrl(url) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
    const type = (r.headers.get('content-type') || '').split(';')[0];
    if (!r.ok || !type.startsWith('image/')) return '';
    return `data:${type};base64,${Buffer.from(await r.arrayBuffer()).toString('base64')}`;
  } catch { return ''; }
}

ipcMain.handle('cover-candidates', async (e, id, query) => {
  const g = byId(id);
  if (!g) return { query: '', items: [] };
  const plat = PLATFORM_NAMES[g.platform];
  const q = (query || '').trim() || `${g.title} ${plat ? plat + ' ' : ''}cover`;
  try {
    const found = await searchCoverImages(q);
    const items = (await Promise.all(found.map(async (x) => ({ ...x, img: await toDataUrl(x.thumb) })))).filter((x) => x.img);
    return { query: q, items };
  } catch (err) {
    return { query: q, items: [], error: err.message };
  }
});

// Full-size image first; if that site refuses, the (smaller) thumbnail still makes a usable cover.
ipcMain.handle('use-cover-candidate', async (e, id, cand, kind = 'cover') => {
  const g = byId(id);
  if (!g || !cand) return false;
  try {
    g[kind] = await art.saveImageFrom(g.id, kind, cand.full);
  } catch {
    try { g[kind] = await art.saveImageFrom(g.id, kind, cand.thumb); } catch (err) { toast(`Couldn't use that image: ${err.message}`, 'error'); return false; }
  }
  if (kind === 'cover') g.artTried = true;
  g[kind === 'hero' ? 'heroManual' : 'coverManual'] = true;
  persist(); pushGames();
  toast(`${kind === 'hero' ? 'Background' : 'Cover'} set for ${g.title}.`, 'ok');
  return true;
});

// Paste: an image copied in any browser ("Copy image"), or a copied image link.
ipcMain.handle('paste-image', async (e, id, kind = 'cover') => {
  const g = byId(id);
  if (!g) return;
  const img = clipboard.readImage();
  if (!img.isEmpty()) return useImage(g, kind, img.toPNG());
  const text = clipboard.readText().trim();
  if (/^(https?:|data:image\/)/i.test(text)) return useImage(g, kind, text);
  toast('Nothing to paste. In a browser, right-click a picture → "Copy image", then press Paste.', 'warn');
});

ipcMain.handle('add-game', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Add a game: choose its .exe', filters: [{ name: 'Programs', extensions: ['exe', 'bat', 'lnk', 'url'] }], properties: ['openFile'] });
  if (r.canceled || !r.filePaths[0]) return null;
  const exe = r.filePaths[0];
  const dir = path.dirname(exe);
  const title = cleanTitle(path.basename(dir));
  const g = { id: 'manual-' + slug(exe), platform: 'manual', title, dir, exe, exeOverride: true, tags: [], saves: saves.suggestedSaves(title, settings.saveBackupRoot), addedAt: new Date().toISOString() };
  library.games = library.games.filter((x) => x.id !== g.id).concat(g);
  persist(); pushGames();
  art.fetchArt(g, settings).then((got) => { Object.assign(g, got, { artTried: true }); persist(); pushGames(); }).catch(() => {});
  return g.id;
});

ipcMain.handle('remove-game', (e, id) => {
  library.games = library.games.filter((g) => g.id !== id);
  persist(); pushGames();
});

ipcMain.handle('open-folder', (e, id) => { const g = byId(id); if (g) shell.openPath(g.dir || path.dirname(g.exe || g.rom || '')); });
ipcMain.handle('open-path', (e, p) => shell.openPath(p));

ipcMain.handle('save-status', (e, id) => saves.status(byId(id), settings.saveBackupRoot));
ipcMain.handle('add-save-folder', async (e, id) => {
  const r = await dialog.showOpenDialog(win, { title: 'Choose the save folder', defaultPath: saves.expand('%DOCUMENTS%'), properties: ['openDirectory'] });
  if (r.canceled || !r.filePaths[0]) return;
  const g = byId(id);
  g.saves = [...new Set([...(g.saves || []), saves.tokenize(r.filePaths[0])])];
  persist(); pushGames();
});
ipcMain.handle('backup-saves', async (e, id) => {
  const g = byId(id);
  const res = await saves.backup(g, settings.saveBackupRoot);
  const ok = res.filter((r) => r.ok).length;
  toast(ok ? `Backed up ${ok} save folder(s) for ${g.title}.` : `Nothing backed up for ${g.title}: ${res.map((r) => r.msg).join(', ') || 'no save folders set'}.`, ok ? 'ok' : 'warn');
  return res;
});
ipcMain.handle('restore-saves', async (e, id) => {
  const g = byId(id);
  const { response } = await dialog.showMessageBox(win, {
    type: 'warning', buttons: ['Restore', 'Cancel'], defaultId: 1, cancelId: 1,
    title: 'Restore saves', message: `Restore the backed-up saves for ${g.title}?`,
    detail: 'The current save folders are copied to _SaveBackups\\_before-restore first, then the backup is copied over them.',
  });
  if (response !== 0) return [];
  const res = await saves.restore(g, settings.saveBackupRoot);
  const ok = res.filter((r) => r.ok).length;
  toast(ok ? `Restored ${ok} save folder(s) for ${g.title}.` : `Nothing restored: ${res.map((r) => r.msg).join(', ')}.`, ok ? 'ok' : 'warn');
  return res;
});

ipcMain.handle('save-settings', async (e, s) => {
  settings = { ...settings, ...s };
  store.saveSettings(settings);
  await rescan();
  return { settings, emulators: emulatorStatus(settings) };
});
ipcMain.handle('pick-folder', async (e, title) => {
  const r = await dialog.showOpenDialog(win, { title, properties: ['openDirectory'] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('pick-file', async (e, title) => {
  const r = await dialog.showOpenDialog(win, { title, filters: [{ name: 'Programs', extensions: ['exe'] }], properties: ['openFile'] });
  return r.canceled ? null : r.filePaths[0];
});

// ---- Console home screens -------------------------------------------------
// What each console needs besides the emulator, and whether it's there.
function consoleInfo() {
  const emus = emulatorStatus(settings);
  const count = (dir) => { try { return fs.readdirSync(dir).filter((f) => /\.(bin|rom|mec|nvm)$/i.test(f) || /^scph/i.test(f)).length; } catch { return 0; } };
  const root = settings.emulatorRoot;
  const sys = {
    ps1: { label: 'BIOS', ok: count(path.join(root, 'duckstation', 'bios')) > 0, where: path.join(root, 'duckstation', 'bios') },
    ps2: { label: 'BIOS', ok: count(path.join(root, 'pcsx2', 'bios')) > 0, where: path.join(root, 'pcsx2', 'bios') },
    ps3: { label: 'Firmware', ok: fs.existsSync(path.join(root, 'rpcs3', 'dev_flash', 'vsh', 'module', 'vsh.self')), where: path.join(root, 'rpcs3', 'dev_flash') },
    ps4: { label: 'System modules', ok: null, where: path.join(root, 'shadps4', 'user', 'sys_modules'), note: 'Optional; some games need modules dumped from your own PS4.' },
    psp: { label: 'Firmware', ok: null, where: '', note: 'Not needed.' },
  };
  const out = {};
  for (const p of Object.keys(sys)) out[p] = { ...emus[p], system: sys[p], romDir: path.join(settings.romRoot, p) };
  return out;
}
ipcMain.handle('console-info', () => consoleInfo());
ipcMain.handle('open-emulator', async (e, p) => {
  const exe = emulatorStatus(settings)[p]?.exe;
  if (!exe) { toast('That emulator is not installed.', 'warn'); return; }
  require('child_process').spawn(exe, [], { cwd: path.dirname(exe), detached: true, stdio: 'ignore' }).unref();
});
ipcMain.handle('open-rom-folder', (e, p) => {
  const dir = path.join(settings.romRoot, p);
  fs.mkdirSync(dir, { recursive: true });
  shell.openPath(dir);
});

// ---- Homebrew store -------------------------------------------------------
ipcMain.handle('store-list', () => homebrew.list(settings));
ipcMain.handle('store-install', async (e, id) => {
  try {
    const { item, file } = await homebrew.install(id, settings, (done, total) => send('store-progress', { id, done, total }));
    send('store-progress', { id, done: 1, total: 1, finished: true });
    await rescan();
    const g = library.games.find((x) => x.rom && path.resolve(x.rom) === path.resolve(file));
    if (g) { g.tags = [...new Set([...(g.tags || []), 'Homebrew'])]; if (!g.titleOverride) { g.title = item.name; g.titleOverride = true; } persist(); pushGames(); }
    toast(`${item.name} installed. It's in your ${item.platform.toUpperCase()} library.`, 'ok');
    return { ok: true, gameId: g?.id };
  } catch (err) {
    send('store-progress', { id, error: err.message });
    toast(`Install failed: ${err.message}`, 'error');
    return { ok: false };
  }
});
ipcMain.handle('store-remove', async (e, id) => {
  const before = homebrew.list(settings).find((x) => x.id === id);
  if (!before?.installed) return;
  const { response } = await dialog.showMessageBox(win, { type: 'question', buttons: ['Remove', 'Cancel'], defaultId: 1, cancelId: 1, title: 'Remove homebrew', message: `Remove ${before.name}?`, detail: `Deletes ${before.dir}. Playtime is kept if you install it again.` });
  if (response !== 0) return;
  homebrew.remove(id, settings);
  await rescan();
  toast(`${before.name} removed.`);
});
ipcMain.handle('open-external', (e, url) => { if (/^https:\/\/github\.com\//.test(url)) shell.openExternal(url); });

ipcMain.handle('fullscreen', (e, on) => win.setFullScreen(!!on));
ipcMain.handle('quit', () => app.quit());

app.whenReady().then(() => {
  createWindow();
  // First run, or an older library: scan right away. Otherwise show the saved library and rescan in the background.
  win.webContents.once('did-finish-load', () => rescan().catch((err) => toast('Scan failed: ' + err.message, 'error')));
  // Self-test: GL_SNAPSHOT=<file.png> [GL_JS=<script>] saves a screenshot after start-up and quits.
  if (process.env.GL_SNAPSHOT) {
    setTimeout(async () => {
      if (process.env.GL_JS) await win.webContents.executeJavaScript(process.env.GL_JS).then((r) => console.log('GL_JS result:', r), (err) => console.log('GL_JS error:', err.message));
      await new Promise((r) => setTimeout(r, 1500));
      fs.writeFileSync(process.env.GL_SNAPSHOT, (await win.webContents.capturePage()).toPNG());
      app.quit();
    }, Number(process.env.GL_WAIT || 12000));
  }
});
app.on('window-all-closed', () => app.quit());
