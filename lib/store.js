// Library + settings persisted as JSON in <project>/data, so they live on G: and survive a C: wipe.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');
const ART_DIR = path.join(DATA_DIR, 'art');
const LIB_FILE = path.join(DATA_DIR, 'library.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');

const DEFAULT_SETTINGS = {
  gameFolders: ['D:\\Games', 'H:\\Games'],
  steamLibraries: ['D:\\SteamLibrary', 'H:\\SteamLibrary', 'C:\\Program Files (x86)\\Steam'],
  riotFolders: ['D:\\Games\\Riot Games', 'H:\\Games\\Riot Games'],
  romRoot: 'G:\\ROMs',
  emulatorRoot: path.join(ROOT, 'emulators'),
  saveBackupRoot: 'D:\\Games\\_SaveBackups',
  // Folder names (regex, case-insensitive) in the game folders that are tools, not games.
  ignore: [
    '^_', '^riot games$', '^3cxphone', '^chiaki', '^ps4', '^pppwn', '^pcsx2', '^wps dune launcher',
  ],
  steamGridDbKey: '',
  emulators: {
    ps1: { exe: '', args: '-batch -fullscreen -- "{file}"' },
    ps2: { exe: '', args: '-batch -fullscreen -- "{file}"' },
    ps3: { exe: '', args: '--no-gui "{file}"' },
    ps4: { exe: '', args: '-f true -g "{file}"' },
    psp: { exe: '', args: '--fullscreen "{file}"' },
  },
};

function ensureDirs() {
  fs.mkdirSync(ART_DIR, { recursive: true });
}

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}

function writeJson(file, value) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
  fs.renameSync(tmp, file);
}

function loadSettings() {
  ensureDirs();
  const s = readJson(SETTINGS_FILE, {});
  const merged = { ...DEFAULT_SETTINGS, ...s };
  merged.emulators = { ...DEFAULT_SETTINGS.emulators };
  for (const k of Object.keys(DEFAULT_SETTINGS.emulators)) {
    merged.emulators[k] = { ...DEFAULT_SETTINGS.emulators[k], ...((s.emulators || {})[k] || {}) };
  }
  return merged;
}

function saveSettings(s) { ensureDirs(); writeJson(SETTINGS_FILE, s); }

function loadLibrary() { ensureDirs(); return readJson(LIB_FILE, { games: [] }); }
function saveLibrary(lib) { ensureDirs(); writeJson(LIB_FILE, lib); }

module.exports = { ROOT, DATA_DIR, ART_DIR, DEFAULT_SETTINGS, loadSettings, saveSettings, loadLibrary, saveLibrary };
