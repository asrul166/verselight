/* Penulisan .lrc diurutkan per file, supaya tulisan lama tidak menimpa yang lebih baru */
const fs = require('fs/promises');

const pending = new Map();
function writeLrc(file, text) {
  const run = () => fs.writeFile(file, text, 'utf8');
  const next = (pending.get(file) || Promise.resolve()).then(run, run);
  pending.set(file, next);
  return next;
}

module.exports = { writeLrc };
