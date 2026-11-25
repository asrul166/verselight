/* Latar ambient: dua layer, saling cross-fade saat ganti cover */
const bgs = [$('#bgA'), $('#bgB')]; let bgI = 0, bgUrl = null;
function setArt(url) {
  if (url === bgUrl) return; bgUrl = url;
  const prev = bgs[bgI];
  if (!url) { bgs.forEach(b => b.classList.remove('on')); return; }
  bgI ^= 1; const nxt = bgs[bgI];
  nxt.style.backgroundImage = `url("${url}")`;
  nxt.classList.add('on'); prev.classList.remove('on');
}

function rise(el, cls = 'rise') { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

function setSession(t, cover) {
  if (!('mediaSession' in navigator)) return;
  try { navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist, artwork: cover ? [{ src: cover }] : [] }); } catch {}
}

function showCover(info, t) {
  const art = info.cover || null;
  rise($('#cover'), 'pop');
  $('#cover').style.backgroundImage = art ? `url("${art}")` : 'none';
  $('#cover').classList.toggle('noart', !art);
  $('#coverReset').style.display = info.customCover ? '' : 'none';
  setArt(art); applyAccent(art); if (art) setSession(t, art);
  $('#fArt').style.backgroundImage = art ? `url("${art}")` : '';
}

/* ---------- Ganti cover (disimpan sebagai gambar di samping lagu, MP3 tidak disentuh) ---------- */
const albumMates = t => t.album ? state.tracks.filter(x => x.path !== t.path && x.album === t.album && x.artist === t.artist) : [];

async function refreshCover(t) {
  const info = await api.info(t.path);
  if (isCurrent(t.path)) showCover(info, t);
  thumbs.clear();
  if (state.view.tab === 'albums') renderList();
}

$('#coverBtn').onclick = async () => {
  const t = state.current; if (!t) return;
  try {
    const img = await api.pickCover(); if (!img) return;
    const mates = albumMates(t);
    const all = mates.length && confirm(`Terapkan cover ini juga ke ${mates.length} lagu lain di album “${t.album}”?\n\nOK = semua lagu di album, Batal = hanya lagu ini.`);
    await api.setCover([t, ...(all ? mates : [])].map(x => x.path), img);
    await refreshCover(t);
  } catch { setMsg('Gagal menyimpan cover. Pastikan foldernya bisa ditulis.'); }
};

$('#coverReset').onclick = async () => {
  const t = state.current; if (!t) return;
  const mates = albumMates(t);
  try {
    const all = mates.length && confirm(`Kembalikan cover asli juga untuk ${mates.length} lagu lain di album “${t.album}”?\n\nOK = semua lagu di album, Batal = hanya lagu ini.`);
    await api.resetCover([t, ...(all ? mates : [])].map(x => x.path));
    await refreshCover(t);
  } catch { setMsg('Gagal mengembalikan cover.'); }
};
