/* Lirik: pencarian di LRCLIB dan penyimpanan .lrc */
const fs = require('fs/promises');
const path = require('path');
const { metadata } = require('./metadata');
const { lrcPathOf, exists } = require('./paths');

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function fetchOne(file) {
  try {
    const { parseFile } = await metadata();
    const m = await parseFile(file, { skipCovers: true });
    const artist = (m.common.artist || '').trim();
    const title = (m.common.title || path.basename(file, path.extname(file))).trim();
    const dur = m.format.duration || 0;
    const clean = title.replace(/\s*[\(\[].*?[\)\]]/g, '').trim() || title;
    const queries = [{ track_name: title, artist_name: artist }, { q: `${artist} ${clean}`.trim() }];
    for (const q of queries) {
      const qs = new URLSearchParams(Object.fromEntries(Object.entries(q).filter(([, v]) => v)));
      const res = await fetch('https://lrclib.net/api/search?' + qs, {
        headers: { 'User-Agent': 'LirikPlayer/1.0 (personal offline player)' },
        signal: AbortSignal.timeout(15000)
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const list = (await res.json()).filter(x =>
        !x.instrumental && (x.syncedLyrics || x.plainLyrics) && (!dur || Math.abs(x.duration - dur) <= 8));
      list.sort((a, b) => (!!b.syncedLyrics - !!a.syncedLyrics) || Math.abs(a.duration - dur) - Math.abs(b.duration - dur));
      if (list.length) {
        const best = list[0];
        const text = best.syncedLyrics || best.plainLyrics;
        await fs.writeFile(lrcPathOf(file), text, 'utf8');
        return { status: best.syncedLyrics ? 'ok' : 'plain', text };
      }
    }
    return { status: 'none' };
  } catch (err) {
    return { status: 'error', message: String(err.message || err) };
  }
}

function register(ipcMain) {
  let cancelFlag = false;
  ipcMain.handle('fetch-lrc', (_, file) => fetchOne(file));
  ipcMain.handle('cancel-fetch', () => { cancelFlag = true; });
  ipcMain.handle('fetch-all', async (e, files) => {
    cancelFlag = false;
    let done = 0, found = 0, missing = 0, errs = 0, error = false;
    for (const f of files) {
      if (cancelFlag || e.sender.isDestroyed()) break;
      if (await exists(lrcPathOf(f))) { done++; continue; }
      const r = await fetchOne(f); done++;
      if (r.status === 'error') { if (++errs >= 3) { error = true; break; } } else errs = 0;
      const ok = r.status === 'ok' || r.status === 'plain';
      if (ok) found++; else if (r.status === 'none') missing++;
      if (!e.sender.isDestroyed()) e.sender.send('fetch-progress', { done, total: files.length, found, path: f, ok });
      await sleep(350); // jeda supaya tidak membebani server
    }
    return { found, missing, error, cancelled: cancelFlag };
  });
  ipcMain.handle('save-lrc', (_, file, text) => fs.writeFile(lrcPathOf(file), text, 'utf8'));
}

module.exports = { register };
