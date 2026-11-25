/* Sidebar (lagu, album, artis, playlist) dan pemutaran lagu terpilih */
const rows = new Map(); // path -> <li> lagu yang sedang tampil di sidebar
const rowOf = path => rows.get(path);

const query = () => $('#q').value.trim().toLowerCase();
const matches = text => text.toLowerCase().includes(query());
const trackMatches = t => matches(t.title + ' ' + t.artist + ' ' + t.album) && (!state.favOnly || state.favs.has(t.path));

function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

/* ---------- pengelompokan ---------- */
function groups(keyOf, make) {
  const map = new Map();
  for (const t of state.tracks) {
    const key = keyOf(t);
    if (!map.has(key)) map.set(key, { key, tracks: [], ...make(t) });
    map.get(key).tracks.push(t);
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}
const albumKey = t => t.album ? t.album + '\u0000' + t.artist : '';
const albums = () => {
  const list = groups(albumKey, t => ({ name: t.album || 'Tanpa album', sub: t.album ? t.artist : '' }));
  list.forEach(g => g.tracks.sort((a, b) => (a.disc || 0) - (b.disc || 0) || (a.track || 0) - (b.track || 0) || a.title.localeCompare(b.title)));
  return list;
};
const artists = () => groups(t => t.artist, t => ({ name: t.artist || 'Artis tidak diketahui' }));

/* ---------- baris lagu ---------- */
function trackRow(t, playRow) {
  const li = el('li', isCurrent(t.path) ? 'on' : '');
  li.tabIndex = 0;
  const b = el('b', '', (t.hasLrc ? '♪ ' : '') + t.title);
  const s = el('small', '', t.artist);
  const fav = state.favs.has(t.path);
  const fb = el('button', 'rowbtn fav' + (fav ? ' on' : ''), fav ? '♥' : '♡'); fb.title = 'Favorit'; fb.setAttribute('aria-label', 'Favorit');
  fb.onclick = e => { e.stopPropagation(); toggleFav(t); };
  const qb = el('button', 'rowbtn qb', '＋'); qb.title = 'Tambah ke antrean'; qb.setAttribute('aria-label', 'Tambah ke antrean');
  qb.onclick = e => { e.stopPropagation(); enqueue(t.path); };
  li.append(b, s, fb, qb);
  li.onclick = playRow;
  li.onkeydown = e => { if (e.key === 'Enter' && e.target === li) playRow(); };
  li.oncontextmenu = e => { e.preventDefault(); trackMenu(t, li, e); };
  rows.set(t.path, li);
  return li;
}

function trackMenu(t, li, e) {
  const box = li.getBoundingClientRect();
  const x = e.clientX || box.left + 20, y = e.clientY || box.bottom; // keyboard: tidak ada posisi mouse
  const list = state.view.tab === 'playlists' ? playlistById(state.view.key) : null;
  openMenu(x, y, [
    ['Putar berikutnya', () => enqueue(t.path, true)],
    ['Tambah ke akhir antrean', () => enqueue(t.path)],
    [state.favs.has(t.path) ? 'Hapus dari favorit' : 'Tambah ke favorit', () => toggleFav(t)],
    '-',
    { head: 'Tambah ke playlist' },
    ...playlists.map(p => [p.name, () => addToPlaylist(p, t.path)]),
    ['＋ Playlist baru…', () => createPlaylist([t.path])],
    '-',
    ['Buka album', () => openView('albums', albumKey(t))],
    ['Buka artis', () => openView('artists', t.artist)],
    ...(list ? [['Hapus dari playlist ini', () => removeFromPlaylist(list, t.path)]] : [])
  ]);
}

function removeFromPlaylist(list, path) {
  list.tracks.splice(list.tracks.indexOf(path), 1); playlistsChanged();
}

/* ---------- tampilan ---------- */
function openView(tab, key = null) {
  state.view = { tab, key };
  $('#q').value = '';
  renderList();
  $('#list').scrollTop = 0;
}
document.querySelectorAll('#tabs button').forEach(b => { b.onclick = () => openView(b.dataset.tab); });

function headButton(label, fn, disabled) {
  const b = el('button', 'btn', label); b.onclick = fn; b.disabled = !!disabled; return b;
}

/* daftar lagu di dalam album / artis / playlist; memutar dari sini memakai daftar itu sebagai konteks */
function detail(title, paths, extra = [], playlist = null) {
  const available = paths.filter(p => state.byPath.has(p));
  const start = (shuffled) => {
    if (!available.length) return;
    if (shuffled !== state.shuffle) setShuffle(shuffled);
    const first = shuffled ? available[Math.floor(Math.random() * available.length)] : available[0];
    playFrom(available, first);
  };
  const back = headButton('‹', () => openView(state.view.tab)); back.setAttribute('aria-label', 'Kembali'); back.className = 'btn icon';
  const name = el('b', 'grow clip', title); name.title = title;
  const top = el('div', 'row'); top.append(back, name);
  const actions = el('div', 'row wrap');
  actions.append(headButton('▶ Putar', () => start(false), !available.length), headButton('Acak', () => start(true), !available.length), ...extra);
  $('#viewHead').replaceChildren(top, actions);

  const items = paths.map((path, index) => {
    const t = state.byPath.get(path);
    let li;
    if (t) {
      if (!trackMatches(t)) return null;
      li = trackRow(t, () => playFrom(available, path));
    } else { // ada di playlist tapi filenya tidak ada di folder ini
      if (query()) return null;
      li = el('li', 'missing'); li.tabIndex = 0;
      const rm = el('button', 'rowbtn qb on', '✕'); rm.title = 'Hapus dari playlist'; rm.onclick = () => removeFromPlaylist(playlist, path);
      li.append(el('b', '', path.split(/[\\/]/).pop()), el('small', '', 'File tidak ditemukan di folder ini'), rm);
    }
    // urutan hanya bisa diubah saat daftar tidak disaring
    if (playlist && !query() && !state.favOnly) sortable(li, 'playlist', index, (from, to) => { if (moveItem(playlist.tracks, from, to)) playlistsChanged(); });
    return li;
  }).filter(Boolean);
  return { items, empty: paths.length ? 'Tidak ada yang cocok.' : 'Playlist masih kosong. Klik kanan sebuah lagu untuk menambahkannya.' };
}

function groupRow(name, sub, open) {
  const li = el('li'); li.tabIndex = 0;
  li.append(el('b', '', name), el('small', '', sub));
  li.onclick = open;
  li.onkeydown = e => { if (e.key === 'Enter' && e.target === li) open(); };
  return li;
}

/* thumbnail dimuat hanya saat kartunya terlihat */
const thumbs = new Map(); // path -> Promise<dataURL|null>
const thumbWatcher = new IntersectionObserver(entries => entries.forEach(async ({ isIntersecting, target }) => {
  if (!isIntersecting) return;
  thumbWatcher.unobserve(target);
  const path = target.dataset.thumb;
  if (!thumbs.has(path)) thumbs.set(path, api.thumb(path).catch(() => null));
  const url = await thumbs.get(path);
  if (url) { target.style.backgroundImage = `url("${url}")`; target.textContent = ''; }
}), { root: $('#list'), rootMargin: '200px' });

function albumCard(a) {
  const open = () => openView('albums', a.key);
  const li = el('li', 'card'); li.tabIndex = 0; li.title = a.name + (a.sub ? ' · ' + a.sub : '');
  const art = el('div', 'art', '♪'); art.dataset.thumb = a.tracks[0].path;
  li.append(art, el('b', '', a.name), el('small', '', a.sub || a.tracks.length + ' lagu'));
  li.onclick = open;
  li.onkeydown = e => { if (e.key === 'Enter' && e.target === li) open(); };
  thumbWatcher.observe(art);
  return li;
}

const views = {
  songs() {
    const items = state.tracks.filter(trackMatches).map(t => trackRow(t, () => playFrom(null, t.path)));
    return { items, empty: state.tracks.length ? 'Tidak ada yang cocok.' : 'Pilih folder musik untuk mulai.' };
  },
  albums(key) {
    const all = albums(), open = key === null ? null : all.find(a => a.key === key);
    if (open) return detail(open.name, open.tracks.map(t => t.path));
    const items = all.filter(a => matches(a.name + ' ' + a.sub)).map(albumCard);
    return { items, grid: true, empty: 'Tidak ada album.' };
  },
  artists(key) {
    const all = artists(), open = key === null ? null : all.find(a => a.key === key);
    if (open) return detail(open.name, open.tracks.map(t => t.path));
    const items = all.filter(a => matches(a.name)).map(a => groupRow(a.name, a.tracks.length + ' lagu', () => openView('artists', a.key)));
    return { items, empty: 'Tidak ada artis.' };
  },
  playlists(key) {
    const open = playlistById(key);
    if (open) return detail(open.name, open.tracks, [headButton('Ganti nama', () => renamePlaylist(open)), headButton('Hapus', () => deletePlaylist(open))], open);
    $('#viewHead').replaceChildren(headButton('＋ Playlist baru', () => createPlaylist()));
    const items = playlists.filter(p => matches(p.name)).map(p => groupRow(p.name, p.tracks.length + ' lagu', () => openView('playlists', p.id)));
    return { items, empty: playlists.length ? 'Tidak ada yang cocok.' : 'Belum ada playlist.' };
  }
};

function renderList() {
  rows.clear();
  thumbWatcher.disconnect();
  $('#viewHead').replaceChildren();
  const { tab, key } = state.view;
  const { items, empty, grid } = views[tab](key);
  const list = $('#list');
  list.classList.toggle('grid', !!grid && items.length > 0);
  list.replaceChildren(...(items.length ? items : [el('li', 'empty', empty)]));
  document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab));
  $('#count').textContent = state.tracks.length ? state.tracks.length + ' lagu' : '';
}

