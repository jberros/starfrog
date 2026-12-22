// audio.js — self-contained Web Audio 16-bit chiptune synthesizer for STARFROG.
// Zero samples / zero dependencies: oscillator + noise based bassline & melody loops
// for every stage, a dedicated Boss Battle theme, a Stage Intro fanfare, plus retro SFX
// (lasers, barrel roll, ring chime, Nova Bomb, radio voice blips).

const MIDI = m => 440 * Math.pow(2, (m - 69) / 12);

// ---------------------------------------------------------------------------
// Per-stage chiptune tracks (32 sixteenth-note steps unless noted)
// bass is indexed on bassRate steps; lead / arp are indexed per step (null = rest).
// ---------------------------------------------------------------------------
const TRACKS = {
  // Stage Intro fanfare — bright, punchy formation-up theme (16-step loop)
  intro: {
    key: 'intro',
    step: 0.105,
    loopSteps: 16,
    bassRate: 2,
    bass: [48, 52, 55, 60, 48, 52, 57, 60],
    bassType: 'square',
    bassDur: 1.8,
    bassGain: 0.13,
    lead: [72, 76, 79, 84, 88, 84, 79, 76, 77, 81, 84, 89, 88, 84, 81, 77],
    leadType: 'square',
    leadDur: 0.82,
    leadGain: 0.12,
    arp: [76, 81, 84, 88, 84, 81, 76, null, 79, 84, 88, 93, 91, 88, 84, 79],
    arpType: 'triangle',
    arpDur: 0.6,
    arpGain: 0.07,
    kickEvery: 8,
    snareEvery: 8,
    snareOffset: 4,
    hatEvery: 2,
    hatOffset: 1,
    kickGain: 0.19
  },

  // Stage 1 Tadpole Bay — upbeat space-adventure synth anthem:
  // driving cosmic arpeggios + brassy square lead over a square bassline.
  stage1: {
    key: 'stage1',
    step: 0.10,
    loopSteps: 32,
    bassRate: 2,
    bass: [
      48, 48, 55, 52,
      48, 48, 57, 52,
      50, 50, 55, 57,
      52, 52, 60, 55
    ],
    bassType: 'square',
    bassDur: 1.9,
    bassGain: 0.14,
    lead: [
      72, 76, 79, 84, null, 79, 76, 72,
      74, 77, 81, 86, null, 81, 79, 74,
      76, 79, 84, 88, null, 88, 84, 79,
      79, 84, 88, 91, null, 88, 84, 79
    ],
    leadType: 'square',
    leadDur: 0.86,
    leadGain: 0.115,
    arp: [
      76, 79, 84, 88, 84, 79, 76, null,
      77, 81, 86, 89, 86, 81, 77, null,
      79, 81, 86, 91, 88, 86, 81, 79,
      81, 84, 88, 93, null, 91, 88, 84
    ],
    arpType: 'triangle',
    arpDur: 0.58,
    arpGain: 0.075,
    kickEvery: 8,
    snareEvery: 8,
    snareOffset: 4,
    hatEvery: 2,
    hatOffset: 1,
    kickGain: 0.19
  },

  // Stage 2 Meteor Belt — atmospheric, mysterious space synth groove:
  // deep sine bass pulses, sparse eerie triangle lead + minor arpeggios.
  stage2: {
    key: 'stage2',
    step: 0.125,
    loopSteps: 32,
    bassRate: 4,
    bass: [40, 40, 47, 45, 40, 40, 43, 48],
    bassType: 'sine',
    bassDur: 2.4,
    bassGain: 0.19,
    lead: [
      76, null, null, 79, null, 81, null, null,
      76, 74, null, 71, null, 72, null, null,
      79, null, null, 76, null, 74, 72, null,
      69, null, 67, null, 64, null, null, null
    ],
    leadType: 'triangle',
    leadDur: 1.25,
    leadGain: 0.105,
    arp: [
      64, 67, 71, 76, 71, 67, 64, null,
      65, 69, 72, 77, 72, 69, 65, null,
      64, 68, 71, 76, null, 76, 71, 68,
      63, 67, 70, 75, null, 75, 70, 67
    ],
    arpType: 'triangle',
    arpDur: 0.7,
    arpGain: 0.07,
    kickEvery: 16,
    snareEvery: 16,
    snareOffset: 8,
    hatEvery: 4,
    hatOffset: 1,
    kickGain: 0.16,
    snareGain: 0.13,
    hatGain: 0.035
  },

  // Stage 3 Orbital Citadel — tense, fast-paced minor-key sci-fi assault.
  stage3: {
    key: 'stage3',
    step: 0.085,
    loopSteps: 32,
    bassRate: 2,
    bass: [
      40, 40, 45, 47,
      40, 40, 43, 48,
      41, 41, 46, 48,
      40, 40, 45, 47
    ],
    bassType: 'square',
    bassDur: 1.65,
    bassGain: 0.125,
    lead: [
      64, 64, 67, 71, 72, 71, 67, 64,
      65, 65, 69, 73, 74, 73, 69, 65,
      67, 67, 70, 75, 76, 75, 70, 67,
      69, 71, 72, 76, 77, 76, 74, 72
    ],
    leadType: 'square',
    leadDur: 0.78,
    leadGain: 0.12,
    arp: [
      76, 79, 84, null, 84, 79, 76, null,
      77, 81, 86, null, 86, 81, 77, null,
      79, 82, 86, null, 89, 86, 82, 79,
      81, 84, 88, null, 91, 88, 84, 81
    ],
    arpType: 'square',
    arpDur: 0.55,
    arpGain: 0.055,
    kickEvery: 4,
    snareEvery: 8,
    snareOffset: 2,
    hatEvery: 2,
    hatOffset: 1,
    kickGain: 0.21
  },

  // Boss Battle — urgent, heavy rhythm shift automatically engaged on boss arrival.
  boss: {
    key: 'boss',
    step: 0.075,
    loopSteps: 32,
    bassRate: 2,
    bass: [
      40, 40, 41, 41, 40, 40, 43, 43,
      40, 40, 41, 41, 40, 40, 45, 46
    ],
    bassType: 'square',
    bassDur: 1.7,
    bassGain: 0.16,
    lead: [
      64, 67, 71, 76, 75, 71, 67, 64,
      65, 69, 73, 77, 76, 73, 69, 65,
      64, 67, 71, 76, 79, 76, 71, 67,
      69, 73, 77, 79, 78, 76, 73, 69
    ],
    leadType: 'square',
    leadDur: 0.8,
    leadGain: 0.14,
    arp: [
      76, 76, 79, 84, 83, 79, 76, null,
      77, 77, 81, 86, 85, 81, 77, null,
      79, 79, 82, 88, 87, 86, 82, null,
      81, 81, 84, 89, null, 88, 84, 79
    ],
    arpType: 'square',
    arpDur: 0.55,
    arpGain: 0.075,
    kickEvery: 4,
    snareEvery: 4,
    snareOffset: 2,
    hatEvery: 2,
    hatOffset: 1,
    kickGain: 0.26,
    snareGain: 0.2,
    hatGain: 0.05
  }
};

