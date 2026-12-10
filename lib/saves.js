// Save backup/restore, using the same layout as D:\Games\_SaveBackups:
//   source  %DOCUMENTS%\FIFA 17  <->  backup  <root>\DOCUMENTS\FIFA 17
// and the same manifest.json, so the backups made before the Windows reinstall keep working.
const fs = require('fs');
const path = require('path');
const os = require('os');

const fsp = fs.promises;

function tokens() {
  const home = os.homedir();
  return {
    DOCUMENTS: documentsDir(),
    LOCALAPPDATA: process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local'),
    APPDATA: process.env.APPDATA || path.join(home, 'AppData', 'Roaming'),
    USERPROFILE: home,
    PUBLIC: process.env.PUBLIC || 'C:\\Users\\Public',
    ProgramData: process.env.ProgramData || 'C:\\ProgramData',
  };
}

let _docs;
function documentsDir() {
  if (_docs) return _docs;
  try { _docs = require('electron').app.getPath('documents'); } catch { _docs = path.join(os.homedir(), 'Documents'); }
  return _docs;
}

function expand(src) {
  const t = tokens();
  return src.replace(/%([A-Za-z]+)%/g, (m, k) => {
    const hit = Object.keys(t).find((x) => x.toLowerCase() === k.toLowerCase());
    return hit ? t[hit] : m;
  });
}

// Turns a real folder path back into a %TOKEN%\rest path (longest match first: LOCALAPPDATA before USERPROFILE).
function tokenize(real) {
  const t = tokens();
  const entries = Object.entries(t).sort((a, b) => b[1].length - a[1].length);
  const low = path.resolve(real).toLowerCase();
  for (const [k, v] of entries) {
    const base = path.resolve(v).toLowerCase();
    if (low === base || low.startsWith(base + '\\')) return `%${k}%` + path.resolve(real).slice(base.length);
  }
  return path.resolve(real);
}

function backupPathFor(src, root, manifest) {
  // A folder already in the manifest keeps the backup location it was given there.
  const known = (manifest || readManifest(root)).find((e) => e.Source?.toLowerCase() === src.toLowerCase() && e.Backup);
  if (known) return known.Backup;
  const m = src.match(/^%([A-Za-z]+)%\\?(.*)$/);
  if (m) return path.join(root, m[1].toUpperCase() === 'PROGRAMDATA' ? 'ProgramData' : m[1].toUpperCase(), m[2]);
  // Absolute path outside the known folders: keep the drive letter as a folder.
  const abs = path.resolve(src);
  return path.join(root, 'OTHER', abs.replace(/^([A-Za-z]):\\?/, '$1\\'));
}

async function dirSizeMB(dir) {
  let total = 0;
  async function walk(d) {
    let entries = [];
    try { entries = await fsp.readdir(d, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) await walk(full);
      else { try { total += (await fsp.stat(full)).size; } catch {} }
    }
  }
  await walk(dir);
  return Math.round(total / 1048576 * 10) / 10;
}

function manifestFile(root) { return path.join(root, 'manifest.json'); }
function readManifest(root) {
  try {
    const raw = fs.readFileSync(manifestFile(root), 'utf8').replace(/^\uFEFF/, '');
    const j = JSON.parse(raw);
    return Array.isArray(j) ? j : [j];
  } catch { return []; }
}

function norm(s) { return String(s).toLowerCase().replace(/[^a-z0-9]/g, ''); }

// Save folders already recorded in the manifest for a game with a matching name.
function suggestedSaves(title, root) {
  const t = norm(title);
  if (t.length < 4) return [];
  const out = new Set();
  for (const e of readManifest(root)) {
    const g = norm(e.Game || '');
    if (g.length >= 4 && (t.includes(g) || g.includes(t))) out.add(e.Source);
  }
  return [...out];
}

async function backup(game, root) {
  const results = [];
  const manifest = readManifest(root);
  for (const src of game.saves || []) {
    const from = expand(src);
    const to = backupPathFor(src, root, manifest);
    if (!fs.existsSync(from)) { results.push({ src, ok: false, msg: 'folder not found' }); continue; }
    await fsp.mkdir(path.dirname(to), { recursive: true });
    await fsp.cp(from, to, { recursive: true, force: true });
    const mb = await dirSizeMB(to);
    const entry = { Game: game.title, Source: src, Backup: to, MB: mb, Ok: true, Date: new Date().toISOString() };
    const i = manifest.findIndex((e) => e.Source?.toLowerCase() === src.toLowerCase());
    if (i >= 0) manifest[i] = { ...manifest[i], ...entry, Game: manifest[i].Game }; else manifest.push(entry);
    results.push({ src, ok: true, mb });
  }
  fs.writeFileSync(manifestFile(root), JSON.stringify(manifest, null, 2));
  return results;
}

async function restore(game, root) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const results = [];
  const manifest = readManifest(root);
  for (const src of game.saves || []) {
    const from = backupPathFor(src, root, manifest);
    const to = expand(src);
    if (!fs.existsSync(from)) { results.push({ src, ok: false, msg: 'no backup' }); continue; }
    // Keep whatever is there now, in case the restore was a mistake.
    if (fs.existsSync(to)) {
      const keep = path.join(root, '_before-restore', stamp, path.relative(root, from));
      await fsp.mkdir(path.dirname(keep), { recursive: true });
      await fsp.cp(to, keep, { recursive: true, force: true });
    }
    await fsp.mkdir(path.dirname(to), { recursive: true });
    await fsp.cp(from, to, { recursive: true, force: true });
    results.push({ src, ok: true });
  }
  return results;
}

function status(game, root) {
  const manifest = readManifest(root);
  return (game.saves || []).map((src) => {
    const b = backupPathFor(src, root, manifest);
    let backedUp = null;
    try { backedUp = fs.statSync(b).mtime.toISOString(); } catch {}
    return { src, real: expand(src), exists: fs.existsSync(expand(src)), backup: b, backedUp };
  });
}

module.exports = { backup, restore, status, suggestedSaves, tokenize, expand };
