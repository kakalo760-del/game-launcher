/* Game Launcher renderer: library grid, details panel, settings, keyboard + controller navigation. */
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const PLATFORMS = {
  pc: 'PC', manual: 'PC', steam: 'Steam', riot: 'Riot', ps1: 'PS1', ps2: 'PS2', ps3: 'PS3', ps4: 'PS4', psp: 'PSP',
};
const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'fav', label: '★ Favorites' },
  { id: 'recent', label: 'Recent' },
  { id: 'pc', label: 'PC', match: (g) => g.platform === 'pc' || g.platform === 'manual' },
  { id: 'steam', label: 'Steam' },
  { id: 'riot', label: 'Riot' },
  { id: 'ps1', label: 'PS1' },
  { id: 'ps2', label: 'PS2' },
  { id: 'ps3', label: 'PS3' },
  { id: 'ps4', label: 'PS4' },
  { id: 'psp', label: 'PSP' },
  { id: 'hidden', label: 'Hidden', optional: true },
  { id: 'missing', label: 'Missing', optional: true },
  { id: 'store', label: '🛒 Store', special: true },
];

const S = {
  games: [], settings: null, emulators: {},
  filter: localGet('filter', 'all'), sort: localGet('sort', 'title'), tag: '', search: '',
  focusId: null, detailOpen: false, couch: false, list: [],
};

function localGet(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } }
function localSet(k, v) { try { localStorage.setItem(k, v); } catch {} }

function fmtTime(sec) {
  if (!sec) return '—';
  const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
  return h ? `${h}h ${m}m` : `${m}m`;
}
function fmtDate(iso) {
  if (!iso) return 'Never';
  const d = new Date(iso), days = Math.floor((Date.now() - d) / 864e5);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return d.toLocaleDateString();
}
// Stable colour per title so cover-less tiles don't all look the same.
function hue(t) { let h = 0; for (const c of t) h = (h * 31 + c.charCodeAt(0)) % 360; return h; }
function syncTop() { document.documentElement.style.setProperty('--top', $('#top').offsetHeight + 'px'); }
window.addEventListener('resize', syncTop);
new ResizeObserver(syncTop).observe(document.querySelector('#top'));

const isGone = (g) => g.missing || g.installed === false;

// ---------------------------------------------------------------- filtering
function matchesFilter(g, f) {
  if (f === 'hidden') return g.hidden;
  if (g.hidden) return false;
  if (f === 'missing') return isGone(g);
  if (isGone(g)) return false;
  if (f === 'all') return true;
  if (f === 'fav') return g.favorite;
  if (f === 'recent') return !!g.lastPlayed;
  const def = FILTERS.find((x) => x.id === f);
  return def?.match ? def.match(g) : g.platform === f;
}

