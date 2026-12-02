// All sound is synthesised with WebAudio: no audio files, no network, and
// nothing to load. Every effect is a short oscillator/noise burst; the music is
// a quiet two-bar bass pulse that starts on the first user gesture. If the
// browser has no audio (headless screenshots, muted tab), every call is a no-op.
export function createAudio() {
  let context = null;
  let master = null;
  let musicTimer = null;
  let muted = false;
  let musicStep = 0;

  function ensure() {
    if (context !== null) return context !== null;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return false;
      context = new Ctor();
      master = context.createGain();
      master.gain.value = 0.35;
      master.connect(context.destination);
    } catch {
      context = null;
    }
    return context !== null;
  }

  /** Call from the first user gesture: unlocks audio and starts the music. */
  function unlock() {
    if (!ensure()) return;
    if (context.state === 'suspended') context.resume().catch(() => {});
    if (musicTimer === null) {
      musicTimer = window.setInterval(() => {
        if (muted || context.state !== 'running') return;
        const bass = [55, 55, 65.41, 49][musicStep % 4];
        blip(bass, 0.22, 'sine', 0.05);
        if (musicStep % 2 === 0) blip(bass * 2, 0.08, 'triangle', 0.03);
        musicStep += 1;
      }, 300);
    }
  }

  function blip(freq, seconds, type, volume) {
    if (!context || muted || context.state !== 'running') return;
    try {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(volume, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + seconds);
      osc.connect(gain);
      gain.connect(master);
      osc.start();
      osc.stop(context.currentTime + seconds);
    } catch {
      // Audio is decoration: a failure never stops the game.
    }
  }

  function noise(seconds, volume, lowpass) {
    if (!context || muted || context.state !== 'running') return;
    try {
      const length = Math.floor(context.sampleRate * seconds);
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      const source = context.createBufferSource();
      source.buffer = buffer;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowpass;
      const gain = context.createGain();
      gain.gain.value = volume;
      source.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      source.start();
    } catch {
      // Audio is decoration: a failure never stops the game.
    }
  }

  return {
    unlock,
    shoot() { blip(880 + Math.random() * 120, 0.07, 'square', 0.05); },
    hit() { noise(0.12, 0.12, 2400); },
    explode() { noise(0.35, 0.22, 900); blip(120, 0.25, 'sawtooth', 0.1); },
    pickup() { blip(660, 0.08, 'sine', 0.08); blip(990, 0.12, 'sine', 0.08); },
    hurt() { blip(160, 0.3, 'sawtooth', 0.14); noise(0.2, 0.14, 700); },
    waveClear() { blip(523, 0.12, 'triangle', 0.09); blip(659, 0.12, 'triangle', 0.09); blip(784, 0.2, 'triangle', 0.09); },
    boss() { blip(98, 0.5, 'sawtooth', 0.12); blip(65, 0.6, 'sawtooth', 0.12); },
    gameOver() { blip(392, 0.25, 'triangle', 0.1); blip(311, 0.25, 'triangle', 0.1); blip(233, 0.5, 'triangle', 0.1); },
    setMuted(value) { muted = value; },
    isMuted() { return muted; },
  };
}
