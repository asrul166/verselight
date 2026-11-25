/* Thumbnail cover untuk grid album: dikecilkan di proses utama dan di-cache di disk */
const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { nativeImage } = require('electron');
const { metadata } = require('./metadata');
const { baseOf } = require('./paths');
const { userFile } = require('./jsonfile');
const { IMG } = require('./covers');

const SIZE = 240;

async function stamp(f) { try { return (await fs.stat(f)).mtimeMs; } catch { return 0; } }

async function source(file) {
  for (const ext of IMG) { // cover custom menang atas cover bawaan
    const p = baseOf(file) + ext;
    if (await stamp(p)) return { custom: p, mime: ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg' };
  }
  return null;
}

async function make(file) {
  const custom = await source(file);
  const key = crypto.createHash('sha1')
    .update([file, await stamp(file), custom?.custom, custom && await stamp(custom.custom)].join('|')).digest('hex');
  const cached = path.join(userFile('thumbs'), key + '.jpg');
  try { return 'data:image/jpeg;base64,' + (await fs.readFile(cached)).toString('base64'); } catch {}

  let buf, mime;
  if (custom) { buf = await fs.readFile(custom.custom); mime = custom.mime; }
  else {
    const { parseFile } = await metadata();
    const pic = (await parseFile(file)).common.picture?.[0];
    if (!pic) return null;
    buf = Buffer.from(pic.data); mime = pic.format;
  }
  const img = nativeImage.createFromBuffer(buf);
  // format yang tidak bisa dibaca nativeImage (mis. webp) dikirim apa adanya
  if (img.isEmpty()) return `data:${mime};base64,${buf.toString('base64')}`;
  const { width, height } = img.getSize();
  const jpg = img.resize(width < height ? { width: SIZE } : { height: SIZE }).toJPEG(82);
  await fs.mkdir(path.dirname(cached), { recursive: true });
  await fs.writeFile(cached, jpg);
  return 'data:image/jpeg;base64,' + jpg.toString('base64');
}

/* maksimal 3 sekaligus supaya antarmuka tetap lancar */
let running = 0;
const waiting = [];
async function limited(file) {
  while (running >= 3) await new Promise(r => waiting.push(r));
  running++;
  try { return await make(file); } catch { return null; }
  finally { running--; waiting.shift()?.(); }
}

function register(ipcMain) {
  ipcMain.handle('thumb', (_, file) => limited(file));
}

module.exports = { register };
