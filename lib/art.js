// Cover art: Steam's public image CDN (by app id, or by searching the store for the title),
// plus SteamGridDB when the user adds an API key (covers most PlayStation games).
const fs = require('fs');
const path = require('path');
const { ART_DIR } = require('./store');

const UA = { 'User-Agent': 'GameLauncher/0.1' };
const STEAM_HOSTS = [
  'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps',
  'https://cdn.cloudflare.steamstatic.com/steam/apps',
];

function norm(s) { return String(s).toLowerCase().replace(/[^a-z0-9]/g, ''); }

async function fetchBuffer(url, headers = {}) {
  try {
    const r = await fetch(url, { headers: { ...UA, ...headers }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) return null;
    const type = r.headers.get('content-type') || '';
    if (!type.startsWith('image/')) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    return buf.length > 2000 ? buf : null;
  } catch { return null; }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Retries when the store rate-limits us (429) or a request fails; throws if it never gets through,
// so the caller can try that game again later instead of marking it as "no art".
async function fetchJson(url, headers = {}) {
  let lastErr;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const r = await fetch(url, { headers: { ...UA, ...headers }, signal: AbortSignal.timeout(15000) });
      if (r.ok) return await r.json();
      if (r.status === 404) return null;
      lastErr = new Error('HTTP ' + r.status);
    } catch (e) { lastErr = e; }
    await sleep(3000 * (attempt + 1));
  }
  throw lastErr;
}

const ALIASES = { gta5: 'Grand Theft Auto V', gtav: 'Grand Theft Auto V' };

function titleVariants(title) {
  const t = title.replace(/[®™]/g, '').trim();
  const out = [];
  if (ALIASES[norm(t)]) out.push(ALIASES[norm(t)]);
  out.push(t);
  const noEdition = t.replace(/\s*[-:–]?\s*(complete|ultimate|deluxe|gold|goty|game of the year|definitive|juggernaut|enhanced|remastered|digital deluxe).*edit[io]+n.*$/i, '').trim();
  out.push(noEdition);
  out.push(t.replace(/\s+-\s+/g, ': '));
  out.push(t.split(/\s+-\s+/)[0]);
  return [...new Set(out.filter((x) => x.length > 1))];
}

async function steamImage(appid, file) {
  for (const host of STEAM_HOSTS) {
    const b = await fetchBuffer(`${host}/${appid}/${file}`);
    if (b) return b;
  }
  return null;
}

async function steamSearch(title) {
  for (const q of titleVariants(title)) {
    const j = await fetchJson(`https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(q)}&cc=us&l=en`);
    const items = (j?.items || []).filter((i) => !/soundtrack|dlc|pack|expansion|season pass|artbook|demo/i.test(i.name));
    const want = norm(q);
    // Only accept a close name match, so we don't put the wrong game's art on a tile.
    const hit = items.find((i) => norm(i.name) === want)
      || items.find((i) => norm(i.name).startsWith(want) || (norm(i.name).length > 5 && want.startsWith(norm(i.name))));
    if (hit) return hit;
    await sleep(400);
  }
  return null;
}

async function steamGridCover(title, key) {
  if (!key) return null;
  const auth = { Authorization: `Bearer ${key}` };
  const s = await fetchJson(`https://www.steamgriddb.com/api/v2/search/autocomplete/${encodeURIComponent(title)}`, auth);
  const id = s?.data?.[0]?.id;
  if (!id) return null;
  const grids = await fetchJson(`https://www.steamgriddb.com/api/v2/grids/game/${id}?dimensions=600x900&types=static`, auth);
  const url = grids?.data?.[0]?.url;
  const cover = url ? await fetchBuffer(url) : null;
  const heroes = await fetchJson(`https://www.steamgriddb.com/api/v2/heroes/game/${id}?types=static`, auth);
  const hurl = heroes?.data?.[0]?.url;
  const hero = hurl ? await fetchBuffer(hurl) : null;
  return cover || hero ? { cover, hero } : null;
}

function save(id, kind, buf) {
  const file = path.join(ART_DIR, `${id}-${kind}.jpg`);
  fs.writeFileSync(file, buf);
  return file;
}

// Fetches cover + hero for one game. Returns { cover, hero } file paths (either may be missing).
async function fetchArt(game, settings) {
  const out = {};
  const isPs = /^ps[123p]/.test(game.platform);
  let appid = game.appid;
  if (!appid && !isPs) appid = (await steamSearch(game.title))?.id;
  if (appid) {
    const cover = await steamImage(appid, 'library_600x900_2x.jpg') || await steamImage(appid, 'library_600x900.jpg');
    const hero = await steamImage(appid, 'library_hero.jpg');
    const header = cover ? null : await steamImage(appid, 'header.jpg');
    if (cover || header) out.cover = save(game.id, 'cover', cover || header);
    if (hero) out.hero = save(game.id, 'hero', hero);
  }
  if (!out.cover && settings.steamGridDbKey) {
    const sg = await steamGridCover(game.title + (isPs ? '' : ''), settings.steamGridDbKey);
    if (sg?.cover) out.cover = save(game.id, 'cover', sg.cover);
    if (sg?.hero && !out.hero) out.hero = save(game.id, 'hero', sg.hero);
  }
  return out;
}

function importImage(id, kind, srcFile) {
  const ext = path.extname(srcFile).toLowerCase() || '.jpg';
  const file = path.join(ART_DIR, `${id}-${kind}${ext}`);
  fs.copyFileSync(srcFile, file);
  return file;
}

module.exports = { fetchArt, importImage };
