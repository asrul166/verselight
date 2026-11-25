/* Mesin pemutar dua deck di atas Web Audio. Bagian lain aplikasi hanya bicara ke `player`,
   dan event hanya diteruskan dari deck yang sedang aktif.

   deck -> gain crossfade -> EQ -> analyser -> gain sleep timer -> volume -> speaker */
const EQ_FREQS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

const player = (() => {
  const decks = [$('#audio'), $('#audioB')];
  let active = 0, rate = 1, fadeTimer = 0;
  const deck = () => decks[active];

  const ctx = new AudioContext();
  const preamp = ctx.createGain();
  const bands = EQ_FREQS.map((f, i) => {
    const n = ctx.createBiquadFilter();
    n.type = i === 0 ? 'lowshelf' : i === EQ_FREQS.length - 1 ? 'highshelf' : 'peaking';
    n.frequency.value = f; n.Q.value = 1.2;
    return n;
  });
  const analyser = ctx.createAnalyser(); analyser.fftSize = 256; analyser.smoothingTimeConstant = .8;
  const sleepGain = ctx.createGain(), master = ctx.createGain();
  [preamp, ...bands, analyser, sleepGain, master, ctx.destination].reduce((a, b) => (a.connect(b), b));
  const mix = decks.map(d => {
    const g = ctx.createGain();
    ctx.createMediaElementSource(d).connect(g).connect(preamp);
    return g;
  });

  function play() {
    if (ctx.state !== 'running') ctx.resume();
    return deck().play().catch(err => {
      // AbortError = lagu diganti sebelum sempat mulai, bukan masalah
      if (err.name !== 'AbortError') console.warn('Gagal memutar:', err.message);
    });
  }

  /* hentikan deck lama dan pastikan deck aktif bersuara penuh */
  function endFade() {
    clearTimeout(fadeTimer); fadeTimer = 0;
    mix.forEach((g, i) => { g.gain.cancelScheduledValues(0); g.gain.value = i === active ? 1 : 0; });
    const old = decks[1 - active];
    if (old.hasAttribute('src')) { old.pause(); old.removeAttribute('src'); old.load(); }
  }

  const curve = fn => Float32Array.from({ length: 32 }, (_, i) => fn(i / 31 * Math.PI / 2));

  endFade();

  return {
    analyser,
    on(name, fn) { decks.forEach(d => d.addEventListener(name, e => { if (d === deck()) fn(e); })); },
    load(url, { pos = 0, autoplay = true, fade = 0 } = {}) {
      endFade();
      const crossfade = fade > 0 && autoplay && !deck().paused;
      if (crossfade) active = 1 - active;
      deck().src = url;
      deck().defaultPlaybackRate = deck().playbackRate = rate;
      if (pos) deck().currentTime = pos; // berlaku saat metadata siap, otomatis batal kalau lagu diganti
      if (crossfade) {
        const now = ctx.currentTime;
        mix[active].gain.cancelScheduledValues(0); mix[active].gain.setValueCurveAtTime(curve(Math.sin), now, fade);
        mix[1 - active].gain.cancelScheduledValues(0); mix[1 - active].gain.setValueCurveAtTime(curve(Math.cos), now, fade);
        fadeTimer = setTimeout(endFade, fade * 1000);
      } else mix[active].gain.value = 1;
      if (autoplay) play();
    },
    play,
    pause() { if (fadeTimer) endFade(); deck().pause(); },
    toggle() { deck().paused ? play() : this.pause(); },
    get paused() { return deck().paused; },
    get fading() { return !!fadeTimer; },
    get duration() { return deck().duration || 0; },
    get currentTime() { return deck().currentTime || 0; },
    set currentTime(t) { if (fadeTimer) endFade(); deck().currentTime = t; },
    get volume() { return master.gain.value; },
    set volume(v) { master.gain.value = v; },
    set rate(v) { rate = v; decks.forEach(d => { d.defaultPlaybackRate = d.playbackRate = v; }); },
    get rate() { return rate; },
    set sleepLevel(v) { sleepGain.gain.setTargetAtTime(v, ctx.currentTime, .15); },
    /* gains: 10 angka dalam dB. Preamp diturunkan setara boost terbesar supaya tidak pecah */
    setEq(gains) {
      bands.forEach((b, i) => { b.gain.value = gains[i] || 0; });
      preamp.gain.value = 10 ** (-Math.max(0, ...gains) / 20);
    }
  };
})();
