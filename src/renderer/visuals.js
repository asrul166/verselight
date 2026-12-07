/* Warna aksen dari cover, visualizer spektrum, dan satu loop animasi untuk visualizer + karaoke */
const UI_DEFAULTS = { accent: true, viz: true, karaoke: true, discordCover: true };
const uiCfg = Object.assign({}, UI_DEFAULTS, store.json('ui', {}));
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- warna aksen ---------- */
let accentArt = null;

function dominantHue(img) {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, 32, 32);
  const px = g.getImageData(0, 0, 32, 32).data;
  const bins = Array.from({ length: 24 }, () => ({ w: 0, x: 0, y: 0, s: 0 }));
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 200) continue;
    const r = px[i] / 255, gr = px[i + 1] / 255, b = px[i + 2] / 255;
    const max = Math.max(r, gr, b), min = Math.min(r, gr, b), d = max - min, l = (max + min) / 2;
    if (d < .12 || l < .12 || l > .92) continue; // abu-abu, hitam, putih diabaikan
    const s = d / (1 - Math.abs(2 * l - 1));
    const h = (max === r ? (gr - b) / d + 6 : max === gr ? (b - r) / d + 2 : (r - gr) / d + 4) % 6 * 60;
    const w = s * (1 - Math.abs(l - .55)), bin = bins[Math.floor(h / 15) % 24];
    bin.w += w; bin.s += s * w;
    bin.x += Math.cos(h * Math.PI / 180) * w; bin.y += Math.sin(h * Math.PI / 180) * w;
  }
  const best = bins.reduce((a, b) => b.w > a.w ? b : a);
  if (best.w < 6) return null; // cover nyaris tanpa warna
  return { h: Math.round((Math.atan2(best.y, best.x) * 180 / Math.PI + 360) % 360), s: Math.round(Math.min(.9, Math.max(.55, best.s / best.w)) * 100) };
}

function setAccent(color) {
  const root = document.documentElement.style;
  if (!color) { root.removeProperty('--accent'); root.removeProperty('--accent-ink'); return; }
  // terang tetap tinggi supaya terbaca di latar gelap; biru dibuat sedikit lebih terang
  const light = color.h > 210 && color.h < 285 ? 76 : 69;
  root.setProperty('--accent', `hsl(${color.h} ${color.s}% ${light}%)`);
  root.setProperty('--accent-ink', `hsl(${color.h} 60% 9%)`);
}

function applyAccent(art) {
  accentArt = art;
  if (!art || !uiCfg.accent) return setAccent(null);
  const img = new Image();
  img.onload = () => { if (accentArt === art && uiCfg.accent) setAccent(dominantHue(img)); };
  img.src = art;
}

/* ---------- visualizer ---------- */
const viz = $('#viz');
const spectrum = new Uint8Array(player.analyser.frequencyBinCount);
const BARS = 40;

function drawViz() {
  if (!uiCfg.viz || reducedMotion.matches || !viz.offsetParent) return;
  const w = Math.round(viz.clientWidth * devicePixelRatio), h = Math.round(viz.clientHeight * devicePixelRatio);
  if (viz.width !== w || viz.height !== h) { viz.width = w; viz.height = h; }
  const g = viz.getContext('2d');
  player.analyser.getByteFrequencyData(spectrum);
  g.clearRect(0, 0, w, h);
  g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--accent');
  const step = w / BARS, top = spectrum.length * .75; // bagian paling atas nyaris selalu kosong
  for (let i = 0; i < BARS; i++) {
    // skala logaritmik supaya bass tidak menumpuk di satu batang
    const a = Math.floor(top ** (i / BARS)), b = Math.max(a + 1, Math.floor(top ** ((i + 1) / BARS)));
    let v = 0; for (let k = a; k < b; k++) v = Math.max(v, spectrum[k]);
    const bar = Math.max(2, v / 255 * h);
    g.fillRect(i * step, h - bar, step * .62, bar);
  }
}
const clearViz = () => viz.getContext('2d').clearRect(0, 0, viz.width, viz.height);

/* ---------- loop animasi: hanya berjalan saat memutar dan jendela terlihat ---------- */
let frame = 0;
function tick() {
  drawViz();
  sweepWords();
  frame = requestAnimationFrame(tick);
}
function updateLoop() {
  const run = !player.paused && !document.hidden;
  if (run && !frame) frame = requestAnimationFrame(tick);
  else if (!run && frame) { cancelAnimationFrame(frame); frame = 0; clearViz(); }
}
player.on('play', updateLoop);
player.on('pause', updateLoop);
document.addEventListener('visibilitychange', updateLoop);

/* ---------- pengaturan tampilan ---------- */
function applyUiCfg() {
  $('#optAccent').checked = uiCfg.accent;
  $('#optViz').checked = uiCfg.viz;
  $('#optKaraoke').checked = uiCfg.karaoke;
  $('#optDiscordCover').checked = uiCfg.discordCover;
  viz.hidden = !uiCfg.viz;
  applyAccent(accentArt);
}
function setUiCfg(changes) {
  const karaokeBefore = uiCfg.karaoke, coverBefore = uiCfg.discordCover;
  Object.assign(uiCfg, changes);
  store.set('ui', JSON.stringify(uiCfg));
  applyUiCfg();
  if (uiCfg.karaoke !== karaokeBefore && synced.length) showLyrics(rawLyrics);
  if (uiCfg.discordCover !== coverBefore) reportState(); // status Discord langsung ikut berubah
}
[['#optAccent', 'accent'], ['#optViz', 'viz'], ['#optKaraoke', 'karaoke'], ['#optDiscordCover', 'discordCover']].forEach(([sel, key]) => {
  $(sel).onchange = e => setUiCfg({ [key]: e.target.checked });
});
applyUiCfg();
