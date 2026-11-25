/* Daftar lagu, favorit, antrean, dan urutan putar */
const rows = new Map(); // path -> <li> yang sedang tampil
const rowOf = path => rows.get(path);

function renderList() {
  const q = $('#q').value.trim().toLowerCase();
  rows.clear();
  const shown = state.tracks.filter(t => (t.title + ' ' + t.artist).toLowerCase().includes(q) && (!state.favOnly || state.favs.has(t.path)));
  const frag = document.createDocumentFragment();
  shown.forEach(t => {
    const li = document.createElement('li');
    li.tabIndex = 0;
    if (isCurrent(t.path)) li.className = 'on';
    const b = document.createElement('b'); b.textContent = (t.hasLrc ? '♪ ' : '') + t.title;
    const s = document.createElement('small'); s.textContent = t.artist;
    const fav = state.favs.has(t.path);
    const fb = document.createElement('button'); fb.className = 'rowbtn fav' + (fav ? ' on' : '');
    fb.textContent = fav ? '♥' : '♡'; fb.title = 'Favorit'; fb.setAttribute('aria-label', 'Favorit');
    fb.onclick = e => { e.stopPropagation(); toggleFav(t, fb); };
    const qb = document.createElement('button'); qb.className = 'rowbtn qb'; qb.textContent = '＋';
    qb.title = 'Putar berikutnya'; qb.setAttribute('aria-label', 'Tambah ke antrean');
    qb.onclick = e => { e.stopPropagation(); state.queue.push(t.path); updQ(); };
    li.append(b, s, fb, qb);
    li.onclick = () => play(t.path);
    li.onkeydown = e => { if (e.key === 'Enter' && e.target === li) play(t.path); };
    rows.set(t.path, li); frag.append(li);
  });
  if (!shown.length) {
    const li = document.createElement('li'); li.className = 'empty';
    li.textContent = state.tracks.length ? 'Tidak ada yang cocok.' : 'Pilih folder musik untuk mulai.';
    frag.append(li);
  }
  $('#list').replaceChildren(frag);
  $('#count').textContent = state.tracks.length ? state.tracks.length + ' lagu' : '';
}

let searchTimer;
$('#q').oninput = () => { clearTimeout(searchTimer); searchTimer = setTimeout(renderList, 120); };

function setTracks(tracks) {
  state.tracks = tracks;
  state.byPath = new Map(tracks.map(t => [t.path, t]));
  const exists = p => state.byPath.has(p);
  state.hist = state.hist.filter(exists);
  state.queue = state.queue.filter(exists);
  state.bag = [];
  if (state.current && exists(state.current.path)) state.current = state.byPath.get(state.current.path);
  updQ(); renderList();
}

function load(data) {
  if (!data) return;
  state.folder = data.folder;
  $('#folder').textContent = data.folder; $('#folder').title = data.folder;
  setTracks(data.tracks);
}
$('#pick').onclick = async () => {
  try { load(await api.pick()); } catch { setMsg('Gagal membaca folder.'); }
};

$('#rescan').onclick = async () => {
  const b = $('#rescan'); b.disabled = true; setMsg('Memindai ulang…');
  try { load(await api.rescan()); setMsg(''); } catch { setMsg('Gagal memindai folder.'); }
  b.disabled = false;
};
// hasil pemeriksaan latar belakang; abaikan kalau folder sudah diganti
api.onLibrary(data => { if (data.folder === state.folder) load(data); });

async function play(path, opt = {}) {
  const t = state.byPath.get(path); if (!t) return;
  const prev = state.current;
  if (prev && prev.path !== path && !opt.noHist) { state.hist.push(prev.path); if (state.hist.length > 100) state.hist.shift(); }
  state.current = t;
  closeEditor();
  player.load(t.url, { pos: opt.pos, autoplay: opt.auto !== false, fade: opt.fade });
  saveState(opt.pos || 0); setSession(t, null);
  $('#title').textContent = t.title; $('#artist').textContent = t.artist || 'Artis tidak diketahui'; rise($('#title').parentElement);
  ['#editBtn', '#onlineBtn', '#fsBtn', '#coverBtn'].forEach(s => { $(s).disabled = false; });
  document.title = t.title + ' · Accul\'s Musics';
  rows.forEach((li, p) => li.classList.toggle('on', p === path));
  rowOf(path)?.scrollIntoView({ block: 'nearest' });
  setMsg('');
  showLyrics('');
  let info;
  try { info = await api.info(path); }
  catch { if (isCurrent(path)) note('Gagal membaca informasi lagu.'); return; }
  if (!isCurrent(path)) return; // lagu sudah ganti
  showCover(info, t);
  showLyrics(info.lrc || info.embedded || ''); rise($('#lyrics'), 'fadein');
}

/* Path lagu berikutnya (dir 1) atau sebelumnya (dir -1); null kalau berhenti */
function nextPath(dir, auto) {
  const { tracks, current } = state;
  if (!tracks.length) return null;
  if (dir > 0 && state.queue.length) { const p = state.queue.shift(); updQ(); return p; }
  if (dir > 0 && state.shuffle) { // acak tanpa pengulangan sampai semua lagu terputar
    if (!state.bag.length) {
      const bag = tracks.map(t => t.path).filter(p => p !== current?.path);
      for (let k = bag.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [bag[k], bag[j]] = [bag[j], bag[k]]; }
      state.bag = bag;
    }
    return state.bag.pop() ?? tracks[0].path;
  }
  const i = tracks.findIndex(t => t.path === current?.path);
  if (i < 0) return tracks[0].path;
  const n = i + dir;
  if (auto && state.repeat === 'off' && n >= tracks.length) return null;
  return tracks[(n + tracks.length) % tracks.length].path;
}

function toggleFav(t, btn) {
  const { favs } = state;
  favs.has(t.path) ? favs.delete(t.path) : favs.add(t.path);
  store.set('favs', JSON.stringify([...favs]));
  if (state.favOnly) return renderList();
  const on = favs.has(t.path); btn.classList.toggle('on', on); btn.textContent = on ? '♥' : '♡';
}
$('#favOnly').onclick = e => {
  state.favOnly = !state.favOnly; const b = e.currentTarget;
  b.setAttribute('aria-pressed', state.favOnly); b.style.background = state.favOnly ? 'var(--line)' : ''; b.style.color = state.favOnly ? 'var(--accent)' : '';
  renderList();
};

function updQ() { const b = $('#qbtn'), n = state.queue.length; b.style.display = n ? '' : 'none'; b.textContent = 'Antrean: ' + n + ' ✕'; }
$('#qbtn').onclick = () => { state.queue = []; updQ(); };
