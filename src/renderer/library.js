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
function iconButton(className, name, label) {
  const b = el('button', className); b.innerHTML = icon(name);
  b.title = label; b.setAttribute('aria-label', label);
  return b;
}
/* kotak cover kecil; gambarnya dimuat saat terlihat (lihat thumbWatcher) */
function thumbBox(path, fallback = 'note', round = false) {
  const d = el('div', 'thumb' + (round ? ' round' : '')); d.innerHTML = icon(fallback);
  if (path) d.dataset.thumb = path;
  return d;
}
function rowText(title, sub) {
  const box = el('div', 'txt');
  box.append(el('b', '', title), sub instanceof Node ? sub : el('small', '', sub));
  return box;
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
  const li = el('li', 'trow' + (isCurrent(t.path) ? ' on' : ''));
  li.tabIndex = 0;
  const sub = el('small');
  sub.append(el('span', 'clip', t.artist || 'Artis tidak diketahui'));
  if (!t.hasLrc) { const tag = el('span', 'tag', 'tanpa lirik'); tag.title = 'Belum ada file lirik (.lrc)'; sub.append(tag); }
  const fb = iconButton('rowbtn fav' + (state.favs.has(t.path) ? ' on' : ''), 'heart', 'Favorit');
  fb.setAttribute('aria-pressed', state.favs.has(t.path));
  fb.onclick = e => { e.stopPropagation(); toggleFav(t); };
  const qb = iconButton('rowbtn', 'queue', 'Tambah ke antrean');
  qb.onclick = e => { e.stopPropagation(); enqueue(t.path); };
  const btns = el('div', 'rowbtns'); btns.append(fb, qb);
  li.append(thumbBox(t.path), rowText(t.title, sub), btns);
  thumbWatcher.observe(li.firstChild);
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

function headButton(label, fn, disabled, iconName) {
  const b = el('button', 'btn', label); b.onclick = fn; b.disabled = !!disabled;
  if (iconName) b.insertAdjacentHTML('afterbegin', icon(iconName, iconName === 'play' ? 'i' : 's'));
  return b;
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
  const back = iconButton('btn icon', 'back', 'Kembali'); back.onclick = () => openView(state.view.tab);
  const name = el('b', 'grow clip', title); name.title = title;
  const top = el('div', 'row'); top.append(back, name);
  const actions = el('div', 'row wrap');
  const play = headButton('Putar', () => start(false), !available.length, 'play'); play.classList.add('main');
  actions.append(play, headButton('Acak', () => start(true), !available.length, 'shuffle'), ...extra);
  $('#viewHead').replaceChildren(top, actions);

  const items = paths.map((path, index) => {
    const t = state.byPath.get(path);
    let li;
    if (t) {
      if (!trackMatches(t)) return null;
      li = trackRow(t, () => playFrom(available, path));
    } else { // ada di playlist tapi filenya tidak ada di folder ini
      if (query()) return null;
      li = el('li', 'trow missing'); li.tabIndex = 0;
      const rm = iconButton('rowbtn on', 'x', 'Hapus dari playlist'); rm.onclick = () => removeFromPlaylist(playlist, path);
      const btns = el('div', 'rowbtns'); btns.append(rm);
      li.append(thumbBox(null), rowText(path.split(/[\\/]/).pop(), 'File tidak ditemukan di folder ini'), btns);
    }
    // urutan hanya bisa diubah saat daftar tidak disaring
    if (playlist && !query() && !state.favOnly) sortable(li, 'playlist', index, (from, to) => { if (moveItem(playlist.tracks, from, to)) playlistsChanged(); });
    return li;
  }).filter(Boolean);
  return { items, empty: paths.length ? 'Tidak ada yang cocok.' : 'Playlist masih kosong. Klik kanan sebuah lagu untuk menambahkannya.' };
}

function groupRow(name, sub, open, thumb) {
  const li = el('li', 'trow'); li.tabIndex = 0;
  li.append(thumb, rowText(name, sub));
  if (thumb.dataset.thumb) thumbWatcher.observe(thumb);
  li.onclick = open;
  li.onkeydown = e => { if (e.key === 'Enter' && e.target === li) open(); };
  return li;
}

/* thumbnail dimuat hanya saat kartunya terlihat */
const thumbs = new Map(); // path -> Promise<dataURL|null>
async function fillThumb(target) {
  const path = target.dataset.thumb; if (!path) return;
  if (!thumbs.has(path)) thumbs.set(path, api.thumb(path).catch(() => null));
  const url = await thumbs.get(path);
  if (url) { target.style.backgroundImage = `url("${url}")`; target.textContent = ''; }
}
const thumbWatcher = new IntersectionObserver(entries => entries.forEach(({ isIntersecting, target }) => {
  if (!isIntersecting) return;
  thumbWatcher.unobserve(target);
  fillThumb(target);
}), { root: $('#list'), rootMargin: '200px' });

function albumCard(a) {
  const open = () => openView('albums', a.key);
  const li = el('li', 'card'); li.tabIndex = 0; li.title = a.name + (a.sub ? ' · ' + a.sub : '');
  const art = el('div', 'art'); art.innerHTML = icon('note'); art.dataset.thumb = a.tracks[0].path;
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
    const items = all.filter(a => matches(a.name)).map(a => groupRow(a.name, a.tracks.length + ' lagu', () => openView('artists', a.key), thumbBox(a.tracks[0].path, 'user', true)));
    return { items, empty: 'Tidak ada artis.' };
  },
  playlists(key) {
    const open = playlistById(key);
    if (open) return detail(open.name, open.tracks, [headButton('Ganti nama', () => renamePlaylist(open)), headButton('Hapus', () => deletePlaylist(open))], open);
    $('#viewHead').replaceChildren(headButton('Playlist baru', () => createPlaylist(), false, 'plus'));
    const items = playlists.filter(p => matches(p.name)).map(p =>
      groupRow(p.name, p.tracks.length + ' lagu', () => openView('playlists', p.id), thumbBox(p.tracks.find(x => state.byPath.has(x)), 'list')));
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
  const none = el('li', 'empty', empty);
  if (!state.folder) { // belum ada folder: tombol besar supaya langkah pertama jelas
    const b = el('button', 'btn main', 'Pilih folder musik'); b.onclick = () => $('#pick').click();
    none.append(b);
  }
  list.replaceChildren(...(items.length ? items : [none]));
  setActiveRow(list, list.querySelector(':scope > li.on[tabindex]') || list.querySelector(':scope > li[tabindex]'));
  document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab));
  $('#count').textContent = state.tracks.length ? state.tracks.length + ' lagu' : '';
  $('#rescan').disabled = !state.folder; // tanpa folder tidak ada yang dipindai / diambil liriknya
  $('#fetchAll').disabled = !state.tracks.length;
}

