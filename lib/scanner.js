// Finds games: standalone PC folders, Steam libraries, Riot products and PlayStation ROMs.
const fs = require('fs');
const path = require('path');
const fsp = fs.promises;

const exists = (p) => { try { fs.accessSync(p); return true; } catch { return false; } };
const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const readdir = async (p) => { try { return await fsp.readdir(p, { withFileTypes: true }); } catch { return []; } };

function slug(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
function norm(s) { return String(s).toLowerCase().replace(/[^a-z0-9]/g, ''); }

// "S.T.A.L.K.E.R. 2.Heart.of.Chornobyl.Ultimate.Editon-InsaneRamZes" -> "S.T.A.L.K.E.R. 2 Heart of Chornobyl Ultimate Editon"
function cleanTitle(name) {
  let n = name.replace(/\s*-\s*SteamGG\.NET$/i, '').replace(/\s*\(\d+\)$/, '');
  const releaseStyle = /\.[A-Za-z0-9]/.test(n) && n.split(' ').length <= 2 && n.split('.').length > 2;
  if (releaseStyle) {
    n = n.replace(/-[A-Za-z0-9]+$/, ''); // trailing -GROUP
    const tokens = n.split(/[.\s]+/).filter(Boolean);
    const out = [];
    let letters = [];
    const flush = () => { if (letters.length) { out.push(letters.length > 1 ? letters.join('.') + '.' : letters[0]); letters = []; } };
    for (const t of tokens) {
      if (/^v\d/i.test(t) || /^build$/i.test(t) || /^(p2p|gog|repack|multi\d*)$/i.test(t)) break;
      if (/^[A-Za-z]$/.test(t)) { letters.push(t); continue; }
      flush();
      out.push(t);
    }
    flush();
    n = out.join(' ');
  }
  n = n.replace(/-(P2P|GOG|InsaneRamZes|FitGirl|DODI|ElAmigos|RUNE|TENOKE|FLT|CODEX|EMPRESS)$/i, '');
  return n.trim() || name;
}

// --- Standalone PC games ---------------------------------------------------
const BAD_EXE = /unins|setup|install|redist|vc_?redist|dxsetup|directx|crash|report|helper|updater|uploader|eac_?setup|easyanticheat|battleye|prereq|dotnet|cleanup|benchmark|unitycrash|notification|overlay|cefprocess|webhelper|qtwebengine|python|dedicated|server|touchup|activation|register|quicksfv|dxwebsetup|ue4prereq|ue5prereq|7z|winrar|patch|cmd|console|diag|editor|modintegrator|modmerger|rapidcrc|language ?changer/i;
const BAD_DIR = /^(_?commonredist|redist|redistributables?|directx|support|__installer|installers?|prereqs?|prerequisites|_redist|dotnet|vcredist|mono|jre|java|python\d*|tools|sdk|engine|easyanticheat|battleye|crashreport\w*|_?savebackups?)$/i;

async function findExes(root, maxDepth = 4) {
  const found = [];
  async function walk(dir, depth) {
    if (depth > maxDepth || found.length > 400) return;
    for (const e of await readdir(dir)) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (!BAD_DIR.test(e.name)) await walk(full, depth + 1);
      } else if (/\.exe$/i.test(e.name) && !BAD_EXE.test(e.name)) {
        let size = 0;
        try { size = (await fsp.stat(full)).size; } catch {}
        found.push({ path: full, name: e.name, depth, size });
      }
    }
  }
  await walk(root, 0);
  return found;
}

function pickExe(exes, folderName) {
  if (!exes.length) return null;
  const words = folderName.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1);
  let best = null;
  for (const x of exes) {
    const base = x.name.toLowerCase().replace(/\.exe$/, '');
    const hits = words.filter((w) => base.includes(w)).length;
    const initials = words.map((w) => w[0]).join('');
    let score = Math.log10(x.size + 1) * 10 - x.depth * 6 + hits * 12;
    if (initials.length > 1 && base.startsWith(initials)) score += 10;
    if (/launcher/i.test(base)) score -= 4;
    if (/shipping/i.test(base)) score -= 6; // prefer the root stub of Unreal games
    if (x.size < 300 * 1024) score -= 20;
    if (!best || score > best.score) best = { ...x, score };
  }
  // Unreal games: launch the small root stub instead of <Name>-Win64-Shipping.exe.
  const ship = best.name.match(/^(.+)-Win64-Shipping\.exe$/i);
  if (ship) {
    const roots = exes.filter((x) => x.depth === 0);
    const stub = roots.find((x) => x.name.toLowerCase() === ship[1].toLowerCase() + '.exe') || (roots.length === 1 ? roots[0] : null);
    if (stub) return stub.path;
  }
  return best.path;
}

