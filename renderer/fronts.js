/* Console home screens: a themed header for each PlayStation tab with stats, system status and shortcuts.
   Designs are original (colours/patterns per era), no console logos or menu look-alikes. */

const CONSOLES = {
  ps1: { name: 'PlayStation', short: 'PS1', year: 1994, tagline: 'Where 3D went mainstream. Memory cards, CD-ROMs and long loading screens.' },
  ps2: { name: 'PlayStation 2', short: 'PS2', year: 2000, tagline: 'The best-selling console of all time. DVDs, analog everything and huge libraries.' },
  ps3: { name: 'PlayStation 3', short: 'PS3', year: 2006, tagline: 'HD, Blu-ray and the Cell processor. Big cinematic games.' },
  ps4: { name: 'PlayStation 4', short: 'PS4', year: 2013, tagline: 'The share-button generation. PS4 emulation is still early: expect many games not to run yet.' },
  psp: { name: 'PlayStation Portable', short: 'PSP', year: 2004, tagline: 'Console games in your pocket. UMDs, wide screen and Wi-Fi.' },
};

let consoleInfoCache = null;
let consoleInfoAt = 0;

async function getConsoleInfo() {
  if (!consoleInfoCache || Date.now() - consoleInfoAt > 5000) {
    consoleInfoCache = await api.consoleInfo();
    consoleInfoAt = Date.now();
  }
  return consoleInfoCache;
}

function renderFront() {
  const box = $('#front');
  const c = CONSOLES[S.filter];
  if (!c) { box.classList.add('hidden'); box.innerHTML = ''; return; }
  box.classList.remove('hidden');
  const p = S.filter;
  const games = S.games.filter((g) => g.platform === p && !g.hidden && !isGone(g));
  const played = games.filter((g) => g.lastPlayed).sort((a, b) => b.lastPlayed.localeCompare(a.lastPlayed));
  const total = games.reduce((t, g) => t + (g.playtimeSec || 0), 0);
  const most = [...games].sort((a, b) => (b.playtimeSec || 0) - (a.playtimeSec || 0))[0];
  const last = played[0];
  const homebrew = games.filter((g) => (g.tags || []).includes('Homebrew')).length;

  box.innerHTML = `
    <div class="front-inner">
      <div class="front-title">
        <div class="front-year">${c.year}</div>
        <h1>${esc(c.name)}</h1>
        <p>${esc(c.tagline)}</p>
        <div class="front-actions">
          ${last ? `<button class="accent" data-front="continue">▶ Continue ${esc(last.title)}</button>` : ''}
          <button data-front="emu">⚙ Emulator settings</button>
          <button data-front="folder">📁 Game folder</button>
          <button data-front="store">🛒 Homebrew</button>
        </div>
      </div>
      <div class="front-stats">
        <div class="fs"><b>${games.length}</b><span>Games${homebrew ? ` · ${homebrew} homebrew` : ''}</span></div>
        <div class="fs"><b>${fmtTime(total)}</b><span>Played</span></div>
        <div class="fs"><b>${most && most.playtimeSec ? esc(most.title) : '—'}</b><span>Most played</span></div>
        <div class="fs"><b>${last ? fmtDate(last.lastPlayed) : 'Never'}</b><span>Last played</span></div>
      </div>
      <div class="front-sys" id="front-sys"><span class="muted">Checking system…</span></div>
    </div>`;

  box.querySelectorAll('[data-front]').forEach((b) => (b.onclick = () => frontAction(b.dataset.front, last)));
  getConsoleInfo().then((info) => {
    const i = info[p];
    const el = $('#front-sys');
    if (!el || S.filter !== p || !i) return;
    const sysState = i.system.ok === true ? '<b class="ok">✓ Ready</b>' : i.system.ok === false ? '<b class="bad">✗ Missing</b>' : '<b class="dim">—</b>';
    el.innerHTML = `
      <div class="sys"><span>Emulator</span>${i.exe ? `<b class="ok">✓ ${esc(i.name)}</b>` : `<b class="bad">✗ ${esc(i.name)} not installed</b>`}</div>
      <div class="sys"><span>${esc(i.system.label)}</span>${sysState}${i.system.note ? `<small>${esc(i.system.note)}</small>` : ''}${i.system.ok === false ? `<small>Put it in ${esc(i.system.where)}</small>` : ''}</div>
      <div class="sys"><span>Game files</span><b class="path">${esc(i.romDir)}</b></div>`;
  });
}

function frontAction(what, last) {
  const p = S.filter;
  if (what === 'continue' && last) return play(last.id);
  if (what === 'emu') return api.openEmulator(p);
  if (what === 'folder') return api.openRomFolder(p);
  if (what === 'store') { S.storePlatform = p; S.filter = 'store'; localSet('filter', 'store'); render(); }
}
