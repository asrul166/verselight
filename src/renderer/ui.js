/* Kontrol pemutar, layar penuh, pintasan, media keys, dan startup */
const ICON_PLAY = '<svg class="i" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>';
const ICON_PAUSE = '<svg class="i" viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>';
let lastSave = 0;

/* ---------- posisi terakhir ---------- */
function saveState(pos) {
  lastSave = Date.now(); if (!state.current) return;
  store.set('last', JSON.stringify({ path: state.current.path, pos: pos ?? player.currentTime }));
}
window.addEventListener('beforeunload', () => saveState());
function resume() {
  const s = store.json('last', null);
  // queued: lagu terakhir berasal dari antrean, posisi di konteks tidak boleh bergeser
  if (s && state.byPath.has(s.path)) play(s.path, { auto: false, pos: s.pos, noHist: true, queued: !!state.anchor && state.anchor !== s.path });
}

/* ---------- event pemutar ---------- */
player.on('timeupdate', () => {
  if (state.current && Date.now() - lastSave > 5000) saveState();
  const d = player.duration;
  $('#cur').textContent = fmt(player.currentTime); $('#dur').textContent = fmt(d);
  if (d && document.activeElement !== $('#seek')) { const v = player.currentTime / d * 1000; $('#seek').value = v; $('#seek').style.setProperty('--p', v / 10 + '%'); }
  syncLyrics();
  maybeCrossfade();
});

/* mulai lagu berikutnya sebelum yang sekarang habis */
function maybeCrossfade() {
  const fade = audioCfg.crossfade, d = player.duration;
  if (!fade || player.paused || player.fading || d < fade * 2) return;
  if (state.repeat === 'one' || sleep.mode === 'end') return;
  const left = (d - player.currentTime) / player.rate;
  if (left > fade || left < .5) return;
  advance(1, true, { fade: left });
}
/* keadaan untuk tray, tombol taskbar, dan status Discord */
function reportState() {
  const t = state.current;
  api.sendState({ playing: !player.paused, hasTrack: !!t, title: t?.title || '', artist: t?.artist || '',
    album: t?.album || '', discordCover: uiCfg.discordCover,
    position: player.currentTime, duration: player.duration, rate: player.rate });
}
// posisi/durasi berubah: bilah progres di Discord ikut disesuaikan
for (const ev of ['loadedmetadata', 'seeked', 'ratechange']) player.on(ev, reportState);
player.on('play', () => { $('#pp').innerHTML = ICON_PAUSE; document.body.classList.add('playing'); reportState(); });
player.on('pause', () => { $('#pp').innerHTML = ICON_PLAY; document.body.classList.remove('playing'); reportState(); });
player.on('ended', () => {
  if (sleep.mode === 'end') return finishSleep();
  if (state.repeat === 'one') { player.currentTime = 0; player.play(); return; }
  advance(1, true);
});
player.on('error', () => { if (state.current) $('#artist').textContent = 'File tidak bisa diputar'; });

/* ---------- tombol ---------- */
function togglePlay() {
  if (state.current) return player.toggle();
  if (state.tracks.length) play(contextList()[0]);
}
function advance(dir, auto, opt = {}) {
  const n = upNext(dir, auto);
  if (n) play(n.path, { ...opt, queued: n.queued });
}
function playNext() { advance(1); }
function playPrev() {
  if (!state.current) return;
  if (player.currentTime > 3) { player.currentTime = 0; return; }
  if (state.hist.length) {
    const p = state.hist.pop();
    return play(p, { noHist: true, queued: !contextList().includes(p) });
  }
  advance(-1);
}
$('#pp').onclick = togglePlay;
$('#next').onclick = playNext;
$('#prev').onclick = playPrev;
function setShuffle(on) { state.shuffle = on; state.bag = []; $('#shuf').setAttribute('aria-pressed', on); renderQueue(); }
$('#shuf').onclick = () => setShuffle(!state.shuffle);
$('#seek').oninput = e => { e.target.style.setProperty('--p', e.target.value / 10 + '%'); if (player.duration) player.currentTime = e.target.value / 1000 * player.duration; };

let mutedFrom = null; // bisu tidak disimpan, supaya aplikasi tidak terbuka dalam keadaan senyap
function setVolume(v, remember = true) {
  v = Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0.8));
  player.volume = v; $('#vol').value = v; $('#vol').style.setProperty('--p', v * 100 + '%');
  if (remember) { mutedFrom = null; store.set('vol', v); }
}
function toggleMute() {
  if (mutedFrom === null) { const v = player.volume; setVolume(0, false); mutedFrom = v; }
  else { const v = mutedFrom; mutedFrom = null; setVolume(v, false); }
}
$('#vol').oninput = e => setVolume(+e.target.value);
setVolume(+store.get('vol', 0.8));