let searchTimer;
$('#q').oninput = () => { clearTimeout(searchTimer); searchTimer = setTimeout(renderList, 120); };

/* ---------- memuat pustaka ---------- */
function setTracks(tracks) {
  state.tracks = tracks;
  state.byPath = new Map(tracks.map(t => [t.path, t]));
  const exists = p => state.byPath.has(p);
  state.hist = state.hist.filter(exists);
  state.queue = state.queue.filter(exists);
  state.bag = [];
  thumbs.clear();
  if (state.current && exists(state.current.path)) state.current = state.byPath.get(state.current.path);
  queueChanged(); renderList();
}

function load(data) {
  if (!data) return;
  if (state.folder && state.folder !== data.folder) { state.context = null; state.view.key = null; }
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

/* ---------- memutar ---------- */
function playFrom(context, path) {
  setContext(context);
  play(path);
}

async function play(path, opt = {}) {
  const t = state.byPath.get(path); if (!t) return;
  const prev = state.current;
  if (prev && prev.path !== path && !opt.noHist) { state.hist.push(prev.path); if (state.hist.length > 100) state.hist.shift(); }
  state.current = t;
  if (!opt.queued) state.anchor = path; // lagu dari antrean tidak menggeser posisi di konteks
  state.bag = state.bag.filter(p => p !== path);
  closeEditor();
  player.load(t.url, { pos: opt.pos, autoplay: opt.auto !== false, fade: opt.fade });
  saveState(opt.pos || 0); setSession(t, null);
  $('#title').textContent = t.title; $('#artist').textContent = t.artist || 'Artis tidak diketahui'; rise($('#title').parentElement);
  ['#editBtn', '#onlineBtn', '#fsBtn', '#coverBtn'].forEach(s => { $(s).disabled = false; });
  document.title = t.title + ' · Accul\'s Musics';
  $('#fTitle').textContent = t.title; $('#fArtist').textContent = t.artist || 'Artis tidak diketahui'; $('#ftrack').disabled = false;
  rows.forEach((li, p) => li.classList.toggle('on', p === path));
  rowOf(path)?.scrollIntoView({ block: 'nearest' });
  queueChanged();
  setMsg('');
  showLyrics('');
  reportState();
  let info;
  try { info = await api.info(path); }
  catch { if (isCurrent(path)) note('Gagal membaca informasi lagu.'); return; }
  if (!isCurrent(path)) return; // lagu sudah ganti
  showCover(info, t);
  showLyrics(info.lrc || info.embedded || ''); rise($('#lyrics'), 'fadein');
}

/* ---------- favorit ---------- */
function toggleFav(t) {
  const { favs } = state;
  favs.has(t.path) ? favs.delete(t.path) : favs.add(t.path);
  store.set('favs', JSON.stringify([...favs]));
  if (state.favOnly) return renderList();
  const b = rowOf(t.path)?.querySelector('.fav'); if (!b) return;
  const on = favs.has(t.path); b.classList.toggle('on', on); b.textContent = on ? '♥' : '♡';
}
$('#favOnly').onclick = e => {
  state.favOnly = !state.favOnly; const b = e.currentTarget;
  b.setAttribute('aria-pressed', state.favOnly); b.style.background = state.favOnly ? 'var(--line)' : ''; b.style.color = state.favOnly ? 'var(--accent)' : '';
  renderList();
};
