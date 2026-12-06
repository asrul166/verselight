/* Urutan putar: antrean buatan pengguna, lalu "konteks" (daftar asal lagu), dan panel antrean */
const UPCOMING_MAX = 50;

/* konteks = daftar tempat lagu dipilih (album, playlist, ...). null = seluruh pustaka */
function contextList() {
  const list = state.context?.filter(p => state.byPath.has(p));
  return list?.length ? list : state.tracks.map(t => t.path);
}

function saveQueue() {
  store.set('queue', JSON.stringify(state.queue));
  store.set('context', JSON.stringify(state.context));
  store.set('anchor', state.anchor || '');
}

function queueChanged() {
  saveQueue();
  const n = state.queue.length;
  $('#queueCount').textContent = n || '';
  renderQueue();
}

function enqueue(path, next = false) {
  next ? state.queue.unshift(path) : state.queue.push(path);
  queueChanged();
  setMsg(next ? 'Akan diputar berikutnya.' : 'Ditambahkan ke antrean.');
}

function setContext(paths) {
  state.context = paths;
  state.bag = [];
}

/* urutan acak: tanpa pengulangan sampai semua lagu di konteks terputar */
function refillBag() {
  if (state.bag.length) return;
  const bag = contextList().filter(p => p !== state.current?.path);
  for (let k = bag.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [bag[k], bag[j]] = [bag[j], bag[k]]; }
  state.bag = bag;
}

/* Lagu berikutnya (dir 1) atau sebelumnya (dir -1): { path, queued } atau null kalau berhenti */
function upNext(dir, auto) {
  if (!state.tracks.length) return null;
  if (dir > 0 && state.queue.length) {
    const path = state.queue.shift(); queueChanged();
    return { path, queued: true };
  }
  const list = contextList();
  if (dir > 0 && state.shuffle) {
    refillBag();
    return { path: state.bag.shift() ?? list[0] };
  }
  const i = list.indexOf(state.anchor);
  if (i < 0) return { path: list[0] };
  const n = i + dir;
  if (auto && state.repeat === 'off' && n >= list.length) return null;
  return { path: list[(n + list.length) % list.length] };
}

function upcoming() {
  if (!state.current) return [];
  const list = contextList();
  if (state.shuffle) { refillBag(); return state.bag.slice(0, UPCOMING_MAX); }
  const i = list.indexOf(state.anchor);
  const after = list.slice(i + 1);
  if (state.repeat !== 'off' && i >= 0) after.push(...list.slice(0, i));
  return after.slice(0, UPCOMING_MAX);
}

/* ---------- panel ---------- */
function queueRow(path, { onPlay, onRemove, onNext }) {
  const t = state.byPath.get(path);
  const li = document.createElement('li'); li.tabIndex = 0;
  const thumb = thumbBox(path); fillThumb(thumb); // panel antrean di luar #list, jadi dimuat langsung
  li.append(thumb);
  const text = document.createElement('div'); text.className = 'grow clip';
  const b = document.createElement('b'); b.textContent = t.title;
  const s = document.createElement('small'); s.textContent = t.artist || 'Artis tidak diketahui';
  text.append(b, s); li.append(text);
  const button = (label, title, fn) => {
    const el = iconButton('qbtn', label, title);
    el.onclick = e => { e.stopPropagation(); fn(); };
    li.append(el);
  };
  if (onNext) button('queue', 'Tambah ke antrean', onNext);
  if (onRemove) button('x', 'Hapus dari antrean', onRemove);
  if (onPlay) {
    li.onclick = onPlay;
    li.onkeydown = e => { if (e.key === 'Enter' && e.target === li) onPlay(); };
  }
  return li;
}

function renderQueue() {
  if ($('#queuePanel').hidden) return;
  const now = state.current && state.byPath.has(state.current.path) ? [queueRow(state.current.path, {})] : [];
  $('#qNow').replaceChildren(...now);
  $('#qUser').replaceChildren(...state.queue.map((path, i) => {
    const li = queueRow(path, {
      onPlay: () => { state.queue.splice(i, 1); queueChanged(); play(path, { queued: true }); },
      onRemove: () => { state.queue.splice(i, 1); queueChanged(); }
    });
    sortable(li, 'queue', i, (from, to) => { if (moveItem(state.queue, from, to)) queueChanged(); });
    return li;
  }));
  $('#qEmpty').hidden = state.queue.length > 0;
  $('#qClear').disabled = !state.queue.length;
  $('#qSave').disabled = !state.queue.length;
  $('#qNext').replaceChildren(...upcoming().map(path => queueRow(path, {
    onPlay: () => play(path),
    onNext: () => enqueue(path)
  })));
}

function toggleQueuePanel(show = $('#queuePanel').hidden) {
  $('#queuePanel').hidden = !show;
  $('#queueBtn').setAttribute('aria-expanded', show);
  if (show) { toggleAudioPanel(false); renderQueue(); }
}
$('#queueBtn').onclick = () => toggleQueuePanel();
$('#queueClose').onclick = () => toggleQueuePanel(false);
$('#qClear').onclick = () => { state.queue = []; queueChanged(); };
$('#qSave').onclick = () => {
  const paths = [state.current?.path, ...state.queue].filter(Boolean);
  createPlaylist([...new Set(paths)]);
};
