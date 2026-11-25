let synced = [], activeLn = -1, rawLyrics = '';
const hasTimestamps = txt => /\[\d+:\d+/.test(txt);
const editorOpen = () => $('#edit').classList.contains('show');

function parseLrc(txt) {
  const out = [];
  for (const raw of txt.split(/\r?\n/)) {
    const re = /\[(\d+):(\d+(?:\.\d+)?)\]/g; let m; const st = [];
    while ((m = re.exec(raw))) st.push(+m[1] * 60 + +m[2]);
    const text = raw.replace(/\[[^\]]*\]/g, '').trim();
    st.forEach(t => out.push({ t, text }));
  }
  return out.sort((a, b) => a.t - b.t);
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
  if (a === activeLn) return;
  const els = $('#lyrics').children;
  els[activeLn]?.classList.remove('on'); els[a]?.classList.add('on');
  activeLn = a; focusLines(a);
  $('#miniLyric').textContent = synced[a]?.text || '';
  els[a]?.scrollIntoView({ block: 'center' });
}

function note(msg) {
  $('#miniLyric').textContent = '';
  const box = $('#lyrics'); box.innerHTML = ''; box.style.paddingTop = '';
  synced = []; activeLn = -1;
  const p = document.createElement('p'); p.className = 'none'; p.textContent = msg; box.append(p);
}

function showLyrics(txt) {
  $('#miniLyric').textContent = '';
  rawLyrics = txt; synced = []; activeLn = -1; $('#shiftBox').style.display = 'none';
  const box = $('#lyrics'); box.innerHTML = ''; box.style.paddingTop = '';
  if (!txt.trim()) { box.innerHTML = '<p class="none">Belum ada lirik untuk lagu ini. Klik “Edit lirik” untuk menambahkan.</p>'; return; }
  if (hasTimestamps(txt)) {
    synced = parseLrc(txt); $('#shiftBox').style.display = editorOpen() ? 'none' : 'flex';
    synced.forEach(l => {
      const d = document.createElement('div'); d.className = 'ln';
      d.textContent = l.text || '♪';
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
  const b = rowOf(path)?.querySelector('b');
  if (b && !b.textContent.startsWith('♪')) b.textContent = '♪ ' + b.textContent;
}

async function shiftLyrics(d) {
  const t = state.current;
  if (!t || !synced.length) return;
  const txt = rawLyrics.replace(/\[(\d+):(\d+(?:\.\d+)?)\]/g, (_, m, s) => {
    const v = Math.max(0, +m * 60 + +s + d), mm = Math.floor(v / 60);
    return `[${String(mm).padStart(2, '0')}:${(v - mm * 60).toFixed(2).padStart(5, '0')}]`;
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
  b.disabled = true; b.textContent = 'Mencari…';
  let r;
  try { r = await api.fetchLrc(t.path); } catch { r = { status: 'error' }; }
  b.disabled = false; b.textContent = 'Cari lirik online';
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
