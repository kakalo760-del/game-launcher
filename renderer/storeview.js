/* Homebrew store page: lists store/catalog.json, installs into G:\ROMs\<console>\Homebrew, then it's a normal library game. */

S.storePlatform = S.storePlatform || 'all';
S.storeItems = [];
S.storeFocus = 0;
const storeProgress = {}; // id -> { done, total } | { error }

const fmtSize = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

async function renderStore() {
  S.storeItems = await api.storeList();
  drawStore();
}

function storeVisible() {
  return S.storeItems.filter((x) => S.storePlatform === 'all' || x.platform === S.storePlatform);
}

function drawStore() {
  const box = $('#store');
  if (S.filter !== 'store') return;
  const items = storeVisible();
  S.storeFocus = Math.min(S.storeFocus, Math.max(0, items.length - 1));
  const plats = ['all', 'ps1', 'ps2', 'ps3', 'ps4', 'psp'];
  const countFor = (p) => S.storeItems.filter((x) => p === 'all' || x.platform === p).length;
  box.innerHTML = `
    <div class="store-head">
      <div>
        <h1>Homebrew store</h1>
        <p class="muted">Free games and apps made by fans for PlayStation consoles, downloaded from each project's own GitHub page.
        They install into <b>${esc(S.settings.romRoot)}\\&lt;console&gt;\\Homebrew</b> and show up in your library like any other game.</p>
      </div>
      <div class="store-plats">${plats.map((p) => `<button class="chip${S.storePlatform === p ? ' on' : ''}" data-sp="${p}">${p === 'all' ? 'All' : p.toUpperCase()}<span class="n">${countFor(p)}</span></button>`).join('')}</div>
    </div>
    <div class="store-grid">
      ${items.map((x, i) => storeCard(x, i)).join('') || `<div class="store-empty">No free homebrew for ${esc(S.storePlatform.toUpperCase())} in the catalog yet.<br><span class="muted">${S.storePlatform === 'ps3' || S.storePlatform === 'ps4' ? 'Almost all PS3/PS4 homebrew needs a modded real console or files from another game, so none is listed.' : ''} You can add entries to <b>store\\catalog.json</b>.</span></div>`}
    </div>`;

  box.querySelectorAll('[data-sp]').forEach((b) => (b.onclick = () => { S.storePlatform = b.dataset.sp; S.storeFocus = 0; drawStore(); }));
  box.querySelectorAll('[data-act]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); storeDo(b.dataset.act, b.dataset.id); }));
  box.querySelectorAll('.store-card').forEach((c) => (c.onclick = () => { S.storeFocus = Number(c.dataset.i); markStoreFocus(); }));
}

function storeCard(x, i) {
  const prog = storeProgress[x.id];
  const busy = prog && !prog.error && !prog.finished;
  const pct = busy && prog.total ? Math.round((prog.done / prog.total) * 100) : 0;
  const game = x.installed ? S.games.find((g) => g.rom && g.rom.toLowerCase() === x.installedFile.toLowerCase()) : null;
  const emu = S.emulators[x.platform];
  let main;
  if (busy) main = `<div class="dl"><div class="dl-bar" style="width:${pct}%"></div><span>Downloading… ${pct}%${prog.total ? ` · ${fmtSize(prog.done)} / ${fmtSize(prog.total)}` : ''}</span></div>`;
  else if (x.installed) main = `<button class="accent" data-act="play" data-id="${esc(x.id)}" ${game ? '' : 'disabled'}>▶ Play</button><button data-act="remove" data-id="${esc(x.id)}">Remove</button>`;
  else main = `<button class="accent" data-act="install" data-id="${esc(x.id)}">⤓ Install · ${fmtSize(x.size || 0)}</button>`;
  return `
    <article class="store-card${i === S.storeFocus ? ' focus' : ''}" data-i="${i}" data-theme-card="${esc(x.platform)}">
      <div class="sc-top"><span class="pill">${esc(x.platform.toUpperCase())}</span><span class="pill">${x.kind === 'app' ? 'App' : 'Game'}</span>${x.installed ? '<span class="pill ok">✓ Installed</span>' : ''}</div>
      <h2>${esc(x.name)}</h2>
      <div class="sc-meta">${esc(x.genre || '')}${x.author ? ` · by ${esc(x.author)}` : ''}</div>
      <p>${esc(x.description)}</p>
      ${x.controls ? `<div class="sc-controls"><b>Controls</b> ${esc(x.controls)}</div>` : ''}
      <div class="sc-foot muted">${esc(x.license || '')} · version ${esc(x.tag)}${emu && !emu.exe ? ` · <b style="color:var(--warn)">${esc(emu.name)} not installed</b>` : ''}</div>
      ${prog?.error ? `<div class="sc-err">Install failed: ${esc(prog.error)}</div>` : ''}
      <div class="sc-actions">${main}<button class="ghost" data-act="page" data-id="${esc(x.id)}">Project page ↗</button></div>
    </article>`;
}

async function storeDo(act, id) {
  const x = S.storeItems.find((i) => i.id === id);
  if (!x) return;
  if (act === 'page') return api.openExternal(x.homepage);
  if (act === 'remove') { await api.storeRemove(id); return renderStore(); }
  if (act === 'play') {
    const g = S.games.find((g) => g.rom && g.rom.toLowerCase() === x.installedFile.toLowerCase());
    if (g) play(g.id);
    return;
  }
  if (act === 'install') {
    storeProgress[id] = { done: 0, total: x.size || 0 };
    drawStore();
    await api.storeInstall(id);
    await renderStore();
  }
}

api.on('store-progress', (p) => {
  storeProgress[p.id] = p;
  if (S.filter === 'store') drawStore();
});

function markStoreFocus() {
  document.querySelectorAll('.store-card').forEach((c) => c.classList.toggle('focus', Number(c.dataset.i) === S.storeFocus));
  document.querySelector('.store-card.focus')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

// Controller / keyboard inside the store.
function storeAction(a) {
  const items = storeVisible();
  const cols = (() => {
    const cards = [...document.querySelectorAll('.store-card')];
    if (cards.length < 2) return 1;
    const n = cards.findIndex((c) => c.offsetTop !== cards[0].offsetTop);
    return n === -1 ? cards.length : n;
  })();
  const move = (d) => { S.storeFocus = Math.max(0, Math.min(items.length - 1, S.storeFocus + d)); markStoreFocus(); };
  switch (a) {
    case 'left': return move(-1);
    case 'right': return move(1);
    case 'up': return move(-cols);
    case 'down': return move(cols);
    case 'ok': {
      const x = items[S.storeFocus];
      if (x) storeDo(x.installed ? 'play' : 'install', x.id);
      return;
    }
    case 'fav': { const x = items[S.storeFocus]; if (x) storeDo('page', x.id); return; }
    case 'back': { S.filter = 'all'; localSet('filter', 'all'); render(); }
  }
}
