let synced = [], activeLn = -1, rawLyrics = '';
const hasTimestamps = txt => /\[\d+:\d+/.test(txt);
const editorOpen = () => $('#edit').classList.contains('show');

const toSec = (m, s) => +m * 60 + +s;

/* "<00:01.00>Halo <00:01.50>dunia" -> [{ t, text }], null kalau baris tidak punya tag per kata */
function wordTags(body) {
  const parts = body.split(/<(\d+):(\d+(?:\.\d+)?)>/);
  if (parts.length === 1) return null;
  const words = [];
  if (parts[0].trim()) words.push({ t: null, text: parts[0] });
  for (let i = 1; i < parts.length; i += 3) {
    if (parts[i + 2].trim()) words.push({ t: toSec(parts[i], parts[i + 1]), text: parts[i + 2] });
  }
  return words;
}

function parseLrc(txt) {
  const out = [];
  for (const raw of txt.split(/\r?\n/)) {
    const re = /\[(\d+):(\d+(?:\.\d+)?)\]/g; let m; const st = [];
    while ((m = re.exec(raw))) st.push(toSec(m[1], m[2]));
    const body = raw.replace(/\[[^\]]*\]/g, '').trim();
    const words = wordTags(body);
    const text = body.replace(/<\d+:\d+(?:\.\d+)?>/g, '').replace(/\s+/g, ' ').trim();
    // waktu per kata mengacu ke timestamp pertama; baris yang diulang digeser sebanyak selisihnya
    st.forEach(t => out.push({ t, text, words: words?.map(w => ({ t: w.t === null ? t : w.t + t - st[0], text: w.text })) }));
  }
  return out.sort((a, b) => a.t - b.t);
}

/* tanpa tag per kata: perkirakan, sebanding dengan panjang tiap kata sampai baris berikutnya */
function estimateWords(line, next) {
  const parts = line.text.match(/\S+\s*/g) || [];
  const chars = line.text.length || 1;
  // dibatasi supaya jeda instrumental panjang tidak membuat sapuan merayap
  const span = Math.min(next ? next.t - line.t : Infinity, Math.max(2, chars * .15)) * .92;
  let done = 0;
  return parts.map(text => { const t = line.t + span * done / chars; done += text.length; return { t, text }; });
}

let sweep = []; // [{ t, el }] kata di baris aktif
function sweepWords() {
  const now = player.currentTime;
  for (const w of sweep) w.el.classList.toggle('sung', w.t <= now);
}

/* baris jauh dari baris aktif makin blur (efek ala Apple Music) */
function focusLines(a) {
  const els = $('#lyrics').children;
  for (let i = 0; i < els.length; i++) els[i].style.setProperty('--d', Math.min(Math.abs(i - a), 6));
}
const centerActive = () => $('#lyrics').children[activeLn]?.scrollIntoView({ block: 'center', behavior: 'instant' });

function syncLyrics() {
  if (!synced.length) return;
  let a = -1; for (let k = 0; k < synced.length; k++) { if (synced[k].t <= player.currentTime) a = k; else break; }
  if (a === activeLn) return sweepWords();
  const els = $('#lyrics').children;
  els[activeLn]?.classList.remove('on'); els[a]?.classList.add('on');
  activeLn = a; focusLines(a);
  $('#miniLyric').textContent = synced[a]?.text || '';
  sweep = [...(els[a]?.querySelectorAll('.w') || [])].map(el => ({ el, t: +el.dataset.t }));
  sweepWords();
  els[a]?.scrollIntoView({ block: 'center' });
}

function note(msg) {
  $('#miniLyric').textContent = '';
  const box = $('#lyrics'); box.innerHTML = ''; box.style.paddingTop = '';
  synced = []; activeLn = -1; sweep = [];
  const p = document.createElement('p'); p.className = 'none'; p.textContent = msg; box.append(p);
}

