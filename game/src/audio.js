// Tiny procedural WebAudio bleeps: thrust hum, mining tick, hit thud, pickup chime,
// warp sweep. No audio files, no network — every sound is an oscillator envelope.
export function createAudio() {
  let ctx = null;
  let thrustOsc = null;
  let thrustGain = null;
  let enabled = true;

  function ensure() {
    if (!ctx) {
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        ctx = new AudioContext();
      } catch {
        ctx = null;
      }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function blip(freq, dur, type, vol, slideTo) {
    if (!enabled) return;
    const c = ensure();
    if (!c) return;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, c.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
    gain.gain.setValueAtTime(vol || 0.12, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    osc.connect(gain).connect(c.destination);
    osc.start();
    osc.stop(c.currentTime + dur + 0.02);
  }

  return {
    unlock() { ensure(); },
    toggle() { enabled = !enabled; return enabled; },
    get enabled() { return enabled; },
    thrust(on) {
      const c = ensure();
      if (!c) return;
      if (on && !thrustOsc) {
        thrustOsc = c.createOscillator();
        thrustGain = c.createGain();
        thrustOsc.type = 'sawtooth';
        thrustOsc.frequency.value = 52;
        thrustGain.gain.value = 0.0;
        thrustGain.gain.linearRampToValueAtTime(0.045, c.currentTime + 0.1);
        thrustOsc.connect(thrustGain).connect(c.destination);
        thrustOsc.start();
      } else if (!on && thrustOsc) {
        const osc = thrustOsc;
        const gain = thrustGain;
        thrustOsc = null;
        thrustGain = null;
        gain.gain.linearRampToValueAtTime(0.0, c.currentTime + 0.12);
        osc.stop(c.currentTime + 0.15);
      }
    },
    mine() { blip(880 + Math.random() * 220, 0.07, 'square', 0.05); },
    shoot() { blip(720, 0.09, 'square', 0.07, 240); },
    hit() { blip(140, 0.18, 'triangle', 0.16, 60); },
    pickup() { blip(660, 0.1, 'sine', 0.1, 990); },
    sell() { blip(520, 0.12, 'sine', 0.1, 780); blip(780, 0.16, 'sine', 0.08, 1170); },
    warp() { blip(180, 0.7, 'sawtooth', 0.1, 1400); },
    alarm() { blip(440, 0.22, 'square', 0.08, 330); },
    discover() { blip(523, 0.14, 'sine', 0.1); setTimeout(() => blip(784, 0.2, 'sine', 0.1), 120); },
  };
}
