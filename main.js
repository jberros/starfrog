// main.js — STARFROG game engine: on-rails 3D rail shooter (Star Fox inspired).
// Chase camera along a bounded Z corridor, modular entities, stage scripting,
// radio comms with animated frog portraits, boss phases, HUD, tally & game over.

import * as THREE from 'three';
import { AudioEngine } from './audio.js';
import * as E from './entities.js';
import { STAGE_1 } from './levels.js';

const STAGE = STAGE_1;
const audio = new AudioEngine();

// --- gameplay tuning -------------------------------------------------------
const ROLL_DURATION = 0.58;          // seconds for a full 360° barrel roll
const ROLL_TAP_WINDOW = 320;         // ms window for double-tap barrel roll
const ROLL_TAP_KEYS = new Set(['q', 'e', 'z', 'x']);
const NOVA_RADIUS = 30;              // smart-bomb kill radius
const NOVA_DURATION = 1.15;          // shockwave expansion time
const BOSS_TURRET_HP = 75;
const BOSS_CORE_HP = 75;
const BOSS_MAX_HP = BOSS_TURRET_HP * 4 + BOSS_CORE_HP * 3; // 525
const BOSS_PHASE3_HP = 160;          // phase 3 desperation threshold
const TURRET_Y = STAGE.oceanY + 1.75;
const DAMAGE_BY_KIND = { bogey: 8, turret: 12, boss: 10, core: 12, homing: 14 };
const MAX_LAT_SPEED = 9.5;

const SPEAKER_INDEX = { slippy: 0, toadsworth: 1, lily: 2 };
const SPEAKER_FREQ = { slippy: 960, toadsworth: 520, lily: 760 };
const SPEAKER_COLOR = { slippy: '#c8ff7a', toadsworth: '#ffcf5c', lily: '#ff8ab4' };

// --- tiny math helpers -----------------------------------------------------
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);

function segDistSq(a, b, p) {
  // squared distance from point p to segment a->b
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
  const apx = p.x - a.x, apy = p.y - a.y, apz = p.z - a.z;
  const len2 = abx * abx + aby * aby + abz * abz;
  let t = len2 > 1e-8 ? (apx * abx + apy * aby + apz * abz) / len2 : 0;
  t = clamp(t, 0, 1);
  const dx = apx - abx * t, dy = apy - aby * t, dz = apz - abz * t;
  return dx * dx + dy * dy + dz * dz;
}

function distVec(a, b) {
  const dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m + ':' + String(r).padStart(2, '0');
}

// ---------------------------------------------------------------------------
// Frog pilot portraits drawn procedurally on a 64x64 pixel canvas
// ---------------------------------------------------------------------------
const PORTRAIT_STYLE = {
  slippy: {
    skin: '#78d850', belly: '#9df06e', dark: '#3b9f45', blush: '#e57d9d', frame: '#41f25f'
  },
  toadsworth: {
    skin: '#b49448', belly: '#d6b66a', dark: '#6d5026', blush: '#d98b6e', frame: '#f8b23c'
  },
  lily: {
    skin: '#d77ea3', belly: '#f2aac8', dark: '#a85372', blush: '#f07b96', frame: '#ff9ad2'
  }
};

function px(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x * 2, y * 2, w * 2, h * 2);
}

function drawFrogPortrait(ctx, speaker, t, blink, mouthOpen, idx) {
  const P = PORTRAIT_STYLE[speaker] || PORTRAIT_STYLE.slippy;
  ctx.clearRect(0, 0, 64, 64);
  ctx.fillStyle = '#081018';
  ctx.fillRect(0, 0, 64, 64);

  // Phosphor frame around the portrait
  ctx.strokeStyle = P.frame;
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, 61, 61);

  const b = Math.round(Math.sin(t * 2.15 + idx * 0.7)); // gentle head bob (cells)
  const s = P.skin, belly = P.belly, d = P.dark, blush = P.blush;

  // Collar / shoulders under the chin
  px(ctx, 9, 27 + b, 14, 4, d);
  px(ctx, 11, 26 + b, 10, 2, belly);

  // Frog head base + eye bumps
  px(ctx, 7, 9 + b, 18, 15, s);
  px(ctx, 8, 24 + b, 16, 2, d); // jaw shadow
  px(ctx, 8, 6 + b, 6, 6, s);   // left eye bump
  px(ctx, 19, 6 + b, 6, 6, s);  // right eye bump

  // Eyes (blink + pupil glance animation)
  if (!blink) {
    px(ctx, 9, 7 + b, 4, 4, '#ffffff');
    px(ctx, 20, 7 + b, 4, 4, '#ffffff');
    const glance = clamp(Math.round(Math.sin(t * 1.5 + idx * 1.6)), -1, 1);
    px(ctx, 10 + glance, 8 + b, 2, 2, '#101822');
    px(ctx, 21 + glance, 8 + b, 2, 2, '#101822');
    px(ctx, 11, 7 + b, 1, 1, '#effff7'); // eyeball glint
    px(ctx, 22, 7 + b, 1, 1, '#effff7');
  } else {
    px(ctx, 9, 8 + b, 4, 4, s);  // closed eyelid
    px(ctx, 20, 8 + b, 4, 4, s);
    px(ctx, 9, 10 + b, 4, 1, d);
    px(ctx, 20, 10 + b, 4, 1, d);
  }

  // Cheeks + nostrils
  px(ctx, 8, 17 + b, 2, 2, blush);
  px(ctx, 22, 17 + b, 2, 2, blush);
  px(ctx, 12, 15 + b, 1, 1, d);
  px(ctx, 18, 15 + b, 1, 1, d);

  // Mouth opens while the pilot talks
  if (mouthOpen > 0.35) {
    px(ctx, 10, 18 + b, 12, 3, '#0b171f');
    px(ctx, 12, 20 + b, 8, 2, '#ffcf98'); // tongue
    px(ctx, 10, 18 + b, 12, 1, d);
  } else {
    px(ctx, 9, 18 + b, 14, 2, d);
    px(ctx, 10, 18 + b, 2, 1, belly);
  }

  // Chin belly patch
  px(ctx, 10, 25 + b, 12, 2, belly);

  if (speaker === 'slippy') {
    // Slippy: visor strap + flight goggles + comm headset
    px(ctx, 7, 4 + b, 18, 2, '#16242c');
    px(ctx, 9, 6 + b, 4, 1, d); px(ctx, 9, 11 + b, 4, 1, d);
    px(ctx, 8, 7 + b, 1, 4, d); px(ctx, 13, 7 + b, 1, 4, d);
    px(ctx, 20, 6 + b, 4, 1, d); px(ctx, 20, 11 + b, 4, 1, d);
    px(ctx, 19, 7 + b, 1, 4, d); px(ctx, 24, 7 + b, 1, 4, d);
    if (!blink) {
      px(ctx, 9, 7 + b, 4, 1, '#48b8e4');
      px(ctx, 20, 7 + b, 4, 1, '#48b8e4');
    }
    px(ctx, 24, 9 + b, 3, 5, '#16242c');   // comm ear unit
    px(ctx, 25, 10 + b, 1, 2, '#70e0ff');
    px(ctx, 26, 5 + b, 1, 4, '#16242c');   // antenna
    px(ctx, 23, 14 + b, 2, 1, '#16242c');  // mic boom
    px(ctx, 12, 4 + b, 1, 1, '#70e0ff');
  } else if (speaker === 'toadsworth') {
    // Toadsworth: top hat + gold band + crimson feather, monocle, mustache, bow tie
    px(ctx, 10, 2 + b, 14, 5, '#141820');
    px(ctx, 8, 7 + b, 18, 2, '#141820');
    px(ctx, 11, 6 + b, 12, 1, '#f5c13c');
    px(ctx, 19, 1 + b, 2, 3, '#c6202c');
    px(ctx, 9, 6 + b, 4, 1, '#f5c13c');
    px(ctx, 9, 11 + b, 4, 1, '#f5c13c');
    px(ctx, 8, 7 + b, 1, 4, '#f5c13c');
    px(ctx, 13, 7 + b, 1, 4, '#f5c13c');
    px(ctx, 6, 12 + b, 1, 2, '#f5c13c');
    px(ctx, 6, 14 + b, 1, 1, '#c22020');
    px(ctx, 10, 21 + b, 13, 2, '#5f4626'); // mustache
    px(ctx, 10, 21 + b, 13, 1, '#8a6a3a');
    px(ctx, 12, 27 + b, 3, 3, '#f5c13c'); // bow tie
    px(ctx, 18, 27 + b, 3, 3, '#f5c13c');
    px(ctx, 15, 28 + b, 3, 2, '#ffe97a');
  } else {
    // Lily: flower crown, eyelashes, ribbon bow
    px(ctx, 8, 2 + b, 5, 5, '#ffe4ef');
    px(ctx, 14, 1 + b, 5, 5, '#ffd6e9');
    px(ctx, 21, 2 + b, 4, 4, '#ffe4ef');
    px(ctx, 15, 4 + b, 2, 2, '#ffde5b');
    px(ctx, 12, 5 + b, 1, 1, '#ffde5b');
    px(ctx, 13, 7 + b, 1, 1, '#8de05b');
    px(ctx, 8, 5 + b, 1, 1, d);
    px(ctx, 13, 5 + b, 1, 1, d);
    px(ctx, 19, 5 + b, 1, 1, d);
    px(ctx, 24, 5 + b, 1, 1, d);
    px(ctx, 12, 27 + b, 3, 3, '#ff7ac6'); // ribbon bow
    px(ctx, 18, 27 + b, 3, 3, '#ff7ac6');
    px(ctx, 15, 28 + b, 2, 2, '#ffe0eb');
    px(ctx, 25, 17 + b, 1, 1, '#ffe0eb');
  }
}

