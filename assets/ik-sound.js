/* Interaction Kit: optional interface sounds (port of components/src/sound.js).
   OFF by default; the site has no sound toggle, so nothing ever plays unless IK.sound.enable() is called. */
(() => {
  const IK = (window.IK = window.IK || {});
  let enabled = false;
  let ctx = null;

  function audio() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  // Each note: [frequency Hz, start s, length s, peak gain, waveform]
  const CUES = {
    tick: [[1900, 0, 0.035, 0.05, 'sine']],
    add: [
      [660, 0, 0.1, 0.09, 'triangle'],
      [990, 0.055, 0.14, 0.07, 'sine'],
    ],
    paid: [
      [784, 0, 0.14, 0.08, 'sine'],
      [1047, 0.08, 0.18, 0.08, 'sine'],
      [1568, 0.17, 0.32, 0.05, 'sine'],
    ],
    error: [
      [330, 0, 0.12, 0.07, 'triangle'],
      [247, 0.08, 0.2, 0.07, 'triangle'],
    ],
  };

  IK.sound = {
    enable() {
      enabled = true;
    },
    disable() {
      enabled = false;
    },
    isEnabled() {
      return enabled;
    },
    /** name: 'tick' | 'add' | 'paid' | 'error' */
    play(name, { volume = 1 } = {}) {
      if (!enabled) return;
      const c = audio();
      const notes = CUES[name];
      if (!c || !notes) return;
      const t0 = c.currentTime;
      notes.forEach(([freq, start, length, peak, type]) => {
        const osc = c.createOscillator();
        const amp = c.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, t0 + start);
        amp.gain.setValueAtTime(0.0001, t0 + start);
        amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * volume), t0 + start + 0.008);
        amp.gain.exponentialRampToValueAtTime(0.0001, t0 + start + length);
        osc.connect(amp);
        amp.connect(c.destination);
        osc.start(t0 + start);
        osc.stop(t0 + start + length + 0.03);
      });
    },
  };
})();