function showLyrics(txt) {
  $('#miniLyric').textContent = '';
  rawLyrics = txt; synced = []; activeLn = -1; sweep = []; $('#shiftBox').style.display = 'none';
  const box = $('#lyrics'); box.innerHTML = ''; box.style.paddingTop = '';
  if (!txt.trim()) { box.innerHTML = '<p class="none">Belum ada lirik untuk lagu ini. Klik “Edit lirik” untuk menambahkan.</p>'; return; }
  if (hasTimestamps(txt)) {
    synced = parseLrc(txt); $('#shiftBox').style.display = editorOpen() ? 'none' : 'flex';
    synced.forEach((l, i) => {
      const d = document.createElement('div'); d.className = 'ln';
      const words = l.words?.length ? l.words : uiCfg.karaoke && l.text ? estimateWords(l, synced[i + 1]) : null;
      if (words) d.append(...words.map(w => {
        const span = document.createElement('span'); span.className = 'w'; span.textContent = w.text; span.dataset.t = w.t;
        return span;
      }));
      else d.textContent = l.text || '♪';
      d.onclick = () => { player.currentTime = l.t; };
      box.append(d);
    });
    focusLines(-1); syncLyrics();
  } else {
    const p = document.createElement('div'); p.className = 'plain'; p.textContent = txt; box.append(p);
    box.style.paddingTop = '8px';
  }
}

function markHas(path) {
  const t = state.byPath.get(path); if (t) t.hasLrc = true;
  rowOf(path)?.querySelector('.tag')?.remove();
}

async function shiftLyrics(d) {
  const t = state.current;
  if (!t || !synced.length) return;
  const txt = rawLyrics.replace(/([\[<])(\d+):(\d+(?:\.\d+)?)([\]>])/g, (_, open, m, s, close) => {
    const v = Math.max(0, toSec(m, s) + d), mm = Math.floor(v / 60);
    return `${open}${String(mm).padStart(2, '0')}:${(v - mm * 60).toFixed(2).padStart(5, '0')}${close}`;
  });
  rawLyrics = txt; // klik beruntun menumpuk, tidak saling menimpa
  try { await api.saveLrc(t.path, txt); } catch { return setMsg('Gagal menyimpan lirik.'); }
  markHas(t.path);
  if (isCurrent(t.path) && rawLyrics === txt) showLyrics(txt);
}
$('#earlier').onclick = () => shiftLyrics(-0.5);
$('#later').onclick = () => shiftLyrics(0.5);

/* ---------- Lirik online (LRCLIB) ---------- */
$('#onlineBtn').onclick = async () => {
  const t = state.current; if (!t) return;
  const b = $('#onlineBtn');
  b.disabled = true; b.classList.add('busy'); b.setAttribute('aria-busy', 'true'); b.title = 'Mencari lirik…';
  let r;
  try { r = await api.fetchLrc(t.path); } catch { r = { status: 'error' }; }
  b.disabled = false; b.classList.remove('busy'); b.removeAttribute('aria-busy'); b.title = 'Cari lirik online';
  const found = r.status === 'ok' || r.status === 'plain';
  if (found) markHas(t.path);
  if (!isCurrent(t.path)) return;
  if (found) return showLyrics(r.text);
  const msg = r.status === 'none'
    ? 'Tidak ditemukan di LRCLIB. Kamu bisa menambahkannya lewat “Edit lirik”.'
    : 'Gagal terhubung ke LRCLIB. Cek koneksi internet, lalu coba lagi.';
  rawLyrics.trim() ? setMsg(msg) : note(msg); // lirik yang sudah tampil jangan ditimpa pesan
};

$('#fetchAll').onclick = async () => {
  const todo = state.tracks.filter(t => !t.hasLrc);
  if (!todo.length) return setMsg('Semua lagu sudah punya file lirik.');
  $('#fetchAll').style.display = 'none'; $('#cancelFetch').style.display = '';
  setMsg(`Mengambil lirik 0/${todo.length}`);
  try {
    const r = await api.fetchAll(todo.map(t => t.path));
    setMsg(`${r.cancelled ? 'Dibatalkan' : 'Selesai'}: ${r.found} ditemukan, ${r.missing} tidak ada` + (r.error ? '. Berhenti karena gagal terhubung, cek internet.' : '.'));
  } catch { setMsg('Gagal mengambil lirik.'); }
  finally { $('#fetchAll').style.display = ''; $('#cancelFetch').style.display = 'none'; }
};
$('#cancelFetch').onclick = () => api.cancelFetch();

api.onProgress(async p => {
  setMsg(`Mengambil lirik ${p.done}/${p.total} · ${p.found} ditemukan`);
  if (!p.ok) return;
  markHas(p.path);
  if (!isCurrent(p.path) || editorOpen()) return;
  try {
    const info = await api.info(p.path);
    if (isCurrent(p.path)) showLyrics(info.lrc || info.embedded || '');
  } catch {}
});