// ---------------------------------------------------------------------------
// Game
// ---------------------------------------------------------------------------
class Game {
  constructor() {
    this.container = document.getElementById('game-canvas');

    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1); // 16-bit pixel look + low overhead
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setClearColor(0x06101c, 1);
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x06101c);
    this.scene.fog = new THREE.FogExp2(0x06101c, 0.0042);

    this.scene.add(new THREE.HemisphereLight(0x9ddcff, 0x18293c, 1.04));
    const sun = new THREE.DirectionalLight(0xffffff, 0.95);
    sun.position.set(8, 18, 10);
    this.scene.add(sun);

    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 900);

    // Persistent scenery: ocean waves, islands, starfield, tunnel boundary guides
    this.oceanMesh = E.buildOcean(STAGE.length, STAGE.oceanY);
    this.scene.add(this.oceanMesh);
    this.scene.add(E.buildIslands(STAGE.oceanY, STAGE.length));
    this.starfield = E.buildStarfield(680);
    this.scene.add(this.starfield);
    this.scene.add(E.buildTunnelGuides(STAGE.bounds, STAGE.length));

    // Player craft: Ribbit-Wing
    this.ship = E.buildRibbitWing();
    this.shipGroup = this.ship.group;
    this.shipGroup.scale.setScalar(0.86);
    this.scene.add(this.shipGroup);

    // Shared bolt / particle resources
    this.particleGeo = E.tetraGeo;
    this.particleMats = new Map();
    this.playerBoltGeo = E.conePlusZ(0.16, 1.35, 4);
    this.playerBoltMats = { 1: E.glowMat(0x7aff3a), 2: E.glowMat(0xaaff45), 3: E.glowMat(0xd6ff72) };
    this.enemyBoltGeo = E.conePlusZ(0.15, 1.2, 4);
    this.enemyBoltMats = {
      bogey: E.glowMat(0xff5a30),
      turret: E.glowMat(0xff3f92),
      boss: E.glowMat(0xff4c38),
      core: E.glowMat(0xf83fd8)
    };
    this.homingGeo = E.icoGeo;
    this.homingMat = E.glowMat(0xff6cff);

    // DOM elements
    const el = {
      titleOverlay: document.getElementById('titleOverlay'),
      titleBtn: document.getElementById('titleStartBtn'),
      tallyOverlay: document.getElementById('tallyOverlay'),
      tallyRestart: document.getElementById('tallyRestart'),
      gameoverOverlay: document.getElementById('gameoverOverlay'),
      gameoverRestart: document.getElementById('gameoverRestart'),
      hud: document.getElementById('hud'),
      wingmen: document.getElementById('wingmen'),
      bossbar: document.getElementById('bossbar'),
      commBox: document.getElementById('comm'),
      flash: document.getElementById('flash'),
      shieldVal: document.getElementById('shieldVal'),
      shieldFill: document.getElementById('shieldFill'),
      boostVal: document.getElementById('boostVal'),
      boostFill: document.getElementById('boostFill'),
      novaVal: document.getElementById('novaVal'),
      scoreVal: document.getElementById('scoreVal'),
      comboVal: document.getElementById('comboVal'),
      multVal: document.getElementById('multVal'),
      laserVal: document.getElementById('laserVal'),
      invertVal: document.getElementById('invertVal'),
      muteVal: document.getElementById('muteVal'),
      stageName: document.getElementById('stageName'),
      progressVal: document.getElementById('progressVal'),
      bossHpFill: document.getElementById('bossHpFill'),
      bossHpVal: document.getElementById('bossHpVal'),
      bossPhaseVal: document.getElementById('bossPhaseVal'),
      wingVals: [document.getElementById('wing0Val'), document.getElementById('wing1Val'), document.getElementById('wing2Val')],
      wingFills: [document.getElementById('wing0Fill'), document.getElementById('wing1Fill'), document.getElementById('wing2Fill')],
      wingStats: [document.getElementById('wing0Stat'), document.getElementById('wing1Stat'), document.getElementById('wing2Stat')],
      portraitCanvas: document.getElementById('portraitCanvas'),
      commName: document.getElementById('commName'),
      commText: document.getElementById('commText'),
      tallyScore: document.getElementById('tallyScore'),
      tallySub: document.getElementById('tallySub'),
      tallyBogeys: document.getElementById('tallyBogeys'),
      tallyMines: document.getElementById('tallyMines'),
      tallyTurrets: document.getElementById('tallyTurrets'),
      tallyTowers: document.getElementById('tallyTowers'),
      tallyRocks: document.getElementById('tallyRocks'),
      tallyRings: document.getElementById('tallyRings'),
      tallyGates: document.getElementById('tallyGates'),
      tallyAccuracy: document.getElementById('tallyAccuracy'),
      tallyShield: document.getElementById('tallyShield'),
      tallyNova: document.getElementById('tallyNova'),
      tallyBonus: document.getElementById('tallyBonus'),
      tallyTime: document.getElementById('tallyTime'),
      gameoverScore: document.getElementById('gameoverScore'),
      gameoverBogeys: document.getElementById('gameoverBogeys'),
      gameoverTime: document.getElementById('gameoverTime')
    };
    el.portraitCtx = el.portraitCanvas.getContext('2d');
    this.el = el;

    this.audio = audio;
    this.keys = new Set();
    this.invertY = false;
    this.globalTime = 0;
    this.playerPos = new THREE.Vector3();
    this.state = 'title';
    this.camBank = 0;

    // Input listeners
    window.addEventListener('keydown', e => this.onKeyDown(e));
    window.addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
    window.addEventListener('resize', () => this.onResize());

    el.titleBtn.addEventListener('click', () => this.requestStart());
    el.tallyRestart.addEventListener('click', () => this.requestStart());
    el.gameoverRestart.addEventListener('click', () => this.requestStart());

    // Start in title screen idle
    this.resetStage();

    this.lastTime = performance.now();
    const loop = now => {
      const dt = Math.min(0.05, Math.max(0, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.update(dt);
      this.renderer.render(this.scene, this.camera);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  onResize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // -----------------------------------------------------------------------
  // Stage lifecycle
  // -----------------------------------------------------------------------
  clearDynamicEntities() {
    if (this.dynamicRoot) this.scene.remove(this.dynamicRoot);
    this.dynamicRoot = new THREE.Group();
    this.scene.add(this.dynamicRoot);
    this.gates = [];
    this.rings = [];
    this.bogeys = [];
    this.mines = [];
    this.turrets = [];
    this.towers = [];
    this.rockClusters = [];
    this.boss = null;
    this.bossSpawned = false;
    this.playerBolts = [];
    this.enemyBolts = [];
    this.particles = [];
    this.debris = [];
    this.shockwaves = [];
  }

  resetStage() {
    this.clearDynamicEntities();
    this.spawned = new Array(STAGE.spawns.length).fill(false);
    this.shotsHit = [];
    this.saidFlags = new Set();
    this.commQueue = [];
    this.commActive = null;
    this.stageTime = 0;
    this.stats = {
      shots: 0, hits: 0, bogeys: 0, mines: 0, turrets: 0, towers: 0, rocks: 0, rings: 0,
      goldRings: 0, laserRings: 0, gates: 0, novasUsed: 0,
      bossTurrets: 0, bossCores: 0, bossBonus: 0,
      rolls: 0, deflects: 0, homingDown: 0
    };
    this.wingmen = [100, 100, 100];
    this.player = {
      x: 0, y: 1.2, z: STAGE.startZ,
      vx: 0, vy: 0,
      speed: STAGE.baseSpeed,
      thruster: 100,
      shields: 100,
      novaCount: 3,
      laserLevel: 1,
      score: 0,
      combo: 0,
      comboTimer: 0,
      multiplier: 1,
      rollTimer: 0,
      rollAngle: 0,
      fireTimer: 0,
      boostActive: false,
      brakeActive: false
    };
    this.prevZ = STAGE.startZ;
    this.lastTap = {};
    this.alarmTimer = 0;
    this.bogeyWaveCount = 0;
    this.bossDefeatTimer = 0;
    this.camBank = 0;

    this.shipGroup.visible = true;
    this.shipGroup.position.set(0, 1.2, STAGE.startZ);
    this.shipGroup.rotation.set(0, 0, 0);
    this.shipGroup.scale.setScalar(0.86);
    this.ship.wingL.rotation.z = 0;
    this.ship.wingR.rotation.z = 0;

    this.camera.position.set(0, 2.8, STAGE.startZ - 7.6);
    this.camera.rotation.set(0, 0, 0);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(0, 0.8, STAGE.startZ + 15);

    this.el.commBox.classList.add('hidden');
    this.el.bossbar.classList.add('hidden');
  }

  requestStart() {
    audio.init(); // user gesture unlocks AudioContext
    if (this.state === 'title' || this.state === 'tally' || this.state === 'gameover') {
      this.resetStage();
      this.startPlaying();
    }
  }

  startPlaying() {
    this.state = 'playing';
    this.stageTime = 0;

    this.el.titleOverlay.classList.add('hidden');
    this.el.tallyOverlay.classList.add('hidden');
    this.el.gameoverOverlay.classList.add('hidden');

    this.el.hud.classList.remove('hidden');
    this.el.wingmen.classList.remove('hidden');
    this.el.bossbar.classList.add('hidden');
    this.el.commBox.classList.add('hidden');
    this.el.flash.style.opacity = '0';

    this.el.stageName.textContent = STAGE.name;

    audio.startMusic();
    audio.startJingle();
    this.updateToggleLabels();
    this.updateUI();

    // Opening radio call
    const line = STAGE.comms.start;
    this.say(line[0], line[1]);
  }

  triggerGameOver() {
    if (this.state === 'gameover') return;
    this.state = 'gameover';
    audio.stopMusic();
    audio.gameOver();

    this.clearDynamicEntities();
    const pos = new THREE.Vector3(this.player.x, this.player.y, this.player.z);
    this.spawnBurst(pos, 0xffdcae, 14, 0.55, 1.2, 2.4, 4.0);
    this.spawnBurst(pos, 0x7fe65a, 8, 0.4, 1.0, 1.8, 3.2);
    this.flashScreen('#ffdfbe', 0.65);

    this.shipGroup.visible = false;

    this.el.hud.classList.add('hidden');
    this.el.wingmen.classList.add('hidden');
    this.el.bossbar.classList.add('hidden');
    this.el.commBox.classList.add('hidden');
    this.el.tallyOverlay.classList.add('hidden');
    this.el.gameoverOverlay.classList.remove('hidden');
    this.commActive = null;
    this.commQueue = [];

    this.setTextCached(this.el.gameoverScore, String(this.player.score));
    this.setTextCached(this.el.gameoverBogeys, String(this.stats.bogeys));
    this.setTextCached(this.el.gameoverTime, formatTime(this.stageTime));
  }

  enterTally() {
    if (this.state === 'tally') return;
    this.state = 'tally';
    audio.stopMusic();
    audio.stageClear();

    this.el.hud.classList.add('hidden');
    this.el.wingmen.classList.add('hidden');
    this.el.bossbar.classList.add('hidden');
    this.el.commBox.classList.add('hidden');
    this.el.gameoverOverlay.classList.add('hidden');
    this.commActive = null;
    this.commQueue = [];

    const s = this.stats;
    const acc = s.shots > 0 ? Math.round((s.hits / s.shots) * 100) : 0;

    this.setTextCached(this.el.tallyScore, String(this.player.score));
    this.setTextCached(this.el.tallyBogeys, String(s.bogeys));
    this.setTextCached(this.el.tallyMines, String(s.mines));
    this.setTextCached(this.el.tallyTurrets, String(s.turrets));
    this.setTextCached(this.el.tallyTowers, String(s.towers));
    this.setTextCached(this.el.tallyRocks, String(s.rocks));
    this.setTextCached(this.el.tallyRings, `${s.goldRings} GOLD / ${s.laserRings} LASER`);
    this.setTextCached(this.el.tallyGates, `${s.gates} CLEARED`);
    this.setTextCached(this.el.tallyAccuracy, `${acc}% (${s.hits}/${s.shots})`);
    this.setTextCached(this.el.tallyShield, `${Math.round(this.player.shields)}%`);
    this.setTextCached(this.el.tallyNova, `${s.novasUsed} USED / ${this.player.novaCount} LEFT`);
    this.setTextCached(this.el.tallyBonus, String(s.bossBonus));
    this.setTextCached(this.el.tallyTime, formatTime(this.stageTime));

    this.el.tallyOverlay.classList.remove('hidden');
  }

  // -----------------------------------------------------------------------
  // Keyboard
  // -----------------------------------------------------------------------
  onKeyDown(e) {
    const k = e.key.toLowerCase();
    if (k === ' ' || k === 'arrowup' || k === 'arrowdown' || k === 'arrowleft' || k === 'arrowright') {
      e.preventDefault();
    }
    if (e.repeat) return; // hold keys are tracked via keyup; repeat events ignored

    // Global toggles
    if (k === 'i') {
      this.invertY = !this.invertY;
      this.updateToggleLabels();
      return;
    }
    if (k === 'm') {
      audio.toggleMute();
      this.updateToggleLabels();
      return;
    }

    this.keys.add(k);

    if (this.state === 'title' || this.state === 'tally' || this.state === 'gameover') {
      if (k === 'enter' || k === ' ' || k === 'j') this.requestStart();
      return;
    }
    if (this.state !== 'playing') return;

    // Barrel roll: Shift, or double-tap Q/E or Z/X
    if (k === 'shift') {
      this.triggerRoll();
    } else if (ROLL_TAP_KEYS.has(k)) {
      const now = performance.now();
      if (this.lastTap[k] && now - this.lastTap[k] < ROLL_TAP_WINDOW) {
        this.lastTap[k] = 0;
        this.triggerRoll();
      } else {
        this.lastTap[k] = now;
      }
    }

    // Nova Bomb
    if (k === 'b' || k === 'k') this.doNovaBomb();

    // Immediate fire response; holding Space/J auto-fires in updatePlayerInput
    if (k === ' ' || k === 'j') this.fireShot();
  }

  triggerRoll() {
    if (this.state !== 'playing') return;
    if (this.player.rollTimer > 0) return;
    this.player.rollTimer = ROLL_DURATION;
    this.player.rollAngle = 0;
    this.stats.rolls++;
    audio.barrelRoll();
    this.spawnBurst(new THREE.Vector3(this.player.x, this.player.y, this.player.z), 0x9ff5ff, 5, 0.22, 0.5, 0.9, 1.4);
  }

  // -----------------------------------------------------------------------
  // UI helpers
  // -----------------------------------------------------------------------
  setTextCached(node, value) {
    if (node.__txt !== value) {
      node.textContent = value;
      node.__txt = value;
    }
  }

  setFillCached(node, pct) {
    const v = Math.round(clamp(pct, 0, 100));
    const s = v + '%';
    if (node.__w !== s) {
      node.style.width = s;
      node.__w = s;
    }
  }

  updateToggleLabels() {
    this.setTextCached(this.el.invertVal, this.invertY ? 'ON' : 'OFF');
    this.setTextCached(this.el.muteVal, audio.muted ? 'OFF' : 'ON');
  }

  flashScreen(color, opacity) {
    const f = this.el.flash;
    f.style.transition = 'none';
    f.style.background = color;
    f.style.opacity = String(opacity);
    setTimeout(() => {
      f.style.transition = 'opacity 0.26s ease';
      f.style.opacity = '0';
    }, 30);
  }

  updateUI() {
    if (this.state !== 'playing') return;
    const el = this.el;
    const p = this.player;

    this.setTextCached(el.shieldVal, String(Math.max(0, Math.round(p.shields))));
    this.setFillCached(el.shieldFill, p.shields);
    el.shieldFill.className = 'fill' + (p.shields <= 30 ? ' crit' : p.shields <= 55 ? ' warn' : '');

    this.setTextCached(el.boostVal, String(Math.round(p.thruster)));
    this.setFillCached(el.boostFill, p.thruster);
    el.boostFill.className = 'fill thrust';

    this.setTextCached(el.novaVal, String(p.novaCount));
    this.setTextCached(el.scoreVal, String(p.score));
    this.setTextCached(el.comboVal, String(p.combo));
    this.setTextCached(el.multVal, 'x' + p.multiplier);
    this.setTextCached(el.laserVal, STAGE.laserNames[p.laserLevel]);
    this.setTextCached(el.stageName, STAGE.name);
    this.setTextCached(el.progressVal, clamp(Math.round((p.z / STAGE.length) * 100), 0, 100) + '%');

    for (let i = 0; i < 3; i++) {
      const v = clamp(this.wingmen[i], 0, 100);
      this.setTextCached(el.wingVals[i], Math.round(v) + '%');
      this.setFillCached(el.wingFills[i], v);
      el.wingFills[i].className = 'fill' + (v <= 30 ? ' crit' : v <= 60 ? ' warn' : '');
      const status = v >= 60 ? 'OK' : v > 0 ? 'ALERT' : 'DOWN';
      const color = v >= 60 ? '#3ff27c' : v > 0 ? '#ffcf4a' : '#ff7b58';
      this.setTextCached(el.wingStats[i], status);
      if (el.wingStats[i].__color !== color) {
        el.wingStats[i].style.color = color;
        el.wingStats[i].__color = color;
      }
    }

    if (this.boss) {
      el.bossbar.classList.remove('hidden');
      el.bossHpFill.className = 'fill boss-fill';
      this.setFillCached(el.bossHpFill, (Math.max(0, this.boss.hp) / this.boss.maxHp) * 100);
      this.setTextCached(el.bossHpVal, `${Math.max(0, Math.round(this.boss.hp))} / ${this.boss.maxHp}`);
      this.setTextCached(el.bossPhaseVal, `PHASE ${this.boss.phase} / 3`);
    } else if (!el.bossbar.classList.contains('hidden')) {
      el.bossbar.classList.add('hidden');
    }

    this.updateToggleLabels();
  }

  // -----------------------------------------------------------------------
  // Radio comms / portrait box
  // -----------------------------------------------------------------------
  say(speaker, text) {
    if (!text) return;
    if (this.commActive && this.commActive.text === text) return;
    if (this.commQueue.some(item => item.text === text)) return;
    if (this.commQueue.length >= 10) return;
    this.commQueue.push({ speaker, text });
  }

  sayOnce(key, speaker, text) {
    if (this.saidFlags.has(key)) return;
    this.saidFlags.add(key);
    this.say(speaker, text);
  }

  updateComms(dt) {
    if (!this.commActive) {
      if (this.commQueue.length === 0) return;
      this.commActive = this.commQueue.shift();
      this.commActive.shown = 0;
      this.commActive.typeTimer = 0;
      this.commActive.hold = 0;
      this.el.commBox.classList.remove('hidden');
      const c = this.commActive;
      this.el.commName.textContent = c.speaker.toUpperCase();
      this.el.commName.style.color = SPEAKER_COLOR[c.speaker] || '#ffcf5c';
      this.el.commText.textContent = '';
    }

    const c = this.commActive;
    if (c.shown < c.text.length) {
      c.typeTimer += dt;
      while (c.typeTimer >= 0.03 && c.shown < c.text.length) {
        c.typeTimer -= 0.03;
        c.shown++;
        this.el.commText.textContent = c.text.slice(0, c.shown);
        if (c.shown % 2 === 0) audio.radioBlip(SPEAKER_FREQ[c.speaker] || 900);
      }
      c.hold = 0;
    } else {
      c.hold += dt;
      if (c.hold > 2.7) {
        this.commActive = null;
        this.el.commBox.classList.add('hidden');
      }
    }

    if (this.commActive) {
      const idx = SPEAKER_INDEX[c.speaker] || 0;
      const period = [2.1, 2.6, 1.85][idx];
      const blink = ((this.globalTime + idx * 0.37) % period) < 0.14;
      const typing = c.shown < c.text.length;
      const mouthOpen = typing ? 0.62 + 0.38 * Math.sin(this.globalTime * 14 + idx) : 0.12;
      drawFrogPortrait(this.el.portraitCtx, c.speaker, this.globalTime, blink, mouthOpen, idx);
    }
  }

  // -----------------------------------------------------------------------
  // Particles / Nova shockwaves
  // -----------------------------------------------------------------------
  particleMat(color) {
    if (!this.particleMats.has(color)) {
      this.particleMats.set(color, E.glowMat(color));
    }
    return this.particleMats.get(color);
  }

  spawnBurst(pos, color, count = 7, size = 0.34, life = 0.75, spread = 1.0, speed = 2.4) {
    const mat = this.particleMat(color);
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.scale.setScalar(size);
      mesh.position.copy(pos);
      // spread offset
      mesh.position.x += rand(-spread, spread) * 0.45;
      mesh.position.y += rand(-spread, spread) * 0.45;
      mesh.position.z += rand(-spread, spread) * 0.45;
      mesh.rotation.set(rand(0, 6.28), rand(0, 6.28), rand(0, 6.28));
      // random outward velocity
      const theta = rand(0, 6.28);
      const phi = Math.acos(rand(-1, 1));
      const v = rand(speed * 0.45, speed * 1.3);
      const dir = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta),
        Math.sin(phi) * Math.sin(theta),
        Math.cos(phi)
      );
      this.dynamicRoot.add(mesh);
      this.particles.push({ mesh, vel: dir.multiplyScalar(v), life, maxLife: life, size });
    }
  }

  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.dynamicRoot.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.mesh.position.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(Math.max(0, 1 - dt * 0.4));
      const frac = clamp(p.life / p.maxLife, 0, 1);
      p.mesh.scale.setScalar(p.size * frac);
      p.mesh.rotation.z += dt * 4;
      p.mesh.rotation.x += dt * 2.6;
    }
  }


  randomUnitDir() {
    const theta = rand(0, 6.28);
    const phi = Math.acos(rand(-1, 1));
    return new THREE.Vector3(
      Math.sin(phi) * Math.cos(theta),
      Math.sin(phi) * Math.sin(theta),
      Math.cos(phi)
    );
  }

  spawnDebrisMesh(mesh, pos, vel, spin, life, gravity = 3.0) {
    mesh.position.copy(pos);
    mesh.rotation.set(rand(0, 6.28), rand(0, 6.28), rand(0, 6.28));
    this.dynamicRoot.add(mesh);
    this.debris.push({
      mesh, vel, spin, life, maxLife: life, gravity,
      baseScale: mesh.scale.clone()
    });
  }

  updateDebris(dt) {
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.life -= dt;
      if (d.life <= 0) {
        this.dynamicRoot.remove(d.mesh);
        this.debris.splice(i, 1);
        continue;
      }
      d.mesh.position.addScaledVector(d.vel, dt);
      d.vel.y -= d.gravity * dt;
      d.vel.multiplyScalar(Math.max(0, 1 - dt * 0.08));
      d.mesh.rotation.x += d.spin.x * dt;
      d.mesh.rotation.y += d.spin.y * dt;
      d.mesh.rotation.z += d.spin.z * dt;
      const frac = clamp(d.life / d.maxLife, 0, 1);
      d.mesh.scale.copy(d.baseScale).multiplyScalar(0.55 + 0.45 * frac);
    }
  }

  spawnTowerDebris(tower) {
    for (let k = 0; k < tower.segments.length; k++) {
      const s = tower.segments[k];
      const sp = tower.segPositions[k];
      const pos = sp ? new THREE.Vector3(sp.x, sp.y, sp.z) : tower.basePos.clone();
      const mesh = new THREE.Mesh(s.geometry, s.material);
      mesh.scale.copy(s.baseScale);
      const vel = this.randomUnitDir().multiplyScalar(rand(2.6, 6.2));
      vel.x += tower.fallDir * rand(0.4, 1.4); // bias chunks toward the topple side
      const spin = new THREE.Vector3(
        rand(4.5, 9.0) * (k % 2 === 0 ? -1 : 1),
        rand(4.5, 9.0) * (k % 2 === 0 ? 1 : -1),
        rand(5.5, 11.0) * (k % 2 === 0 ? -1 : 1)
      );
      this.spawnDebrisMesh(mesh, pos, vel, spin, rand(1.4, 2.2), 3.2);
    }
    // Amber crown beacon shard
    const crownSp = tower.segPositions[tower.segments.length];
    const crownPos = crownSp
      ? new THREE.Vector3(crownSp.x, crownSp.y, crownSp.z)
      : tower.basePos.clone();
    const crownMesh = new THREE.Mesh(E.octaGeo, tower.crownMat);
    crownMesh.scale.setScalar(0.78);
    const crownVel = this.randomUnitDir().multiplyScalar(rand(3.0, 5.0));
    crownVel.y += rand(1.0, 2.2);
    const crownSpin = new THREE.Vector3(rand(6, 11), rand(6, 11), rand(6, 11));
    this.spawnDebrisMesh(crownMesh, crownPos, crownVel, crownSpin, rand(1.1, 1.7), 2.6);
  }

  spawnRockDebris(cluster) {
    // Large boulder chunks
    for (const r of cluster.rocks) {
      const mesh = new THREE.Mesh(r.mesh.geometry, r.mesh.material);
      mesh.scale.copy(r.baseScale);
      const pos = cluster.center.clone().add(r.mesh.position);
      const vel = this.randomUnitDir().multiplyScalar(rand(2.4, 5.8));
      vel.y += rand(0.3, 1.2);
      const spin = new THREE.Vector3(
        rand(4.0, 10.0) * (Math.random() < 0.5 ? -1 : 1),
        rand(4.0, 10.0) * (Math.random() < 0.5 ? -1 : 1),
        rand(4.5, 11.0) * (Math.random() < 0.5 ? -1 : 1)
      );
      this.spawnDebrisMesh(mesh, pos, vel, spin, rand(1.3, 1.9), 3.0);
    }
    // Spinning shard fragments bursting outward
    const geos = [E.tetraGeo, E.octaGeo, E.icoGeo];
    for (let i = 0; i < 12; i++) {
      const mesh = new THREE.Mesh(geos[i % geos.length], cluster.materials[i % cluster.materials.length]);
      const sz = rand(0.22, 0.52);
      mesh.scale.set(sz, sz * rand(0.7, 1.15), sz * rand(0.85, 1.1));
      const pos = cluster.center.clone().add(new THREE.Vector3(
        rand(-cluster.radius * 0.7, cluster.radius * 0.7),
        rand(-1.1, 1.2),
        rand(-cluster.radius * 0.7, cluster.radius * 0.7)
      ));
      const vel = this.randomUnitDir().multiplyScalar(rand(3.2, 8.2));
      vel.y += rand(0.2, 1.4);
      const spin = new THREE.Vector3(
        rand(5.0, 13.0) * (Math.random() < 0.5 ? -1 : 1),
        rand(5.0, 13.0) * (Math.random() < 0.5 ? -1 : 1),
        rand(6.0, 14.0) * (Math.random() < 0.5 ? -1 : 1)
      );
      this.spawnDebrisMesh(mesh, pos, vel, spin, rand(1.0, 1.6), 3.0);
    }
  }

  doNovaBomb() {
    if (this.state !== 'playing' || this.player.novaCount <= 0) return;
    const p = this.player;
    p.novaCount--;
    this.stats.novasUsed++;
    audio.novaBomb();
    this.flashScreen('#cdf6ff', 0.55);

    const center = new THREE.Vector3(p.x, p.y, p.z);

    // Expanding shockwave ring
    const shockMat = new THREE.MeshBasicMaterial({
      color: 0xc8f5ff, transparent: true, opacity: 0.85, fog: false, depthWrite: false
    });
    const shockMesh = new THREE.Mesh(new THREE.TorusGeometry(1, 0.08, 3, 10), shockMat);
    shockMesh.position.copy(center);
    shockMesh.rotation.z = rand(0, 6.28);
    this.dynamicRoot.add(shockMesh);
    this.shockwaves.push({ mesh: shockMesh, mat: shockMat, age: 0, maxAge: NOVA_DURATION, radius: 34 });

    // Clear bogey squadrons
    for (const b of this.bogeys) {
      if (b.alive && distVec(b.mesh.group.position, center) <= NOVA_RADIUS) {
        this.registerHit();
        this.addScore(40);
        this.killBogey(b);
      }
    }
    // Clear space mines
    for (const m of this.mines) {
      if (m.alive && distVec(m.mesh.group.position, center) <= NOVA_RADIUS) {
        this.registerHit();
        this.addScore(40);
        this.killMine(m);
      }
    }
    // Clear ground turrets
    for (const tr of this.turrets) {
      if (tr.alive && distVec(tr.posVector, center) <= NOVA_RADIUS) {
        this.registerHit();
        this.addScore(45);
        this.damageTurret(tr, 28);
      }
    }
    // Topple towers caught in the shockwave
    for (const tw of this.towers) {
      if (tw.alive && distVec(tw.aimPos, center) <= NOVA_RADIUS) {
        this.registerHit();
        this.addScore(45);
        this.damageTower(tw, 28, true);
      }
    }
    // Shatter rock clusters caught in the shockwave
    for (const rc of this.rockClusters) {
      if (rc.alive && distVec(rc.center, center) <= NOVA_RADIUS) {
        this.registerHit();
        this.addScore(40);
        this.damageRockCluster(rc, 28);
      }
    }
    // Damage boss turrets / exposed cores within blast radius
    if (this.boss && this.boss.alive) {
      for (const tr of this.boss.turrets) {
        if (tr.alive && distVec(tr.worldPos, center) <= NOVA_RADIUS) {
          this.registerHit();
          this.addScore(45);
          this.damageBossTurret(tr, 30);
        }
      }
      if (this.boss && this.boss.alive && this.boss.phase >= 2) {
        for (const c of this.boss.cores) {
          if (c.alive && distVec(c.worldPos, center) <= NOVA_RADIUS) {
            this.registerHit();
            this.addScore(45);
            this.damageBossCore(c, 30);
          }
        }
      }
    }

    // Screen-clearing: vaporize every enemy bolt currently in flight
    for (let i = this.enemyBolts.length - 1; i >= 0; i--) {
      const b = this.enemyBolts[i];
      this.dynamicRoot.remove(b.mesh);
      this.enemyBolts.splice(i, 1);
    }

    this.say('lily', STAGE.comms.novaHint[1]);
  }

  updateShockwaves(dt) {
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.age += dt;
      const frac = clamp(s.age / s.maxAge, 0, 1);
      const scale = 1 + (s.radius - 1) * frac;
      s.mesh.scale.set(scale, scale, 1);
      s.mesh.rotation.z += dt * 1.2;
      s.mesh.rotation.x = Math.sin(this.globalTime * 3) * 0.15;
      s.mat.opacity = 0.85 * (1 - frac);
      if (s.age >= s.maxAge) {
        this.dynamicRoot.remove(s.mesh);
        s.mat.dispose();
        this.shockwaves.splice(i, 1);
      }
    }
  }

  // -----------------------------------------------------------------------
  // Scoring
  // -----------------------------------------------------------------------
  registerHit() {
    const p = this.player;
    p.combo++;
    p.comboTimer = 3.0;
    p.multiplier = Math.min(4, 1 + Math.floor(p.combo / 10));
  }

  addScore(base) {
    this.player.score += Math.round(base * this.player.multiplier);
  }

  markShotHit(shotIdx) {
    if (shotIdx >= 0 && shotIdx < this.shotsHit.length && !this.shotsHit[shotIdx]) {
      this.shotsHit[shotIdx] = true;
      this.stats.hits++;
    }
  }

  updateCombo(dt) {
    const p = this.player;
    if (p.comboTimer > 0) {
      p.comboTimer -= dt;
      if (p.comboTimer <= 0) {
        p.combo = 0;
        p.multiplier = 1;
      }
    }
  }

  // -----------------------------------------------------------------------
  // Player update: steering, bounds, boost/brake thruster, Z advance
  // -----------------------------------------------------------------------
  updatePlayer(dt) {
    const p = this.player;
    const keys = this.keys;
    const b = STAGE.bounds;

    // Screen-right is world -X because the chase camera looks along +Z; flipping
    // the axis makes A / ArrowLeft steer left on screen and D / ArrowRight steer right.
    const ix = ((keys.has('arrowleft') || keys.has('a')) ? 1 : 0) -
               ((keys.has('arrowright') || keys.has('d')) ? 1 : 0);
    let iy = ((keys.has('arrowup') || keys.has('w')) ? 1 : 0) -
             ((keys.has('arrowdown') || keys.has('s')) ? 1 : 0);
    if (this.invertY) iy = -iy;

    const accel = 1 - Math.exp(-dt * 8);
    p.vx = lerp(p.vx, ix * MAX_LAT_SPEED, accel);
    p.vy = lerp(p.vy, iy * MAX_LAT_SPEED * 0.85, accel);

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Bounded 3D flight tunnel
    if (p.x > b.x) { p.x = b.x; p.vx = 0; }
    else if (p.x < -b.x) { p.x = -b.x; p.vx = 0; }
    if (p.y > b.yMax) { p.y = b.yMax; p.vy = 0; }
    else if (p.y < b.yMin) { p.y = b.yMin; p.vy = 0; }

    // Boost / Brake thruster meter
    const boostKey = keys.has('e') || keys.has('r');
    const brakeKey = keys.has('c') || keys.has('f');
    let speed = STAGE.baseSpeed;
    p.boostActive = false;
    p.brakeActive = false;

    if (brakeKey) {
      p.brakeActive = true;
      speed *= 0.52;
      p.thruster = Math.min(100, p.thruster + 22 * dt);
    } else if (boostKey && p.thruster > 0) {
      p.boostActive = true;
      speed *= 1.7;
      p.thruster = Math.max(0, p.thruster - 22 * dt);
      if (p.thruster <= 0) {
        p.thruster = 0;
        p.boostActive = false;
        speed = STAGE.baseSpeed;
      }
    } else if (!boostKey) {
      p.thruster = Math.min(100, p.thruster + 7 * dt);
    }

    p.speed = speed;
    p.prevZ = p.z;
    p.z += speed * dt;

    // Boss arena clamp — player can't fly through the carrier while it's alive
    if (this.boss && this.boss.alive) {
      const cap = this.boss.centerZ - STAGE.boss.clampOffset;
      if (p.z > cap) p.z = cap;
    }

    // Fire timer decay + auto-fire while Space/J is held
    p.fireTimer = Math.max(0, p.fireTimer - dt);
    if (keys.has(' ') || keys.has('j')) this.fireShot();
  }

  // -----------------------------------------------------------------------
  // Aim assist: nearest target ahead inside the firing cone
  // -----------------------------------------------------------------------
  findAutoTarget() {
    const px = this.player.x, py = this.player.y, pz = this.player.z;
    let best = null;
    let bestD = Infinity;

    const consider = (pos) => {
      if (!pos) return;
      const dx = pos.x - px, dy = pos.y - py, dz = pos.z - pz;
      if (dz < 0.5) return;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (dist > 62) return;
      if (dz / dist < 0.5) return; // ~60° forward cone
      if (dist < bestD) {
        bestD = dist;
        best = { pos };
      }
    };

    for (const bg of this.bogeys) if (bg.alive) consider(bg.mesh.group.position);
    for (const m of this.mines) if (m.alive) consider(m.mesh.group.position);
    for (const tr of this.turrets) if (tr.alive) consider(tr.posVector);
    for (const tw of this.towers) if (tw.alive) consider(tw.aimPos);
    for (const rc of this.rockClusters) if (rc.alive) consider(rc.center);
    if (this.boss && this.boss.alive) {
      for (const tr of this.boss.turrets) if (tr.alive) consider(tr.worldPos);
      if (this.boss.phase >= 2) {
        for (const c of this.boss.cores) if (c.alive) consider(c.worldPos);
      }
    }
    for (const eb of this.enemyBolts) if (eb.homing && eb.pos.z > pz + 0.5) consider(eb.pos);

    return best;
  }

  fireShot() {
    if (this.state !== 'playing') return;
    const p = this.player;
    if (p.fireTimer > 0) return;

    const level = p.laserLevel;
    p.fireTimer = STAGE.laserCooldown[level];

    const shotIdx = this.stats.shots;
    this.stats.shots++;
    this.shotsHit.push(false);

    const target = this.findAutoTarget();
    const dmg = STAGE.laserDamage[level];
    const mat = this.playerBoltMats[level];
    const geo = this.playerBoltGeo;
    const spawnZ = p.z - 1.55;

    for (const side of [-1, 1]) {
      const spawn = new THREE.Vector3(p.x + side * 2.55, p.y + 0.62, spawnZ);
      let dir;
      if (target) {
        dir = target.pos.clone().sub(spawn);
        if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1);
        dir.normalize();
      } else {
        dir = new THREE.Vector3(0, 0, 1);
      }
      const mesh = new THREE.Mesh(geo, mat);
      mesh.scale.setScalar(level === 1 ? 1.0 : level === 2 ? 1.22 : 1.45);
      mesh.position.copy(spawn);
      E.pointAlong(mesh, dir);
      this.dynamicRoot.add(mesh);
      this.playerBolts.push({
        mesh,
        pos: mesh.position,
        prev: spawn.clone(),
        vel: dir.clone().multiplyScalar(58),
        dmg,
        life: 1.65,
        shotIdx,
        level
      });
    }

    audio.laser(level);

    // Wingtip muzzle flashes
    this.spawnBurst(new THREE.Vector3(p.x - 2.55, p.y + 0.62, p.z - 1.2), 0x7aff3a, 2, 0.16, 0.16, 0.25, 1.0);
    this.spawnBurst(new THREE.Vector3(p.x + 2.55, p.y + 0.62, p.z - 1.2), 0x7aff3a, 2, 0.16, 0.16, 0.25, 1.0);
  }

  // -----------------------------------------------------------------------
  // Stage spawning
  // -----------------------------------------------------------------------
  spawnEntities() {
    const pz = this.player.z;

    for (let i = 0; i < STAGE.spawns.length; i++) {
      if (this.spawned[i]) continue;
      const d = STAGE.spawns[i];
      const lead = d.lead != null ? d.lead
        : d.type === 'gate' ? 40
        : d.type === 'ring' ? 30
        : d.type === 'mine' ? 24
        : d.type === 'turret' ? 40
        : d.type === 'tower' ? 44
        : d.type === 'rocks' ? 36
        : 22;

      if (pz >= d.z - lead) {
        if (pz > d.z + 40 && d.type !== 'bogey') {
          this.spawned[i] = true; // too late; skip silently
          continue;
        }
        this.spawned[i] = true;
        this.spawnOne(d);
      }
    }

    // Boss: THE IRON HERON arrives when player approaches its arena
    if (!this.bossSpawned && pz >= STAGE.boss.z - STAGE.boss.triggerLead) {
      this.spawnBoss();
    }
  }

  spawnOne(d) {
    if (d.type === 'gate') {
      const mesh = E.buildGate(d.r, d.color);
      mesh.group.position.set(d.x, d.y, d.z);
      this.dynamicRoot.add(mesh.group);
      this.gates.push({
        desc: d, mesh, radius: d.r,
        center: new THREE.Vector3(d.x, d.y, d.z),
        passed: false, meshDead: false, phase: rand(0, 6.28)
      });
    } else if (d.type === 'ring') {
      const mesh = E.buildRing(d.kind);
      mesh.group.position.set(d.x, d.y, d.z);
      this.dynamicRoot.add(mesh.group);
      this.rings.push({
        desc: d, mesh, kind: d.kind, radius: 2.55,
        center: new THREE.Vector3(d.x, d.y, d.z),
        passed: false, meshDead: false
      });
    } else if (d.type === 'mine') {
      const mesh = E.buildMine();
      mesh.group.position.set(d.x, d.y, d.z);
      mesh.group.scale.setScalar(0.6); // ~40% smaller mine
      this.dynamicRoot.add(mesh.group);
      this.mines.push({
        desc: d, mesh, hp: 8, maxHp: 8, alive: true,
        spawnZ: d.z, hitRadius: 1.3, phase: rand(0, 6.28)
      });
    } else if (d.type === 'turret') {
      const mesh = E.buildTurret();
      mesh.group.position.set(d.x, TURRET_Y, d.z);
      mesh.group.scale.setScalar(0.6); // ~40% smaller turret
      this.dynamicRoot.add(mesh.group);
      const posVector = new THREE.Vector3(d.x, TURRET_Y, d.z);
      this.turrets.push({
        desc: d, group: mesh.group, barrelMesh: mesh.barrelMesh, glowMesh: mesh.glowMesh,
        posVector, hp: 40, maxHp: 40, alive: true, spawnZ: d.z, hitRadius: 1.6,
        fireTimer: rand(0.7, 2.2), cooldown: rand(2.2, 2.9), phase: rand(0, 6.28)
      });
      this.sayOnce('turretHint', STAGE.comms.turretHint[0], STAGE.comms.turretHint[1]);
    } else if (d.type === 'bogey') {
      const xForm = [-8.4, -4.2, 0, 4.2, 8.4];
      const yForm = [1.4, -1.0, 0.5, -1.8, 2.2];
      const count = Math.min(d.count || 4, 5);
      for (let i = 0; i < count; i++) {
        const mesh = E.buildBogey();
        mesh.group.scale.setScalar(0.672); // 1.12 * 0.6 => ~40% smaller bogey
        const x = clamp(xForm[i % 5] + rand(-0.35, 0.35), -STAGE.bounds.x + 1.2, STAGE.bounds.x - 1.2);
        const y = clamp(yForm[i % 5] + rand(-0.25, 0.25), STAGE.bounds.yMin + 1.2, STAGE.bounds.yMax - 0.8);
        const z = d.z + i * 0.8 + rand(-0.4, 0.4);
        mesh.group.position.set(x, y, z);
        this.dynamicRoot.add(mesh.group);
        this.bogeys.push({
          desc: d, mesh, hp: 14, maxHp: 14, alive: true, spawnZ: d.z,
          phaseOffset: rand(0, 6.28), baseX: x, baseY: y,
          fireTimer: rand(0.8, 2.2), cooldown: rand(1.9, 2.8), hitRadius: 1.15
        });
      }
      this.bogeyWaveCount++;
      if (this.bogeyWaveCount === 1) {
        this.say('slippy', STAGE.comms.bogey1[1]);
      } else {
        this.sayOnce('bogeyLater', STAGE.comms.bogeyLater[0], STAGE.comms.bogeyLater[1]);
      }
    } else if (d.type === 'tower') {
      const towerMesh = E.buildTower(d.height || 17.8);
      const basePos = new THREE.Vector3(d.x, STAGE.oceanY - 0.2, d.z);
      towerMesh.group.position.copy(basePos);
      this.dynamicRoot.add(towerMesh.group);
      const fallDir = d.x >= 0 ? 1 : -1;
      const tower = {
        desc: d, mesh: towerMesh, group: towerMesh.group, topGroup: towerMesh.topGroup,
        crown: towerMesh.crown, crownMat: towerMesh.crownMat, collar: towerMesh.collar,
        segments: towerMesh.segments,
        basePos, z: d.z,
        jointY: towerMesh.jointY, upperLen: towerMesh.upperLen, segH: towerMesh.segH,
        lowerCount: towerMesh.lowerCount, upperCount: towerMesh.upperCount,
        height: towerMesh.height,
        hp: 32, maxHp: 32, alive: true, counted: false,
        tilting: false, tilt: 0, tiltSpeed: 0,
        fallDir, tiltTargetAbs: Math.PI / 2 + 0.14,
        tiltTarget: fallDir * (Math.PI / 2 + 0.14),
        toppled: false, triggerDist: 16, hitCooldown: 0,
        segPositions: [], aimPos: new THREE.Vector3()
      };
      tower.segPositions = this.computeTowerSegPositions(tower);
      tower.aimPos.set(basePos.x, basePos.y + tower.jointY + towerMesh.upperLen * 0.5, basePos.z);
      this.towers.push(tower);
      this.sayOnce('towerHint', STAGE.comms.towerHint[0], STAGE.comms.towerHint[1]);
    } else if (d.type === 'rocks') {
      const clusterMesh = E.buildRockCluster(Math.floor(d.z * 37 + 11));
      const center = new THREE.Vector3(d.x, d.y, d.z);
      clusterMesh.group.position.copy(center);
      this.dynamicRoot.add(clusterMesh.group);
      this.rockClusters.push({
        desc: d, mesh: clusterMesh, group: clusterMesh.group, rocks: clusterMesh.rocks,
        materials: clusterMesh.materials, radius: clusterMesh.radius, center, z: d.z,
        hp: 26, maxHp: 26, alive: true, spawnZ: d.z,
        hitRadius: 2.7, collisionRadius: 2.55
      });
      this.sayOnce('rockHint', STAGE.comms.rockHint[0], STAGE.comms.rockHint[1]);
    } else if (d.type === 'mineHint') {
      // no-op placeholder
    }

    if (d.type === 'mine') {
      this.sayOnce('minesHint', STAGE.comms.mines[0], STAGE.comms.mines[1]);
    }
  }

  spawnBoss() {
    if (this.boss) return;
    const heron = E.buildIronHeron();
    const centerZ = STAGE.boss.z;
    heron.root.position.set(0, 0, centerZ);
    this.dynamicRoot.add(heron.root);

    // Clear any lingering bogey fodder as the dreadnought arrives
    for (const bg of this.bogeys) {
      if (bg.alive) {
        bg.alive = false;
        this.dynamicRoot.remove(bg.mesh.group);
      }
    }

    const boss = {
      root: heron.root,
      hull: heron.hull,
      beak: heron.beak,
      wingL: heron.wingL,
      wingR: heron.wingR,
      engines: heron.engines,
      centerZ,
      hp: BOSS_MAX_HP,
      maxHp: BOSS_MAX_HP,
      phase: 1,
      alive: true,
      defeated: false,
      defeatTimer: 0,
      explosionTick: 0,
      homingTimer: 0.9,
      homingCooldown: 1.35,
      turrets: heron.turrets.map(t => ({
        node: t.node, pedestal: t.pedestal, barrel: t.barrel, glow: t.glow, def: t.def,
        hp: BOSS_TURRET_HP, maxHp: BOSS_TURRET_HP, alive: true,
        fireTimer: rand(0.9, 2.4), cooldown: rand(2.0, 2.8),
        worldPos: new THREE.Vector3(t.def.x, t.def.y, centerZ + t.def.z),
        hitRadius: 2.9, phaseOff: rand(0, 6.28)
      })),
      cores: heron.cores.map(c => ({
        node: c.node, mesh: c.mesh, shell: c.shell, glow: c.glow, mat: c.mat, def: c.def,
        hp: BOSS_CORE_HP, maxHp: BOSS_CORE_HP, alive: true,
        fireTimer: rand(0.8, 2.5), cooldown: rand(2.1, 2.9),
        worldPos: new THREE.Vector3(c.def.x, c.def.y, centerZ + c.def.z),
        hitRadius: 2.7, phaseOff: rand(0, 6.28)
      }))
    };
    this.boss = boss;
    this.bossSpawned = true;

    this.sayOnce('bossArrive', STAGE.comms.bossArrive[0], STAGE.comms.bossArrive[1]);
    this.flashScreen('#ffbc55', 0.28);
    this.el.bossbar.classList.remove('hidden');
  }

  // -----------------------------------------------------------------------
  // Crossing checks: gates & power-up rings
  // -----------------------------------------------------------------------
  updateCrossings() {
    const p = this.player;
    const prevZ = p.prevZ;

    for (const gate of this.gates) {
      gate.mesh.group.rotation.z = this.globalTime * 0.75 + gate.phase;
      gate.mesh.inner.material.opacity = 0.24 + 0.12 * Math.sin(this.globalTime * 3.1 + gate.phase);
      if (gate.passed) continue;

      if (prevZ < gate.center.z && p.z >= gate.center.z) {
        gate.passed = true;
        const dx = p.x - gate.center.x, dy = p.y - gate.center.y;
        const inside = dx * dx + dy * dy <= gate.radius * gate.radius;
        if (inside) {
          this.registerHit();
          this.addScore(200);
          this.stats.gates++;
          audio.gate();
          this.flashScreen('#d9f8ff', 0.18);
          this.spawnBurst(gate.center.clone(), 0x8ff3ff, 8, 0.3, 0.7, 1.3, 2.3);
          this.say('lily', STAGE.comms.gateClear[1]);
        } else {
          this.say('lily', STAGE.comms.gateMiss[1]);
        }
        this.dynamicRoot.remove(gate.mesh.group);
        gate.meshDead = true;
      }
    }

    for (const ring of this.rings) {
      ring.mesh.group.rotation.z = this.globalTime * 1.15;
      ring.mesh.core.scale.setScalar(0.34 * (1 + 0.2 * Math.sin(this.globalTime * 5)));
      if (ring.passed) continue;

      if (prevZ < ring.center.z && p.z >= ring.center.z) {
        ring.passed = true;
        const dx = p.x - ring.center.x, dy = p.y - ring.center.y;
        if (dx * dx + dy * dy <= ring.radius * ring.radius) {
          this.collectRing(ring);
        }
        this.dynamicRoot.remove(ring.mesh.group);
        ring.meshDead = true;
      }
    }
  }

  collectRing(ring) {
    const p = this.player;
    this.registerHit();
    if (ring.kind === 'gold') {
      p.shields = Math.min(100, p.shields + 30);
      for (let i = 0; i < this.wingmen.length; i++) this.wingmen[i] = Math.min(100, this.wingmen[i] + 12);
      this.addScore(150);
      this.stats.rings++;
      this.stats.goldRings++;
      audio.ringChime('gold');
      audio.shieldsUp();
      this.flashScreen('#ffdc6a', 0.22);
      this.spawnBurst(ring.center.clone(), 0xffdf67, 10, 0.35, 0.8, 1.5, 2.6);
      this.say('toadsworth', STAGE.comms.goldRing[1]);
    } else {
      p.laserLevel = Math.min(3, p.laserLevel + 1);
      this.addScore(250);
      this.stats.rings++;
      this.stats.laserRings++;
      audio.ringChime('laser');
      this.flashScreen('#aaff6c', 0.25);
      this.spawnBurst(ring.center.clone(), 0x7bff4f, 10, 0.35, 0.8, 1.5, 2.6);
      const line = p.laserLevel === 2 ? STAGE.comms.laserRing : STAGE.comms.laserRing3;
      this.say(line[0], line[1]);
    }
  }

  // -----------------------------------------------------------------------
  // Entity updates
  // -----------------------------------------------------------------------
  updateMines(dt) {
    const t = this.globalTime;
    const playerPos = this.playerPos;
    for (const m of this.mines) {
      if (!m.alive) continue;
      const g = m.mesh.group;

      g.rotation.z += dt * 1.4;
      g.rotation.x = Math.sin(t * 1.5 + m.phase) * 0.22;
      m.mesh.glow.scale.setScalar(0.42 * (1 + 0.32 * Math.sin(t * 6 + m.phase)));
      E.pulseMatEmissive(m.mesh.coreMat, 0.55 + 0.22 * Math.sin(t * 5 + m.phase));

      // Missed mine drifts away behind the ship
      if (this.player.z > m.spawnZ + 10) {
        m.alive = false;
        this.dynamicRoot.remove(g);
        continue;
      }

      // Proximity detonation
      const pos = g.position;
      if (distVec(pos, playerPos) < 2.0) {
        m.alive = false;
        this.spawnBurst(pos.clone(), 0xff8b3f, 10, 0.42, 0.8, 1.6, 2.9);
        this.spawnBurst(pos.clone(), 0xffd77a, 5, 0.28, 0.55, 0.9, 2.0);
        audio.explode();
        this.dynamicRoot.remove(g);
        this.damagePlayer(22, pos.clone());
        if (this.state !== 'playing') return;
      }
    }
  }

  updateTurrets(dt) {
    const t = this.globalTime;
    const playerPos = this.playerPos;
    for (const tr of this.turrets) {
      if (!tr.alive) continue;

      // Missed turret disappears once player passes it
      if (this.player.z > tr.spawnZ + 14) {
        tr.alive = false;
        this.dynamicRoot.remove(tr.group);
        continue;
      }

      const dir = playerPos.clone().sub(tr.posVector);
      if (dir.lengthSq() < 1e-6) dir.set(0, -1, 0);
      dir.normalize();
      E.pointAlong(tr.barrelMesh, dir);
      tr.glowMesh.scale.setScalar(0.46 * (1 + 0.3 * Math.sin(t * 6 + tr.phase)));

      tr.fireTimer -= dt;
      const dz = tr.posVector.z - this.player.z;
      if (tr.fireTimer <= 0 && dz >= 1 && dz <= 44) {
        tr.fireTimer = tr.cooldown * rand(0.85, 1.15);
        const pivot = tr.posVector.clone().add(new THREE.Vector3(0, 0.48, 0.06));
        const dirp = playerPos.clone().sub(pivot);
        if (dirp.lengthSq() < 1e-6) dirp.copy(dir);
        dirp.normalize();
        const spawnPos = pivot.clone().addScaledVector(dirp, 0.63);
        this.enemyBoltAt('turret', spawnPos, playerPos, 20.5, false, 0.08);
      }
    }
  }

  updateBogeys(dt) {
    const t = this.globalTime;
    const p = this.player;
    const playerPos = this.playerPos;
    for (const bg of this.bogeys) {
      if (!bg.alive) continue;

      // Squad peels away once the player has flown well past the wave zone
      if (p.z > bg.spawnZ + 85) {
        bg.alive = false;
        this.dynamicRoot.remove(bg.mesh.group);
        continue;
      }

      const off = t + bg.phaseOffset;
      const relZ = 8.5 + 4.0 * Math.sin(off * 0.9);
      const relX = bg.baseX + 2.1 * Math.sin(off * 1.6);
      const relY = bg.baseY + 1.3 * Math.cos(off * 1.8);
      const targetX = clamp(p.x + relX, -STAGE.bounds.x + 0.6, STAGE.bounds.x - 0.6);
      const targetY = clamp(p.y + relY, STAGE.bounds.yMin + 0.9, STAGE.bounds.yMax - 0.9);
      const targetZ = p.z + relZ;

      const g = bg.mesh.group;
      const pos = g.position;
      const follow = Math.min(1, dt * 3.6);
      pos.x += (targetX - pos.x) * follow;
      pos.y += (targetY - pos.y) * follow;
      pos.z += (targetZ - pos.z) * follow;

      const dir = playerPos.clone().sub(pos);
      const len = dir.length();
      if (len > 1e-4) E.pointAlong(g, dir.clone());

      bg.mesh.eye.scale.setScalar(0.32 * (1 + 0.2 * Math.sin(t * 7 + bg.phaseOffset)));
      bg.mesh.engine.scale.setScalar(0.26 * (1 + 0.25 * Math.sin(t * 6 + bg.phaseOffset)));

      bg.fireTimer -= dt;
      if (bg.fireTimer <= 0 && len < 48) {
        bg.fireTimer = bg.cooldown * rand(0.85, 1.15);
        const dirN = dir.clone().normalize();
        const spawnPos = pos.clone().addScaledVector(dirN, 1.15);
        this.enemyBoltAt('bogey', spawnPos, playerPos, 22 + rand(-1, 2), false, 0.1);
      }
    }
  }

  // -----------------------------------------------------------------------
  // Falling obelisk towers + rock clusters
  // -----------------------------------------------------------------------
  computeTowerSegPositions(tower) {
    const sinT = Math.sin(tower.tilt);
    const cosT = Math.cos(tower.tilt);
    const bx = tower.basePos.x, by = tower.basePos.y, bz = tower.basePos.z;
    const joint = tower.jointY;
    const out = [];
    for (const s of tower.segments) {
      if (s.upper) {
        out.push({
          x: bx - s.localY * sinT,
          y: by + joint + s.localY * cosT,
          z: bz,
          radius: s.radius
        });
      } else {
        out.push({ x: bx, y: by + s.localY, z: bz, radius: s.radius });
      }
    }
    const crownY = tower.upperLen + 0.6;
    out.push({
      x: bx - crownY * sinT,
      y: by + joint + crownY * cosT,
      z: bz,
      radius: 0.8
    });
    return out;
  }

  startTowerTopple(tower, speed = 1.45) {
    if (!tower.alive) return;
    tower.tilting = true;
    tower.tiltSpeed = Math.max(tower.tiltSpeed || 0, speed);
  }

  updateTowers(dt) {
    const t = this.globalTime;
    const p = this.player;
    const playerPos = this.playerPos;

    for (const tw of this.towers) {
      if (!tw.alive) continue;

      // Remove tower once the ship has flown well past its site
      if (p.z > tw.z + 32) {
        tw.alive = false;
        this.dynamicRoot.remove(tw.group);
        continue;
      }

      // Approach trigger: towers begin to tilt as the ship closes in
      const dz = tw.z - p.z;
      if (!tw.tilting && dz <= tw.triggerDist && dz > -4) {
        this.startTowerTopple(tw, 1.45);
      }

      // Tilt progression toward horizontal across the flight corridor
      if (tw.tilting) {
        tw.tilt += tw.fallDir * tw.tiltSpeed * dt;
        if (Math.abs(tw.tilt) >= tw.tiltTargetAbs) {
          tw.tilt = tw.tiltTarget;
          if (!tw.toppled) {
            tw.toppled = true;
            const tipSp = tw.segPositions[tw.segPositions.length - 1];
            const tipPos = tipSp
              ? new THREE.Vector3(tipSp.x, tipSp.y, tipSp.z)
              : tw.basePos.clone();
            this.spawnBurst(tipPos, 0x9a9a83, 8, 0.32, 0.7, 1.3, 2.5);
            audio.collapse();
            this.flashScreen('#ffdc8c', 0.12);
            if (!tw.counted) {
              tw.counted = true;
              this.stats.towers++;
              this.addScore(140);
            }
            this.sayOnce('towerDownHint', 'slippy', 'Timber! Tower coming down across the flight path!');
          }
        }
      }

      tw.topGroup.rotation.z = tw.tilt;

      // Articulated segment flex + idle wobble
      const flexBase = tw.tilting ? Math.min(1, Math.abs(tw.tilt) / tw.tiltTargetAbs) : 0;
      for (const s of tw.segments) {
        const wob = Math.sin(t * 1.8 + s.index * 0.85 + tw.z * 0.01) * (tw.tilting ? 0.04 : 0.015);
        if (s.upper) {
          const localIdx = s.index - tw.lowerCount;
          s.mesh.rotation.z = tw.tilt * 0.16 * flexBase * ((localIdx + 1) / tw.upperCount) + wob * 0.6;
          s.mesh.rotation.x = Math.sin(t * 2.2 + s.index) * 0.04;
        } else {
          s.mesh.rotation.z = wob;
        }
      }
      tw.crown.scale.setScalar(0.78 * (1 + 0.22 * Math.sin(t * 5 + tw.z)));

      tw.segPositions = this.computeTowerSegPositions(tw);
      const sinT = Math.sin(tw.tilt), cosT = Math.cos(tw.tilt);
      tw.aimPos.set(
        tw.basePos.x - (tw.upperLen * 0.5) * sinT,
        tw.basePos.y + tw.jointY + (tw.upperLen * 0.5) * cosT,
        tw.basePos.z
      );

      // Collision with the obelisk segments (ship hull + segment radius margin)
      tw.hitCooldown = Math.max(0, tw.hitCooldown - dt);
      if (tw.hitCooldown <= 0) {
        let hitPos = null;
        for (const sp of tw.segPositions) {
          const dx = sp.x - playerPos.x, dy = sp.y - playerPos.y, dzp = sp.z - playerPos.z;
          const rr = sp.radius + 1.35;
          if (dx * dx + dy * dy + dzp * dzp <= rr * rr) {
            hitPos = sp;
            break;
          }
        }
        if (hitPos) {
          tw.hitCooldown = 1.6;
          this.startTowerTopple(tw, 2.0);
          audio.hit();
          const hitVec = new THREE.Vector3(hitPos.x, hitPos.y, hitPos.z);
          this.spawnBurst(hitVec, 0xff9a55, 6, 0.28, 0.55, 0.9, 2.0);
          this.damagePlayer(16, hitVec);
          if (this.state !== 'playing') return;
        }
      }
    }
  }

  updateRocks(dt) {
    const t = this.globalTime;
    const playerPos = this.playerPos;

    for (const rc of this.rockClusters) {
      if (!rc.alive) continue;

      // Remove cluster once the ship has flown well past it
      if (this.player.z > rc.spawnZ + 32) {
        rc.alive = false;
        this.dynamicRoot.remove(rc.group);
        continue;
      }

      // Animate each boulder: slow spin + float bob
      for (const r of rc.rocks) {
        r.mesh.rotation.y += dt * r.spin;
        r.mesh.rotation.x += dt * r.spin * 0.65;
        r.mesh.position.y = r.basePos.y + Math.sin(t * 1.25 + r.phase) * 0.16;
        r.mesh.position.x = r.basePos.x + Math.cos(t * 0.7 + r.phase) * 0.05;
        r.mesh.position.z = r.basePos.z + Math.sin(t * 0.9 + r.phase * 1.3) * 0.05;
      }

      // Ramming the boulder pile shatters it and hurts the ship
      const dx = rc.center.x - playerPos.x, dy = rc.center.y - playerPos.y, dz = rc.center.z - playerPos.z;
      if (dx * dx + dy * dy + dz * dz <= rc.collisionRadius * rc.collisionRadius) {
        audio.hit();
        this.spawnBurst(rc.center.clone(), 0xffc27a, 6, 0.28, 0.55, 0.9, 2.1);
        this.shatterRockCluster(rc);
        this.damagePlayer(16, rc.center.clone());
        if (this.state !== 'playing') return;
      }
    }
  }

  enemyBoltAt(kind, fromPos, targetPos, speed, homing = false, jitter = 0) {
    const dir = targetPos.clone().sub(fromPos);
    if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1);
    dir.normalize();

    if (jitter > 0) {
      dir.x += rand(-jitter, jitter);
      dir.y += rand(-jitter, jitter);
      dir.z += rand(-jitter * 0.5, jitter * 0.5);
      dir.normalize();
    }

    let mesh;
    if (homing) {
      mesh = new THREE.Mesh(this.homingGeo, this.homingMat);
      mesh.scale.setScalar(0.62);
    } else {
      mesh = new THREE.Mesh(this.enemyBoltGeo, this.enemyBoltMats[kind] || this.enemyBoltMats.bogey);
      mesh.scale.setScalar(kind === 'boss' ? 1.15 : 1.0);
    }
    mesh.position.copy(fromPos);
    E.pointAlong(mesh, dir);
    this.dynamicRoot.add(mesh);

    const vel = homing ? dir.clone().multiplyScalar(8) : dir.clone().multiplyScalar(speed);
    this.enemyBolts.push({
      mesh,
      pos: mesh.position,
      prev: fromPos.clone(),
      vel,
      life: homing ? 7.5 : 5.5,
      kind,
      homing,
      hitRadius: homing ? 1.75 : 1.25,
      speed: homing ? 13 : speed
    });
  }

  // -----------------------------------------------------------------------
  // Boss: THE IRON HERON — multi-phase Carrier Dreadnought
  // Phase 1 turrets active & cores shielded -> Phase 2 cores exposed ->
  // Phase 3 desperation (homing plasma orbs) -> defeat explosion -> tally.
  // -----------------------------------------------------------------------
  updateBossEntities(dt) {
    const boss = this.boss;
    if (!boss) return;
    if (boss.defeated) {
      this.updateBossDefeat(dt);
      return;
    }

    const t = this.globalTime;

    // Carrier hover / hull sway / wing flap / engine pulse
    boss.hull.position.y = 0.15 + Math.sin(t * 1.7) * 0.42;
    boss.hull.rotation.z = Math.sin(t * 1.1) * 0.05;
    boss.hull.rotation.x = Math.sin(t * 0.8) * 0.04;
    boss.wingL.rotation.z = Math.sin(t * 1.9 + 0.33) * 0.13;
    boss.wingR.rotation.z = Math.sin(t * 1.9) * 0.13;
    boss.engines.forEach((e, i) => e.scale.setScalar(0.5 * (1 + 0.35 * Math.sin(t * 5 + i * 1.2))));

    boss.turrets.forEach(tr => {
      if (tr.alive) tr.glow.scale.setScalar(0.5 * (1 + 0.3 * Math.sin(t * 6 + tr.phaseOff)));
    });
    boss.cores.forEach(c => {
      if (c.alive) {
        c.shell.scale.setScalar(1.45 * (1 + 0.08 * Math.sin(t * 2.2 + c.phaseOff)));
        if (c.glow.visible) c.glow.scale.setScalar(0.62 * (1 + 0.3 * Math.sin(t * 7 + c.phaseOff)));
      }
    });

    // --- Phase transitions ---
    const turretsAlive = boss.turrets.filter(x => x.alive).length;

    if (boss.phase === 1 && turretsAlive === 0) {
      boss.phase = 2;
      for (const c of boss.cores) {
        if (c.alive) {
          c.mat.color.setHex(0xf55fd8);
          c.mat.emissive.setHex(0xd930a6);
          c.mat.emissiveIntensity = 1.45;
          c.glow.visible = true;
          c.shell.visible = false;
          c.fireTimer = rand(0.7, 1.8);
          c.cooldown = rand(2.0, 2.8);
        }
      }
      this.say('lily', STAGE.comms.bossPhase2[1]);
      this.flashScreen('#f352a8', 0.25);
    }

    if (boss.phase === 2 && boss.hp <= BOSS_PHASE3_HP) {
      boss.phase = 3;
      boss.homingTimer = 0.9;
      boss.homingCooldown = 1.35;
      for (const c of boss.cores) {
        if (c.alive) c.cooldown = rand(1.45, 1.95);
      }
      this.say('slippy', STAGE.comms.bossPhase3[1]);
      this.flashScreen('#ffae5c', 0.22);
    }

    const pPos = this.playerPos;

    // Turret barrage
    boss.turrets.forEach(tr => {
      if (!tr.alive) return;
      tr.fireTimer -= dt;
      if (tr.fireTimer <= 0) {
        tr.fireTimer = tr.cooldown * (boss.phase === 3 ? 0.72 : 1.0) * rand(0.85, 1.15);
        const dir = pPos.clone().sub(tr.worldPos);
        if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1);
        dir.normalize();
        const spawnPos = tr.worldPos.clone().addScaledVector(dir, 1.35);
        this.enemyBoltAt('boss', spawnPos, pPos, 21 + rand(-1, 1.5), false, 0.08);
      }
    });

    // Exposed cores fire heavier plasma bolts (phase 2+)
    if (boss.phase >= 2) {
      boss.cores.forEach(c => {
        if (!c.alive) return;
        c.fireTimer -= dt;
        if (c.fireTimer <= 0) {
          c.fireTimer = c.cooldown * rand(0.85, 1.15);
          const dir = pPos.clone().sub(c.worldPos);
          if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1);
          dir.normalize();
          const spawnPos = c.worldPos.clone().addScaledVector(dir, 1.1);
          this.enemyBoltAt('core', spawnPos, pPos, 24 + rand(-1, 1.5), false, 0.1);
        }
      });
    }

    // Phase 3 desperation: homing plasma orbs from the beak
    if (boss.phase === 3) {
      boss.homingTimer -= dt;
      if (boss.homingTimer <= 0) {
        boss.homingTimer = boss.homingCooldown;
        const spawnPos = new THREE.Vector3(
          rand(-2.8, 2.8),
          1.2 + rand(-1.0, 1.3),
          boss.centerZ - 8.6
        );
        this.enemyBoltAt('homing', spawnPos, pPos, 8, true, 0);
      }
    }
  }

  updateBossDefeat(dt) {
    const boss = this.boss;
    boss.defeatTimer -= dt;
    boss.explosionTick -= dt;

    if (boss.explosionTick <= 0) {
      boss.explosionTick = rand(0.15, 0.3);
      const pos = new THREE.Vector3(
        rand(-9, 9),
        rand(-4.5, 5),
        boss.centerZ + rand(-9, 4)
      );
      this.spawnBurst(pos, Math.random() < 0.5 ? 0xff8246 : 0xffcfa0, Math.floor(rand(6, 10)), 0.45, 0.85, 1.6, 3.0);
      this.flashScreen('#ffcf9f', 0.1);
      audio.explode();
    }

    boss.hull.rotation.z += dt * 0.45;
    boss.hull.rotation.x += dt * 0.25;
    boss.hull.position.y -= dt * 1.05;
    boss.hull.position.z += dt * 0.35;
    boss.wingL.rotation.z += dt * 0.6;
    boss.wingR.rotation.z += dt * 0.5;
    boss.engines.forEach(e => e.scale.setScalar(Math.max(0.02, e.scale.x - dt * 0.6)));

    if (boss.defeatTimer <= 0) {
      boss.root.visible = false;
      this.enterTally();
    }
  }

  damageMine(m, dmg) {
    if (!m.alive) return;
    m.hp -= dmg;
    if (m.hp <= 0) {
      m.hp = 0;
      this.killMine(m);
    }
  }

  damageTurret(tr, dmg) {
    if (!tr.alive) return;
    tr.hp -= dmg;
    if (tr.hp <= 0) {
      tr.hp = 0;
      this.killTurret(tr);
    }
  }

  damageBossTurret(tr, dmg) {
    if (!tr.alive || !this.boss) return;
    const applied = Math.min(dmg, tr.hp);
    tr.hp -= applied;
    this.boss.hp -= applied;
    if (tr.hp <= 0) {
      tr.hp = 0;
      this.killBossTurret(tr);
    }
    if (this.boss.hp <= 0 && !this.boss.defeated) {
      this.boss.hp = 0;
      this.bossDefeat();
    }
  }

  damageBossCore(c, dmg) {
    if (!c.alive || !this.boss) return;
    const applied = Math.min(dmg, c.hp);
    c.hp -= applied;
    this.boss.hp -= applied;
    if (c.hp <= 0) {
      c.hp = 0;
      this.killBossCore(c);
    }
    if (this.boss.hp <= 0 && !this.boss.defeated) {
      this.boss.hp = 0;
      this.bossDefeat();
    }
  }

  killBogey(bg) {
    if (!bg.alive) return;
    bg.alive = false;
    this.stats.bogeys++;
    this.addScore(150);
    const pos = bg.mesh.group.position.clone();
    this.spawnBurst(pos, 0xff643c, 9, 0.4, 0.8, 1.3, 2.8);
    this.spawnBurst(pos, 0xffb450, 4, 0.26, 0.55, 0.8, 2.0);
    audio.explode();
    this.flashScreen('#ff9a55', 0.16);
    this.dynamicRoot.remove(bg.mesh.group);
  }

  killMine(m) {
    if (!m.alive) return;
    m.alive = false;
    this.stats.mines++;
    this.addScore(100);
    const pos = m.mesh.group.position.clone();
    this.spawnBurst(pos, 0xffa64c, 9, 0.38, 0.75, 1.5, 2.7);
    this.spawnBurst(pos, 0xffe36c, 4, 0.24, 0.55, 0.8, 1.9);
    audio.explode();
    this.flashScreen('#ffcf55', 0.16);
    this.dynamicRoot.remove(m.mesh.group);
  }

  killTurret(tr) {
    if (!tr.alive) return;
    tr.alive = false;
    this.stats.turrets++;
    this.addScore(250);
    const pos = tr.posVector.clone();
    pos.y += 0.5;
    this.spawnBurst(pos, 0xff9b4e, 10, 0.42, 0.85, 1.6, 2.9);
    this.spawnBurst(pos, 0x9ed7ff, 4, 0.26, 0.55, 0.8, 2.0);
    audio.explode();
    this.flashScreen('#ffce6f', 0.18);
    this.dynamicRoot.remove(tr.group);
  }

  damageTower(tw, dmg, triggerTopple = true) {
    if (!tw.alive) return;
    tw.hp -= dmg;
    if (triggerTopple) this.startTowerTopple(tw, 2.3);
    if (tw.hp <= 0) {
      tw.hp = 0;
      this.killTower(tw);
    }
  }

  killTower(tw) {
    if (!tw.alive) return;
    tw.alive = false;
    if (!tw.counted) {
      tw.counted = true;
      this.stats.towers++;
    }
    this.addScore(280);
    const pos = tw.basePos.clone();
    pos.y += tw.jointY + tw.upperLen * 0.45;
    this.spawnTowerDebris(tw);
    this.spawnBurst(pos, 0xffb35a, 10, 0.36, 0.8, 1.6, 2.8);
    this.spawnBurst(pos, 0xa9c4dd, 5, 0.28, 0.6, 1.0, 2.1);
    audio.collapse();
    audio.explode();
    this.flashScreen('#ffc87d', 0.18);
    this.dynamicRoot.remove(tw.group);
  }

  damageRockCluster(rc, dmg) {
    if (!rc.alive) return;
    rc.hp -= dmg;
    if (rc.hp <= 0) {
      rc.hp = 0;
      this.shatterRockCluster(rc);
    }
  }

  shatterRockCluster(rc) {
    if (!rc.alive) return;
    rc.alive = false;
    this.stats.rocks++;
    this.addScore(240);
    this.spawnRockDebris(rc);
    const center = rc.center.clone();
    this.spawnBurst(center, 0xffb46a, 10, 0.38, 0.8, 1.7, 2.9);
    this.spawnBurst(center, 0x8f9bb2, 6, 0.30, 0.65, 1.2, 2.4);
    audio.rockShatter();
    this.flashScreen('#ffd79a', 0.16);
    this.dynamicRoot.remove(rc.group);
  }

  killBossTurret(tr) {
    if (!tr.alive) return;
    tr.alive = false;
    tr.node.visible = false;
    this.stats.bossTurrets++;
    this.addScore(400);
    this.spawnBurst(tr.worldPos.clone(), 0xff8448, 10, 0.5, 0.9, 1.7, 3.0);
    this.spawnBurst(tr.worldPos.clone(), 0xffe0b8, 4, 0.3, 0.6, 1.0, 2.2);
    audio.explode();
    this.flashScreen('#ffb367', 0.22);
  }

  killBossCore(c) {
    if (!c.alive) return;
    c.alive = false;
    c.node.visible = false;
    this.stats.bossCores++;
    this.addScore(500);
    this.spawnBurst(c.worldPos.clone(), 0xf85bd6, 10, 0.5, 0.9, 1.7, 3.0);
    this.spawnBurst(c.worldPos.clone(), 0x9ff6ff, 4, 0.3, 0.6, 1.0, 2.2);
    audio.explode();
    this.flashScreen('#f94fb0', 0.22);
  }

  bossDefeat() {
    const boss = this.boss;
    if (!boss || boss.defeated) return;
    boss.alive = false;
    boss.defeated = true;

    this.registerHit();
    this.addScore(2500);
    this.stats.bossBonus = Math.round(2500 * this.player.multiplier);

    boss.defeatTimer = 1.8;
    boss.explosionTick = 0;

    audio.bossExplosion();
    this.flashScreen('#ffdfb0', 0.65);

    // Vaporize remaining boss fire / enemy bolts for a clean victory beat
    for (let i = this.enemyBolts.length - 1; i >= 0; i--) {
      this.dynamicRoot.remove(this.enemyBolts[i].mesh);
      this.enemyBolts.splice(i, 1);
    }

    for (let i = 0; i < 7; i++) {
      const pos = new THREE.Vector3(rand(-8, 8), rand(-3.5, 4), boss.centerZ + rand(-9, 4));
      this.spawnBurst(pos, i % 2 === 0 ? 0xff8848 : 0xffd5aa, 9, 0.48, 0.9, 1.8, 3.2);
    }

    boss.turrets.forEach(t => { t.node.visible = false; });
    boss.cores.forEach(c => { c.node.visible = false; });

    this.say('toadsworth', STAGE.comms.bossDown[1]);
  }

  // -----------------------------------------------------------------------
  // Player bolts → targets
  // -----------------------------------------------------------------------
  updatePlayerBolts(dt) {
    const bolts = this.playerBolts;
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i];
      b.prev.copy(b.pos);
      b.pos.addScaledVector(b.vel, dt);
      b.life -= dt;

      let consumed = false;

      // Shoot down homing plasma orbs
      for (let j = this.enemyBolts.length - 1; j >= 0; j--) {
        const eb = this.enemyBolts[j];
        if (!eb.homing) continue;
        if (segDistSq(b.prev, b.pos, eb.pos) <= 2.0 * 2.0) {
          this.registerHit();
          this.addScore(100);
          this.markShotHit(b.shotIdx);
          this.stats.homingDown++;
          this.spawnBurst(eb.pos.clone(), 0xf66be0, 7, 0.36, 0.65, 1.1, 2.4);
          audio.explode();
          this.dynamicRoot.remove(eb.mesh);
          this.enemyBolts.splice(j, 1);
          consumed = true;
          break;
        }
      }

      // Crimson bogey squadrons
      if (!consumed) {
        for (const bg of this.bogeys) {
          if (!bg.alive) continue;
          if (segDistSq(b.prev, b.pos, bg.mesh.group.position) <= bg.hitRadius * bg.hitRadius) {
            this.registerHit();
            this.addScore(16);
            this.markShotHit(b.shotIdx);
            this.spawnBurst(b.pos.clone(), 0x86ff70, 3, 0.18, 0.3, 0.35, 1.2);
            audio.hit();
            bg.hp -= b.dmg;
            if (bg.hp <= 0) { bg.hp = 0; this.killBogey(bg); }
            consumed = true;
            break;
          }
        }
      }

      // Space mines
      if (!consumed) {
        for (const m of this.mines) {
          if (!m.alive) continue;
          if (segDistSq(b.prev, b.pos, m.mesh.group.position) <= m.hitRadius * m.hitRadius) {
            this.registerHit();
            this.addScore(12);
            this.markShotHit(b.shotIdx);
            this.spawnBurst(b.pos.clone(), 0x9bff72, 3, 0.18, 0.3, 0.35, 1.2);
            audio.hit();
            this.damageMine(m, b.dmg);
            consumed = true;
            break;
          }
        }
      }

      // Ground turrets
      if (!consumed) {
        for (const tr of this.turrets) {
          if (!tr.alive) continue;
          if (segDistSq(b.prev, b.pos, tr.posVector) <= tr.hitRadius * tr.hitRadius) {
            this.registerHit();
            this.addScore(16);
            this.markShotHit(b.shotIdx);
            this.spawnBurst(b.pos.clone(), 0x92ff72, 3, 0.18, 0.3, 0.35, 1.2);
            audio.hit();
            this.damageTurret(tr, b.dmg);
            consumed = true;
            break;
          }
        }
      }

      // Falling obelisk towers
      if (!consumed) {
        for (const tw of this.towers) {
          if (!tw.alive) continue;
          let hitSeg = null;
          for (const sp of tw.segPositions) {
            const rr = sp.radius + 0.45;
            if (segDistSq(b.prev, b.pos, sp) <= rr * rr) {
              hitSeg = sp;
              break;
            }
          }
          if (hitSeg) {
            this.registerHit();
            this.addScore(14);
            this.markShotHit(b.shotIdx);
            this.spawnBurst(b.pos.clone(), 0xa2ff72, 3, 0.18, 0.3, 0.35, 1.2);
            audio.hit();
            this.damageTower(tw, b.dmg, true);
            consumed = true;
            break;
          }
        }
      }

      // Rock clusters
      if (!consumed) {
        for (const rc of this.rockClusters) {
          if (!rc.alive) continue;
          if (segDistSq(b.prev, b.pos, rc.center) <= rc.hitRadius * rc.hitRadius) {
            this.registerHit();
            this.addScore(12);
            this.markShotHit(b.shotIdx);
            this.spawnBurst(b.pos.clone(), 0x96ff72, 3, 0.18, 0.3, 0.35, 1.2);
            audio.hit();
            this.damageRockCluster(rc, b.dmg);
            consumed = true;
            break;
          }
        }
      }

      // Boss turrets + exposed cores
      if (!consumed && this.boss && this.boss.alive) {
        for (const tr of this.boss.turrets) {
          if (!tr.alive) continue;
          if (segDistSq(b.prev, b.pos, tr.worldPos) <= tr.hitRadius * tr.hitRadius) {
            this.registerHit();
            this.addScore(18);
            this.markShotHit(b.shotIdx);
            this.spawnBurst(b.pos.clone(), 0xaaef6a, 3, 0.2, 0.35, 0.4, 1.3);
            audio.hit();
            this.damageBossTurret(tr, b.dmg);
            consumed = true;
            break;
          }
        }
        if (!consumed && this.boss && this.boss.alive && this.boss.phase >= 2) {
          for (const c of this.boss.cores) {
            if (!c.alive) continue;
            if (segDistSq(b.prev, b.pos, c.worldPos) <= c.hitRadius * c.hitRadius) {
              this.registerHit();
              this.addScore(20);
              this.markShotHit(b.shotIdx);
              this.spawnBurst(b.pos.clone(), 0xadff6e, 3, 0.2, 0.35, 0.4, 1.3);
              audio.hit();
              this.damageBossCore(c, b.dmg);
              consumed = true;
              break;
            }
          }
        }
      }

      if (consumed || b.life <= 0 || b.pos.z > this.player.z + 85) {
        this.dynamicRoot.remove(b.mesh);
        bolts.splice(i, 1);
      }
    }
  }

  // -----------------------------------------------------------------------
  // Enemy bolts → player (roll deflects!)
  // -----------------------------------------------------------------------
  updateEnemyBolts(dt) {
    const playerPos = this.playerPos;
    for (let i = this.enemyBolts.length - 1; i >= 0; i--) {
      const b = this.enemyBolts[i];
      b.prev.copy(b.pos);

      // Homing plasma orbs steer toward the player
      if (b.homing) {
        const toPlayer = playerPos.clone().sub(b.pos);
        const len = toPlayer.length();
        if (len > 1e-5) {
          const desired = toPlayer.multiplyScalar(1 / len).multiplyScalar(b.speed);
          b.vel.lerp(desired, clamp(dt * 2.4, 0, 1));
        }
      }

      b.pos.addScaledVector(b.vel, dt);
      b.life -= dt;

      let remove = false;
      const hitR = b.hitRadius;
      if (segDistSq(b.prev, b.pos, playerPos) <= hitR * hitR) {
        if (this.player.rollTimer > 0) {
          // Barrel roll deflects enemy laser fire
          this.stats.deflects++;
          this.addScore(20);
          this.spawnBurst(b.pos.clone(), 0x8ff6ff, 5, 0.24, 0.45, 0.55, 1.6);
          audio.deflect();
          remove = true;
        } else {
          const dmg = DAMAGE_BY_KIND[b.kind] !== undefined ? DAMAGE_BY_KIND[b.kind] : 8;
          this.damagePlayer(dmg, b.pos.clone());
          remove = true;
        }
      }

      if (b.life <= 0) remove = true;

      if (remove) {
        this.dynamicRoot.remove(b.mesh);
        this.enemyBolts.splice(i, 1);
        if (this.state !== 'playing') break;
      }
    }
  }

  damagePlayer(dmg, pos) {
    if (this.state !== 'playing') return;
    const p = this.player;
    p.shields = Math.max(0, p.shields - dmg);

    for (let i = 0; i < this.wingmen.length; i++) {
      this.wingmen[i] = Math.max(0, this.wingmen[i] - dmg * 0.32);
    }

    const shipPos = new THREE.Vector3(p.x, p.y, p.z);
    this.spawnBurst(shipPos, 0xff713f, 5, 0.26, 0.5, 0.7, 1.6);
    if (pos) this.spawnBurst(pos, 0xffb85c, 4, 0.22, 0.45, 0.5, 1.5);

    audio.hit();
    this.flashScreen('#ff5c3a', 0.24);

    // Damage breaks the hit combo
    p.combo = 0;
    p.comboTimer = 0;
    p.multiplier = 1;

    if (p.shields <= 0) {
      p.shields = 0;
      this.triggerGameOver();
    }
  }

  updateAlarm(dt) {
    this.alarmTimer = Math.max(0, this.alarmTimer - dt);
    const p = this.player;
    if (p.shields <= 35 && p.shields > 0 && this.alarmTimer <= 0) {
      this.alarmTimer = 2.5;
      audio.shieldAlarm();
      this.sayOnce('shieldsLow', STAGE.comms.shieldsLow[0], STAGE.comms.shieldsLow[1]);
    }
  }

  // -----------------------------------------------------------------------
  // Ship visuals + chase camera
  // -----------------------------------------------------------------------
  updateShipVisual(dt) {
    const p = this.player;

    // Barrel roll progress (360° spin around the nose axis)
    if (p.rollTimer > 0) {
      p.rollTimer = Math.max(0, p.rollTimer - dt);
      p.rollAngle = Math.PI * 2 * (1 - p.rollTimer / ROLL_DURATION);
      if (p.rollTimer <= 0) p.rollAngle = 0;
    } else {
      p.rollAngle = 0;
    }

    const bankAngle = clamp((p.vx / MAX_LAT_SPEED) * 0.62, -0.58, 0.58);
    const pitchAngle = -clamp((p.vy / (MAX_LAT_SPEED * 0.85)) * 0.56, -0.48, 0.48);
    const spinAngle = p.rollAngle;

    this.shipGroup.position.set(p.x, p.y, p.z);
    this.shipGroup.rotation.set(pitchAngle, 0, bankAngle + spinAngle);

    // Articulating wings tilt with banking, pitch and barrel roll
    const wingTilt = bankAngle * 1.05 + Math.sin(spinAngle) * 0.22 + pitchAngle * 0.25;
    this.ship.wingL.rotation.z = wingTilt;
    this.ship.wingR.rotation.z = wingTilt;

    // Thruster glow dilates during boost
    const glowScale = 0.28 * (1 + (p.boostActive ? 0.85 : 0) + 0.16 * Math.sin(this.globalTime * 9));
    this.ship.engineGlow.scale.setScalar(glowScale);
    this.ship.noseGlow.scale.setScalar(0.17 * (1 + 0.14 * Math.sin(this.globalTime * 5)));
    this.ship.wingLPod.scale.setScalar(0.19 * (1 + 0.14 * Math.sin(this.globalTime * 7)));
    this.ship.wingRPod.scale.setScalar(0.19 * (1 + 0.14 * Math.sin(this.globalTime * 7 + 0.7)));
  }

  updateCameraChase(dt) {
    const p = this.player;
    const cam = this.camera;

    // Proper screen-space steering direction: chase lag (0.85x) lets the ship
    // visibly lead left/right on screen while the camera centers the corridor.
    const chaseX = p.x * 0.85;
    const chaseY = p.y * 0.86 + 1.65;
    const chaseZ = p.z - 7.6 - (p.speed - STAGE.baseSpeed) * 0.16;

    cam.position.x = lerp(cam.position.x, chaseX, 1 - Math.exp(-dt * 5.5));
    cam.position.y = lerp(cam.position.y, chaseY, 1 - Math.exp(-dt * 5.5));
    cam.position.z = lerp(cam.position.z, chaseZ, 1 - Math.exp(-dt * 12));

    // Look ahead along the flight corridor, reflecting steering lead
    cam.lookAt(p.x, p.y + p.vy * 0.38 + 0.35, p.z + 15);

    // Smooth banking roll for the camera
    const bankAngle = clamp((p.vx / MAX_LAT_SPEED) * 0.62, -0.58, 0.58);
    const camBankTarget = bankAngle * 0.42 + Math.sin(p.rollAngle) * 0.22;
    this.camBank = lerp(this.camBank, camBankTarget, 1 - Math.exp(-dt * 4.5));
    cam.rotateZ(this.camBank);
  }

  updateIdleScene(dt, shipVisible) {
    const t = this.globalTime;
    const p = this.player;

    p.x = Math.sin(t * 0.9) * 0.65;
    p.y = 1.4 + Math.sin(t * 1.6) * 0.33;
    p.z = STAGE.startZ;
    p.vx = 0;
    p.vy = 0;

    this.shipGroup.visible = shipVisible;
    if (shipVisible) {
      this.shipGroup.position.set(p.x, p.y, p.z);
      this.shipGroup.rotation.set(Math.sin(t * 0.7) * 0.05, 0, Math.sin(t * 1.0) * 0.11);
      const wingTilt = Math.sin(t * 1.0) * 0.11;
      this.ship.wingL.rotation.z = wingTilt;
      this.ship.wingR.rotation.z = wingTilt;
      this.ship.engineGlow.scale.setScalar(0.28 * (1 + 0.18 * Math.sin(t * 6)));
    }

    const cam = this.camera;
    cam.position.x = lerp(cam.position.x, p.x * 0.9, 1 - Math.exp(-dt * 3));
    cam.position.y = lerp(cam.position.y, p.y * 0.8 + 1.7, 1 - Math.exp(-dt * 3));
    cam.position.z = lerp(cam.position.z, STAGE.startZ - 7.6, 1 - Math.exp(-dt * 5));
    cam.lookAt(p.x, p.y * 0.75 + 0.2, STAGE.startZ + 15);
    cam.rotateZ(Math.sin(t * 0.55) * 0.06);
  }

  updateOceanStars() {
    E.updateOcean(this.oceanMesh, this.globalTime, 0.74);
    this.starfield.position.copy(this.camera.position);
    this.starfield.rotation.z = this.globalTime * 0.06;
    this.starfield.material.opacity = 0.88 + 0.07 * Math.sin(this.globalTime * 2.3);
  }

  // -----------------------------------------------------------------------
  // Frame update
  // -----------------------------------------------------------------------
  update(dt) {
    this.globalTime += dt;

    if (this.state === 'playing') {
      this.stageTime += dt;

      this.updatePlayer(dt);
      this.playerPos.set(this.player.x, this.player.y, this.player.z);

      this.spawnEntities();
      this.updateCrossings();
      this.updateMines(dt);
      if (this.state !== 'playing') {
        this.updateParticles(dt);
        this.updateDebris(dt);
        this.updateOceanStars();
        return;
      }

      this.updateTurrets(dt);
      this.updateTowers(dt);
      this.updateRocks(dt);
      this.updateBogeys(dt);
      this.updateBossEntities(dt);
      if (this.state !== 'playing') {
        this.updateParticles(dt);
        this.updateDebris(dt);
        this.updateOceanStars();
        return;
      }

      this.updatePlayerBolts(dt);
      this.updateEnemyBolts(dt);
      if (this.state !== 'playing') {
        this.updateParticles(dt);
        this.updateDebris(dt);
        this.updateOceanStars();
        return;
      }

      this.updateShockwaves(dt);
      this.updateParticles(dt);
      this.updateDebris(dt);
      this.updateCombo(dt);

      this.updateShipVisual(dt);
      this.updateCameraChase(dt);
      this.updateComms(dt);
      this.updateAlarm(dt);
      this.updateUI();
    } else {
      this.updateIdleScene(dt, this.state !== 'gameover');
      this.updateParticles(dt);
      this.updateDebris(dt);
      this.updateOceanStars();
    }
  }
}

// Expose the game instance for debugging / automated smoke tests
const game = new Game();
window.__STARFROG__ = game;
