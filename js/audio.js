// All sound is synthesized with Web Audio, so there are no samples to load or license.
// Each recipe takes (context, destination, start time), which lets tests render offline.

const CURVE_RATE = 120;

/** One oscillator following a pitch function f(t) -> Hz. */
function sweep(ac, out, at, dur, pitch, { type = 'triangle', vol = 0.3, cutoff = 5000 } = {}) {
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  const lp = ac.createBiquadFilter();
  const n = Math.max(3, Math.ceil(dur * CURVE_RATE));
  const curve = Float32Array.from({ length: n }, (_, i) => pitch((i / (n - 1)) * dur));
  osc.type = type;
  osc.frequency.setValueCurveAtTime(curve, at, dur);
  lp.type = 'lowpass';
  lp.frequency.value = cutoff;
  amp.gain.setValueAtTime(0, at);
  amp.gain.linearRampToValueAtTime(vol, at + 0.005);
  amp.gain.setValueAtTime(vol, at + dur - 0.012);
  amp.gain.linearRampToValueAtTime(0, at + dur);
  osc.connect(lp).connect(amp).connect(out);
  osc.start(at);
  osc.stop(at + dur + 0.01);
}

const slide = (a, b, dur) => (t) => a * (b / a) ** (t / dur);

export const RECIPES = {
  // The two halves of the munch: up for "wa", down for "ka".
  wa(ac, out, at) {
    sweep(ac, out, at, 0.085, slide(210, 880, 0.085), { vol: 0.42 });
    sweep(ac, out, at, 0.085, slide(210, 880, 0.085), { type: 'square', vol: 0.05, cutoff: 2200 });
  },
  ka(ac, out, at) {
    sweep(ac, out, at, 0.085, slide(880, 210, 0.085), { vol: 0.42 });
    sweep(ac, out, at, 0.085, slide(880, 210, 0.085), { type: 'square', vol: 0.05, cutoff: 2200 });
  },
  // Captured: a wail that wobbles its way down, then two little hiccups.
  captured(ac, out, at) {
    const fall = 1.25;
    const wail = (t) => 960 * (190 / 960) ** (t / fall) * (1 + 0.3 * Math.sin(2 * Math.PI * 7.2 * t));
    sweep(ac, out, at, fall, wail, { vol: 0.4 });
    sweep(ac, out, at, fall, wail, { type: 'square', vol: 0.05, cutoff: 2400 });
    for (const i of [0, 1]) {
      sweep(ac, out, at + fall + 0.05 + i * 0.17, 0.12, slide(130, 760, 0.12), { vol: 0.42 });
    }
  },
  rammed(ac, out, at) {
    const zip = (t) => 160 * 13 ** (Math.floor(t * 40) / 20) * (1 + 0.18 * Math.sin(2 * Math.PI * 30 * t));
    sweep(ac, out, at, 0.48, zip, { vol: 0.34 });
  },
  bonus(ac, out, at) {
    sweep(ac, out, at, 0.14, slide(620, 190, 0.14), { vol: 0.4 });
    sweep(ac, out, at + 0.14, 0.2, slide(190, 1150, 0.2), { vol: 0.4 });
  },
  extra(ac, out, at) {
    for (let i = 0; i < 8; i++) {
      const bell = ac.createOscillator();
      const amp = ac.createGain();
      const t = at + i * 0.13;
      bell.type = 'triangle';
      bell.frequency.value = 1568;
      amp.gain.setValueAtTime(0.3, t);
      amp.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      bell.connect(amp).connect(out);
      bell.start(t);
      bell.stop(t + 0.13);
    }
  },
  // An original opening tune: bouncy lead over an oom-pah bass.
  opening(ac, out, at) {
    const step = 0.125;
    const hz = (m) => 440 * 2 ** ((m - 69) / 12);
    const lead = [
      [0, 74, 1], [1, 78, 1], [2, 81, 1.5], [4, 79, 1], [5, 78, 1], [6, 76, 1.5],
      [8, 73, 1], [9, 76, 1], [10, 79, 1.5], [12, 78, 1], [13, 76, 1], [14, 74, 1.5],
      [16, 71, 1], [17, 74, 1], [18, 79, 1.5], [20, 83, 1], [21, 81, 1], [22, 79, 1.5],
      [24, 78, 1], [25, 81, 1], [26, 76, 1], [27, 79, 1], [28, 74, 2.5],
    ];
    const bass = [
      [0, 50], [2, 57], [4, 52], [6, 57], [8, 45], [10, 52], [12, 50], [14, 57],
      [16, 43], [18, 50], [20, 47], [22, 50], [24, 45], [26, 45], [28, 38],
    ];
    for (const [s, m, len] of lead) {
      sweep(ac, out, at + s * step, len * step * 0.86, () => hz(m), { vol: 0.24 });
      sweep(ac, out, at + s * step, len * step * 0.86, () => hz(m), { type: 'square', vol: 0.045, cutoff: 3000 });
    }
    for (const [s, m] of bass) sweep(ac, out, at + s * step, step * 1.3, () => hz(m), { vol: 0.34 });
  },
  cleared(ac, out, at) {
    [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => {
      sweep(ac, out, at + i * 0.1, 0.09, () => f, { vol: 0.28 });
    });
  },
};