/* daftar jadi satu tab stop (bukan ratusan): ↑/↓ — juga ←/→ di grid album — dan Home/End berpindah baris
   (hanya saat fokus datang dari keyboard).
   Tombol di dalam baris hanya bisa di-Tab di baris aktif; sisanya lewat menu klik kanan (Shift+F10). */
function listRows(list) { return [...list.querySelectorAll(':scope > li[tabindex]')]; }
function setActiveRow(list, li) {
  for (const row of listRows(list)) {
    const on = row === li;
    row.tabIndex = on ? 0 : -1;
    row.querySelectorAll('button').forEach(b => { b.tabIndex = on ? 0 : -1; });
  }
}
// baris yang difokus lewat klik mouse: ↑/↓ tetap pintasan volume seperti biasa, bukan pindah baris
let pointerDown = false, focusByMouse = false;
$('#list').addEventListener('pointerdown', () => { pointerDown = focusByMouse = true; setTimeout(() => { pointerDown = false; }); });
$('#list').addEventListener('focusin', e => {
  focusByMouse = pointerDown;
  const li = e.target.closest('li[tabindex]');
  if (li?.parentElement === e.currentTarget && li.tabIndex !== 0) setActiveRow(e.currentTarget, li);
});
$('#list').addEventListener('keydown', e => {
  const list = e.currentTarget, li = e.target.closest('li[tabindex]');
  if (li?.parentElement !== list) return;
  if (e.shiftKey && e.key === 'F10') { // menu lagu dari keyboard (tombol Menu sudah memicu contextmenu sendiri)
    e.preventDefault();
    li.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    return;
  }
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || focusByMouse) return;
  const rows = listRows(list), i = rows.indexOf(li);
  const cols = list.classList.contains('grid') ? getComputedStyle(list).gridTemplateColumns.split(' ').length : 1;
  const moves = { ArrowDown: i + cols, ArrowUp: i - cols, Home: 0, End: rows.length - 1 };
  if (cols > 1) Object.assign(moves, { ArrowRight: i + 1, ArrowLeft: i - 1 });
  if (!(e.key in moves)) return;
  e.preventDefault(); e.stopPropagation(); // jangan sampai jadi pintasan volume/seek
  rows[Math.max(0, Math.min(rows.length - 1, moves[e.key]))].focus();
});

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
  document.title = t.title + ' · Verselight';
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
  const on = favs.has(t.path); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
}
$('#favOnly').onclick = e => {
  state.favOnly = !state.favOnly;
  e.currentTarget.setAttribute('aria-pressed', state.favOnly);
  renderList();
};
