let lib;
const metadata = async () => (lib ||= await import('music-metadata')); // library ini ESM-only

module.exports = { metadata };