async function scanPcFolders(settings) {
  const ignore = (settings.ignore || []).map((r) => { try { return new RegExp(r, 'i'); } catch { return null; } }).filter(Boolean);
  const games = [];
  for (const root of settings.gameFolders || []) {
    for (const e of await readdir(root)) {
      if (!e.isDirectory() || ignore.some((r) => r.test(e.name))) continue;
      const dir = path.join(root, e.name);
      const exes = await findExes(dir);
      const exe = pickExe(exes, e.name);
      games.push({
        id: 'pc-' + slug(dir),
        platform: 'pc',
        title: cleanTitle(e.name),
        dir,
        exe: exe || '',
        exeCandidates: exes.sort((a, b) => b.size - a.size).slice(0, 15).map((x) => x.path),
      });
    }
  }
  return games;
}

// --- Steam -----------------------------------------------------------------
function acfValue(text, key) {
  const m = text.match(new RegExp('"' + key + '"\\s+"([^"]*)"', 'i'));
  return m ? m[1] : null;
}

function steamLibraryPaths(settings) {
  const libs = new Set((settings.steamLibraries || []).map((p) => path.resolve(p)));
  // Add every library Steam itself knows about.
  for (const steamDir of ['C:\\Program Files (x86)\\Steam', 'C:\\Program Files\\Steam', 'G:\\Steam']) {
    const vdf = path.join(steamDir, 'steamapps', 'libraryfolders.vdf');
    if (!exists(vdf)) continue;
    const text = fs.readFileSync(vdf, 'utf8');
    for (const m of text.matchAll(/"path"\s+"([^"]+)"/g)) libs.add(path.resolve(m[1].replace(/\\\\/g, '\\')));
  }
  return [...libs];
}

async function scanSteam(settings) {
  const games = [];
  const seen = new Set();
  for (const lib of steamLibraryPaths(settings)) {
    const apps = path.join(lib, 'steamapps');
    for (const e of await readdir(apps)) {
      if (!/^appmanifest_\d+\.acf$/i.test(e.name)) continue;
      let text;
      try { text = await fsp.readFile(path.join(apps, e.name), 'utf8'); } catch { continue; }
      const appid = acfValue(text, 'appid');
      const name = acfValue(text, 'name');
      const installdir = acfValue(text, 'installdir');
      if (!appid || seen.has(appid) || /redistributable|steamworks|proton|steam linux runtime/i.test(name || '')) continue;
      seen.add(appid);
      const dir = path.join(apps, 'common', installdir || '');
      games.push({
        id: 'steam-' + appid,
        platform: 'steam',
        title: name || installdir,
        appid,
        dir,
        installed: isDir(dir),
      });
    }
  }
  return games;
}

// --- Riot ------------------------------------------------------------------
const RIOT_PRODUCTS = {
  'league of legends': { product: 'league_of_legends', title: 'League of Legends' },
  valorant: { product: 'valorant', title: 'VALORANT' },
  'legends of runeterra': { product: 'bacon', title: 'Legends of Runeterra' },
  '2xko': { product: 'lion', title: '2XKO' },
};

function riotClientPath(settings) {
  const json = path.join(process.env.ProgramData || 'C:\\ProgramData', 'Riot Games', 'RiotClientInstalls.json');
  try {
    const j = JSON.parse(fs.readFileSync(json, 'utf8'));
    const p = j.rc_default || j.rc_live;
    if (p && exists(p)) return path.resolve(p);
  } catch {}
  for (const root of [...(settings.riotFolders || []), 'C:\\Riot Games']) {
    const p = path.join(root, 'Riot Client', 'RiotClientServices.exe');
    if (exists(p)) return p;
  }
  return '';
}

