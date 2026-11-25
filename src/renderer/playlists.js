/* Playlist buatan pengguna */
let playlists = [];
const playlistById = id => playlists.find(p => p.id === id);

async function loadPlaylists() {
  try { playlists = await api.loadPlaylists(); } catch { setMsg('Gagal membaca playlist.'); playlists = null; }
  // kalau gagal dibaca, jangan sampai daftar kosong menimpa berkas aslinya
  const readable = playlists !== null;
  playlists ||= [];
  savePlaylists = readable ? writePlaylists : () => setMsg('Playlist tidak bisa disimpan.');
  if (state.view.tab === 'playlists') renderList();
}
const writePlaylists = () => api.savePlaylists(playlists).catch(() => setMsg('Gagal menyimpan playlist.'));
let savePlaylists = writePlaylists;

function playlistsChanged() { savePlaylists(); if (state.view.tab === 'playlists') renderList(); }

async function createPlaylist(paths = []) {
  const name = await askName('Nama playlist baru');
  if (!name) return null;
  const list = { id: crypto.randomUUID(), name, tracks: paths };
  playlists.push(list); playlistsChanged();
  setMsg(`Playlist “${name}” dibuat.`);
  return list;
}

function addToPlaylist(list, path) {
  if (list.tracks.includes(path)) return setMsg('Lagu sudah ada di playlist itu.');
  list.tracks.push(path); playlistsChanged();
  setMsg(`Ditambahkan ke “${list.name}”.`);
}

async function renamePlaylist(list) {
  const name = await askName('Ganti nama playlist', list.name);
  if (!name) return;
  list.name = name; playlistsChanged();
}

function deletePlaylist(list) {
  if (!confirm(`Hapus playlist “${list.name}”? File lagunya tidak ikut terhapus.`)) return;
  playlists.splice(playlists.indexOf(list), 1);
  state.view.key = null; playlistsChanged();
}
