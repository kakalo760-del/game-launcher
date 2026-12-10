// Homebrew store: installs free homebrew listed in store/catalog.json from each project's GitHub release.
// Installed files go to <romRoot>\<console>\Homebrew\<Name>\, where the normal ROM scan picks them up.
const fs = require('fs');
const path = require('path');
const { ROOT, DATA_DIR } = require('./store');

const CATALOG = path.join(ROOT, 'store', 'catalog.json');
const INSTALLED = path.join(DATA_DIR, 'homebrew-installed.json');
const UA = { 'User-Agent': 'GameLauncher/0.1', Accept: 'application/vnd.github+json' };

function readJson(file, fallback) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } }
function catalog() { return readJson(CATALOG, { items: [] }).items || []; }
function installed() { return readJson(INSTALLED, {}); }
function saveInstalled(v) { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(INSTALLED, JSON.stringify(v, null, 2)); }

const safeName = (s) => s.replace(/[<>:"/\\|?*]+/g, '').trim();
function installDir(item, settings) { return path.join(settings.romRoot, item.platform, 'Homebrew', safeName(item.name)); }

// Catalog with install state; an install whose folder was deleted by hand counts as not installed.
function list(settings) {
  const inst = installed();
  return catalog().map((item) => {
    const rec = inst[item.id];
    const ok = rec && fs.existsSync(rec.file);
    return { ...item, installed: !!ok, installedFile: ok ? rec.file : '', installedAt: ok ? rec.at : '', dir: installDir(item, settings) };
  });
}

async function resolveAsset(item) {
  const url = `https://api.github.com/repos/${item.github}/releases/tags/${encodeURIComponent(item.tag)}`;
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`GitHub release ${item.tag} not found (${r.status})`);
  const rel = await r.json();
  const re = new RegExp(item.asset, 'i');
  const asset = (rel.assets || []).find((a) => re.test(a.name));
  if (!asset) throw new Error(`No file matching ${item.asset} in ${item.github} ${item.tag}`);
  return asset;
}

// Downloads with progress callbacks; writes to a .part file first so a failed download never looks installed.
async function install(id, settings, onProgress = () => {}) {
  const item = catalog().find((x) => x.id === id);
  if (!item) throw new Error('Unknown store item');
  const asset = await resolveAsset(item);
  const dir = installDir(item, settings);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, safeName(item.file || asset.name));
  const part = file + '.part';
  const r = await fetch(asset.browser_download_url, { headers: { 'User-Agent': UA['User-Agent'] }, redirect: 'follow' });
  if (!r.ok || !r.body) throw new Error(`Download failed (${r.status})`);
  const total = Number(r.headers.get('content-length')) || asset.size || 0;
  const out = fs.createWriteStream(part);
  let done = 0, lastReport = 0;
  try {
    for await (const chunk of r.body) {
      done += chunk.length;
      if (!out.write(chunk)) await new Promise((res) => out.once('drain', res));
      const now = Date.now();
      if (now - lastReport > 250) { lastReport = now; onProgress(done, total); }
    }
    await new Promise((res, rej) => out.end((err) => (err ? rej(err) : res())));
  } catch (e) {
    out.destroy();
    fs.rmSync(part, { force: true });
    throw e;
  }
  if (total && done !== total) { fs.rmSync(part, { force: true }); throw new Error('Download incomplete'); }
  fs.renameSync(part, file);
  onProgress(done, total || done);
  const inst = installed();
  inst[id] = { file, dir, version: item.tag, at: new Date().toISOString() };
  saveInstalled(inst);
  return { item, file };
}

// Removes only the folder the store created for this item.
function remove(id, settings) {
  const item = catalog().find((x) => x.id === id);
  const inst = installed();
  const rec = inst[id];
  if (!item || !rec) return false;
  const expected = path.resolve(installDir(item, settings));
  if (path.resolve(rec.dir) === expected && fs.existsSync(expected)) fs.rmSync(expected, { recursive: true, force: true });
  delete inst[id];
  saveInstalled(inst);
  return true;
}

module.exports = { list, install, remove };