function updRep() {
  const b = $('#rep'), loop = '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>';
  b.innerHTML = `<svg class="s" viewBox="0 0 24 24">${loop}${state.repeat === 'one' ? '<path d="M11 10h1v4"/>' : ''}</svg>`;
  b.setAttribute('aria-pressed', state.repeat !== 'off');
  b.title = { off: 'Ulangi: mati', all: 'Ulangi semua lagu', one: 'Ulangi satu lagu' }[state.repeat];
}
$('#rep').onclick = () => { state.repeat = { all: 'one', one: 'off', off: 'all' }[state.repeat] || 'all'; store.set('repeat', state.repeat); updRep(); renderQueue(); };
updRep();

/* ---------- Layar penuh lirik ---------- */
const fsOn = () => document.body.classList.contains('fs');
let idleT;
function wake() {
  document.body.classList.remove('idle'); clearTimeout(idleT);
  if (fsOn()) idleT = setTimeout(() => document.body.classList.add('idle'), 2800);
}
function enterFs() {
  if (!state.current || fsOn() || miniOn() || editorOpen()) return;
  document.body.classList.add('fs');
  document.documentElement.requestFullscreen?.().catch(() => {});
  wake(); requestAnimationFrame(centerActive);
}
function exitFs() {
  if (!fsOn()) return;
  document.body.classList.remove('fs', 'idle'); clearTimeout(idleT);
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  requestAnimationFrame(centerActive);
}
$('#fsBtn').onclick = enterFs;
$('#fsExit').onclick = exitFs;
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) exitFs(); }); // Esc dari Chromium
document.addEventListener('mousemove', () => { if (fsOn()) wake(); });
window.addEventListener('resize', centerActive);

/* klik info lagu di footer: tunjukkan lagunya di daftar */
$('#ftrack').onclick = () => {
  if (!state.current) return;
  state.favOnly && $('#favOnly').click();
  openView('songs');
  rowOf(state.current.path)?.scrollIntoView({ block: 'center' });
};

/* ---------- mini player ---------- */
const miniOn = () => document.body.classList.contains('mini');
async function setMini(on) {
  if (on) { exitFs(); toggleAudioPanel(false); toggleQueuePanel(false); closeEditor(); closeMenu(); }
  document.body.classList.toggle('mini', on);
  const b = $('#miniBtn'), label = on ? 'Kembali ke jendela penuh' : 'Mini player';
  b.title = label; b.setAttribute('aria-label', label);
  await api.setMini(on);
  requestAnimationFrame(centerActive);
}
$('#miniBtn').onclick = () => setMini(!miniOn());

/* ---------- pintasan ---------- */
const seekBy = sec => { if (state.current) player.currentTime = Math.min(player.duration, Math.max(0, player.currentTime + sec)); };
const volumeBy = d => setVolume(Math.round((player.volume + d) * 100) / 100);

document.addEventListener('keydown', e => {
  const tag = e.target.tagName, key = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
  if (e.key === 'Escape') { exitFs(); toggleAudioPanel(false); toggleQueuePanel(false); return; }
  if ($('#ask').open || !$('#menu').hidden || e.altKey || e.defaultPrevented) return;
  if (ctrl && key === 'f') {
    if (!fsOn() && !miniOn()) { e.preventDefault(); $('#q').focus(); $('#q').select(); }
    return;
  }
  if (['TEXTAREA', 'INPUT', 'SELECT'].includes(tag)) return;
  let handled = true;
  if (ctrl && key === 'arrowright') playNext();
  else if (ctrl && key === 'arrowleft') playPrev();
  else if (ctrl) handled = false;
  else if (key === 'arrowright') seekBy(5);
  else if (key === 'arrowleft') seekBy(-5);
  else if (key === 'arrowup') volumeBy(.05);
  else if (key === 'arrowdown') volumeBy(-.05);
  else if (key === 'm') toggleMute();
  else if (key === 'q' && !fsOn() && !miniOn()) toggleQueuePanel();
  else if (key === 'f') fsOn() ? exitFs() : enterFs();
  else if (e.code === 'Space' && tag !== 'BUTTON') togglePlay();
  else handled = false;
  if (handled) e.preventDefault();
});

try {
  const ms = navigator.mediaSession;
  ms.setActionHandler('play', () => player.play());
  ms.setActionHandler('pause', () => player.pause());
  ms.setActionHandler('nexttrack', playNext);
  ms.setActionHandler('previoustrack', playPrev);
} catch {}
api.onCommand(name => ({ toggle: togglePlay, next: playNext, prev: playPrev })[name]?.());

/* ---------- startup ---------- */
renderList();
loadPlaylists();
api.init().then(d => { load(d); resume(); }).catch(() => setMsg('Gagal membaca folder musik.'));