async function scanRiot(settings) {
  const client = riotClientPath(settings);
  const games = [];
  for (const root of settings.riotFolders || []) {
    for (const e of await readdir(root)) {
      if (!e.isDirectory()) continue;
      const known = RIOT_PRODUCTS[e.name.toLowerCase()];
      if (!known) continue;
      games.push({
        id: 'riot-' + known.product,
        platform: 'riot',
        title: known.title,
        product: known.product,
        dir: path.join(root, e.name),
        exe: client,
      });
    }
  }
  return games;
}

// --- PlayStation ROMs ------------------------------------------------------
const ROM_EXT = {
  ps1: ['.cue', '.chd', '.pbp', '.m3u', '.iso', '.img', '.ecm', '.mds'],
  // .001: first part of a split download; PCSX2 can boot some of these directly.
  ps2: ['.iso', '.chd', '.cso', '.zso', '.gz', '.bin', '.mdf', '.nrg', '.elf', '.001'],
  ps3: ['.iso'],
  psp: ['.iso', '.cso', '.chd', '.pbp', '.elf'],
};

function romTitle(file) {
  const base = path.basename(file).replace(/\.[^.]+$/, '').replace(/(\.(7z|zip|rar))+$/i, '');
  const region = (base.match(/\((USA|Europe|Japan|World|En,[^)]*|[A-Z][a-z]+)\)/) || [])[1] || '';
  const title = base.replace(/\s*[[(][^\])]*[\])]/g, '').replace(/_/g, ' ').trim() || base;
  return { title, region };
}

async function walkFiles(dir, depth, out) {
  if (depth > 3) return;
  for (const e of await readdir(dir)) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) await walkFiles(full, depth + 1, out);
    else out.push(full);
  }
}

async function scanRoms(settings) {
  const games = [];
  const root = settings.romRoot;
  if (!root || !isDir(root)) return games;
  for (const platform of ['ps1', 'ps2', 'psp']) {
    const files = [];
    await walkFiles(path.join(root, platform), 0, files);
    const exts = ROM_EXT[platform];
    const byDir = new Map();
    for (const f of files) {
      const ext = path.extname(f).toLowerCase();
      if (!exts.includes(ext)) continue;
      const d = path.dirname(f);
      if (!byDir.has(d)) byDir.set(d, []);
      byDir.get(d).push(f);
    }
    for (const list of byDir.values()) {
      const has = (ext) => list.some((f) => path.extname(f).toLowerCase() === ext);
      let picks = list;
      if (has('.m3u')) picks = list.filter((f) => /\.m3u$/i.test(f)); // multi-disc playlists win
      else if (has('.cue')) picks = list.filter((f) => !/\.(bin|img|iso)$/i.test(f)); // .bin tracks belong to the .cue
      for (const f of picks) {
        const { title, region } = romTitle(f);
        games.push({ id: platform + '-' + slug(path.relative(root, f)), platform, title, region, rom: f, dir: path.dirname(f) });
      }
    }
  }
  // PS3: folder games (PS3_GAME/USRDIR/EBOOT.BIN or USRDIR/EBOOT.BIN) and ISOs.
  const ps3Root = path.join(root, 'ps3');
  for (const e of await readdir(ps3Root)) {
    const full = path.join(ps3Root, e.name);
    if (e.isDirectory()) {
      const eboot = [path.join(full, 'PS3_GAME', 'USRDIR', 'EBOOT.BIN'), path.join(full, 'USRDIR', 'EBOOT.BIN')].find(exists);
      if (eboot) {
        const { title, region } = romTitle(e.name);
        games.push({ id: 'ps3-' + slug(e.name), platform: 'ps3', title: readSfoTitle(full) || title, region, rom: eboot, dir: full });
      }
    } else if (/\.iso$/i.test(e.name)) {
      const { title, region } = romTitle(full);
      games.push({ id: 'ps3-' + slug(e.name), platform: 'ps3', title, region, rom: full, dir: ps3Root });
    }
  }
  // PS4: dumped game folders (CUSAxxxxx…) containing eboot.bin, up to 2 levels deep.
  const ps4Root = path.join(root, 'ps4');
  const ps4Dirs = [];
  for (const e of await readdir(ps4Root)) {
    if (!e.isDirectory()) continue;
    const full = path.join(ps4Root, e.name);
    ps4Dirs.push(full);
    for (const s of await readdir(full)) if (s.isDirectory()) ps4Dirs.push(path.join(full, s.name));
  }
  for (const dir of ps4Dirs) {
    const eboot = path.join(dir, 'eboot.bin');
    if (!exists(eboot)) continue;
    const { title, region } = romTitle(path.basename(dir));
    games.push({ id: 'ps4-' + slug(path.relative(ps4Root, dir)), platform: 'ps4', title: readSfoTitle(dir) || title, region, rom: eboot, dir });
  }
  return games;
}