function computeList() {
  const q = S.search.trim().toLowerCase();
  let list = S.games.filter((g) => matchesFilter(g, S.filter));
  if (S.tag) list = list.filter((g) => (g.tags || []).includes(S.tag));
  if (q) list = list.filter((g) => g.title.toLowerCase().includes(q) || (g.tags || []).some((t) => t.toLowerCase().includes(q)) || (PLATFORMS[g.platform] || '').toLowerCase() === q);
  const sort = S.filter === 'recent' ? 'recent' : S.sort;
  const by = {
    title: (a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base', numeric: true }),
    recent: (a, b) => (b.lastPlayed || '').localeCompare(a.lastPlayed || '') || by.title(a, b),
    most: (a, b) => (b.playtimeSec || 0) - (a.playtimeSec || 0) || by.title(a, b),
    added: (a, b) => (b.addedAt || '').localeCompare(a.addedAt || '') || by.title(a, b),
  };
  list.sort(by[sort] || by.title);
  return list;
}

// ---------------------------------------------------------------- rendering
function tileHtml(g) {
  const plat = PLATFORMS[g.platform] || g.platform;
  const art = g.coverUrl
    ? `<img src="${esc(g.coverUrl)}" loading="lazy" alt="">`
    : `<div class="fallback" style="--hue:${hue(g.title)}"><i>${esc(plat)}</i><b>${esc(g.title)}</b></div>`;
  return `<div class="tile${isGone(g) ? ' missing' : ''}${g.id === S.focusId ? ' focus' : ''}" data-id="${esc(g.id)}" title="${esc(g.title)}">
    ${art}
    ${g.coverUrl ? `<span class="badge">${esc(plat)}</span>` : ''}
    ${g.favorite ? '<span class="fav">★</span>' : ''}
    ${g.running ? '<span class="live">● Playing</span>' : ''}
    <div class="name">${esc(g.title)}</div>
  </div>`;
}

function renderFilters() {
  const counts = Object.fromEntries(FILTERS.map((f) => [f.id, S.games.filter((g) => matchesFilter(g, f.id)).length]));
  $('#filters').innerHTML = FILTERS
    .filter((f) => !f.optional || counts[f.id] > 0 || S.filter === f.id)
    .map((f) => `<button class="chip${S.filter === f.id ? ' on' : ''}${f.special ? ' special' : ''}" data-f="${f.id}">${esc(f.label)}${f.special ? '' : `<span class="n">${counts[f.id]}</span>`}</button>`)
    .join('');
  const tags = [...new Set(S.games.flatMap((g) => g.tags || []))].sort();
  if (S.tag && !tags.includes(S.tag)) S.tag = '';
  $('#tag').innerHTML = `<option value="">All tags</option>` + tags.map((t) => `<option ${t === S.tag ? 'selected' : ''}>${esc(t)}</option>`).join('');
  $('#tag').classList.toggle('hidden', !tags.length);
  $('#sort').value = S.sort;
}

const CONSOLE_IDS = ['ps1', 'ps2', 'ps3', 'ps4', 'psp'];

function render() {
  renderFilters();
  // Theme the whole window for the console tab (or the store).
  document.body.dataset.theme = CONSOLE_IDS.includes(S.filter) ? S.filter : (S.filter === 'store' ? 'store' : '');
  const inStore = S.filter === 'store';
  for (const id of ['#grid', '#count', '#empty', '#recent-row']) $(id).classList.toggle('store-off', inStore);
  $('#store').classList.toggle('hidden', !inStore);
  if (inStore) { closeDetail(); $('#front').classList.add('hidden'); renderStore(); updateHints(); return; }
  renderFront();
  S.list = computeList();
  if (!S.list.some((g) => g.id === S.focusId)) S.focusId = S.list[0]?.id ?? null;

  const recent = S.games.filter((g) => g.lastPlayed && !g.hidden && !isGone(g)).sort((a, b) => b.lastPlayed.localeCompare(a.lastPlayed)).slice(0, 10);
  const showRecent = S.filter === 'all' && !S.search && !S.tag && recent.length > 0;
  $('#recent-row').classList.toggle('hidden', !showRecent);
  if (showRecent) $('#recent-row .row-items').innerHTML = recent.map(tileHtml).join('').replaceAll(' focus"', '"');

  $('#grid').innerHTML = S.list.map(tileHtml).join('');
  $('#count').textContent = `${S.list.length} game${S.list.length === 1 ? '' : 's'}`;
  const empty = $('#empty');
  empty.classList.toggle('hidden', S.list.length > 0);
  if (!S.list.length) empty.innerHTML = emptyText();
  updateBackdrop();
  updateHints();
  // Don't redraw the panel under the user's cursor while they type in it.
  if (S.detailOpen && !$('#detail').contains(document.activeElement)) renderDetail();
}

function emptyText() {
  const f = S.filter;
  if (/^ps/.test(f)) {
    const emu = S.emulators[f];
    return `No ${f.toUpperCase()} games yet.<br>Put game files in <b>${esc(S.settings.romRoot)}\\${f}</b> and press Rescan.` +
      (emu && !emu.exe ? `<br><br>${esc(emu.name)} isn't set up yet: put its portable copy in <b>${esc(emu.folder)}</b>.` : '');
  }
  if (S.search) return `Nothing matches "${esc(S.search)}".`;
  if (f === 'fav') return 'No favorites yet. Press <b>Y</b> on a controller or <b>F</b> on the keyboard to add one.';
  if (f === 'recent') return 'Nothing played yet.';
  return 'No games here. Press Rescan, or check the folders in Settings.';
}

function focused() { return S.games.find((g) => g.id === S.focusId); }

function updateBackdrop() {
  const g = focused();
  const url = g?.heroUrl || g?.coverUrl;
  $('#backdrop-img').style.backgroundImage = url ? `url("${url}")` : 'none';
}

function updateHints() {
  if (S.filter === 'store') {
    $('#hints').innerHTML = `<span class="focus-title">Homebrew store<small>Free homebrew for your consoles</small></span><span><kbd>A</kbd>Install / Play</span><span><kbd>Y</kbd>Project page</span><span><kbd>LB</kbd><kbd>RB</kbd>Category</span>`;
    return;
  }
  const g = focused();
  const title = g ? `<span class="focus-title">${esc(g.title)}<small>${esc(PLATFORMS[g.platform] || '')} · ${fmtTime(g.playtimeSec)} played</small></span>` : '<span class="focus-title"></span>';
  $('#hints').innerHTML = S.detailOpen
    ? `${title}<span><kbd>A</kbd>Select</span><span><kbd>↕</kbd>Move</span><span><kbd>B</kbd>Back</span>`
    : `${title}<span><kbd>A</kbd>Play</span><span><kbd>X</kbd>Details</span><span><kbd>Y</kbd>Favorite</span><span><kbd>LB</kbd><kbd>RB</kbd>Category</span><span><kbd>☰</kbd>Exit couch</span>`;
}

function setFocus(id, scroll = true) {
  if (!id) return;
  S.focusId = id;
  document.querySelectorAll('.tile.focus').forEach((t) => t.classList.remove('focus'));
  const el = $(`#grid .tile[data-id="${CSS.escape(id)}"]`);
  if (el) { el.classList.add('focus'); if (scroll) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  updateBackdrop();
  updateHints();
  if (S.detailOpen) renderDetail();
}

// ---------------------------------------------------------------- details
async function renderDetail() {
  const g = focused();
  const box = $('#detail');
  if (!g) { closeDetail(); return; }
  box.classList.remove('hidden');
  document.body.classList.add('has-detail');
  const plat = PLATFORMS[g.platform] || g.platform;
  const isPs = /^ps/.test(g.platform);
  const emu = isPs ? S.emulators[g.platform] : null;
  const canPlay = !isGone(g) && (!isPs || emu?.exe) && (g.platform !== 'pc' && g.platform !== 'manual' || g.exe);
  const hero = g.heroUrl || g.coverUrl;

  let launchSec = '';
  if (g.platform === 'pc' || g.platform === 'manual') {
    launchSec = `<div class="sec"><h3>Launch</h3>
      <div class="path">${esc(g.exe || 'No .exe found — choose one')}</div>
      ${g.exeCandidates?.length > 1 ? `<div class="field"><select id="d-exe-pick" style="flex:1;min-width:0">${g.exeCandidates.map((p) => `<option ${p === g.exe ? 'selected' : ''} value="${esc(p)}">${esc(p.slice((g.dir || '').length + 1) || p)}</option>`).join('')}</select></div>` : ''}
      <div class="field"><input id="d-args" placeholder="Launch options, e.g. -dx12 -skipintro" value="${esc(g.args || '')}"><button id="d-exe">Browse…</button></div></div>`;
  } else if (isPs) {
    launchSec = `<div class="sec"><h3>Launch</h3>
      <div class="path">${esc(g.rom)}</div>
      <div class="muted">${emu?.exe ? `Runs in ${esc(emu.name)}: <span class="path" style="display:block">${esc(emu.exe)}</span>` : `<b style="color:var(--warn)">${esc(emu?.name)} not found.</b> Put the portable emulator in ${esc(emu?.folder)} or set it in Settings.`}</div>
      <div class="field"><input id="d-args" placeholder="Emulator options (default: ${esc(S.settings.emulators[g.platform].args)})" value="${esc(g.args || '')}"></div></div>`;
  } else if (g.platform === 'steam') {
    launchSec = `<div class="sec"><h3>Launch</h3><div class="muted">Starts through Steam (app ${esc(g.appid)}).${g.installed === false ? ' <b style="color:var(--warn)">Not installed in this library.</b>' : ''}</div></div>`;
  } else if (g.platform === 'riot') {
    launchSec = `<div class="sec"><h3>Launch</h3><div class="muted">Starts through the Riot Client.</div><div class="path">${esc(g.exe || 'Riot Client not found')}</div></div>`;
  }

  box.innerHTML = `
    <div class="hero" style="${hero ? `background-image:url('${esc(hero)}')` : `background:linear-gradient(135deg,var(--${esc(g.platform)}),var(--bg-2))`}"><button class="x" id="d-close" title="Close (Esc)">✕</button></div>
    <div class="d-body">
      <h1 class="d-title">${esc(g.title)}</h1>
      <div class="d-meta">
        <span class="pill">${esc(plat)}</span>
        ${g.region ? `<span class="pill">${esc(g.region)}</span>` : ''}
        ${g.favorite ? '<span class="pill ok">★ Favorite</span>' : ''}
        ${g.hidden ? '<span class="pill warn">Hidden</span>' : ''}
        ${isGone(g) ? '<span class="pill warn">Not found on disk</span>' : ''}
      </div>
      <button class="play pad-btn${g.running ? ' running' : ''}" id="d-play" ${canPlay ? '' : 'disabled'}>${g.running ? '● Playing' : '▶  Play'}</button>
      <div class="stats">
        <div class="stat"><b>${fmtTime(g.playtimeSec)}</b><span>Played</span></div>
        <div class="stat"><b>${fmtDate(g.lastPlayed)}</b><span>Last played</span></div>
        <div class="stat"><b>${g.playCount || 0}</b><span>Launches</span></div>
      </div>
      <div class="actions">
        <button class="pad-btn" id="d-fav">${g.favorite ? '★ Unfavorite' : '☆ Favorite'}</button>
        <button class="pad-btn" id="d-folder">📁 Folder</button>
        <button class="pad-btn" id="d-rename">✎ Rename</button>
        <button class="pad-btn" id="d-hide">${g.hidden ? 'Unhide' : 'Hide'}</button>
        ${g.platform === 'manual' || isGone(g) ? '<button class="danger" id="d-remove">Remove</button>' : ''}
      </div>
      <div class="sec"><h3>Tags</h3>
        <div class="tags">${(g.tags || []).map((t) => `<span class="tag">${esc(t)}<button data-untag="${esc(t)}" title="Remove">✕</button></span>`).join('')}
        <input id="d-tag" placeholder="+ add tag" list="all-tags"></div>
        <datalist id="all-tags">${[...new Set(S.games.flatMap((x) => x.tags || []))].map((t) => `<option value="${esc(t)}">`).join('')}</datalist>
      </div>
      ${launchSec}
      <div class="sec"><h3>Artwork</h3>
        <div class="actions" style="margin:0"><button id="d-pick" class="accent" title="Shows the top 10 pictures from the web; click one">🖼 Pick cover…</button><button id="d-art" title="Automatic search (Steam / SteamGridDB)">↓ Auto</button><button id="d-paste" title="Paste an image or image link you copied">📋 Paste cover</button><button id="d-cover">Choose file…</button><button id="d-hero">Choose background…</button></div>
        <div class="muted" style="font-size:12px;margin-top:6px">No cover? <b>Pick cover</b> shows the top 10 pictures from the web. Click one and it's set.</div>
      </div>
      <div class="sec"><h3>Saves</h3><div id="d-saves" class="muted">…</div>
        <div class="actions"><button class="pad-btn" id="d-backup">⤓ Back up</button><button class="pad-btn" id="d-restore">⤒ Restore</button><button id="d-addsave">＋ Save folder…</button></div>
        <div class="muted">Backups go to ${esc(S.settings.saveBackupRoot)}${isPs ? '. Emulator memory cards and save states are inside the emulator folder on G:, so they are kept anyway.' : ''}</div>
      </div>
    </div>`;

  const id = g.id;
  const upd = (patch) => api.updateGame(id, patch);
  $('#d-close').onclick = closeDetail;
  $('#d-play').onclick = () => play(id);
  $('#d-fav').onclick = () => upd({ favorite: !g.favorite });
  $('#d-hide').onclick = () => upd({ hidden: !g.hidden });
  $('#d-folder').onclick = () => api.openFolder(id);
  $('#d-rename').onclick = () => {
    const h = $('.d-title');
    h.innerHTML = `<input id="d-title-in" value="${esc(g.title)}" style="width:100%;font:inherit;background:var(--panel);border:1px solid var(--accent);border-radius:8px;padding:2px 8px">`;
    const inp = $('#d-title-in'); inp.focus(); inp.select();
    inp.onkeydown = (e) => { if (e.key === 'Enter' && inp.value.trim()) upd({ title: inp.value.trim() }); if (e.key === 'Escape') renderDetail(); e.stopPropagation(); };
  };
  $('#d-remove')?.addEventListener('click', () => { if (confirm(`Remove ${g.title} from the library? Files on disk are not touched.`)) api.removeGame(id); });
  $('#d-tag').onkeydown = (e) => {
    e.stopPropagation();
    const v = e.target.value.trim();
    if (e.key === 'Enter' && v) upd({ tags: [...new Set([...(g.tags || []), v])] });
  };
  box.querySelectorAll('[data-untag]').forEach((b) => (b.onclick = () => upd({ tags: (g.tags || []).filter((t) => t !== b.dataset.untag) })));
  const args = $('#d-args');
  if (args) { args.onchange = () => upd({ args: args.value.trim() }); args.onkeydown = (e) => e.stopPropagation(); }
  $('#d-exe')?.addEventListener('click', () => api.pickExe(id));
  $('#d-exe-pick')?.addEventListener('change', (e) => upd({ exe: e.target.value }));
  $('#d-art').onclick = async (e) => { e.target.disabled = true; e.target.textContent = 'Searching…'; await api.fetchArt(id); };
  $('#d-cover').onclick = () => api.pickImage(id, 'cover');
  $('#d-pick').onclick = () => openCoverPicker(id);
  $('#d-paste').onclick = () => api.pasteImage(id, 'cover');
  $('#d-hero').onclick = () => api.pickImage(id, 'hero');
  $('#d-addsave').onclick = () => api.addSaveFolder(id);
  $('#d-backup').onclick = async (e) => { e.target.disabled = true; await api.backupSaves(id); renderSaves(g); e.target.disabled = false; };
  $('#d-restore').onclick = async () => { await api.restoreSaves(id); renderSaves(g); };
  renderSaves(g);
  if (S.couch) padFocusDetail(0);
}

async function renderSaves(g) {
  const st = await api.saveStatus(g.id);
  const box = $('#d-saves');
  if (!box || S.focusId !== g.id) return;
  $('#d-backup').disabled = $('#d-restore').disabled = !st.length;
  box.innerHTML = st.length
    ? st.map((s) => `<div class="save"><div class="src">${esc(s.src)}</div><div class="st"><span>${s.exists ? '' : '<b style="color:var(--warn)">Folder not there now</b> · '}${s.backedUp ? 'Backup ' + fmtDate(s.backedUp) : 'No backup yet'}</span><button data-unsave="${esc(s.src)}" title="Stop tracking this folder">✕</button></div></div>`).join('')
    : 'No save folders set for this game. Add the folder where it keeps its saves.';
  box.querySelectorAll('[data-unsave]').forEach((b) => (b.onclick = () => api.updateGame(g.id, { saves: (g.saves || []).filter((x) => x !== b.dataset.unsave) })));
}

function openDetail() { if (!S.focusId) return; S.detailOpen = true; renderDetail(); updateHints(); }
function closeDetail() {
  S.detailOpen = false;
  $('#detail').classList.add('hidden');
  document.body.classList.remove('has-detail');
  updateHints();
}

async function play(id) {
  const g = S.games.find((x) => x.id === id);
  if (!g || g.running) return;
  await api.launch(id);
}

// ---------------------------------------------------------------- settings
function openSettings() {
  const s = S.settings;
  const lines = (a) => esc((a || []).join('\n'));
  const emuRows = Object.entries(S.emulators).map(([p, e]) => `
    <div class="emu">
      <b>${p.toUpperCase()} · ${esc(e.name)}</b>
      <div class="found ${e.exe ? '' : 'no'}">${e.exe ? esc(e.exe) : `Not found. Put the portable copy in ${esc(e.folder)}`}</div>
      <span class="muted">Program</span>
      <div class="field" style="margin:0"><input data-emu-exe="${p}" value="${esc(s.emulators[p].exe)}" placeholder="Auto-detect from the folder above"><button data-browse="${p}">Browse…</button></div>
      <span class="muted">Options</span>
      <input data-emu-args="${p}" value="${esc(s.emulators[p].args)}">
    </div>`).join('');
  const dlg = $('#settings');
  dlg.innerHTML = `
    <div class="dlg-head"><h2>Settings</h2><div><button id="s-cancel" class="ghost">Cancel</button> <button id="s-save" class="accent">Save & rescan</button></div></div>
    <div class="dlg-body">
      <div class="two">
        <div><label>PC game folders (one per line)</label><textarea id="s-games">${lines(s.gameFolders)}</textarea></div>
        <div><label>Steam libraries</label><textarea id="s-steam">${lines(s.steamLibraries)}</textarea></div>
        <div><label>Riot Games folders</label><textarea id="s-riot">${lines(s.riotFolders)}</textarea></div>
        <div><label>Skip these folder names (regex)</label><textarea id="s-ignore">${lines(s.ignore)}</textarea></div>
        <div><label>ROM folder (with ps1, ps2, ps3, psp inside)</label><input id="s-roms" value="${esc(s.romRoot)}"></div>
        <div><label>Emulators folder</label><input id="s-emuroot" value="${esc(s.emulatorRoot)}"></div>
        <div><label>Save backup folder</label><input id="s-saves" value="${esc(s.saveBackupRoot)}"></div>
        <div><label>SteamGridDB API key (optional, for covers of non-Steam and PlayStation games)</label><input id="s-sgdb" value="${esc(s.steamGridDbKey)}" placeholder="steamgriddb.com → Preferences → API"></div>
      </div>
      <label>Emulators · {file} is replaced with the game file</label>
      ${emuRows}
      <div class="actions"><button id="s-art">Re-fetch all covers</button></div>
    </div>`;
  const split = (id) => $(id, dlg).value.split('\n').map((x) => x.trim()).filter(Boolean);
  $('#s-cancel', dlg).onclick = () => dlg.close();
  dlg.querySelectorAll('[data-browse]').forEach((b) => (b.onclick = async () => {
    const f = await api.pickFile(`Choose the ${b.dataset.browse.toUpperCase()} emulator .exe`);
    if (f) $(`[data-emu-exe="${b.dataset.browse}"]`, dlg).value = f;
  }));
  $('#s-art', dlg).onclick = () => { api.fetchArt(); dlg.close(); };
  $('#s-save', dlg).onclick = async () => {
    const emulators = {};
    for (const p of Object.keys(s.emulators)) emulators[p] = { exe: $(`[data-emu-exe="${p}"]`, dlg).value.trim(), args: $(`[data-emu-args="${p}"]`, dlg).value.trim() };
    const next = {
      gameFolders: split('#s-games'), steamLibraries: split('#s-steam'), riotFolders: split('#s-riot'), ignore: split('#s-ignore'),
      romRoot: $('#s-roms', dlg).value.trim(), emulatorRoot: $('#s-emuroot', dlg).value.trim(), saveBackupRoot: $('#s-saves', dlg).value.trim(),
      steamGridDbKey: $('#s-sgdb', dlg).value.trim(), emulators,
    };
    dlg.close();
    const r = await api.saveSettings(next);
    S.settings = r.settings; S.emulators = r.emulators;
    render();
  };
  dlg.showModal();
}

// ---------------------------------------------------------------- couch mode
function setCouch(on) {
  S.couch = on;
  document.body.classList.toggle('couch', on);
  $('#btn-couch').textContent = on ? '✕ Exit couch mode' : '🎮 Couch mode';
  api.fullscreen(on);
  if (on) closeDetail();
  setTimeout(() => setFocus(S.focusId), 50);
}

// ---------------------------------------------------------------- navigation
function columns() {
  const tiles = [...document.querySelectorAll('#grid .tile')];
  if (tiles.length < 2) return 1;
  const top = tiles[0].offsetTop;
  const n = tiles.findIndex((t) => t.offsetTop !== top);
  return n === -1 ? tiles.length : n;
}

function move(dx, dy) {
  if (!S.list.length) return;
  let i = S.list.findIndex((g) => g.id === S.focusId);
  if (i < 0) i = 0;
  const cols = columns();
  let j = i + dx + dy * cols;
  if (dy !== 0 && (j < 0 || j >= S.list.length)) j = Math.max(0, Math.min(S.list.length - 1, j));
  j = Math.max(0, Math.min(S.list.length - 1, j));
  setFocus(S.list[j].id);
}

function cycleFilter(step) {
  const vis = [...document.querySelectorAll('#filters .chip')].map((c) => c.dataset.f);
  const i = vis.indexOf(S.filter);
  S.filter = vis[(i + step + vis.length) % vis.length];
  localSet('filter', S.filter);
  render();
  setFocus(S.focusId);
}

function toggleFav() { const g = focused(); if (g) api.updateGame(g.id, { favorite: !g.favorite }); }

// Controller focus inside the detail panel (couch mode)
let padIdx = 0;
function padButtons() { return [...document.querySelectorAll('#detail .pad-btn')].filter((b) => !b.disabled); }
function padFocusDetail(i) {
  const bs = padButtons();
  if (!bs.length) return;
  padIdx = (i + bs.length) % bs.length;
  bs.forEach((b, k) => b.classList.toggle('pad-focus', k === padIdx));
  bs[padIdx].scrollIntoView({ block: 'nearest' });
}

// One action vocabulary shared by keyboard and controller.
function action(a) {
  const dlgOpen = $('#settings').open || $('#picker').open;
  if (dlgOpen) return;
  if (S.filter === 'store' && !['prev', 'next', 'couch'].includes(a)) return storeAction(a);
  if (S.detailOpen && S.couch) {
    if (a === 'up' || a === 'left') return padFocusDetail(padIdx - 1);
    if (a === 'down' || a === 'right') return padFocusDetail(padIdx + 1);
    if (a === 'ok') return padButtons()[padIdx]?.click();
    if (a === 'back' || a === 'details') return closeDetail();
    if (a === 'fav') return toggleFav();
    return;
  }
  switch (a) {
    case 'left': return move(-1, 0);
    case 'right': return move(1, 0);
    case 'up': return move(0, -1);
    case 'down': return move(0, 1);
    case 'ok': return S.focusId && play(S.focusId);
    case 'details': return S.detailOpen ? closeDetail() : openDetail();
    case 'fav': return toggleFav();
    case 'prev': return cycleFilter(-1);
    case 'next': return cycleFilter(1);
    case 'back': return S.detailOpen ? closeDetail() : (S.search ? clearSearch() : null);
    case 'couch': return setCouch(!S.couch);
  }
}

function clearSearch() { S.search = ''; $('#search').value = ''; render(); }

document.addEventListener('keydown', (e) => {
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
  if (typing) {
    if (e.key === 'Escape') { document.activeElement.blur(); if (document.activeElement === $('#search')) clearSearch(); }
    if (e.key === 'ArrowDown' && document.activeElement === $('#search')) { document.activeElement.blur(); e.preventDefault(); }
    if (e.key === 'Enter' && document.activeElement === $('#search')) { document.activeElement.blur(); }
    return;
  }
  const map = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Enter: 'ok', Escape: 'back', i: 'details', f: 'fav', q: 'prev', e: 'next', F11: 'couch' };
  if (e.key === '/') { e.preventDefault(); $('#search').focus(); return; }
  const a = map[e.key];
  if (a) { e.preventDefault(); action(a); }
});

// Gamepad: Xbox layout via the standard mapping (PlayStation pads map the same way: Cross = A).
const pad = { prev: {}, held: {}, nextRepeat: {} };
function pollPad(ts) {
  const gp = [...(navigator.getGamepads?.() || [])].find((p) => p && p.connected);
  if (gp) {
    const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0, dz = 0.5;
    const state = {
      up: gp.buttons[12]?.pressed || ay < -dz, down: gp.buttons[13]?.pressed || ay > dz,
      left: gp.buttons[14]?.pressed || ax < -dz, right: gp.buttons[15]?.pressed || ax > dz,
      ok: gp.buttons[0]?.pressed, back: gp.buttons[1]?.pressed, details: gp.buttons[2]?.pressed, fav: gp.buttons[3]?.pressed,
      prev: gp.buttons[4]?.pressed, next: gp.buttons[5]?.pressed, couch: gp.buttons[9]?.pressed,
    };
    for (const [k, down] of Object.entries(state)) {
      const repeatable = ['up', 'down', 'left', 'right'].includes(k);
      if (down && !pad.prev[k]) { action(k); pad.nextRepeat[k] = ts + 380; }
      else if (down && repeatable && ts > pad.nextRepeat[k]) { action(k); pad.nextRepeat[k] = ts + 110; }
      pad.prev[k] = down;
    }
    if (!S.couch && Object.values(state).some(Boolean) && !pad.announced) {
      pad.announced = true;
      toast('Controller connected. Press Start (☰) for couch mode.', 'ok');
    }
  }
  requestAnimationFrame(pollPad);
}
window.addEventListener('gamepadconnected', () => { /* polling picks it up */ });
requestAnimationFrame(pollPad);

// ---------------------------------------------------------------- toasts / progress
function toast(msg, kind = 'info') {
  const t = document.createElement('div');
  t.className = 'toast ' + kind;
  t.textContent = msg;
  $('#toasts').append(t);
  setTimeout(() => t.remove(), kind === 'error' ? 9000 : 4500);
}

// ---------------------------------------------------------------- wiring
$('#filters').addEventListener('click', (e) => {
  const c = e.target.closest('.chip');
  if (!c) return;
  S.filter = c.dataset.f; localSet('filter', S.filter); render();
});
function tileClick(e) {
  const t = e.target.closest('.tile');
  if (!t) return;
  setFocus(t.dataset.id, false);
  openDetail();
}
function tileDbl(e) { const t = e.target.closest('.tile'); if (t) play(t.dataset.id); }
for (const el of [$('#grid'), $('#recent-row')]) { el.addEventListener('click', tileClick); el.addEventListener('dblclick', tileDbl); }

let searchTimer;
$('#search').addEventListener('input', (e) => { clearTimeout(searchTimer); searchTimer = setTimeout(() => { S.search = e.target.value; render(); }, 90); });
$('#sort').addEventListener('change', (e) => { S.sort = e.target.value; localSet('sort', S.sort); render(); });
$('#tag').addEventListener('change', (e) => { S.tag = e.target.value; render(); });
$('#btn-rescan').addEventListener('click', async (e) => { e.target.disabled = true; const n = await api.rescan(); e.target.disabled = false; toast(`Scan done: ${n} games.`, 'ok'); });
$('#btn-add').addEventListener('click', async () => { const id = await api.addGame(); if (id) { S.filter = 'all'; S.focusId = id; render(); openDetail(); } });
$('#btn-settings').addEventListener('click', openSettings);
$('#btn-couch').addEventListener('click', () => setCouch(!S.couch));

api.on('games', (games) => { S.games = games; render(); });
api.on('toast', ({ msg, kind }) => toast(msg, kind));
api.on('fullscreen', (on) => { if (!on && S.couch) { S.couch = false; document.body.classList.remove('couch'); $('#btn-couch').textContent = '🎮 Couch mode'; } });
api.on('progress', (p) => {
  const el = $('#progress');
  el.classList.toggle('hidden', !p);
  if (p) { el.style.setProperty('--p', `${Math.round((p.done / Math.max(1, p.total)) * 100)}%`); $('span', el).textContent = `${p.label} ${p.done}/${p.total}`; }
});

(async () => {
  const st = await api.state();
  S.games = st.games; S.settings = st.settings; S.emulators = st.emulators;
  render();
})();
