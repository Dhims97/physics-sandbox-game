// Tumbleforge audio — every sound is synthesized with WebAudio, no audio files.
// A click when a part lands, a snap when a beam breaks, a thud on hard impacts,
// a low creak while the structure strains, and a small arpeggio on a win.
export function createAudioEngine() {
  let ctx = null;
  let master = null;
  let enabled = true;
  let lastCreak = 0;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.35;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo = null, delay = 0) {
    if (!enabled) return;
    const c = ensure();
    if (!c) return;
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, vol, filterFreq, delay = 0) {
    if (!enabled) return;
    const c = ensure();
    if (!c) return;
    const t0 = c.currentTime + delay;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buffer = c.createBuffer(1, len, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = c.createGain();
    gain.gain.value = vol;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t0);
  }

  return {
    /** Call from a user gesture so the browser unlocks audio. */
    unlock() { ensure(); },
    setEnabled(value) { enabled = value; },
    isEnabled() { return enabled; },

    /** Short wooden click when a part is placed. */
    place() { tone(420, 0.07, 'triangle', 0.5, 240); noise(0.05, 0.25, 1800); },

    /** Sharp snap when a beam breaks. */
    breakSnap(power = 0.7) { noise(0.12, 0.5 * power + 0.2, 2600); tone(180, 0.1, 'square', 0.2 * power, 70); },

    /** Low thud when something heavy lands. */
    thud(power = 0.5) { tone(110, 0.16, 'sine', 0.6 * power + 0.15, 45); noise(0.08, 0.3 * power, 500); },

    /** A strained creak, throttled so it never chatters. */
    creak(strain) {
      const now = performance.now();
      if (now - lastCreak < 240) return;
      lastCreak = now;
      tone(90 + strain * 160, 0.22, 'sawtooth', 0.08 + strain * 0.1, 70 + strain * 120);
    },

    /** The test cart's little engine hum, called once per second while it drives. */
    engine() { tone(140, 0.18, 'sawtooth', 0.06, 190); },

    /** Win arpeggio: C, E, G, C. */
    win() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.4, null, i * 0.11));
    },

    /** Sad two-note fall for a failed test. */
    lose() { tone(330, 0.25, 'triangle', 0.35, 220); tone(220, 0.4, 'triangle', 0.35, 140, 0.22); },

    /** UI click on buttons and tabs. */
    uiClick() { tone(660, 0.05, 'square', 0.18, 520); },
  };
}