// Background loops: carrier pitch pushed around by a slow oscillator.
const LOOPS = {
  siren: { carrier: 'triangle', wobble: 'triangle', center: 560, depth: 230, rate: 1.9, vol: 0.13 },
  scared: { carrier: 'triangle', wobble: 'sawtooth', center: 210, depth: 120, rate: 7.2, vol: 0.24 },
  home: { carrier: 'triangle', wobble: 'sawtooth', center: 1050, depth: -420, rate: 5.4, vol: 0.12 },
};

export function startLoop(ac, out, name, urgency = 0) {
  const def = LOOPS[name];
  const osc = ac.createOscillator();
  const lfo = ac.createOscillator();
  const depth = ac.createGain();
  const amp = ac.createGain();
  osc.type = def.carrier;
  lfo.type = def.wobble;
  const tune = (u) => {
    osc.frequency.setTargetAtTime(def.center * (1 + u * 0.55), ac.currentTime, 0.1);
    lfo.frequency.setTargetAtTime(def.rate * (1 + u * 0.8), ac.currentTime, 0.1);
  };
  osc.frequency.value = def.center;
  lfo.frequency.value = def.rate;
  depth.gain.value = def.depth;
  amp.gain.setValueAtTime(0, ac.currentTime);
  amp.gain.linearRampToValueAtTime(def.vol, ac.currentTime + 0.03);
  lfo.connect(depth).connect(osc.frequency);
  osc.connect(amp).connect(out);
  osc.start();
  lfo.start();
  if (name === 'siren') tune(urgency);
  return {
    name,
    tune,
    stop() {
      amp.gain.cancelScheduledValues(ac.currentTime);
      amp.gain.setTargetAtTime(0, ac.currentTime, 0.012);
      osc.stop(ac.currentTime + 0.1);
      lfo.stop(ac.currentTime + 0.1);
    },
  };
}

export class Sound {
  constructor() {
    this.ac = null;
    this.muted = false;
    this.loop = null;
    this.munch = 0;
  }

  /** Browsers only allow audio after a tap or key press, so call this from one. */
  unlock() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!this.ac) {
      this.ac = new AC();
      this.master = this.ac.createGain();
      this.master.gain.value = this.muted ? 0 : 0.6;
      const limiter = this.ac.createDynamicsCompressor();
      this.master.connect(limiter).connect(this.ac.destination);
    }
    if (this.ac.state !== 'running') this.ac.resume().catch(() => {});
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.ac) this.master.gain.setTargetAtTime(muted ? 0 : 0.6, this.ac.currentTime, 0.01);
  }

  play(name, delay = 0) {
    if (this.ac) RECIPES[name](this.ac, this.master, this.ac.currentTime + 0.005 + delay);
  }

  jacket() {
    this.play(this.munch++ % 2 ? 'ka' : 'wa');
  }

  setLoop(name, urgency = 0) {
    if (!this.ac) return;
    if (this.loop?.name === name) {
      if (name === 'siren') this.loop.tune(urgency);
      return;
    }
    this.loop?.stop();
    this.loop = name ? startLoop(this.ac, this.master, name, urgency) : null;
  }

  /** Freezing the clock also freezes the opening tune, so pausing stays in step. */
  hold(paused) {
    if (this.ac) (paused ? this.ac.suspend() : this.ac.resume()).catch(() => {});
  }
}