// Reads TITLE from a PS3/PS4 PARAM.SFO (same format on both), if present.
function readSfoTitle(gameDir) {
  const sfo = [path.join(gameDir, 'PS3_GAME', 'PARAM.SFO'), path.join(gameDir, 'PARAM.SFO'), path.join(gameDir, 'sce_sys', 'param.sfo')].find(exists);
  if (!sfo) return '';
  try {
    const b = fs.readFileSync(sfo);
    if (b.readUInt32LE(0) !== 0x46535000) return '';
    const keyTable = b.readUInt32LE(8), dataTable = b.readUInt32LE(12), count = b.readUInt32LE(16);
    for (let i = 0; i < count; i++) {
      const o = 20 + i * 16;
      const keyOff = b.readUInt16LE(o), len = b.readUInt32LE(o + 4), dataOff = b.readUInt32LE(o + 12);
      const keyEnd = b.indexOf(0, keyTable + keyOff);
      if (b.toString('utf8', keyTable + keyOff, keyEnd) === 'TITLE') {
        return b.toString('utf8', dataTable + dataOff, dataTable + dataOff + len).replace(/\0+$/, '').replace(/\s+/g, ' ').trim();
      }
    }
  } catch {}
  return '';
}

// --- Emulators -------------------------------------------------------------
const EMULATORS = {
  ps1: { name: 'DuckStation', folder: 'duckstation', exe: /^duckstation.*\.exe$/i },
  ps2: { name: 'PCSX2', folder: 'pcsx2', exe: /^pcsx2(-qt)?.*\.exe$/i, fallbacks: ['D:\\Games\\pcsx2-2-1-141'] },
  ps3: { name: 'RPCS3', folder: 'rpcs3', exe: /^rpcs3\.exe$/i },
  ps4: { name: 'shadPS4', folder: 'shadps4', exe: /^shadps4\.exe$/i },
  psp: { name: 'PPSSPP', folder: 'ppsspp', exe: /^ppssppwindows64\.exe$/i },
};

function findEmulator(platform, settings) {
  const def = EMULATORS[platform];
  const configured = settings.emulators?.[platform]?.exe;
  if (configured && exists(configured)) return configured;
  const dirs = [path.join(settings.emulatorRoot, def.folder), ...(def.fallbacks || [])];
  for (const d of dirs) {
    const stack = [[d, 0]];
    while (stack.length) {
      const [dir, depth] = stack.pop();
      let entries = [];
      try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { continue; }
      const hit = entries.find((e) => e.isFile() && def.exe.test(e.name) && !/debug|avx2-?dbg/i.test(e.name));
      if (hit) return path.join(dir, hit.name);
      if (depth < 2) for (const e of entries) if (e.isDirectory()) stack.push([path.join(dir, e.name), depth + 1]);
    }
  }
  return '';
}

function emulatorStatus(settings) {
  const out = {};
  for (const [p, def] of Object.entries(EMULATORS)) out[p] = { name: def.name, folder: path.join(settings.emulatorRoot, def.folder), exe: findEmulator(p, settings) };
  return out;
}

async function scanAll(settings) {
  const [pc, steam, riot, roms] = await Promise.all([scanPcFolders(settings), scanSteam(settings), scanRiot(settings), scanRoms(settings)]);
  return [...steam, ...riot, ...pc, ...roms];
}

module.exports = { scanAll, findEmulator, emulatorStatus, cleanTitle, norm, slug, EMULATORS, riotClientPath };
