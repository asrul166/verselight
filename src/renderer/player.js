/* Mesin pemutar dua deck. Bagian lain aplikasi hanya bicara ke `player`,
   dan event hanya diteruskan dari deck yang sedang aktif. */
const player = (() => {
  const decks = [$('#audio'), $('#audioB')];
  let active = 0;
  const deck = () => decks[active];

  function play() {
    return deck().play().catch(err => {
      // AbortError = lagu diganti sebelum sempat mulai, bukan masalah
      if (err.name !== 'AbortError') console.warn('Gagal memutar:', err.message);
    });
  }

  return {
    on(name, fn) { decks.forEach(d => d.addEventListener(name, e => { if (d === deck()) fn(e); })); },
    load(url, { pos = 0, autoplay = true } = {}) {
      deck().src = url;
      if (pos) deck().currentTime = pos; // berlaku saat metadata siap, otomatis batal kalau lagu diganti
      if (autoplay) play();
    },
    play,
    pause() { deck().pause(); },
    toggle() { deck().paused ? play() : deck().pause(); },
    get paused() { return deck().paused; },
    get duration() { return deck().duration || 0; },
    get currentTime() { return deck().currentTime || 0; },
    set currentTime(t) { deck().currentTime = t; },
    get volume() { return deck().volume; },
    set volume(v) { decks.forEach(d => { d.volume = v; }); }
  };
})();
