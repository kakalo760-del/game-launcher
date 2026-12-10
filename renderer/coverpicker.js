/* Cover picker: the top 10 pictures from a web image search, shown in the launcher.
   Pick cover… → click a picture → done. */

const picker = { id: null, kind: 'cover', items: [], query: '', busy: false };

function openCoverPicker(id) {
  picker.id = id;
  picker.kind = 'cover';
  picker.query = '';
  const dlg = $('#picker');
  if (!dlg.open) dlg.showModal();
  searchCovers('');
}

async function searchCovers(query) {
  picker.busy = true;
  picker.items = [];
  drawPicker();
  const r = await api.coverCandidates(picker.id, query);
  picker.busy = false;
  picker.items = r.items || [];
  picker.query = r.query || query;
  picker.error = r.error || '';
  drawPicker();
}

function drawPicker() {
  const dlg = $('#picker');
  const g = S.games.find((x) => x.id === picker.id);
  if (!g) return dlg.close();
  const body = picker.busy
    ? `<div class="pk-msg"><div class="spinner"></div>Looking for pictures…</div>`
    : picker.items.length
      ? `<div class="pk-grid${picker.kind === 'hero' ? ' wide' : ''}">${picker.items.map((x, i) => `<button class="pk-item" data-i="${i}" title="${esc(x.title)}"><img src="${x.img}" alt=""><span>${i + 1}</span></button>`).join('')}</div>`
      : `<div class="pk-msg">No pictures found${picker.error ? ` (${esc(picker.error)})` : ''}. Try other words above.</div>`;
  dlg.innerHTML = `
    <div class="pk-head">
      <div><h2>Pick a ${picker.kind === 'hero' ? 'background' : 'cover'} for ${esc(g.title)}</h2>
      <div class="muted">Click a picture to use it.</div></div>
      <button class="ghost pk-close" title="Close (Esc)">✕</button>
    </div>
    <form class="pk-search">
      <input id="pk-q" value="${esc(picker.query)}" placeholder="Search words">
      <button type="submit">Search</button>
      <span class="pk-kind"><button type="button" class="chip${picker.kind === 'cover' ? ' on' : ''}" data-kind="cover">Cover</button><button type="button" class="chip${picker.kind === 'hero' ? ' on' : ''}" data-kind="hero">Background</button></span>
    </form>
    ${body}`;
  dlg.querySelector('.pk-close').onclick = () => dlg.close();
  dlg.querySelector('.pk-search').onsubmit = (e) => { e.preventDefault(); searchCovers($('#pk-q').value); };
  $('#pk-q').onkeydown = (e) => e.stopPropagation();
  dlg.querySelectorAll('[data-kind]').forEach((b) => (b.onclick = () => {
    if (picker.kind === b.dataset.kind) return;
    picker.kind = b.dataset.kind;
    const t = g.title + (picker.kind === 'hero' ? ' wallpaper' : ` ${PLATFORMS[g.platform] && g.platform !== 'pc' && g.platform !== 'manual' && g.platform !== 'steam' ? PLATFORMS[g.platform] + ' ' : ''}cover`);
    searchCovers(t);
  }));
  dlg.querySelectorAll('.pk-item').forEach((b) => (b.onclick = async () => {
    if (picker.busy) return;
    picker.busy = true;
    b.classList.add('saving');
    const ok = await api.useCoverCandidate(picker.id, picker.items[Number(b.dataset.i)], picker.kind);
    picker.busy = false;
    b.classList.remove('saving');
    if (ok) dlg.close();
  }));
  dlg.querySelector('.pk-item')?.focus();
}
