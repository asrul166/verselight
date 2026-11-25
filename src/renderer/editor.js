/* ---------- Editor lirik ---------- */
function openEditor() {
  $('#ed').value = rawLyrics;
  $('#lyrics').classList.add('hide'); $('#edit').classList.add('show'); $('#editBtn').style.display = 'none'; $('#fsBtn').style.display = 'none';
  $('#ed').focus(); $('#ed').setSelectionRange(0, 0); $('#shiftBox').style.display = 'none';
}
function closeEditor() {
  $('#lyrics').classList.remove('hide'); $('#edit').classList.remove('show'); $('#editBtn').style.display = ''; $('#fsBtn').style.display = ''; if (synced.length) $('#shiftBox').style.display = 'flex';
}
function stamp() {
  const ta = $('#ed'), v = ta.value, pos = ta.selectionStart;
  const s = pos ? v.lastIndexOf('\n', pos - 1) + 1 : 0;
  let e = v.indexOf('\n', pos); if (e < 0) e = v.length;
  const line = v.slice(s, e).replace(/^(\s*\[\d+:\d+(?:\.\d+)?\])+/, '').replace(/<\d+:\d+(?:\.\d+)?>/g, '').trimStart();
  const t = player.currentTime, m = Math.floor(t / 60), sec = (t - m * 60).toFixed(2).padStart(5, '0');
  const nl = `[${String(m).padStart(2, '0')}:${sec}]${line}`;
  let nv = v.slice(0, s) + nl + v.slice(e);
  const next = s + nl.length + 1;
  if (next > nv.length) nv += '\n';
  ta.value = nv; ta.setSelectionRange(next, next);
}
$('#editBtn').onclick = openEditor;
$('#cancel').onclick = closeEditor;
$('#stamp').onclick = () => { stamp(); $('#ed').focus(); };
$('#save').onclick = async () => {
  const t = state.current; if (!t) return;
  const txt = $('#ed').value;
  try { await api.saveLrc(t.path, txt); } catch { return setMsg('Gagal menyimpan lirik. Pastikan foldernya bisa ditulis.'); }
  markHas(t.path);
  if (!isCurrent(t.path)) return;
  closeEditor(); showLyrics(txt);
};
$('#ed').addEventListener('keydown', e => { if (e.ctrlKey && e.key === 'Enter') { e.preventDefault(); stamp(); } });
