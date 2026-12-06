/* Baca/tulis .lrc, dan ubah lirik tertanam di file lagu menjadi teks LRC */
const fs = require('fs/promises');

/* Penulisan .lrc diurutkan per file, supaya tulisan lama tidak menimpa yang lebih baru */
const pending = new Map();
function writeLrc(file, text) {
  const run = () => fs.writeFile(file, text, 'utf8');
  const next = (pending.get(file) || Promise.resolve()).then(run, run);
  pending.set(file, next);
  return next;
}

/* .lrc dari pemutar lama sering bukan UTF-8: UTF-16 (dengan/tanpa BOM) atau Windows-1252 */
function decodeText(buf) {
  if (buf[0] === 0xEF && buf[1] === 0xBB && buf[2] === 0xBF) return buf.subarray(3).toString('utf8');
  if (buf[0] === 0xFF && buf[1] === 0xFE) return new TextDecoder('utf-16le').decode(buf.subarray(2));
  if (buf[0] === 0xFE && buf[1] === 0xFF) return new TextDecoder('utf-16be').decode(buf.subarray(2));
  // UTF-16 tanpa BOM: teks latin berselang-seling dengan byte nol
  const head = buf.subarray(0, 400);
  let even = 0, odd = 0;
  head.forEach((b, i) => { if (b === 0) i % 2 ? odd++ : even++; });
  if (odd > head.length / 4) return new TextDecoder('utf-16le').decode(buf);
  if (even > head.length / 4) return new TextDecoder('utf-16be').decode(buf);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch {}
  return new TextDecoder('windows-1252').decode(buf);
}

const readLrc = async (file) => decodeText(await fs.readFile(file));

/* ---------- lirik tertanam ---------- */
const MILLISECONDS = 2; // TimestampFormat.milliseconds di music-metadata
const hasTimestamps = (txt) => /\[\d+:\d+/.test(txt || '');

function stampOf(ms) {
  const cs = Math.round(ms / 10), rest = cs % 6000;
  return `${String(Math.floor(cs / 6000)).padStart(2, '0')}:${String(Math.floor(rest / 100)).padStart(2, '0')}.${String(rest % 100).padStart(2, '0')}`;
}

/* syncText: [{ timestamp (ms), text }]. Isinya bisa satu baris per entri, atau per suku kata
   (SYLT) dengan baris baru ditandai "\n". Suku kata menjadi tag per kata <mm:ss.xx>. */
function syncToLrc(tag) {
  if (tag?.timeStampFormat !== MILLISECONDS || !tag.syncText?.length) return '';
  const entries = tag.syncText.filter(e => Number.isFinite(e.timestamp) && typeof e.text === 'string');
  const perSyllable = entries.some(e => /[\r\n]/.test(e.text));
  const lines = [];
  let line = null;
  const add = (t, text) => {
    if (!text) return;
    if (line.t === null) line.t = t; // baris dimulai dari kata pertama yang tidak kosong
    line.words.push({ t, text });
  };
  for (const e of entries) {
    if (!perSyllable) { lines.push(line = { t: null, words: [] }); add(e.timestamp, e.text); continue; }
    const parts = e.text.split(/\r\n|\r|\n/);
    if (!line) lines.push(line = { t: null, words: [] });
    add(e.timestamp, parts[0]);
    for (const p of parts.slice(1)) { lines.push(line = { t: null, words: [] }); add(e.timestamp, p); }
  }
  return lines.filter(l => l.t !== null).map(l => {
    const body = l.words.length > 1
      ? l.words.map(w => `<${stampOf(w.t)}>${w.text}`).join('')
      : l.words[0].text;
    return `[${stampOf(l.t)}]${body.trimEnd()}`;
  }).join('\n');
}

/* Dari daftar common.lyrics: lirik tersinkron dulu, baru teks biasa.
   Per tag, syncText didahulukan: untuk LRC di tag Vorbis/APE, music-metadata membuang timestamp dari .text */
function embeddedLyrics(tags = []) {
  const textOf = (l) => typeof l === 'string' ? l : (l?.text || '');
  const synced = tags.map(l => (typeof l === 'object' && syncToLrc(l)) || (hasTimestamps(textOf(l)) ? textOf(l) : ''));
  return synced.find(Boolean) || tags.map(textOf).find(t => t.trim()) || '';
}

module.exports = { writeLrc, readLrc, decodeText, syncToLrc, embeddedLyrics };