// Stage Intro fanfare flourishes (played when a stage intro cutscene begins)
const INTRO_FANFARE = {
  stage1: { notes: [523, 659, 784, 988, 1046, 1318, 1568, 2094], spacing: 0.09, dur: 0.14, type: 'triangle', gain: 0.16 },
  stage2: { notes: [392, 494, 587, 659, 698, 784, 880, 988], spacing: 0.11, dur: 0.17, type: 'triangle', gain: 0.15 },
  stage3: { notes: [784, 698, 622, 587, 523, 466, 415, 392], spacing: 0.085, dur: 0.14, type: 'square', gain: 0.15 }
};

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.muted = false;
    this.musicTimer = null;
    this.stepIdx = 0;
    this.nextNoteTime = 0;
    this.track = TRACKS.stage1;
    this.trackKey = 'stage1';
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

  _kick(when, gain = 0.19) {
    const ctx = this.ctx;
    if (!ctx) return;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(118, when);
    o.frequency.exponentialRampToValueAtTime(46, when + 0.18);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(gain, when + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.2);
    o.connect(g);
    g.connect(this.master);
    o.start(when);
    o.stop(when + 0.24);
  }

  // -------------------------------------------------------------------------
  // Per-stage chiptune music scheduling
  // -------------------------------------------------------------------------
  startMusic(trackKey = 'stage1') {
    this.setMusicTrack(trackKey);
  }

  setMusicTrack(trackKey = 'stage1') {
    const track = TRACKS[trackKey] || TRACKS.stage1;
    this.track = track;
    this.trackKey = track.key || trackKey;
    if (!this.ctx) return;
    this.stepIdx = 0;
    this.nextNoteTime = this.ctx.currentTime + 0.08;
    if (!this.musicTimer) this.musicTimer = setInterval(() => this._tick(), 45);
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
    const tr = this.track;
    const horizon = ctx.currentTime + 0.34;
    while (this.nextNoteTime < horizon) {
      if (!this.muted) this._scheduleStep(this.stepIdx, this.nextNoteTime, tr);
      this.nextNoteTime += tr.step;
      this.stepIdx = (this.stepIdx + 1) % tr.loopSteps;
    }
  }

  _scheduleStep(step, when, tr = this.track) {
    // Bass layer (square brassy bass / deep sine pulses depending on the stage)
    if (tr.bassRate > 0 && step % tr.bassRate === 0) {
      const note = tr.bass[Math.floor(step / tr.bassRate)];
      if (note != null) this._note(MIDI(note), when, tr.step * tr.bassDur, tr.bassType, tr.bassGain);
    }
    // Lead melody
    const lead = tr.lead[step];
    if (lead != null) this._note(MIDI(lead), when, tr.step * tr.leadDur, tr.leadType, tr.leadGain);
    // Cosmic arpeggio layer
    const arp = tr.arp ? tr.arp[step] : null;
    if (arp != null) this._note(MIDI(arp), when, tr.step * tr.arpDur, tr.arpType, tr.arpGain);

    // Retro drum kit per-track patterns
    if (tr.kickEvery && step % tr.kickEvery === 0) this._kick(when, tr.kickGain || 0.19);
    if (tr.snareEvery && step % tr.snareEvery === (tr.snareOffset || 0)) {
      this._noise(when, 0.12, tr.snareGain || 0.16);
      this._note(190, when, 0.05, 'square', 0.05);
    }
    if (tr.hatEvery && step % tr.hatEvery === (tr.hatOffset || 1)) {
      this._noise(when, 0.04, tr.hatGain || 0.045);
    }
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

  playIntroFanfare(stageKey = 'stage1') {
    if (!this._sfxReady()) return;
    const fan = INTRO_FANFARE[stageKey] || INTRO_FANFARE.stage1;
    fan.notes.forEach((f, i) =>
      this._noteNow(f, fan.dur, fan.type, fan.gain, i * fan.spacing));
    // Brassy square chord lift under the fanfare
    [MIDI(48), MIDI(55), MIDI(60)].forEach((f, i) =>
      this._noteNow(f, 0.28, 'square', 0.11, i * 0.06));
    this._sweep(140, 480, 0.32, 'square', 0.09, fan.notes.length * fan.spacing * 0.6);
  }

  bossBeam() {
    if (!this._sfxReady()) return;
    this._sweep(140, 1080, 0.38, 'square', 0.20);
    this._noiseNow(0.35, 0.20);
    this._sweep(900, 110, 0.35, 'triangle', 0.12, 0.2);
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

  // Kamikaze seeker warning whine before the lock-on dash
  seekerWhine() {
    if (!this._sfxReady()) return;
    this._sweep(2500, 860, 0.9, 'triangle', 0.15);
    this._sweep(1900, 620, 0.45, 'square', 0.06, 0.18);
    this._noiseNow(0.28, 0.07, 0.05);
  }

  seekerDash() {
    if (!this._sfxReady()) return;
    this._sweep(1480, 340, 0.22, 'square', 0.16);
    this._noiseNow(0.14, 0.11);
  }

  turretLock() {
    if (!this._sfxReady()) return;
    this._sweep(520, 980, 0.16, 'square', 0.10);
    this._noteNow(1568, 0.06, 'triangle', 0.07, 0.15);
  }

  pillboxPop() {
    if (!this._sfxReady()) return;
    this._sweep(260, 740, 0.24, 'square', 0.10);
    this._noiseNow(0.12, 0.6, 0.08);
  }

  geyserWarn() {
    if (!this._sfxReady()) return;
    this._sweep(180, 430, 1.2, 'sine', 0.11);
    this._noiseNow(0.24, 0.08);
    this._sweep(360, 720, 0.55, 'triangle', 0.05, 0.7);
  }

  geyserErupt() {
    if (!this._sfxReady()) return;
    this._noiseNow(0.9, 0.32);
    this._sweep(280, 960, 0.85, 'square', 0.22);
  }

  bulkheadSlide() {
    if (!this._sfxReady()) return;
    this._noiseNow(0.42, 0.16);
    this._sweep(640, 220, 0.42, 'sawtooth', 0.12);
  }

  bulkheadFly() {
    if (!this._sfxReady()) return;
    this._sweep(420, 1460, 0.28, 'triangle', 0.14);
    this._noteNow(2094, 0.10, 'triangle', 0.10, 0.26);
  }

  laserGateDown() {
    if (!this._sfxReady()) return;
    this._sweep(1568, 392, 0.34, 'square', 0.18);
    this._noteNow(2094, 0.12, 'triangle', 0.12, 0.30);
    this._noiseNow(0.24, 0.14);
  }

  mineClusterChain() {
    if (!this._sfxReady()) return;
    this._noiseNow(0.72, 0.36);
    this._sweep(340, 46, 0.72, 'sine', 0.30);
    for (let i = 0; i < 4; i++) {
      this._sweep(900 - i * 150, 220 - i * 30, 0.18, 'square', 0.12, 0.14 + i * 0.14);
    }
    this._noteNow(2094, 0.14, 'triangle', 0.11, 0.48);
  }

  bargeMine() {
    if (!this._sfxReady()) return;
    this._sweep(560, 180, 0.22, 'square', 0.10);
    this._noiseNow(0.10, 0.07);
  }

  crate() {
    if (!this._sfxReady()) return;
    [1318, 1568, 2094, 2637].forEach((f, i) =>
      this._noteNow(f, 0.10, 'triangle', 0.15, i * 0.07));
    this._sweep(980, 1318, 0.18, 'triangle', 0.11, 0.36);
  }
}
