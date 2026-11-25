const fs = require('fs/promises');
const path = require('path');

const baseOf = (f) => f.slice(0, f.length - path.extname(f).length);
const lrcPathOf = (f) => baseOf(f) + '.lrc';
const exists = (p) => fs.access(p).then(() => true, () => false);

module.exports = { baseOf, lrcPathOf, exists };
