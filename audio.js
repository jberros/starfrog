// audio.js — self-contained Web Audio 16-bit chiptune synthesizer for STARFROG.
// Zero samples / zero dependencies: oscillator + noise based bassline & melody loop
// plus retro SFX (lasers, barrel roll, ring chime, Nova Bomb, radio voice blips).

const STEP = 0.10; // sixteenth-note grid @ 150 BPM
const LOOP_STEPS = 32;

const MIDI = m => 440 * Math.pow(2, (m - 69) / 12);

// Bassline: 16 eighth notes (A minor swagger)
const BASS = [
  45, 45, 52, 57,
  45, 45, 50, 57,
  48, 48, 52, 55,
  50, 50, 57, 52
];

// Lead melody: 32 sixteenth-note steps (null = rest)
const MELODY = [
  69, 72, 76, 74, null, 76, 79, null,
  76, 74, 79, 81, null, 79, 76, null,
  72, 76, 81, 79, null, 76, 74, null,
  71, 74, 76, 72, 69, null, 72, null
];

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.muted = false;
    this.musicTimer = null;
    this.stepIdx = 0;
    this.nextNoteTime = 0;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      this.ctx = new AC();
    } catch (e) {
      this.ctx = null;
      return null;
    }
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.86;
    this.master.connect(this.ctx.destination);

    const len = Math.floor(this.ctx.sampleRate * 0.7);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;

    if (this.ctx.state === 'suspended') {
      const p = this.ctx.resume();
      if (p && p.catch) p.catch(() => {});
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.86;
    return this.muted;
  }

  _sfxReady() {
    return !!this.ctx && !this.muted && !!this.master;
  }

  // -------------------------------------------------------------------------
  // Low-level scheduling helpers
  // -------------------------------------------------------------------------
  _note(freq, when, dur, type, gain) {
    const ctx = this.ctx;
    if (!ctx) return;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(gain, when + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(g);
    g.connect(this.master);
    o.start(when);
    o.stop(when + dur + 0.04);
  }

  _noise(when, dur, gain) {
    const ctx = this.ctx;
    if (!ctx) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(gain, when + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    src.connect(g);
    g.connect(this.master);
    src.start(when);
    src.stop(when + dur + 0.04);
  }

  _sweep(f0, f1, dur, type, gain, delay = 0) {
    if (!this._sfxReady()) return;
    const ctx = this.ctx;
    const when = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, when);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), when + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(gain, when + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(g);
    g.connect(this.master);
    o.start(when);
    o.stop(when + dur + 0.05);
  }

  _noteNow(freq, dur, type, gain, delay = 0) {
    if (!this._sfxReady()) return;
    this._note(freq, this.ctx.currentTime + delay, dur, type, gain);
  }

  _noiseNow(dur, gain, delay = 0) {
    if (!this._sfxReady()) return;
    this._noise(this.ctx.currentTime + delay, dur, gain);
  }

  _kick(when) {
    const ctx = this.ctx;
    if (!ctx) return;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(118, when);
    o.frequency.exponentialRampToValueAtTime(46, when + 0.18);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(0.19, when + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.2);
    o.connect(g);
    g.connect(this.master);
    o.start(when);
    o.stop(when + 0.24);
  }

  // -------------------------------------------------------------------------
  // Chiptune bassline / melody loop (SNES-style square bass + triangle lead)
  // -------------------------------------------------------------------------
  startMusic() {
    if (!this.ctx) return;
    if (this.musicTimer) return;
    this.stepIdx = 0;
    this.nextNoteTime = this.ctx.currentTime + 0.08;
    this.musicTimer = setInterval(() => this._tick(), 45);
  }

  stopMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  _tick() {
    const ctx = this.ctx;
    if (!ctx) return;
    const horizon = ctx.currentTime + 0.34;
    while (this.nextNoteTime < horizon) {
      if (!this.muted) this._scheduleStep(this.stepIdx, this.nextNoteTime);
      this.nextNoteTime += STEP;
      this.stepIdx = (this.stepIdx + 1) % LOOP_STEPS;
    }
  }

  _scheduleStep(step, when) {
    // square-wave bass on eighth notes
    if (step % 2 === 0) {
      const note = BASS[step / 2];
      if (note != null) this._note(MIDI(note), when, STEP * 1.9, 'square', 0.14);
    }
    // triangle-wave lead melody on 16th-note grid
    const lead = MELODY[step];
    if (lead != null) {
      this._note(MIDI(lead), when, STEP * 0.85, 'triangle', 0.105);
    }
    // retro drum kit: kick (1 & 3), snare (2 & 4), hat on odd steps
    if (step % 8 === 0) this._kick(when);
    if (step % 8 === 4) {
      this._noise(when, 0.12, 0.16);
      this._note(190, when, 0.05, 'square', 0.05);
    }
    if (step % 2 === 1) this._noise(when, 0.04, 0.045);
  }

  // -------------------------------------------------------------------------
  // Retro SFX
  // -------------------------------------------------------------------------
  startJingle() {
    if (!this._sfxReady()) return;
    [659, 784, 1046, 1318].forEach((f, i) =>
      this._noteNow(f, 0.12, 'triangle', 0.15, i * 0.08));
    this._sweep(120, 240, 0.25, 'square', 0.10);
  }

  laser(level = 1) {
    if (!this._sfxReady()) return;
    const hyper = level >= 2;
    const f0 = hyper ? 1500 : 1700;
    const f1 = hyper ? 430 : 360;
    this._sweep(f0, f1, hyper ? 0.15 : 0.12, 'square', hyper ? 0.24 : 0.19);
    this._noiseNow(0.05, 0.07);
    if (hyper) this._sweep(950, 280, 0.14, 'triangle', 0.12, 0.04);
  }

  barrelRoll() {
    if (!this._sfxReady()) return;
    this._sweep(320, 1500, 0.24, 'triangle', 0.13);
    this._noiseNow(0.22, 0.11);
    this._noteNow(1175, 0.12, 'triangle', 0.09, 0.18);
    this._noteNow(1568, 0.14, 'triangle', 0.09, 0.26);
    this._noteNow(2094, 0.12, 'triangle', 0.08, 0.34);
  }

  ringChime(kind = 'gold') {
    if (!this._sfxReady()) return;
    const notes = kind === 'laser'
      ? [880, 1175, 1568, 2094]
      : [1568, 2094, 2637, 3136];
    notes.forEach((f, i) => this._noteNow(f, 0.09, 'triangle', 0.16, i * 0.065));
    this._noteNow(1046, 0.05, 'square', 0.08, notes.length * 0.065);
  }

  shieldsUp() {
    if (!this._sfxReady()) return;
    [1318, 1568, 2094].forEach((f, i) =>
      this._noteNow(f, 0.1, 'triangle', 0.14, i * 0.07));
  }

  novaBomb() {
    if (!this._sfxReady()) return;
    this._sweep(210, 42, 0.62, 'sine', 0.42);
    this._noiseNow(0.55, 0.28);
    this._sweep(420, 90, 0.35, 'triangle', 0.12, 0.05);
    this._noteNow(60, 0.4, 'sine', 0.18, 0.05);
    this._noteNow(2094, 0.12, 'triangle', 0.12, 0.28);
  }

  radioBlip(base = 900) {
    if (!this._sfxReady()) return;
    const f = base * (0.88 + Math.random() * 0.24);
    this._noteNow(f, 0.034, 'square', 0.055);
  }

  hit() {
    if (!this._sfxReady()) return;
    this._sweep(1400, 820, 0.09, 'square', 0.13);
    this._noiseNow(0.07, 0.08);
  }

  explode() {
    if (!this._sfxReady()) return;
    this._noiseNow(0.32, 0.25);
    this._sweep(160, 62, 0.3, 'sine', 0.19);
    this._sweep(900, 300, 0.12, 'square', 0.1, 0.04);
  }

  collapse() {
    if (!this._sfxReady()) return;
    this._noiseNow(0.58, 0.30);
    this._sweep(190, 46, 0.58, 'sine', 0.28);
    this._sweep(880, 210, 0.24, 'square', 0.10, 0.05);
    this._noiseNow(0.24, 0.20, 0.30);
  }

  rockShatter() {
    if (!this._sfxReady()) return;
    this._noiseNow(0.30, 0.26);
    this._sweep(1450, 240, 0.26, 'square', 0.14);
    this._noteNow(1175, 0.07, 'triangle', 0.09, 0.06);
    this._noteNow(1568, 0.08, 'triangle', 0.08, 0.14);
    this._noteNow(2094, 0.07, 'triangle', 0.07, 0.22);
  }

  bossExplosion() {
    if (!this._sfxReady()) return;
    this._noiseNow(0.9, 0.38);
    this._sweep(190, 46, 0.9, 'sine', 0.34);
    this._sweep(700, 150, 0.5, 'square', 0.16, 0.08);
    this._noiseNow(0.4, 0.25, 0.35);
    this._noteNow(2094, 0.16, 'triangle', 0.12, 0.6);
  }

  deflect() {
    if (!this._sfxReady()) return;
    this._noteNow(2637, 0.1, 'triangle', 0.13);
    this._sweep(2637, 1568, 0.1, 'triangle', 0.12);
    this._noiseNow(0.06, 0.06);
  }

  gate() {
    if (!this._sfxReady()) return;
    [1046, 1318, 1568].forEach((f, i) =>
      this._noteNow(f, 0.12, 'triangle', 0.13, i * 0.07));
  }

  shieldAlarm() {
    if (!this._sfxReady()) return;
    this._sweep(880, 440, 0.18, 'square', 0.12);
    this._sweep(880, 440, 0.18, 'square', 0.12, 0.24);
  }

  gameOver() {
    if (!this._sfxReady()) return;
    [392, 349, 330, 294, 262].forEach((f, i) =>
      this._noteNow(f, 0.2, 'square', 0.16, i * 0.17));
    this._noiseNow(0.3, 0.22);
    this._sweep(160, 60, 0.4, 'sine', 0.18, 0.55);
  }

  stageClear() {
    if (!this._sfxReady()) return;
    [523, 659, 784, 1046, 1318, 1568].forEach((f, i) =>
      this._noteNow(f, 0.14, 'triangle', 0.17, i * 0.11));
    [784, 1046, 1318].forEach((f, i) =>
      this._noteNow(f, 0.4, 'triangle', 0.13, 0.66 + i * 0.08));
    this._noteNow(2094, 0.2, 'triangle', 0.12, 0.95);
  }
}
