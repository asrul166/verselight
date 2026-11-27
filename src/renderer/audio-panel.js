/* Panel audio: equalizer, crossfade, kecepatan, sleep timer */
const PRESETS = {
  Flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  Bass: [7, 6, 5, 3, 1, 0, 0, 0, 0, 0],
  Vokal: [-3, -2, -1, 1, 3, 4, 4, 2, 0, -1],
  Pop: [-1, 1, 3, 4, 3, 0, -1, -1, 1, 2],
  Rock: [5, 4, 2, 0, -2, -1, 2, 4, 5, 5]
};
const audioCfg = Object.assign(
  { preset: 'Flat', custom: PRESETS.Flat.slice(), crossfade: 0, rate: 1 },
  store.json('audio', {})
);
const saveAudioCfg = () => store.set('audio', JSON.stringify(audioCfg));
const eqGains = () => PRESETS[audioCfg.preset] || audioCfg.custom;

/* ---------- equalizer ---------- */
const bandInputs = EQ_FREQS.map((f, i) => {
  const wrap = document.createElement('label'); wrap.className = 'band';
  const input = document.createElement('input');
  Object.assign(input, { type: 'range', min: -12, max: 12, step: 1 });
  input.setAttribute('aria-label', f + ' Hz');
  input.oninput = () => {
    audioCfg.custom = eqGains().slice(); // mulai dari preset yang sedang dipakai
    audioCfg.custom[i] = +input.value;
    audioCfg.preset = 'Custom';
    applyEq();
  };
  const name = document.createElement('span'); name.textContent = f >= 1000 ? f / 1000 + 'k' : f;
  wrap.append(input, name); $('#eqBands').append(wrap);
  return input;
});

function applyEq() {
  const gains = eqGains();
  player.setEq(gains);
  bandInputs.forEach((el, i) => { el.value = gains[i]; el.title = (gains[i] > 0 ? '+' : '') + gains[i] + ' dB'; });
  $('#eqPreset').value = audioCfg.preset;
  saveAudioCfg();
}
[...Object.keys(PRESETS), 'Custom'].forEach(n => $('#eqPreset').append(new Option(n, n)));
$('#eqPreset').onchange = e => { audioCfg.preset = e.target.value; applyEq(); };

/* ---------- crossfade & kecepatan ---------- */
function setCrossfade(v) {
  audioCfg.crossfade = Math.min(12, Math.max(0, +v || 0));
  $('#xfade').value = audioCfg.crossfade;
  $('#xfade').style.setProperty('--p', audioCfg.crossfade / 12 * 100 + '%');
  $('#xfadeVal').textContent = audioCfg.crossfade ? audioCfg.crossfade + ' dtk' : 'Mati';
  saveAudioCfg();
}
function setRate(v) {
  audioCfg.rate = Math.min(2, Math.max(.5, +v || 1));
  player.rate = audioCfg.rate;
  $('#rate').value = audioCfg.rate;
  $('#rate').style.setProperty('--p', (audioCfg.rate - .5) / 1.5 * 100 + '%');
  $('#rateVal').textContent = audioCfg.rate.toFixed(2).replace(/0$/, '') + '×';
  saveAudioCfg();
}
$('#xfade').oninput = e => setCrossfade(e.target.value);
$('#rate').oninput = e => setRate(e.target.value);
$('#rate').ondblclick = () => setRate(1);

/* ---------- sleep timer (tidak disimpan antar sesi) ---------- */
const FADE_OUT = 10; // detik terakhir mengecil perlahan
const sleep = { mode: 'off', until: 0 };

function setSleep(mode) {
  sleep.mode = mode;
  sleep.until = Number(mode) ? Date.now() + mode * 60000 : 0;
  $('#sleep').value = mode;
  sleepTick();
}
function finishSleep() { player.pause(); setSleep('off'); }
function sleepTick() {
  let left = Infinity, label = '';
  if (sleep.until) {
    left = (sleep.until - Date.now()) / 1000;
    if (left <= 0) return finishSleep();
    label = 'Berhenti dalam ' + fmt(left);
  } else if (sleep.mode === 'end') {
    if (player.duration) left = (player.duration - player.currentTime) / player.rate;
    label = 'Berhenti setelah lagu ini';
  }
  player.sleepLevel = Math.max(0, Math.min(1, left / FADE_OUT));
  $('#sleepLeft').textContent = label;
}
setInterval(() => { if (sleep.mode !== 'off') sleepTick(); }, 500);
$('#sleep').onchange = e => setSleep(e.target.value);

/* ---------- kembalikan ke default ---------- */
$('#resetSettings').onclick = () => {
  audioCfg.preset = 'Flat'; // susunan Custom buatan sendiri tidak dihapus, bisa dipilih lagi
  applyEq(); setCrossfade(0); setRate(1); setSleep('off');
  setUiCfg(UI_DEFAULTS);
  setMsg('Pengaturan audio dan tampilan kembali ke default.');
};

/* ---------- buka/tutup panel ---------- */
function toggleAudioPanel(show = $('#audioPanel').hidden) {
  $('#audioPanel').hidden = !show;
  $('#audioBtn').setAttribute('aria-expanded', show);
  if (show) toggleQueuePanel(false);
}
$('#audioBtn').onclick = () => toggleAudioPanel();
$('#audioClose').onclick = () => toggleAudioPanel(false);

applyEq(); setCrossfade(audioCfg.crossfade); setRate(audioCfg.rate);
