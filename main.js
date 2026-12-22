// main.js — STARFROG game engine: on-rails 3D rail shooter (Star Fox inspired).
// Chase camera along a bounded Z corridor, modular entities, stage scripting,
// radio comms with animated frog portraits, boss phases, HUD, tally & game over.

import * as THREE from 'three';
import { AudioEngine } from './audio.js';
import * as E from './entities.js';
import { STAGES } from './levels.js';

let STAGE = STAGES[0];
const audio = new AudioEngine();

// --- gameplay tuning -------------------------------------------------------
const ROLL_DURATION = 0.58;          // seconds for a full 360° barrel roll
const ROLL_TAP_WINDOW = 320;         // ms window for double-tap barrel roll
const ROLL_TAP_KEYS = new Set(['q', 'e', 'z', 'x']);
const NOVA_RADIUS = 30;              // smart-bomb kill radius
const NOVA_DURATION = 1.15;          // shockwave expansion time
const INTRO_DURATION = 3.5;          // cinematic stage intro fly-in (seconds)
const INTRO_SWEEP_END = 2.15;        // front-quarter camera sweep end / swing behind ship
const DAMAGE_BY_KIND = {
  bogey: 8, turret: 12, boss: 10, core: 12, homing: 14, homingRock: 12,
  sniper: 12, dart: 8, saucer: 9, gunship: 10, barge: 9
};
const MAX_LAT_SPEED = 9.5;
const SEEKER_TELEGRAPH = 0.95;
const GEYSER_WARN = 1.2;
const GEYSER_ERUPT = 1.0;
const GEYSER_CYCLE = 3.4;
const BULKHEAD_PERIOD = 2.6;
const ENEMY_WAVE_TYPES = new Set(['bogey', 'dart', 'saucer', 'gunship', 'seeker', 'barge']);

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

function rotateDirXY(dir, angle) {
  // Rotate a direction vector around the Z axis (radial bolt spread in the XY lane)
  const c = Math.cos(angle), s = Math.sin(angle);
  return new THREE.Vector3(dir.x * c - dir.y * s, dir.x * s + dir.y * c, dir.z).normalize();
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

    this.hemiLight = new THREE.HemisphereLight(0x9ddcff, 0x18293c, 1.04);
    this.scene.add(this.hemiLight);
    this.sunLight = new THREE.DirectionalLight(0xffffff, 0.95);
    this.sunLight.position.set(8, 18, 10);
    this.scene.add(this.sunLight);

    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 900);

    // Player craft: Ribbit-Wing
    this.ship = E.buildRibbitWing();
    this.shipGroup = this.ship.group;
    this.shipGroup.scale.setScalar(0.86);
    this.scene.add(this.shipGroup);

    // Wingmen escorts: Slippy, Toadsworth, Lily (intro formation + gameplay flank support)
    this.wingmenObj = [
      { name: 'SLIPPY', speaker: 'slippy', slot: { x: -6.0, y: 0.6, z: -2.6 }, obj: E.buildWingman('slippy') },
      { name: 'TOADSWORTH', speaker: 'toadsworth', slot: { x: 6.2, y: 0.9, z: -3.2 }, obj: E.buildWingman('toadsworth') },
      { name: 'LILY', speaker: 'lily', slot: { x: -2.2, y: 2.9, z: -4.4 }, obj: E.buildWingman('lily') }
    ];
    for (const w of this.wingmenObj) {
      w.obj.group.scale.setScalar(0.78);
      this.scene.add(w.obj.group);
    }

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
      core: E.glowMat(0xf83fd8),
      dart: E.glowMat(0x86d7ff),
      saucer: E.glowMat(0xb268ff),
      gunship: E.glowMat(0xff8a32),
      sniper: E.glowMat(0xff3f55),
      barge: E.glowMat(0xffaa3a)
    };
    this.homingGeo = E.icoGeo;
    this.homingMat = E.glowMat(0xff6cff);
    this.homingRockGeo = E.tetraGeo;
    this.homingRockMat = E.glowMat(0xff6a32);
    this.beamGeo = new THREE.CylinderGeometry(0.34, 0.34, 2, 6);
    this.beamGeo.rotateZ(Math.PI / 2); // beam lance runs along X for corridor sweeps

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
      bossTitle: document.getElementById('bossTitle'),
      commBox: document.getElementById('comm'),
      flash: document.getElementById('flash'),
      introOverlay: document.getElementById('stageIntro'),
      introCard: document.getElementById('introCard'),
      introBanner: document.getElementById('introBanner'),
      introSpeaker: document.getElementById('introSpeaker'),
      introText: document.getElementById('introText'),
      introPortraitCanvas: document.getElementById('introPortraitCanvas'),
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
      phaseVal: document.getElementById('phaseVal'),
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
      tallyTitle: document.getElementById('tallyTitle'),
      tallyFoot: document.getElementById('tallyFoot'),
      tallyBogeys: document.getElementById('tallyBogeys'),
      tallyMines: document.getElementById('tallyMines'),
      tallyTurrets: document.getElementById('tallyTurrets'),
      tallyTowers: document.getElementById('tallyTowers'),
      tallyRocks: document.getElementById('tallyRocks'),
      tallyRings: document.getElementById('tallyRings'),
      tallyGates: document.getElementById('tallyGates'),
      tallyBulkheads: document.getElementById('tallyBulkheads'),
      tallyMineClusters: document.getElementById('tallyMineClusters'),
      tallyGeysers: document.getElementById('tallyGeysers'),
      tallyAccuracy: document.getElementById('tallyAccuracy'),
      tallyShield: document.getElementById('tallyShield'),
      tallyNova: document.getElementById('tallyNova'),
      tallyBonus: document.getElementById('tallyBonus'),
      tallyTime: document.getElementById('tallyTime'),
      gameoverScore: document.getElementById('gameoverScore'),
      gameoverBogeys: document.getElementById('gameoverBogeys'),
      gameoverSub: document.getElementById('gameoverSub'),
      gameoverTime: document.getElementById('gameoverTime')
    };
    el.portraitCtx = el.portraitCanvas.getContext('2d');
    el.introPortraitCtx = el.introPortraitCanvas.getContext('2d');
    this.el = el;

    this.audio = audio;
    this.keys = new Set();
    this.invertY = false;
    this.globalTime = 0;
    this.playerPos = new THREE.Vector3();
    this.state = 'title';
    this.camBank = 0;
    this.stageIndex = 0;
    this.stage = STAGE;
    this.scenery = null;
    this.introTimer = 0;
    this.introShown = 0;
    this.introTypeTimer = 0;
    this.introActive = false;
    this.introStartShip = new THREE.Vector3();
    this.introStartWingmen = [];

    // Input listeners
    window.addEventListener('keydown', e => this.onKeyDown(e));
    window.addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
    window.addEventListener('resize', () => this.onResize());

    el.titleBtn.addEventListener('click', () => this.requestStart());
    el.tallyRestart.addEventListener('click', () => this.requestStart());
    el.gameoverRestart.addEventListener('click', () => this.requestStart());

    // Start in title screen idle
    this.resetStage(0);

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
    this.seekers = [];
    this.arches = [];
    this.slalomPillars = [];
    this.debrisRings = [];
    this.crates = [];
    this.laserGates = [];
    this.bulkheads = [];
    this.mineClusters = [];
    this.geysers = [];
    this.boss = null;
    this.bossSpawned = false;
    this.playerBolts = [];
    this.enemyBolts = [];
    this.particles = [];
    this.debris = [];
    this.shockwaves = [];
  }

  resetStage(stageIndex = 0) {
    this.stageIndex = Math.floor(clamp(stageIndex, 0, STAGES.length - 1));
    STAGE = STAGES[this.stageIndex];
    this.stage = STAGE;

    this.clearDynamicEntities();
    this.rebuildScenery();

    this.spawned = new Array(STAGE.spawns.length).fill(false);
    this.shotsHit = [];
    this.saidFlags = new Set();
    this.commQueue = [];
    this.commActive = null;
    this.stageTime = 0;
    this.phaseId = STAGE.phases ? STAGE.phases[0].id : STAGE.id;
    this.stats = {
      shots: 0, hits: 0, enemies: 0, bogeys: 0, mines: 0, turrets: 0, towers: 0, rocks: 0,
      debrisRings: 0, rings: 0, goldRings: 0, laserRings: 0,
      cratesCollected: 0, ringChainsCollected: 0,
      gates: 0, laserGatesCleared: 0, bulkheadsCleared: 0,
      mineClustersCleared: 0, geysersPassed: 0, novasUsed: 0,
      bossTurrets: 0, bossCores: 0, bossBonus: 0,
      rolls: 0, deflects: 0, homingDown: 0,
      darts: 0, saucers: 0, gunships: 0, gunshipPods: 0, seekers: 0, barges: 0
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
    this.introTimer = 0;
    this.introShown = 0;
    this.introTypeTimer = 0;
    this.introActive = false;
    this.introStartWingmen = [];

    this.shipGroup.visible = true;
    this.shipGroup.position.set(0, 1.2, STAGE.startZ);
    this.shipGroup.rotation.set(0, 0, 0);
    this.shipGroup.scale.setScalar(0.86);
    this.ship.wingL.rotation.z = 0;
    this.ship.wingR.rotation.z = 0;

    // Wingmen settled in formation around the Ribbit-Wing
    for (let i = 0; i < this.wingmenObj.length; i++) {
      const w = this.wingmenObj[i];
      const g = w.obj.group;
      g.visible = true;
      g.position.set(w.slot.x, 1.2 + w.slot.y, STAGE.startZ + w.slot.z);
      g.rotation.set(0, 0, 0);
      w.obj.wingL.rotation.z = 0;
      w.obj.wingR.rotation.z = 0;
    }

    this.camera.position.set(0, 2.8, STAGE.startZ - 7.6);
    this.camera.rotation.set(0, 0, 0);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(0, 0.8, STAGE.startZ + 15);

    this.el.commBox.classList.add('hidden');
    this.el.bossbar.classList.add('hidden');
    this.el.introOverlay.classList.add('hidden');
    this.setTextCached(this.el.stageName, STAGE.name);
    this.setTextCached(this.el.bossTitle, STAGE.bossName);
  }

  rebuildScenery() {
    if (this.scenery && this.scenery.root) this.scene.remove(this.scenery.root);
    this.scenery = E.buildStageScenery(STAGE.key, STAGE);
    this.scene.add(this.scenery.root);

    const bg = new THREE.Color(STAGE.backgroundColor ?? 0x06101c);
    this.scene.background = bg;
    this.scene.fog = new THREE.FogExp2(STAGE.fogColor ?? 0x06101c, STAGE.fogDensity ?? 0.0032);
    this.renderer.setClearColor(bg, 1);

    this.hemiLight.color.setHex(STAGE.skyLight ?? 0x9ddcff);
    this.hemiLight.groundColor.setHex(STAGE.groundLight ?? 0x18293c);
    this.hemiLight.intensity = STAGE.hemiIntensity ?? 1.04;
    this.sunLight.color.setHex(STAGE.sunColor ?? 0xffffff);
    this.sunLight.intensity = STAGE.sunIntensity ?? 1.0;
  }

  requestStart() {
    audio.init(); // user gesture unlocks AudioContext
    if (this.state === 'title') {
      this.resetStage(0);
      this.startIntro();
    } else if (this.state === 'tally') {
      if (this.stageIndex < STAGES.length - 1) {
        this.resetStage(this.stageIndex + 1);
      } else {
        this.resetStage(0); // campaign complete — play again from Stage 1
      }
      this.startIntro();
    } else if (this.state === 'gameover') {
      this.resetStage(this.stageIndex); // retry the current stage
      this.startIntro();
    }
  }

  startIntro() {
    const el = this.el;
    this.state = 'intro';
    this.introActive = true;
    this.introTimer = 0;
    this.introShown = 0;
    this.introTypeTimer = 0;
    this.stageTime = 0;

    el.titleOverlay.classList.add('hidden');
    el.tallyOverlay.classList.add('hidden');
    el.gameoverOverlay.classList.add('hidden');
    el.hud.classList.add('hidden');
    el.wingmen.classList.add('hidden');
    el.bossbar.classList.add('hidden');
    el.commBox.classList.add('hidden');
    el.flash.style.opacity = '0';

    // Bold SNES-style stage banner + wingman radio callout
    el.introOverlay.classList.remove('hidden');
    el.introOverlay.style.opacity = '1';
    el.introCard.style.setProperty('--intro-accent', STAGE.accent || '#3cf07c');
    el.introCard.style.setProperty('--intro-glow', STAGE.accentGlow || '#ffe75a');
    el.introBanner.textContent = `STAGE ${this.stageIndex + 1} — ${STAGE.name}`;
    const radio = STAGE.introRadio || ['slippy', `All ships check in! Entering ${STAGE.name}!`];
    el.introSpeaker.textContent = radio[0].toUpperCase();
    el.introSpeaker.style.color = SPEAKER_COLOR[radio[0]] || '#ffcf5c';
    el.introText.textContent = '';

    // Scatter the Ribbit-Wing and wingmen — they fly into formation during the intro
    const A = STAGE.startZ;
    this.introStartShip.set(-7.2, 3.2, A + 5.5);
    this.introStartWingmen = [
      [-11.6, 0.0, A + 8.6],   // Slippy
      [9.4, 2.8, A + 8.2],     // Toadsworth
      [4.2, 5.2, A + 6.8]      // Lily
    ];
    this.shipGroup.position.copy(this.introStartShip);
    this.shipGroup.rotation.set(0.18, 0.25, -0.15);
    this.ship.wingL.rotation.z = -0.12;
    this.ship.wingR.rotation.z = -0.12;
    for (let i = 0; i < this.wingmenObj.length; i++) {
      const w = this.wingmenObj[i];
      const s = this.introStartWingmen[i];
      w.obj.group.visible = true;
      w.obj.group.position.set(s[0], s[1], s[2]);
      w.obj.group.rotation.set(0.12, 0.3, (i === 0 ? -0.22 : i === 1 ? 0.22 : -0.1));
      w.obj.wingL.rotation.z = 0.1;
      w.obj.wingR.rotation.z = 0.1;
    }

    // Dramatic front-quarter camera start (ahead-left of the incoming formation)
    this.camera.position.set(-15.5, 4.4, A + 14.0);
    this.camera.lookAt(0.2, 3.2, A + 4.2);

    // Dedicated Stage Intro fanfare + intro theme
    audio.playIntroFanfare(STAGE.musicKey);
    audio.startMusic('intro');
    this.updateToggleLabels();
  }

  finishIntro() {
    this.state = 'playing';
    this.introActive = false;
    this.stageTime = 0;

    const el = this.el;
    el.introOverlay.classList.add('hidden');
    el.introOverlay.style.opacity = '1';
    el.titleOverlay.classList.add('hidden');
    el.tallyOverlay.classList.add('hidden');
    el.gameoverOverlay.classList.add('hidden');

    el.hud.classList.remove('hidden');
    el.wingmen.classList.remove('hidden');
    el.bossbar.classList.add('hidden');
    el.commBox.classList.add('hidden');
    el.flash.style.opacity = '0';

    el.stageName.textContent = STAGE.name;

    audio.setMusicTrack(STAGE.musicKey); // per-level chiptune track
    audio.startJingle();
    this.updateToggleLabels();
    this.updateUI();

    // Opening radio call after controls go live
    const line = STAGE.comms.start;
    this.say(line[0], line[1]);
  }

  // -----------------------------------------------------------------------
  // Cinematic 3.5-second Stage Intro cutscene: front-quarter sweep, formation
  // fly-in, banner + radio callout, then smooth swing behind the Ribbit-Wing.
  // -----------------------------------------------------------------------
  updateIntro(dt) {
    const el = this.el;
    this.introTimer += dt;
    const t = this.introTimer;
    const dur = INTRO_DURATION;
    const sweepEnd = INTRO_SWEEP_END;
    const anchorX = 0, anchorY = 1.2, anchorZ = STAGE.startZ;
    const smooth = u => {
      const c = clamp(u, 0, 1);
      return c * c * (3 - 2 * c);
    };

    // --- Ribbit-Wing flies into formation ---
    const shipU = smooth(clamp(t / 2.35, 0, 1));
    const shipArc = Math.sin(Math.PI * shipU);
    this.shipGroup.position.set(
      lerp(this.introStartShip.x, anchorX, shipU) + shipArc * 0.55,
      lerp(this.introStartShip.y, anchorY, shipU) + shipArc * 0.35,
      lerp(this.introStartShip.z, anchorZ, shipU) - shipArc * 0.25
    );
    const shipBank = Math.sin(shipU * Math.PI) * 0.34 + Math.sin(t * 1.1) * 0.06;
    const shipPitch = -Math.sin(shipU * Math.PI) * 0.22 + Math.sin(t * 0.7) * 0.04;
    this.shipGroup.rotation.set(shipPitch, 0, shipBank);
    this.ship.wingL.rotation.z = shipBank * 0.9 + 0.12 * Math.sin(t * 2.0);
    this.ship.wingR.rotation.z = shipBank * 0.9 + 0.12 * Math.sin(t * 2.0 + 0.4);
    this.ship.engineGlow.scale.setScalar(0.28 * (1 + 0.45 * Math.sin(shipU * Math.PI) + 0.14 * Math.sin(t * 8)));

    // --- Wingmen fly into formation slots ---
    const wingU = smooth(clamp((t - 0.25) / 2.45, 0, 1));
    const wingArc = Math.sin(Math.PI * wingU);
    for (let i = 0; i < this.wingmenObj.length; i++) {
      const w = this.wingmenObj[i];
      const s = this.introStartWingmen[i];
      const slot = w.slot;
      const tx = anchorX + slot.x;
      const ty = anchorY + slot.y;
      const tz = anchorZ + slot.z;
      const g = w.obj.group;
      g.position.set(
        lerp(s[0], tx, wingU) + wingArc * 0.45 * (i === 0 ? -1 : 1),
        lerp(s[1], ty, wingU) + wingArc * 0.3,
        lerp(s[2], tz, wingU) - wingArc * 0.2
      );
      const bank = Math.sin(wingU * Math.PI) * 0.3 + Math.sin(t * 1.2 + i * 0.7) * 0.07;
      g.rotation.set(-Math.sin(wingU * Math.PI) * 0.18, 0, bank);
      w.obj.wingL.rotation.z = bank * 0.85 + 0.1 * Math.sin(t * 1.8 + i);
      w.obj.wingR.rotation.z = bank * 0.85 + 0.1 * Math.sin(t * 1.8 + i + 0.3);
      w.obj.engineGlow.scale.setScalar(0.26 * (1 + 0.35 * Math.sin(wingU * Math.PI) + 0.16 * Math.sin(t * 6 + i)));
    }

    // --- Camera sweep: front-quarter arc, then smooth swing behind the Ribbit-Wing ---
    let camX, camY, camZ, lookX, lookY, lookZ;
    if (t < sweepEnd) {
      const u = smooth(clamp(t / sweepEnd, 0, 1));
      const phi = lerp(2.78, 1.10, u);
      const radius = lerp(21.0, 13.5, u);
      const height = lerp(3.3, 6.4, u);
      camX = anchorX + Math.cos(phi) * radius;
      camY = anchorY + height;
      camZ = anchorZ + Math.sin(phi) * radius;
      lookX = lerp(0.2, anchorX, u);
      lookY = lerp(anchorY + 1.85, anchorY + 0.9, u);
      lookZ = lerp(anchorZ + 4.4, anchorZ - 0.8, u);
    } else {
      const u = smooth(clamp((t - sweepEnd) / (dur - sweepEnd), 0, 1));
      const phi = lerp(1.10, -Math.PI / 2, u);
      const radius = lerp(13.5, 7.6, u);
      const heightRelative = lerp(6.4, 1.48, u);
      camX = anchorX + Math.cos(phi) * radius;
      camY = anchorY + heightRelative;
      camZ = anchorZ + Math.sin(phi) * radius;
      lookX = anchorX;
      lookY = lerp(anchorY + 0.9, anchorY + 0.35, u);
      lookZ = lerp(anchorZ - 0.8, anchorZ + 15, u);
    }
    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(lookX, lookY, lookZ);
    this.camera.rotateZ(-Math.sin(t * 1.7) * 0.1 * clamp((dur - t) / dur, 0, 1));

    // --- Banner radio callout typewriter + animated frog portrait ---
    const radio = STAGE.introRadio || ['slippy', `All ships check in! Entering ${STAGE.name}!`];
    const speaker = radio[0];
    const text = radio[1];
    if (this.introShown < text.length) {
      this.introTypeTimer += dt;
      while (this.introTypeTimer >= 0.03 && this.introShown < text.length) {
        this.introTypeTimer -= 0.03;
        this.introShown++;
        el.introText.textContent = text.slice(0, this.introShown);
        if (this.introShown % 2 === 0) audio.radioBlip(SPEAKER_FREQ[speaker] || 900);
      }
    }
    const idx = SPEAKER_INDEX[speaker] || 0;
    const period = [2.1, 2.6, 1.85][idx];
    const blink = ((this.globalTime + idx * 0.37) % period) < 0.14;
    const typing = this.introShown < text.length;
    const mouthOpen = typing ? 0.62 + 0.38 * Math.sin(this.globalTime * 14 + idx) : 0.12;
    drawFrogPortrait(el.introPortraitCtx, speaker, this.globalTime, blink, mouthOpen, idx);

    // Banner fades out smoothly in the final moments of the cutscene
    el.introOverlay.style.opacity = String(clamp((dur - t) / 0.55, 0, 1));

    if (t >= dur) this.finishIntro();
  }

  // Wingmen flank the Ribbit-Wing in formation during gameplay/idle scenes
  updateWingmenFollow(dt, visible = true) {
    const t = this.globalTime;
    const p = this.player;
    const b = STAGE.bounds;
    for (let i = 0; i < this.wingmenObj.length; i++) {
      const w = this.wingmenObj[i];
      const g = w.obj.group;
      const alive = visible && this.wingmen[i] > 0;
      g.visible = alive;
      if (!alive) continue;
      const slot = w.slot;
      const tx = clamp(p.x + slot.x, -b.x + 0.9, b.x - 0.9);
      const ty = clamp(p.y + slot.y + Math.sin(t * 1.6 + i * 0.9) * 0.22, b.yMin + 0.9, b.yMax - 0.9);
      const tz = p.z + slot.z + Math.sin(t * 1.1 + i) * 0.6;
      const follow = 1 - Math.exp(-dt * 4.6);
      g.position.x = lerp(g.position.x, tx, follow);
      g.position.y = lerp(g.position.y, ty, follow);
      g.position.z = lerp(g.position.z, tz, follow);
      const bank = Math.sin(t * 0.95 + i * 0.8) * 0.18;
      g.rotation.set(Math.sin(t * 0.7 + i) * 0.05, 0, bank);
      w.obj.wingL.rotation.z = bank * 0.9 + Math.sin(t * 1.5 + i) * 0.05;
      w.obj.wingR.rotation.z = bank * 0.9 + Math.sin(t * 1.5 + i + 0.4) * 0.05;
      w.obj.engineGlow.scale.setScalar(0.26 * (1 + 0.18 * Math.sin(t * 6 + i)));
      w.obj.noseGlow.scale.setScalar(0.16 * (1 + 0.12 * Math.sin(t * 4 + i)));
    }
  }

  updateScenery(dt) {
    E.updateStageScenery(this.scenery, this.globalTime, dt, this.camera.position);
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
    for (const w of this.wingmenObj) w.obj.group.visible = false;

    this.el.hud.classList.add('hidden');
    this.el.wingmen.classList.add('hidden');
    this.el.bossbar.classList.add('hidden');
    this.el.commBox.classList.add('hidden');
    this.el.introOverlay.classList.add('hidden');
    this.el.tallyOverlay.classList.add('hidden');
    this.el.gameoverOverlay.classList.remove('hidden');
    this.commActive = null;
    this.commQueue = [];

    this.setTextCached(this.el.gameoverScore, String(this.player.score));
    this.setTextCached(this.el.gameoverBogeys, String(this.stats.enemies));
    this.setTextCached(this.el.gameoverSub, `SHIELDS DEPLETED — ${STAGE.name} RUN FAILED`);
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
    this.el.introOverlay.classList.add('hidden');
    this.commActive = null;
    this.commQueue = [];

    const s = this.stats;
    const acc = s.shots > 0 ? Math.round((s.hits / s.shots) * 100) : 0;

    this.setTextCached(this.el.tallyTitle, `STAGE ${this.stageIndex + 1} CLEAR`);
    this.setTextCached(this.el.tallySub, `${STAGE.name} — ${STAGE.bossName} DEFEATED`);
    this.setTextCached(this.el.tallyScore, String(this.player.score));
    this.setTextCached(this.el.tallyBogeys, String(s.enemies));
    this.setTextCached(this.el.tallyMines, String(s.mines));
    this.setTextCached(this.el.tallyTurrets, String(s.turrets));
    this.setTextCached(this.el.tallyTowers, String(s.towers));
    this.setTextCached(this.el.tallyRocks, String(s.rocks));
    this.setTextCached(this.el.tallyRings, `${s.goldRings} GOLD / ${s.laserRings} LASER / ${s.cratesCollected} CRATES / ${s.ringChainsCollected} CHAINS`);
    this.setTextCached(this.el.tallyGates, `${s.gates} CLEARED`);
    this.setTextCached(this.el.tallyBulkheads, String(s.bulkheadsCleared));
    this.setTextCached(this.el.tallyMineClusters, String(s.mineClustersCleared));
    this.setTextCached(this.el.tallyGeysers, String(s.geysersPassed));
    this.setTextCached(this.el.tallyAccuracy, `${acc}% (${s.hits}/${s.shots})`);
    this.setTextCached(this.el.tallyShield, `${Math.round(this.player.shields)}%`);
    this.setTextCached(this.el.tallyNova, `${s.novasUsed} USED / ${this.player.novaCount} LEFT`);
    this.setTextCached(this.el.tallyBonus, String(s.bossBonus));
    this.setTextCached(this.el.tallyTime, formatTime(this.stageTime));

    const next = this.stageIndex < STAGES.length - 1;
    this.el.tallyRestart.textContent = next
      ? `PRESS START — NEXT: STAGE ${this.stageIndex + 2}`
      : 'PRESS START — PLAY AGAIN';
    this.setTextCached(this.el.tallyFoot, next
      ? `Next stop: ${STAGES[this.stageIndex + 1].name}`
      : 'Campaign complete — fly it again!');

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

    // Controls locked during the cinematic stage intro cutscene
    if (this.state === 'intro') return;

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

  currentPhase() {
    const phases = STAGE.phases || [{ id: STAGE.id, name: STAGE.phaseName || STAGE.name, start: STAGE.startZ }];
    let active = phases[0];
    for (const ph of phases) {
      if (this.player.z >= ph.start) active = ph;
    }
    return active;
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
    const phase = this.currentPhase();
    this.setTextCached(el.phaseVal, `PHASE ${phase.id} — ${phase.name}`);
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
      this.setTextCached(el.bossTitle, STAGE.bossName);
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
        : d.type === 'arch' ? 38
        : d.type === 'pillars' ? 38
        : (d.type === 'debrisRing' || d.type === 'ringChain') ? 40
        : d.type === 'crate' ? 30
        : d.type === 'laserGate' ? 40
        : d.type === 'bulkhead' ? 44
        : d.type === 'mineCluster' ? 32
        : d.type === 'geyser' ? 30
        : d.type === 'dart' ? 24
        : d.type === 'saucer' ? 26
        : d.type === 'gunship' ? 26
        : d.type === 'seeker' ? 24
        : d.type === 'barge' ? 30
        : 22;

      if (pz >= d.z - lead) {
        if (pz > d.z + 40 && !ENEMY_WAVE_TYPES.has(d.type)) {
          this.spawned[i] = true; // too late; obstacle/collectible skipped silently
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

    // Escalating phase radio cue (Stage 3 transitions into Phase 4 Core Approach & Boss)
    const phase = this.currentPhase();
    if (phase.id !== this.phaseId) {
      this.phaseId = phase.id;
      const line = STAGE.comms['phase' + phase.id];
      if (line) this.sayOnce('phase' + phase.id, line[0], line[1]);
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
      const variant = d.variant || 'ground';
      let mesh, posVector, barrelOffset, domeOffset, turretY, baseY;
      let groupScale;
      if (variant === 'rail') {
        const side = d.side ?? (d.x >= 0 ? 1 : -1);
        mesh = E.buildRailTurret(side);
        turretY = d.y ?? 3.0;
        mesh.group.position.set(d.x, turretY, d.z);
        groupScale = 0.74;
        barrelOffset = new THREE.Vector3(mesh.armX, 0.8, 0.35);
        domeOffset = new THREE.Vector3(mesh.armX, 0.4, 0.1);
        posVector = new THREE.Vector3(d.x + domeOffset.x, turretY + domeOffset.y, d.z + domeOffset.z);
      } else if (variant === 'pillbox') {
        mesh = E.buildPopUpPillbox();
        baseY = STAGE.oceanY + 0.4;
        mesh.group.position.set(d.x, baseY, d.z);
        groupScale = 0.78;
        barrelOffset = new THREE.Vector3(0, 1.9, 0.25);
        domeOffset = new THREE.Vector3(0, 1.55, 0.15);
        posVector = new THREE.Vector3(d.x, baseY + domeOffset.y, d.z + domeOffset.z);
      } else {
        mesh = E.buildTurret();
        turretY = STAGE.oceanY + 1.75;
        mesh.group.position.set(d.x, turretY, d.z);
        groupScale = 0.6;
        barrelOffset = new THREE.Vector3(0, 0.8, 0.1);
        domeOffset = new THREE.Vector3(0, 0, 0);
        posVector = new THREE.Vector3(d.x, turretY, d.z);
      }
      mesh.group.scale.setScalar(groupScale);
      this.dynamicRoot.add(mesh.group);
      this.turrets.push({
        desc: d, variant, group: mesh.group, barrelMesh: mesh.barrelMesh, glowMesh: mesh.glowMesh,
        domeMesh: mesh.dome || null,
        posVector, barrelOffset, domeOffset, baseY: baseY ?? turretY, rise: 0.0,
        hp: 40, maxHp: 40, alive: true, spawnZ: d.z, hitRadius: variant === 'ground' ? 1.6 : 1.4,
        fireTimer: rand(0.7, 2.2),
        cooldown: variant === 'ground' ? rand(2.2, 2.9) : rand(2.1, 2.8),
        telegraphTimer: 0, armed: false, phase: rand(0, 6.28)
      });
      if (variant === 'pillbox') audio.pillboxPop();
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
        toppled: false, triggerDist: d.triggerDist ?? 16, hitCooldown: 0,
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
    } else if (d.type === 'dart') {
      this.spawnDartWave(d, d.formation || 'v', Math.min(d.count || 4, 5));
      if (this.bogeyWaveCount === 1) {
        this.say('slippy', STAGE.comms.bogey1[1]);
      } else {
        this.sayOnce('bogeyLater', STAGE.comms.bogeyLater[0], STAGE.comms.bogeyLater[1]);
      }
    } else if (d.type === 'saucer') {
      const count = Math.min(Math.max(1, d.count || 2), 3);
      const b = STAGE.bounds;
      for (let i = 0; i < count; i++) {
        const mesh = E.buildDiscSaucer();
        mesh.group.scale.setScalar(0.8);
        const relX = (i % 2 === 0 ? -6.2 : 6.2) + rand(-0.6, 0.6);
        const relY = rand(-1.6, 1.8);
        const x = clamp(this.player.x + relX, -b.x + 1.6, b.x - 1.6);
        const y = clamp(this.player.y + relY, b.yMin + 1.2, b.yMax - 1.0);
        const z = d.z + i * 0.7 + rand(-0.3, 0.3);
        mesh.group.position.set(x, y, z);
        this.dynamicRoot.add(mesh.group);
        this.bogeys.push({
          desc: d, archetype: 'saucer', mesh, hp: 18, maxHp: 18, alive: true,
          spawnZ: d.z, phaseOffset: rand(0, 6.28), hitRadius: 1.85,
          baseX: relX, baseY: relY,
          fireTimer: rand(1.1, 2.0), cooldown: rand(2.1, 2.8),
          strafePhase: i * 1.7, volleyCount: 0
        });
      }
      this.sayOnce('saucerHint', STAGE.comms.saucerHint[0], STAGE.comms.saucerHint[1]);
    } else if (d.type === 'gunship') {
      const count = Math.min(Math.max(1, d.count || 1), 2);
      const b = STAGE.bounds;
      for (let i = 0; i < count; i++) {
        const mesh = E.buildTwinPodGunship();
        mesh.group.scale.setScalar(0.78);
        const relX = (i % 2 === 0 ? -1.4 : 1.4) + rand(-0.7, 0.7);
        const relY = rand(-0.8, 0.9);
        const x = clamp(this.player.x + relX, -b.x + 1.5, b.x - 1.5);
        const y = clamp(this.player.y + relY, b.yMin + 1.2, b.yMax - 1.0);
        const z = d.z + i * 0.8;
        mesh.group.position.set(x, y, z);
        this.dynamicRoot.add(mesh.group);
        const pods = [
          { node: mesh.podL, glow: mesh.podLGlow, side: -1, localOffset: mesh.podL.position.clone() },
          { node: mesh.podR, glow: mesh.podRGlow, side: 1, localOffset: mesh.podR.position.clone() }
        ].map(pd => ({
          node: pd.node, glow: pd.glow, side: pd.side, localOffset: pd.localOffset.clone(),
          hp: 12, maxHp: 12, alive: true, hitRadius: 1.2,
          worldPos: new THREE.Vector3(pd.localOffset.x, pd.localOffset.y, pd.localOffset.z).add(mesh.group.position)
        }));
        this.bogeys.push({
          desc: d, archetype: 'gunship', mesh, hp: 46, maxHp: 46, alive: true,
          spawnZ: d.z, phaseOffset: rand(0, 6.28), baseX: relX, baseY: relY,
          hitRadius: 1.7, pods, volleyCount: 0,
          fireTimer: rand(1.2, 2.3), cooldown: rand(2.5, 3.3)
        });
      }
      this.sayOnce('gunshipHint', STAGE.comms.gunshipHint[0], STAGE.comms.gunshipHint[1]);
    } else if (d.type === 'seeker') {
      const count = Math.min(Math.max(1, d.count || 3), 4);
      const b = STAGE.bounds;
      const lanes = [-6.0, -2.2, 2.8, 6.2];
      audio.seekerWhine();
      for (let i = 0; i < count; i++) {
        const mesh = E.buildKamikazeSeeker();
        mesh.group.scale.setScalar(0.55);
        const dx = lanes[i % lanes.length] + rand(-0.55, 0.55);
        const x = clamp(this.player.x + dx, -b.x + 1.4, b.x - 1.4);
        const y = clamp(1.4 + rand(-1.5, 1.5), b.yMin + 1.2, b.yMax - 1.0);
        const z = d.z + i * 0.75 + rand(-0.25, 0.25);
        mesh.group.position.set(x, y, z);
        this.dynamicRoot.add(mesh.group);
        this.seekers.push({
          desc: d, mesh, hp: 9, maxHp: 9, alive: true, spawnZ: d.z, hitRadius: 1.35,
          collisionRadius: 1.8, phaseOffset: rand(0, 6.28), homeX: x, homeY: y,
          state: 'telegraph', telegraphTimer: rand(0.85, 1.05) + i * 0.12,
          lockX: clamp(this.player.x + rand(-0.3, 0.3), -b.x + 1.4, b.x - 1.4),
          lockY: clamp(this.player.y + rand(-0.3, 0.3), b.yMin + 1.2, b.yMax - 1.0),
          dashSpeed: rand(24, 28),
          prevPos: new THREE.Vector3(x, y, z)
        });
      }
      this.sayOnce('seekerHint', STAGE.comms.seekerHint[0], STAGE.comms.seekerHint[1]);
    } else if (d.type === 'barge') {
      const mesh = E.buildMinelayerBarge();
      mesh.group.scale.setScalar(0.78);
      const b = STAGE.bounds;
      const relX = rand(-2.4, 2.4);
      const relY = rand(-0.6, 0.8);
      const x = clamp(this.player.x + relX, -b.x + 2.0, b.x - 2.0);
      const y = clamp(this.player.y + relY, b.yMin + 1.5, b.yMax - 1.2);
      const z = d.z;
      mesh.group.position.set(x, y, z);
      this.dynamicRoot.add(mesh.group);
      this.bogeys.push({
        desc: d, archetype: 'barge', mesh, hp: 64, maxHp: 64, alive: true,
        spawnZ: d.z, phaseOffset: rand(0, 6.28), baseX: relX, baseY: relY,
        hitRadius: 2.1, minesLaid: 0, maxMines: Math.min(5, d.maxMines || 4),
        layTimer: rand(0.9, 1.4), layCooldown: rand(1.5, 2.0), minePhase: rand(0, 6.28)
      });
      const escorts = Math.min(Math.max(0, d.escorts || 0), 4);
      for (let i = 0; i < escorts; i++) {
        const dartX = clamp(x + (i - (escorts - 1) / 2) * 2.6 + rand(-0.3, 0.3), -b.x + 1.2, b.x - 1.2);
        const dartY = clamp(y + rand(-1.0, 1.2), b.yMin + 1.2, b.yMax - 0.9);
        this.spawnEscortDart(d, dartX, dartY, z + 0.7 + i * 0.45, i);
      }
      this.sayOnce('bargeHint', STAGE.comms.bargeHint[0], STAGE.comms.bargeHint[1]);
    } else if (d.type === 'arch') {
      const span = d.span ?? 7.5;
      const mesh = E.buildPlanetaryArch(span);
      mesh.group.position.set(d.x, d.y, d.z);
      mesh.group.rotation.z = (d.x < 0 ? -1 : 1) * 0.06;
      this.dynamicRoot.add(mesh.group);
      this.arches.push({
        desc: d, mesh, group: mesh.group, glowNodes: mesh.glowNodes, blocks: mesh.blocks,
        centerX: d.x, centerY: d.y, z: d.z, span, halfSpan: span / 2,
        floorY: d.y - 1.7, depthZ: 1.6,
        spawnZ: d.z, passed: false, alive: true, phase: rand(0, 6.28)
      });
      this.sayOnce('archHint', STAGE.comms.archHint[0], STAGE.comms.archHint[1]);
    } else if (d.type === 'pillars') {
      const cols = d.columns || [{ x: -5.2, z: -3.4 }, { x: 1.8, z: 0.2 }, { x: 6.6, z: 3.8 }];
      const height = d.height ?? 17.2;
      const baseY = STAGE.oceanY - 0.2;
      for (let i = 0; i < cols.length; i++) {
        const col = cols[i];
        const mesh = E.buildSlalomPillar(height);
        const zPos = d.z + col.z;
        mesh.group.position.set(col.x, baseY, zPos);
        this.dynamicRoot.add(mesh.group);
        this.slalomPillars.push({
          desc: d, mesh, group: mesh.group, segments: mesh.segments,
          crown: mesh.crown, crownMat: mesh.crownMat,
          basePos: new THREE.Vector3(col.x, baseY, zPos),
          x: col.x, z: zPos, yBase: baseY, height,
          radius: mesh.radius, collisionRadius: mesh.radius + 1.35,
          spawnZ: d.z, alive: true, hitCooldown: 0, phase: rand(0, 6.28)
        });
      }
      this.sayOnce('pillarsHint', STAGE.comms.pillarsHint[0], STAGE.comms.pillarsHint[1]);
    } else if (d.type === 'debrisRing' || d.type === 'ringChain') {
      this.spawnDebrisRingEntity(d);
    } else if (d.type === 'crate') {
      this.spawnCrateEntity(new THREE.Vector3(d.x, d.y, d.z), d, false);
      this.sayOnce('crateHint', STAGE.comms.crateHint[0], STAGE.comms.crateHint[1]);
    } else if (d.type === 'laserGate') {
      const orientation = d.orientation === 'vertical' ? 'vertical' : 'horizontal';
      const bounds = STAGE.bounds;
      const fast = !!d.fast;
      let halfSpan, centerX, centerY;
      if (orientation === 'horizontal') {
        halfSpan = Math.max(3.0, bounds.x - 1.25);
        centerX = 0;
        centerY = d.y ?? 0;
      } else {
        halfSpan = Math.max(3.0, (bounds.yMax - bounds.yMin) / 2 - 1.25);
        centerX = d.x ?? 0;
        centerY = (bounds.yMax + bounds.yMin) / 2;
      }
      const mesh = E.buildLaserGridGate(orientation, halfSpan, d.color || 'cyan');
      const center = new THREE.Vector3(centerX, centerY, d.z);
      mesh.group.position.copy(center);
      this.dynamicRoot.add(mesh.group);
      const nodeHp = fast ? 8 : 10;
      const nodes = mesh.nodes.map(n => ({
        node: n.node, bracket: n.bracket, mount: n.mount, core: n.core, glowRing: n.glowRing,
        basePos: n.basePos.clone(), worldPos: n.basePos.clone().add(center),
        hp: nodeHp, maxHp: nodeHp, alive: true, hitRadius: 1.25
      }));
      this.laserGates.push({
        desc: d, mesh, group: mesh.group, orientation, center,
        laneX: centerX, laneY: centerY, halfSpan,
        beamMesh: mesh.beamMesh, beamMat: mesh.beamMat, nodes,
        beamHalfWidth: 1.9, hp: nodeHp, alive: true, active: true, passed: false,
        spawnZ: d.z, fast, phase: rand(0, 6.28), pulseRate: fast ? 6.2 : 3.4,
        meshDead: false, nodeHp
      });
      this.sayOnce('laserGateHint', STAGE.comms.laserGateHint[0], STAGE.comms.laserGateHint[1]);
    } else if (d.type === 'bulkhead') {
      const bounds = STAGE.bounds;
      const panelWidth = bounds.x + 2.4;
      const panelHeight = (bounds.yMax - bounds.yMin) + 4.0;
      const centerY = (bounds.yMax + bounds.yMin) / 2;
      const mesh = E.buildBlastBulkhead(panelWidth, panelHeight);
      const centerX = d.x ?? 0;
      const center = new THREE.Vector3(centerX, centerY, d.z);
      mesh.group.position.copy(center);
      this.dynamicRoot.add(mesh.group);
      this.bulkheads.push({
        desc: d, mesh, group: mesh.group, panels: mesh.panels,
        hub: mesh.hub, hubRing: mesh.hubRing, hubGlow: mesh.hubGlow,
        panelWidth, panelHeight, centerX, centerY, centerZ: d.z, center,
        minGap: 0.45, gapMargin: 0.55, maxGap: 4.3, period: BULKHEAD_PERIOD,
        timingOffset: d.timingOffset ?? 0.0,
        gapHalf: 4.3, openFraction: 1.0, prevOpenFraction: 1.0, hitCooldown: 0,
        alive: true, passed: false, spawnZ: d.z, meshDead: false, phase: rand(0, 6.28)
      });
      audio.bulkheadSlide();
      this.sayOnce('bulkheadHint', STAGE.comms.bulkheadHint[0], STAGE.comms.bulkheadHint[1]);
    } else if (d.type === 'mineCluster') {
      const count = Math.max(4, Math.min(6, Math.floor(d.count || 4)));
      const seed = Math.floor(Math.abs(d.z) * 57 + Math.abs(d.x || 0) * 11 + count * 13);
      const mesh = E.buildMineCluster(count, seed);
      const center = new THREE.Vector3(d.x, d.y, d.z);
      mesh.group.position.copy(center);
      this.dynamicRoot.add(mesh.group);
      const capHp = d.capHp ?? 10;
      const capacitor = {
        node: mesh.capacitorNode, mesh: mesh.capacitorMesh, glow: mesh.capacitorGlow,
        ring: mesh.capacitorRing, mat: mesh.capacitorMat,
        hp: capHp, maxHp: capHp, alive: true, hitRadius: 1.5,
        worldPos: center.clone(), phaseOff: rand(0, 6.28)
      };
      const members = mesh.mines.map(m => ({
        group: m.group, core: m.core, glow: m.glow, orbit: m.orbit, coreMat: m.coreMat,
        localPos: m.localPos.clone(), basePos: m.localPos.clone(), angle: m.angle,
        phase: m.phase, spin: m.spin,
        worldPos: center.clone().add(m.localPos),
        hp: 6, maxHp: 6, alive: true, hitRadius: 1.2
      }));
      const tethers = mesh.tethers.map(t => ({
        mesh: t.mesh, mat: t.mat, mineIndex: t.mineIndex, baseOpacity: t.baseOpacity
      }));
      this.mineClusters.push({
        desc: d, mesh, group: mesh.group, capacitor, members, tethers,
        center, spawnZ: d.z, hollowRadius: 2.4, outerRadius: 6.4, hitCooldown: 0,
        alive: true, phase: rand(0, 6.28), meshDead: false
      });
      this.sayOnce('mineClusterHint', STAGE.comms.mineClusterHint[0], STAGE.comms.mineClusterHint[1]);
    } else if (d.type === 'geyser') {
      const bounds = STAGE.bounds;
      const side = d.side === 'ceiling' ? 'ceiling' : 'ground';
      const mesh = E.buildThermalGeyser(side);
      const ventY = side === 'ceiling' ? bounds.yMax + 0.2 : STAGE.oceanY + 1.0;
      mesh.group.position.set(d.x, ventY, d.z);
      mesh.group.scale.setScalar(0.95);
      if (side === 'ceiling') mesh.group.rotation.x = Math.PI;
      this.dynamicRoot.add(mesh.group);
      const spanHeight = bounds.yMax - bounds.yMin;
      const centerY = (bounds.yMax + bounds.yMin) / 2;
      const colGeo = new THREE.CylinderGeometry(0.85, 1.25, spanHeight, 6);
      const colMat = new THREE.MeshBasicMaterial({
        color: side === 'ceiling' ? 0xffc24e : 0xff8a35,
        transparent: true, opacity: 0.82, fog: false, depthWrite: false
      });
      const columnMesh = new THREE.Mesh(colGeo, colMat);
      columnMesh.position.set(d.x, centerY, d.z);
      columnMesh.visible = false;
      this.dynamicRoot.add(columnMesh);
      this.geysers.push({
        desc: d, mesh, group: mesh.group, ventCore: mesh.ventCore, bubbles: mesh.bubbles,
        ventRing: mesh.ventRing, ventX: d.x, ventY, ventZ: d.z, side, centerY,
        columnMesh, columnMat: colMat, spanHeight,
        spawnZ: d.z, spawnAge: 0, cycleAge: 0, state: 'warn', lastState: 'warn',
        warnDuration: GEYSER_WARN, eruptDuration: GEYSER_ERUPT, cycleDuration: GEYSER_CYCLE,
        laneHalfWidth: 2.4, alive: true, passed: false, phase: rand(0, 6.28), meshDead: false
      });
      audio.geyserWarn();
      this.sayOnce('geyserHint', STAGE.comms.geyserHint[0], STAGE.comms.geyserHint[1]);
    } else if (d.type === 'mineHint') {
      // no-op placeholder
    }

    if (d.type === 'mine') {
      this.sayOnce('minesHint', STAGE.comms.mines[0], STAGE.comms.mines[1]);
    }
  }


  spawnDartWave(d, formation = 'v', count = 4) {
    const bounds = STAGE.bounds;
    const startZenith = Math.min(bounds.yMax - 1.0, 3.8);
    const vXs = [-3.6, -1.8, 0.0, 1.8, 3.6];
    const vYs = [0.9, 0.2, -0.5, 1.6, -1.1];
    const corkscrew = formation === 'corkscrew';
    for (let i = 0; i < count; i++) {
      const mesh = E.buildInterceptorDart();
      mesh.group.scale.setScalar(0.62);
      let relX, relY, mz;
      if (corkscrew) {
        relX = ((i - (count - 1) / 2) * 3.2) + rand(-0.35, 0.35);
        relY = startZenith * Math.cos(i * 1.15 + rand(0, 0.6));
        mz = d.z + i * 0.95 + rand(-0.2, 0.2);
      } else {
        relX = vXs[i % vXs.length] + rand(-0.25, 0.25);
        relY = vYs[i % vYs.length] + rand(-0.22, 0.22);
        mz = d.z + i * 0.5 + rand(-0.18, 0.18);
      }
      const x = clamp(this.player.x + relX, -bounds.x + 1.4, bounds.x - 1.4);
      const y = clamp(this.player.y + relY, bounds.yMin + 1.1, bounds.yMax - 1.0);
      mesh.group.position.set(x, y, mz);
      mesh.group.rotation.z = corkscrew ? i * 0.7 : (i % 2 ? 0.12 : -0.12);
      this.dynamicRoot.add(mesh.group);
      this.bogeys.push({
        desc: d, archetype: 'dart', formation, mesh, hp: 11, maxHp: 11, alive: true,
        spawnZ: d.z, phaseOffset: rand(0, 6.28), hitRadius: 1.35,
        baseX: relX, baseY: relY,
        fireTimer: rand(0.7, 1.5), cooldown: rand(1.4, 2.1),
        volleyCount: 0, weaveIndex: i,
        weaveAmp: corkscrew ? Math.min(2.6, bounds.yMax - 1.4) : 0.8,
        weaveAmpX: corkscrew ? 1.6 : 0.4,
        weaveSpeed: corkscrew ? 2.2 : 0.85
      });
    }
    this.bogeyWaveCount++;
  }

  spawnEscortDart(d, x, y, z, index) {
    const mesh = E.buildInterceptorDart();
    mesh.group.scale.setScalar(0.58);
    mesh.group.position.set(x, y, z);
    mesh.group.rotation.z = index * 0.45;
    this.dynamicRoot.add(mesh.group);
    this.bogeys.push({
      desc: d, archetype: 'dart', formation: 'escort', mesh, hp: 11, maxHp: 11, alive: true,
      spawnZ: z, phaseOffset: rand(0, 6.28), hitRadius: 1.35,
      baseX: x - this.player.x, baseY: y - this.player.y,
      fireTimer: rand(0.9, 1.7), cooldown: rand(1.6, 2.3), volleyCount: 0,
      weaveIndex: index, weaveAmp: 1.1, weaveAmpX: 0.7, weaveSpeed: 1.5
    });
  }

  spawnDebrisRingEntity(d) {
    const hollow = d.hollow ?? 3.4;
    const outer = d.outer ?? 5.8;
    const seed = Math.floor(Math.abs(d.z) * 41 + Math.abs(d.x || 0) * 13 + (d.type === 'ringChain' ? 97 : 31));
    const mesh = E.buildDebrisRing(seed, hollow, outer, 10);
    const center = new THREE.Vector3(d.x ?? 0, d.y ?? 0, d.z);
    mesh.group.position.copy(center);
    this.dynamicRoot.add(mesh.group);
    const ring = {
      desc: d, mesh, group: mesh.group, ringGroup: mesh.ringGroup, chunks: mesh.chunks,
      center: center.clone(), hollowRadius: hollow, outerRadius: outer, hitRadius: outer,
      hp: 30, maxHp: 30, alive: true, spawnZ: d.z, passed: false,
      phase: rand(0, 6.28), spinSpeed: 1.9, meshDead: false, hitCooldown: 0,
      chain: d.type === 'ringChain'
    };
    this.debrisRings.push(ring);

    if (d.type === 'ringChain') {
      const ringKind = d.ringKind || 'gold';
      const ringMesh = E.buildRing(ringKind);
      ringMesh.group.position.copy(center);
      this.dynamicRoot.add(ringMesh.group);
      this.rings.push({
        desc: { type: 'ring', kind: ringKind }, mesh: ringMesh, kind: ringKind, radius: 2.55,
        center: center.clone(), alive: true, passed: false, meshDead: false,
        ringChain: true, chainOwner: ring
      });
      if (d.withCrate !== false) {
        this.spawnCrateEntity(center.clone(), { type: 'crate', withRingChain: true }, true);
      }
      this.sayOnce('ringChainHint', STAGE.comms.ringChainHint[0], STAGE.comms.ringChainHint[1]);
    } else {
      const item = d.innerItem || 'gold';
      if (item === 'crate') {
        this.spawnCrateEntity(center.clone(), { type: 'crate', fromDebrisRing: true }, true);
      } else {
        const ringMesh = E.buildRing(item);
        ringMesh.group.position.copy(center);
        this.dynamicRoot.add(ringMesh.group);
        this.rings.push({
          desc: { type: 'ring', kind: item }, mesh: ringMesh, kind: item, radius: 2.55,
          center: center.clone(), passed: false, meshDead: false, fromDebrisRing: true
        });
      }
      this.sayOnce('debrisRingHint', STAGE.comms.debrisRingHint[0], STAGE.comms.debrisRingHint[1]);
    }
  }

  spawnCrateEntity(center, desc, fromHidden = false) {
    const mesh = E.buildSupplyCrate();
    mesh.group.scale.setScalar(0.85);
    mesh.group.position.copy(center);
    this.dynamicRoot.add(mesh.group);
    this.crates.push({
      desc, mesh, group: mesh.group, center: center.clone(), radius: 2.25,
      spawnZ: center.z, alive: true, passed: false, phase: rand(0, 6.28),
      meshDead: false, fromHidden
    });
  }

  spawnBoss() {
    if (this.boss) return;
    const cfg = STAGE.boss;
    const kind = cfg.kind || 'heron';
    const centerZ = cfg.z;

    // Clear any lingering hostiles and course hazards as the dreadnought arrives,
    // keeping the boss arena clean and leaving no unfair leftover walls behind.
    for (const bg of this.bogeys) {
      if (bg.alive) {
        bg.alive = false;
        this.dynamicRoot.remove(bg.mesh.group);
      }
    }
    for (const seeker of this.seekers) {
      if (seeker.alive) {
        seeker.alive = false;
        this.dynamicRoot.remove(seeker.mesh.group);
      }
    }
    for (const t of this.turrets) {
      if (t.alive) {
        t.alive = false;
        this.dynamicRoot.remove(t.group);
      }
    }
    for (const a of this.arches) {
      if (a.alive) { a.alive = false; a.passed = true; this.dynamicRoot.remove(a.group); }
    }
    for (const p of this.slalomPillars) {
      if (p.alive) { p.alive = false; this.dynamicRoot.remove(p.group); }
    }
    for (const ring of this.debrisRings) {
      if (ring.alive) {
        ring.alive = false;
        ring.passed = true;
        this.dynamicRoot.remove(ring.group);
      }
    }
    for (const crate of this.crates) {
      if (crate.alive) {
        crate.alive = false;
        crate.passed = true;
        this.dynamicRoot.remove(crate.group);
      }
    }
    for (const lg of this.laserGates) {
      if (lg.alive) {
        lg.alive = false;
        lg.passed = true;
        this.dynamicRoot.remove(lg.group);
      }
    }
    for (const bh of this.bulkheads) {
      if (bh.alive) {
        bh.alive = false;
        bh.passed = true;
        this.dynamicRoot.remove(bh.group);
      }
    }
    for (const mc of this.mineClusters) {
      if (mc.alive) {
        mc.alive = false;
        mc.meshDead = true;
        this.dynamicRoot.remove(mc.group);
      }
    }
    for (const gy of this.geysers) {
      if (gy.alive) {
        gy.alive = false;
        gy.passed = true;
        gy.columnMesh.visible = false;
        this.dynamicRoot.remove(gy.group);
        this.dynamicRoot.remove(gy.columnMesh);
      }
    }
    for (const tower of this.towers) {
      if (tower.alive) {
        tower.alive = false;
        this.dynamicRoot.remove(tower.group);
      }
    }
    for (const m of this.mines) {
      if (m.alive) {
        m.alive = false;
        this.dynamicRoot.remove(m.mesh.group);
      }
    }
    for (const rc of this.rockClusters) {
      if (rc.alive) {
        rc.alive = false;
        this.dynamicRoot.remove(rc.group);
      }
    }
    for (const ring of this.rings) {
      if (!ring.meshDead) {
        ring.meshDead = true;
        ring.passed = true;
        this.dynamicRoot.remove(ring.mesh.group);
      }
    }
    for (const gate of this.gates) {
      if (!gate.meshDead) {
        gate.meshDead = true;
        gate.passed = true;
        this.dynamicRoot.remove(gate.mesh.group);
      }
    }
    for (const crate of this.crates) {
      if (crate.alive) {
        crate.alive = false;
        crate.meshDead = true;
        crate.passed = true;
        this.dynamicRoot.remove(crate.group);
      }
    }

    let boss = null;

    if (kind === 'heron') {
      // STAGE 1 — The Iron Heron: bird-shaped carrier dreadnought
      const heron = E.buildIronHeron();
      heron.root.position.set(0, 0, centerZ);
      this.dynamicRoot.add(heron.root);

      const turrets = heron.turrets.map(t => ({
        node: t.node, pedestal: t.pedestal, barrel: t.barrel, glow: t.glow, def: t.def,
        hp: cfg.turretHp, maxHp: cfg.turretHp, alive: true,
        fireTimer: rand(0.9, 2.4), cooldown: rand(2.0, 2.8),
        worldPos: new THREE.Vector3(t.def.x, t.def.y, centerZ + t.def.z),
        hitRadius: 2.9, phaseOff: rand(0, 6.28)
      }));
      const cores = heron.cores.map(c => ({
        node: c.node, mesh: c.mesh, shell: c.shell, glow: c.glow, mat: c.mat, def: c.def,
        hp: cfg.coreHp, maxHp: cfg.coreHp, alive: true,
        fireTimer: rand(0.8, 2.5), cooldown: rand(2.1, 2.9),
        worldPos: new THREE.Vector3(c.def.x, c.def.y, centerZ + c.def.z),
        hitRadius: 2.7, phaseOff: rand(0, 6.28)
      }));
      boss = {
        kind,
        root: heron.root, hull: heron.hull, beak: heron.beak,
        wingL: heron.wingL, wingR: heron.wingR, engines: heron.engines,
        centerZ,
        turrets, cores,
        homingTimer: 0.9, homingCooldown: 1.35
      };
    } else if (kind === 'crusher') {
      // STAGE 2 — Crusher Core: rotating octagonal rock-and-steel asteroid station
      const crusher = E.buildCrusherCore();
      crusher.root.position.set(0, 0, centerZ);
      this.dynamicRoot.add(crusher.root);

      const turrets = crusher.plates.map(p => ({
        node: p.node, mesh: p.mesh, stud: p.stud, glow: p.glow,
        baseAngle: p.baseAngle, radius: p.radius, zOffset: p.zOffset,
        hp: cfg.turretHp, maxHp: cfg.turretHp, alive: true,
        fireTimer: rand(0.9, 2.3), cooldown: rand(2.0, 2.8),
        worldPos: new THREE.Vector3(
          Math.cos(p.baseAngle) * p.radius,
          Math.sin(p.baseAngle) * p.radius,
          centerZ + p.zOffset - 1.3
        ),
        hitRadius: 2.9, phaseOff: rand(0, 6.28)
      }));

      const cores = [{
        node: crusher.reactorNode, mesh: crusher.reactorMesh, shell: crusher.shell,
        glow: crusher.glow, ring: crusher.reactorRing, mat: crusher.reactorMat,
        def: { x: 0, y: 0, z: -5.4 },
        hp: cfg.coreHp, maxHp: cfg.coreHp, alive: true,
        fireTimer: rand(0.9, 2.3), cooldown: rand(2.0, 2.8),
        worldPos: new THREE.Vector3(0, 0, centerZ - 5.4),
        hitRadius: 2.9, phaseOff: rand(0, 6.28)
      }];

      boss = {
        kind,
        root: crusher.root,
        hullSpin: crusher.hullSpin,
        hull: crusher.hull,
        rim: crusher.rim,
        plateRing: crusher.plateRing,
        reactorNode: crusher.reactorNode,
        reactorMesh: crusher.reactorMesh,
        reactorRing: crusher.reactorRing,
        reactorMat: crusher.reactorMat,
        engines: crusher.engines,
        centerZ,
        turrets, cores,
        meltdownTimer: 0.8
      };
    } else {
      // STAGE 3 — Emperor Croak Flagship: twin-hulled command cruiser
      const emperor = E.buildEmperorCroakFlagship();
      emperor.root.position.set(0, 0, centerZ);
      this.dynamicRoot.add(emperor.root);

      const turrets = emperor.hatches.map((h, i) => ({
        node: h.node, frame: h.frame, door: h.door, glow: h.glow, bayRing: h.bayRing,
        def: h.def, hatchIndex: i,
        hp: cfg.turretHp, maxHp: cfg.turretHp, alive: true,
        fireTimer: rand(0.9, 2.2), cooldown: rand(2.3, 3.0),
        spawnTimer: rand(1.8, 3.2),
        worldPos: new THREE.Vector3(h.def.x, h.def.y, centerZ + h.def.z - 1.0),
        hitRadius: 2.9, phaseOff: rand(0, 6.28)
      }));

      const cores = emperor.cores.map(c => ({
        node: c.node, mesh: c.mesh, shell: c.shell, glow: c.glow, ring: c.ring, mat: c.mat, def: c.def,
        hp: cfg.coreHp, maxHp: cfg.coreHp, alive: true,
        fireTimer: rand(0.8, 2.3), cooldown: rand(2.1, 2.9),
        worldPos: new THREE.Vector3(c.def.x, c.def.y, centerZ + c.def.z),
        hitRadius: 2.75, phaseOff: rand(0, 6.28)
      }));

      boss = {
        kind,
        root: emperor.root,
        hullL: emperor.hullL, hullR: emperor.hullR,
        hullLBody: emperor.hullLBody, hullRBody: emperor.hullRBody,
        bridge: emperor.bridge, spine: emperor.spine,
        tower: emperor.tower, towerCrown: emperor.towerCrown,
        crest: emperor.crest, crestMat: emperor.crestMat,
        engines: emperor.engines,
        emitters: emperor.emitters,
        hatchGlowMat: emperor.hatchGlowMat,
        centerZ,
        turrets, cores,
        beams: [],
        beamTimer: 2.4,
        meltdownTimer: 0.9,
        meltdownStage: 0,
        interceptorsSpawned: 0
      };
    }

    boss.maxHp = boss.turrets.reduce((s, t) => s + t.maxHp, 0) + boss.cores.reduce((s, c) => s + c.maxHp, 0);
    boss.hp = boss.maxHp;
    boss.phase = 1;
    boss.phase3Hp = cfg.phase3Hp;
    boss.score = cfg.score ?? 2500;
    boss.burstCount = cfg.burstCount ?? 7;
    boss.burstX = cfg.burstX ?? 9;
    boss.burstY = cfg.burstY ?? 4.8;
    boss.alive = true;
    boss.defeated = false;
    boss.defeatTimer = 0;
    boss.explosionTick = 0;

    this.boss = boss;
    this.bossSpawned = true;

    // Boss Battle theme engages automatically on boss arrival
    audio.setMusicTrack('boss');
    this.setTextCached(this.el.bossTitle, STAGE.bossName);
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
    const deflectOrDamage = (dmg, pos) => {
      if (p.rollTimer > 0) {
        this.stats.deflects++;
        this.addScore(20);
        audio.deflect();
        this.spawnBurst(pos.clone(), 0x8ff6ff, 5, 0.24, 0.45, 0.55, 1.6);
        return true;
      }
      audio.hit();
      this.damagePlayer(dmg, pos.clone());
      return false;
    };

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
      if (ring.meshDead) continue;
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

    // OBSTACLE 3 — Spinning Asteroid / Debris Rings: hollow center and outside lanes are safe
    for (const ring of this.debrisRings) {
      if (ring.passed || ring.meshDead) continue;
      if (prevZ < ring.center.z && p.z >= ring.center.z) {
        ring.passed = true;
        if (ring.alive) {
          const dx = p.x - ring.center.x, dy = p.y - ring.center.y;
          const radial = Math.hypot(dx, dy);
          const inRingBand = radial >= ring.hollowRadius - 0.25 && radial <= ring.outerRadius + 0.65;
          if (inRingBand && ring.hitCooldown <= 0) {
            ring.hitCooldown = 0.75;
            deflectOrDamage(12, new THREE.Vector3(p.x, p.y, p.z));
            if (this.state !== 'playing') return;
          } else if (!inRingBand) {
            this.addScore(25);
          }
        }
        ring.alive = false;
        ring.meshDead = true;
        this.dynamicRoot.remove(ring.group);
      }
    }

    // Interactive supply crates hidden in rings / corridors
    for (const crate of this.crates) {
      if (crate.passed || crate.meshDead) continue;
      if (prevZ < crate.center.z && p.z >= crate.center.z) {
        crate.passed = true;
        const dx = p.x - crate.center.x, dy = p.y - crate.center.y;
        if (dx * dx + dy * dy <= crate.radius * crate.radius) {
          this.collectCrateEntity(crate);
        }
        crate.alive = false;
        crate.meshDead = true;
        this.dynamicRoot.remove(crate.group);
      }
    }

    // OBSTACLE 4 — Laser Grid Gates: beam lane hits, or shoot nodes for bonus
    for (const lg of this.laserGates) {
      if (lg.passed || lg.meshDead) continue;
      if (prevZ < lg.center.z && p.z >= lg.center.z) {
        lg.passed = true;
        if (lg.active) {
          const inBeam = lg.orientation === 'horizontal'
            ? Math.abs(p.y - lg.laneY) <= lg.beamHalfWidth
            : Math.abs(p.x - lg.laneX) <= lg.beamHalfWidth;
          if (inBeam) {
            deflectOrDamage(12, new THREE.Vector3(p.x, p.y, p.z));
            if (this.state !== 'playing') return;
          } else {
            this.addScore(20);
          }
        }
        lg.alive = false;
        lg.meshDead = true;
        this.dynamicRoot.remove(lg.group);
      }
    }

    // OBSTACLE 5 — Sliding Blast Bulkheads: time the open center gap
    for (const bh of this.bulkheads) {
      if (bh.passed || bh.meshDead) continue;
      if (prevZ < bh.center.z && p.z >= bh.center.z) {
        bh.passed = true;
        const dx = Math.abs(p.x - bh.centerX);
        const gapOpen = bh.gapHalf - bh.gapMargin;
        if (bh.openFraction >= 0.25 && dx <= gapOpen) {
          this.stats.bulkheadsCleared++;
          this.addScore(120);
          this.flashScreen('#ffd05f', 0.16);
          this.spawnBurst(new THREE.Vector3(p.x, p.y, p.z), 0xffe36c, 8, 0.28, 0.6, 1.0, 1.8);
          audio.bulkheadFly();
          this.say('toadsworth', STAGE.comms.bulkheadClear[1]);
        } else {
          deflectOrDamage(14, new THREE.Vector3(p.x, p.y, p.z));
          if (this.state !== 'playing') return;
        }
        bh.alive = false;
        bh.meshDead = true;
        this.dynamicRoot.remove(bh.group);
      }
    }

    // OBSTACLE 6 — Tethered Mine Clusters: sniped capacitor chains clear the cluster
    for (const mc of this.mineClusters) {
      if (mc.passed || mc.meshDead) continue;
      if (prevZ < mc.center.z && p.z >= mc.center.z) {
        mc.passed = true;
        if (mc.alive) {
          const dx = p.x - mc.center.x, dy = p.y - mc.center.y;
          const radial = Math.hypot(dx, dy);
          if (radial >= mc.hollowRadius && radial <= mc.outerRadius && mc.hitCooldown <= 0) {
            mc.hitCooldown = 0.75;
            deflectOrDamage(16, new THREE.Vector3(p.x, p.y, p.z));
            if (this.state !== 'playing') return;
          } else if (radial < mc.hollowRadius || radial > mc.outerRadius) {
            this.addScore(25);
          }
        }
        mc.alive = false;
        mc.meshDead = true;
        this.dynamicRoot.remove(mc.group);
      }
    }

    // OBSTACLE 7 — Thermal Geysers: erupting vertical plasma lane hits
    for (const gy of this.geysers) {
      if (gy.passed || gy.meshDead) continue;
      if (prevZ < gy.ventZ && p.z >= gy.ventZ) {
        gy.passed = true;
        const dx = Math.abs(p.x - gy.ventX);
        if (gy.state === 'erupt' && dx <= gy.laneHalfWidth) {
          deflectOrDamage(14, new THREE.Vector3(p.x, p.y, p.z));
          gy.alive = false;
          gy.meshDead = true;
          gy.columnMesh.visible = false;
          this.dynamicRoot.remove(gy.group);
          this.dynamicRoot.remove(gy.columnMesh);
          if (this.state !== 'playing') return;
        } else {
          this.stats.geysersPassed++;
          this.addScore(80);
          this.flashScreen('#ffcf73', 0.16);
          this.say('toadsworth', STAGE.comms.geyserCleared[1]);
        }
        gy.alive = false;
        gy.meshDead = true;
        gy.state = 'passed';
        gy.columnMesh.visible = false;
        this.dynamicRoot.remove(gy.group);
        this.dynamicRoot.remove(gy.columnMesh);
      }
    }

    // OBSTACLE 1A — Planetary arches: overhead rock bridge, duck under the underside
    for (const arch of this.arches) {
      if (arch.passed || !arch.alive) continue;
      if (prevZ < arch.z && p.z >= arch.z) {
        arch.passed = true;
        const dx = Math.abs(p.x - arch.centerX);
        const underBridge = p.y >= arch.floorY;
        if (dx <= arch.halfSpan + 0.65 && underBridge) {
          deflectOrDamage(12, new THREE.Vector3(p.x, p.y, p.z));
          if (this.state !== 'playing') return;
        } else {
          this.addScore(25);
        }
        arch.alive = false;
        this.dynamicRoot.remove(arch.group);
      }
    }
  }

  collectRing(ring) {
    const p = this.player;
    this.registerHit();
    if (ring.ringChain) {
      this.stats.ringChainsCollected++;
    }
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

  collectCrateEntity(crate) {
    const p = this.player;
    this.registerHit();
    crate.alive = false;
    crate.passed = true;
    crate.meshDead = true;
    p.shields = Math.min(100, p.shields + 28);
    for (let i = 0; i < this.wingmen.length; i++) this.wingmen[i] = Math.min(100, this.wingmen[i] + 10);
    p.laserLevel = Math.min(3, p.laserLevel + 1);
    this.addScore(220);
    this.stats.cratesCollected++;
    audio.crate();
    audio.shieldsUp();
    audio.ringChime('laser');
    this.flashScreen('#6fefb0', 0.22);
    this.spawnBurst(crate.center.clone(), 0x6fffc0, 12, 0.35, 0.8, 1.5, 2.6);
    this.say('toadsworth', STAGE.comms.crateCollected[1]);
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
      if (this.player.z > tr.spawnZ + 16) {
        tr.alive = false;
        this.dynamicRoot.remove(tr.group);
        continue;
      }

      const dir = playerPos.clone().sub(tr.posVector);
      if (dir.lengthSq() < 1e-6) dir.set(0, -1, 0);
      dir.normalize();
      E.pointAlong(tr.barrelMesh, dir);
      const dz = tr.posVector.z - this.player.z;
      tr.fireTimer -= dt;

      if (tr.variant === 'ground') {
        tr.glowMesh.scale.setScalar(0.46 * (1 + 0.3 * Math.sin(t * 6 + tr.phase)));
        if (tr.fireTimer <= 0 && dz >= 1 && dz <= 44) {
          tr.fireTimer = tr.cooldown * rand(0.85, 1.15);
          const pivot = tr.posVector.clone().add(new THREE.Vector3(0, 0.48, 0.06));
          const dirp = playerPos.clone().sub(pivot);
          if (dirp.lengthSq() < 1e-6) dirp.copy(dir);
          dirp.normalize();
          const spawnPos = pivot.clone().addScaledVector(dirp, 0.63);
          this.enemyBoltAt('turret', spawnPos, playerPos, 20.5, false, 0.08);
        }
      } else {
        // Rail turrets and pop-up pillboxes telegraph, lock a lane, then snipe
        if (!tr.armed && tr.fireTimer <= 0 && dz >= 1 && dz <= 46) {
          tr.armed = true;
          tr.telegraphTimer = 0.45;
          tr.lockTarget = playerPos.clone();
          audio.turretLock();
        }
        tr.telegraphTimer = Math.max(0, tr.telegraphTimer - dt);
        const telegraphBoost = tr.armed
          ? 1.65 + 0.35 * Math.sin(t * 20 + tr.phase)
          : 1 + 0.3 * Math.sin(t * 6 + tr.phase);
        tr.glowMesh.scale.setScalar(0.46 * telegraphBoost);
        if (tr.armed && tr.telegraphTimer <= 0) {
          const pivot = tr.posVector.clone().add(new THREE.Vector3(0, 0.48, 0.06));
          const dirp = tr.lockTarget.clone().sub(pivot);
          if (dirp.lengthSq() < 1e-6) dirp.copy(dir);
          dirp.normalize();
          const spawnPos = pivot.clone().addScaledVector(dirp, 0.63);
          this.enemyBoltAt('sniper', spawnPos, tr.lockTarget.clone(), tr.variant === 'rail' ? 27 : 25, false, 0.1);
          tr.armed = false;
          tr.fireTimer = tr.cooldown * rand(0.85, 1.15);
        }
        if (tr.variant === 'pillbox' && tr.domeMesh) {
          tr.domeMesh.position.y = tr.domeOffset.y + 0.24 * Math.sin(t * 2.6 + tr.phase);
        }
      }
    }
  }

  updateBogeys(dt) {
    const t = this.globalTime;
    const p = this.player;
    const playerPos = this.playerPos;
    const bounds = STAGE.bounds;
    for (const bg of this.bogeys) {
      if (!bg.alive) continue;

      // Squad peels away once the player has flown well past the wave zone
      if (p.z > bg.spawnZ + 85) {
        bg.alive = false;
        this.dynamicRoot.remove(bg.mesh.group);
        continue;
      }

      const off = t + bg.phaseOffset;
      const g = bg.mesh.group;
      const pos = g.position;
      const terrainFollow = Math.min(1, dt * 3.4);
      const dir = playerPos.clone().sub(pos);
      const len = dir.length();
      const dirN = len > 1e-4 ? dir.clone().normalize() : new THREE.Vector3(0, 0, -1);

      if (bg.archetype === 'dart') {
        // Agile weavers: readable V formations in Stage 1, corkscrew weave later
        const speed = bg.weaveSpeed ?? 0.85;
        const relX = bg.baseX + (bg.weaveAmpX ?? 0.4) * Math.sin(off * speed * 1.12 + bg.weaveIndex * 0.7);
        const relY = bg.baseY + (bg.weaveAmp ?? 0.8) * Math.cos(off * speed * 1.45 + bg.weaveIndex * 0.5);
        const relZ = bg.formation === 'v'
          ? 9.2 + 2.4 * Math.sin(off * 0.75 + bg.phaseOffset)
          : 7.2 + 3.1 * Math.sin(off * speed * 1.2 + bg.phaseOffset);
        const targetX = clamp(p.x + relX, -bounds.x + 0.7, bounds.x - 0.7);
        const targetY = clamp(p.y + relY, bounds.yMin + 0.9, bounds.yMax - 0.9);
        const targetZ = p.z + relZ;
        pos.x += (targetX - pos.x) * terrainFollow;
        pos.y += (targetY - pos.y) * terrainFollow;
        pos.z += (targetZ - pos.z) * terrainFollow;
        if (len > 1e-4) E.pointAlong(g, dir.clone());
        bg.mesh.eye.scale.setScalar(0.27 * (1 + 0.28 * Math.sin(t * 8 + bg.phaseOffset)));
        bg.mesh.engine.scale.setScalar(0.23 * (1 + 0.34 * Math.sin(t * 7 + bg.phaseOffset)));
        bg.mesh.wingL.rotation.z = Math.sin(off * 1.4 + bg.weaveIndex) * 0.08;
        bg.mesh.wingR.rotation.z = -Math.sin(off * 1.4 + bg.weaveIndex) * 0.08;

        bg.fireTimer -= dt;
        if (bg.fireTimer <= 0 && len < 46) {
          bg.fireTimer = bg.cooldown * rand(0.85, 1.15);
          const spawnPos = pos.clone().addScaledVector(dirN, 1.2);
          this.enemyBoltAt('dart', spawnPos, playerPos, 27 + rand(-1, 2), false, 0.085);
          bg.volleyCount++;
        }
      } else if (bg.archetype === 'saucer') {
        // Strafing disc saucer: glides horizontally across the corridor, radial 4-bolt burst
        const relX = Math.sin(off * 0.8 + bg.strafePhase) * 3.4;
        const relY = bg.baseY + 1.15 * Math.sin(off * 1.1 + bg.phaseOffset);
        const relZ = 8.2 + 2.2 * Math.sin(off * 0.7 + bg.phaseOffset);
        const targetX = clamp(p.x + relX, -bounds.x + 1.0, bounds.x - 1.0);
        const targetY = clamp(p.y + relY, bounds.yMin + 0.9, bounds.yMax - 0.9);
        const targetZ = p.z + relZ;
        pos.x += (targetX - pos.x) * terrainFollow;
        pos.y += (targetY - pos.y) * terrainFollow;
        pos.z += (targetZ - pos.z) * terrainFollow;
        if (len > 1e-4) E.pointAlong(g, dir.clone());
        bg.mesh.spinGroup.rotation.z += dt * 2.6;
        bg.mesh.coreGlow.scale.setScalar(0.54 * (1 + 0.26 * Math.sin(t * 6 + bg.phaseOffset)));
        bg.mesh.glowNodes.forEach((n, k) => {
          n.scale.setScalar(0.24 * (1 + 0.22 * Math.sin(t * 7 + bg.phaseOffset + k * 1.1)));
        });

        bg.fireTimer -= dt;
        if (bg.fireTimer <= 0 && len < 44) {
          bg.fireTimer = bg.cooldown * rand(0.85, 1.15);
          const radialDirs = [
            new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0),
            new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, -1, 0)
          ];
          for (const rd of radialDirs) {
            const spawnPos = pos.clone().addScaledVector(rd, 1.45);
            spawnPos.z = pos.z + 0.35;
            const targetPos = playerPos.clone().addScaledVector(rd, 1.9);
            this.enemyBoltAt('saucer', spawnPos, targetPos, 26, false, 0.05);
          }
          bg.volleyCount++;
        }
      } else if (bg.archetype === 'gunship') {
        // Armored bruiser: hovers mid-corridor, fires 3-way spread volleys from hull + pod wings
        const relX = bg.baseX + 1.5 * Math.sin(off * 0.65);
        const relY = bg.baseY + 0.7 * Math.cos(off * 0.9);
        const relZ = 9.0 + 1.4 * Math.sin(off * 0.75 + bg.phaseOffset);
        const targetX = clamp(p.x + relX, -bounds.x + 1.0, bounds.x - 1.0);
        const targetY = clamp(p.y + relY, bounds.yMin + 0.9, bounds.yMax - 0.9);
        const targetZ = p.z + relZ;
        pos.x += (targetX - pos.x) * terrainFollow;
        pos.y += (targetY - pos.y) * terrainFollow;
        pos.z += (targetZ - pos.z) * terrainFollow;
        if (len > 1e-4) E.pointAlong(g, dir.clone());
        bg.mesh.eye.scale.setScalar(0.28 * (1 + 0.25 * Math.sin(t * 7 + bg.phaseOffset)));
        bg.mesh.engineGlowL.scale.setScalar(0.42 * (1 + 0.25 * Math.sin(t * 6 + bg.phaseOffset)));
        bg.mesh.engineGlowR.scale.setScalar(0.42 * (1 + 0.25 * Math.sin(t * 6 + bg.phaseOffset + 0.7)));

        // Keep pod hit volumes aligned with the rotating hull
        for (const pd of bg.pods) {
          pd.worldPos.copy(pd.localOffset).applyQuaternion(g.quaternion).add(pos);
          if (pd.alive) {
            pd.glow.scale.setScalar(0.36 * (1 + 0.28 * Math.sin(t * 7 + bg.phaseOffset)));
          }
        }

        bg.fireTimer -= dt;
        if (bg.fireTimer <= 0 && len < 46) {
          bg.fireTimer = bg.cooldown * rand(0.85, 1.15);
          const centerDir = new THREE.Vector3(0, 0, -1);
          const spawnPos = pos.clone().addScaledVector(dirN, 1.55);
          // Tri-directional spread volley: hull centre bolt plus flanking pod bolts
          const podsAlive = bg.pods.filter(pd => pd.alive);
          const leftPod = podsAlive.find(pd => pd.side === -1);
          const rightPod = podsAlive.find(pd => pd.side === 1);
          if (leftPod) {
            const target = playerPos.clone().add(new THREE.Vector3(-1.8, 0, 0));
            this.enemyBoltAt('gunship', leftPod.worldPos.clone().addScaledVector(dirN, 0.7), target, 25, false, 0.05);
          }
          if (rightPod) {
            const target = playerPos.clone().add(new THREE.Vector3(1.8, 0, 0));
            this.enemyBoltAt('gunship', rightPod.worldPos.clone().addScaledVector(dirN, 0.7), target, 25, false, 0.05);
          }
          if (podsAlive.length === 0) {
            // Pods shredded: hull still fires a single aimed bolt
            this.enemyBoltAt('gunship', spawnPos, playerPos, 24, false, 0.08);
          } else {
            this.enemyBoltAt('gunship', spawnPos, playerPos, 24, false, 0.08);
          }
          bg.volleyCount++;
        }
      } else if (bg.archetype === 'barge') {
        // Slow bulky carrier: lays floating proximity mines behind itself
        const relX = bg.baseX + 2.1 * Math.sin(off * 0.42 + bg.phaseOffset);
        const relY = bg.baseY + 0.85 * Math.cos(off * 0.65 + bg.phaseOffset);
        const relZ = 7.4 + 1.6 * Math.sin(off * 0.5 + bg.phaseOffset);
        const targetX = clamp(p.x + relX, -bounds.x + 2.0, bounds.x - 2.0);
        const targetY = clamp(p.y + relY, bounds.yMin + 1.1, bounds.yMax - 1.0);
        const targetZ = p.z + relZ;
        pos.x += (targetX - pos.x) * Math.min(1, dt * 2.6);
        pos.y += (targetY - pos.y) * Math.min(1, dt * 2.6);
        pos.z += (targetZ - pos.z) * Math.min(1, dt * 2.6);
        if (len > 1e-4) E.pointAlong(g, dir.clone());
        bg.mesh.eye.scale.setScalar(0.32 * (1 + 0.25 * Math.sin(t * 5 + bg.phaseOffset)));
        bg.mesh.dispenserGlow.scale.setScalar(0.38 * (1 + 0.28 * Math.sin(t * 6 + bg.minePhase)));
        bg.mesh.engineGlowL.scale.setScalar(0.4 * (1 + 0.22 * Math.sin(t * 4 + bg.phaseOffset)));
        bg.mesh.engineGlowR.scale.setScalar(0.4 * (1 + 0.22 * Math.sin(t * 4 + bg.phaseOffset + 0.6)));

        bg.layTimer -= dt;
        if (bg.layTimer <= 0 && bg.minesLaid < bg.maxMines) {
          bg.layTimer = bg.layCooldown * rand(0.85, 1.15);
          const dispenserLocal = new THREE.Vector3(0, -0.45, -2.55);
          const dispenserWorld = dispenserLocal.clone().applyQuaternion(g.quaternion).add(pos);
          dispenserWorld.x = clamp(dispenserWorld.x, -bounds.x + 1.2, bounds.x - 1.2);
          dispenserWorld.y = clamp(dispenserWorld.y, bounds.yMin + 0.9, bounds.yMax - 0.9);
          dispenserWorld.z = pos.z + dispenserWorld.z - pos.z; // keep exact local offset depth
          const m = E.buildMine();
          m.group.scale.setScalar(0.62);
          m.group.position.copy(dispenserWorld);
          m.group.rotation.set(rand(0, 6.28), rand(0, 6.28), rand(0, 6.28));
          this.dynamicRoot.add(m.group);
          this.mines.push({
            desc: { type: 'mine' }, mesh: m, hp: 8, maxHp: 8, alive: true,
            spawnZ: bg.spawnZ, hitRadius: 1.3, phase: rand(0, 6.28), bargeMine: true
          });
          bg.minesLaid++;
          audio.bargeMine();
        }
      } else {
        // Legacy bogey fallback (baseline crimson squadron)
        const relZ = 8.5 + 4.0 * Math.sin(off * 0.9);
        const relX = bg.baseX + 2.1 * Math.sin(off * 1.6);
        const relY = bg.baseY + 1.3 * Math.cos(off * 1.8);
        const targetX = clamp(p.x + relX, -bounds.x + 0.6, bounds.x - 0.6);
        const targetY = clamp(p.y + relY, bounds.yMin + 0.9, bounds.yMax - 0.9);
        const targetZ = p.z + relZ;
        pos.x += (targetX - pos.x) * terrainFollow;
        pos.y += (targetY - pos.y) * terrainFollow;
        pos.z += (targetZ - pos.z) * terrainFollow;
        if (len > 1e-4) E.pointAlong(g, dir.clone());
        bg.mesh.eye.scale.setScalar(0.32 * (1 + 0.2 * Math.sin(t * 7 + bg.phaseOffset)));
        bg.mesh.engine.scale.setScalar(0.26 * (1 + 0.25 * Math.sin(t * 6 + bg.phaseOffset)));
        bg.fireTimer -= dt;
        if (bg.fireTimer <= 0 && len < 48) {
          bg.fireTimer = bg.cooldown * rand(0.85, 1.15);
          const spawnPos = pos.clone().addScaledVector(dirN, 1.15);
          this.enemyBoltAt('bogey', spawnPos, playerPos, 22 + rand(-1, 2), false, 0.1);
        }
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


  updateDebrisRings(dt) {
    const t = this.globalTime;
    const p = this.player;
    const playerPos = this.playerPos;
    for (const ring of this.debrisRings) {
      if (!ring.alive) continue;
      if (ring.passed || ring.meshDead || p.z > ring.center.z + 36) {
        ring.alive = false;
        this.dynamicRoot.remove(ring.group);
        continue;
      }

      ring.mesh.ringGroup.rotation.z += dt * ring.spinSpeed;
      ring.mesh.ringGroup.rotation.x = Math.sin(t * 0.85 + ring.phase) * 0.10;

      ring.mesh.hollowRing.scale.setScalar(1 + 0.07 * Math.sin(t * 4 + ring.phase));
      ring.mesh.hollowRing.material.opacity = 0.35 + 0.12 * Math.sin(t * 3.3 + ring.phase);
      ring.mesh.outerRing.scale.setScalar(1 + 0.05 * Math.sin(t * 2.6 + ring.phase));
      ring.mesh.outerRing.material.opacity = 0.32 + 0.12 * Math.sin(t * 4.4 + ring.phase);
      for (const chunk of ring.mesh.chunks) {
        chunk.mesh.rotation.x += dt * chunk.spin * 0.8;
        chunk.mesh.rotation.y += dt * chunk.spin * 0.6;
        chunk.mesh.rotation.z += dt * chunk.spin;
      }

      ring.hitCooldown = Math.max(0, ring.hitCooldown - dt);
      const dzp = Math.abs(p.z - ring.center.z);
      if (dzp <= 2.2 && ring.hitCooldown <= 0) {
        const dx = p.x - ring.center.x, dy = p.y - ring.center.y;
        const radial = Math.hypot(dx, dy);
        if (radial >= ring.hollowRadius - 0.25 && radial <= ring.outerRadius + 0.65) {
          ring.hitCooldown = 0.75;
          if (p.rollTimer > 0) {
            this.stats.deflects++;
            this.addScore(20);
            audio.deflect();
            this.spawnBurst(playerPos.clone(), 0x8ff6ff, 5, 0.24, 0.45, 0.55, 1.6);
          } else {
            audio.hit();
            this.spawnBurst(playerPos.clone(), 0xff9a55, 6, 0.28, 0.55, 0.9, 2.0);
            this.damagePlayer(12, playerPos.clone());
            if (this.state !== 'playing') return;
          }
        }
      }
    }
  }

  updateSeekers(dt) {
    const t = this.globalTime;
    const p = this.player;
    const playerPos = this.playerPos;
    for (const sk of this.seekers) {
      if (!sk.alive) continue;
      if (p.z > sk.spawnZ + 55) {
        sk.alive = false;
        this.dynamicRoot.remove(sk.mesh.group);
        continue;
      }

      const off = t + sk.phaseOffset;
      const g = sk.mesh.group;
      const pos = g.position;

      if (sk.state === 'telegraph') {
        sk.telegraphTimer -= dt;
        pos.x = sk.homeX + Math.sin(off * 4.2) * 0.18;
        pos.y = sk.homeY + Math.sin(off * 3.1 + 0.7) * 0.22;
        pos.z = sk.spawnZ + Math.sin(off * 2.1) * 0.35;
        const aimDir = new THREE.Vector3(sk.lockX - pos.x, sk.lockY - pos.y, p.z - pos.z);
        if (aimDir.lengthSq() < 1e-6) aimDir.set(0, 0, -1);
        aimDir.normalize();
        E.pointAlong(g, aimDir);
        g.rotation.z += Math.sin(off * 5.2) * 0.24;
        sk.mesh.eye.scale.setScalar(0.34 * (1 + 0.48 * Math.sin(t * 16 + sk.phaseOffset)));
        sk.mesh.engine.scale.setScalar(0.2 * (1 + 0.55 * Math.sin(t * 14 + sk.phaseOffset)));
        sk.mesh.spikes.forEach((s, k) => {
          s.rotation.x += dt * (2.2 + k * 0.35) * (k % 2 ? 1 : -1);
        });
        if (sk.telegraphTimer <= 0) {
          sk.state = 'dash';
          audio.seekerDash();
        }
      } else if (sk.state === 'dash') {
        const dir = new THREE.Vector3(sk.lockX - pos.x, sk.lockY - pos.y, p.z - pos.z);
        if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1);
        dir.normalize();
        pos.addScaledVector(dir, sk.dashSpeed * dt);
        E.pointAlong(g, dir.clone());
        sk.mesh.eye.scale.setScalar(0.34 * (1 + 0.4 * Math.sin(t * 15 + sk.phaseOffset)));
        sk.mesh.engine.scale.setScalar(0.2 * (1 + 0.45 * Math.sin(t * 12 + sk.phaseOffset)));

        if (distVec(pos, playerPos) <= sk.collisionRadius) {
          if (p.rollTimer > 0) {
            this.stats.deflects++;
            this.addScore(20);
            audio.deflect();
            this.spawnBurst(pos.clone(), 0x8ff6ff, 6, 0.28, 0.5, 0.7, 1.8);
            sk.alive = false;
            this.dynamicRoot.remove(g);
            continue;
          }
          audio.explode();
          this.spawnBurst(pos.clone(), 0xffd75a, 8, 0.34, 0.7, 1.1, 2.3);
          this.spawnBurst(pos.clone(), 0xc92636, 4, 0.24, 0.5, 0.8, 1.7);
          this.flashScreen('#ffb44f', 0.15);
          sk.alive = false;
          this.dynamicRoot.remove(g);
          this.damagePlayer(18, pos.clone());
          if (this.state !== 'playing') return;
          continue;
        }
        if (pos.z <= p.z - 0.2) {
          // Missed the locked lane and slipped behind the ship
          sk.alive = false;
          this.dynamicRoot.remove(g);
        }
      }
    }
  }

  updateArches(dt) {
    const t = this.globalTime;
    const p = this.player;
    for (const arch of this.arches) {
      if (!arch.alive) continue;
      if (arch.passed || p.z > arch.z + 25) {
        arch.alive = false;
        arch.passed = true;
        this.dynamicRoot.remove(arch.group);
        continue;
      }
      arch.group.rotation.z = (arch.centerX < 0 ? -1 : 1) * (0.06 + Math.sin(t * 0.9 + arch.phase) * 0.06);
      arch.glowNodes.forEach((g, k) => {
        g.scale.setScalar(0.32 * (1 + 0.35 * Math.sin(t * 7 + arch.phase + k * 1.25)));
        g.rotation.z += dt * (1.2 + k * 0.3);
      });
      arch.blocks.forEach((b, k) => {
        b.rotation.x += dt * 0.07 * (k % 2 ? -1 : 1);
        b.rotation.y += dt * 0.05 * (k % 3 ? 1 : -1);
      });
    }
  }

  updateSlalomPillars(dt) {
    const t = this.globalTime;
    const p = this.player;
    const playerPos = this.playerPos;
    for (const pil of this.slalomPillars) {
      if (!pil.alive) continue;
      if (pil.meshDead || pil.passed || p.z > pil.z + pil.collisionRadius * 2.4) {
        pil.alive = false;
        this.dynamicRoot.remove(pil.group);
        continue;
      }

      pil.group.rotation.z = Math.sin(t * 1.3 + pil.phase) * 0.02;
      pil.crown.scale.setScalar(0.72 * (1 + 0.32 * Math.sin(t * 6 + pil.phase)));
      pil.crown.rotation.z += dt * 1.6;
      pil.segments.forEach((seg, k) => {
        seg.mesh.rotation.x = Math.sin(t * 1.9 + pil.phase + k * 0.8) * 0.025;
      });

      pil.hitCooldown = Math.max(0, pil.hitCooldown - dt);
      if (pil.hitCooldown <= 0) {
        const dx = p.x - pil.x, dz = p.z - pil.z;
        const rr = pil.collisionRadius;
        if (dx * dx + dz * dz <= rr * rr) {
          pil.hitCooldown = 0.75;
          if (p.rollTimer > 0) {
            this.stats.deflects++;
            this.addScore(20);
            audio.deflect();
            this.spawnBurst(playerPos.clone(), 0x8ff6ff, 5, 0.24, 0.45, 0.55, 1.6);
          } else {
            audio.hit();
            this.spawnBurst(playerPos.clone(), 0xff9a55, 6, 0.28, 0.55, 0.9, 2.0);
            this.damagePlayer(13, playerPos.clone());
            if (this.state !== 'playing') return;
          }
        }
      }
    }
  }

  updateLaserGates(dt) {
    const t = this.globalTime;
    const p = this.player;
    for (const lg of this.laserGates) {
      if (!lg.alive) continue;
      if (lg.passed || lg.meshDead || p.z > lg.spawnZ + 45) {
        lg.alive = false;
        this.dynamicRoot.remove(lg.group);
        continue;
      }
      if (lg.active) {
        lg.beamMat.opacity = 0.76 + 0.16 * Math.sin(t * lg.pulseRate + lg.phase);
        const thick = 1 + 0.16 * Math.sin(t * lg.pulseRate * 0.5 + lg.phase);
        const beamLen = Math.max(1, lg.halfSpan * 2);
        if (lg.orientation === 'horizontal') lg.beamMesh.scale.set(beamLen, thick, thick);
        else lg.beamMesh.scale.set(thick, beamLen, thick);
        lg.nodes.forEach((n, k) => {
          n.core.scale.setScalar(0.55 * (1 + 0.28 * Math.sin(t * 8 + lg.phase + k * 1.4)));
          n.glowRing.scale.setScalar(1 + 0.14 * Math.sin(t * lg.pulseRate + k * 0.9));
          n.glowRing.material.opacity = 0.62 + 0.18 * Math.sin(t * lg.pulseRate + lg.phase);
          n.node.rotation.z = Math.sin(t * 0.8 + lg.phase + k) * 0.12;
        });
      }
    }
  }

  updateBulkheads(dt) {
    const t = this.globalTime;
    const p = this.player;
    for (const bh of this.bulkheads) {
      if (!bh.alive) continue;
      if (bh.passed || bh.meshDead || p.z > bh.centerZ + 40) {
        bh.alive = false;
        this.dynamicRoot.remove(bh.group);
        continue;
      }

      bh.openFraction = 0.5 + 0.5 * Math.sin((t + bh.timingOffset) * (Math.PI * 2 / bh.period));
      if ((bh.openFraction > 0.25 && bh.prevOpenFraction <= 0.25) ||
          (bh.openFraction < 0.20 && bh.prevOpenFraction >= 0.20)) {
        audio.bulkheadSlide();
      }
      bh.prevOpenFraction = bh.openFraction;
      bh.gapHalf = bh.minGap + (bh.maxGap - bh.minGap) * bh.openFraction;
      bh.hitCooldown = Math.max(0, bh.hitCooldown - dt);
      const panelOffset = bh.gapHalf + bh.panelWidth / 2;

      bh.panels.forEach((panel, k) => {
        panel.node.position.x = panel.side * panelOffset;
        panel.node.rotation.z = Math.sin(t * 1.8 + bh.phase + k * 0.7) * 0.03;
        panel.edgeStrip.material.opacity = 0.55 + 0.35 * bh.openFraction;
        panel.edgeStrip.scale.x = 1 + 0.14 * Math.sin(t * 8 + bh.phase + k);
        panel.tooth.rotation.z += dt * 1.4 * (k % 2 ? 1 : -1);
      });
      bh.hub.rotation.z += dt * 0.9;
      bh.hubRing.rotation.z -= dt * 1.6;
      bh.hubRing.material.opacity = 0.35 + 0.45 * bh.openFraction;
      bh.hubGlow.scale.setScalar(0.42 * (1 + 0.35 * Math.sin(t * 9 + bh.phase)));
    }
  }

  updateMineClusters(dt) {
    const t = this.globalTime;
    const p = this.player;
    const playerPos = this.playerPos;
    for (const mc of this.mineClusters) {
      if (!mc.alive) continue;
      if (mc.passed || mc.meshDead || p.z > mc.spawnZ + 50) {
        mc.alive = false;
        this.dynamicRoot.remove(mc.group);
        continue;
      }

      mc.hitCooldown = Math.max(0, mc.hitCooldown - dt);
      const off = t + mc.phase;

      mc.capacitor.node.rotation.z += dt * 0.9;
      mc.capacitor.ring.rotation.z -= dt * 1.35;
      mc.capacitor.glow.scale.setScalar(0.52 * (1 + 0.38 * Math.sin(t * 6 + mc.phase)));
      mc.capacitor.mesh.scale.setScalar(1.05 * (1 + 0.07 * Math.sin(t * 4 + mc.phase)));
      mc.capacitor.ring.material.opacity = 0.72 + 0.12 * Math.sin(t * 5 + mc.phase);

      mc.members.forEach((m, idx) => {
        if (!m.alive) return;
        const spinAngle = m.angle + off * 0.45 + Math.sin(off * 0.9 + m.phase) * 0.08;
        m.localPos.set(
          Math.cos(spinAngle) * mc.mesh.radius,
          Math.sin(spinAngle) * mc.mesh.radius,
          Math.sin(off * 1.1 + m.phase) * 0.22
        );
        m.group.position.copy(m.localPos);
        m.worldPos.copy(m.localPos).add(mc.center);
        m.group.rotation.z += dt * (0.9 + m.spin * 0.3);
        m.glow.scale.setScalar(0.42 * (1 + 0.28 * Math.sin(t * 7 + m.phase)));
        if (m.orbit) m.orbit.rotation.z += dt * m.spin;
        const tx = mc.tethers.find(tt => tt.mineIndex === idx);
        if (tx && tx.mesh.visible) {
          const dir = m.localPos.clone();
          const len = dir.length();
          if (len > 1e-4) {
            dir.normalize();
            tx.mesh.scale.set(1, 1, Math.max(0.2, len));
            tx.mesh.position.copy(m.localPos.clone().multiplyScalar(0.5));
            E.pointAlong(tx.mesh, dir);
            tx.mat.opacity = 0.56 + 0.24 * Math.sin(t * 5 + m.phase);
          }
        }
      });

      const dzp = Math.abs(p.z - mc.center.z);
      if (dzp <= 2.3 && mc.hitCooldown <= 0) {
        const dx = p.x - mc.center.x, dy = p.y - mc.center.y;
        const radial = Math.hypot(dx, dy);
        if (radial >= mc.hollowRadius && radial <= mc.outerRadius) {
          mc.hitCooldown = 0.75;
          if (p.rollTimer > 0) {
            this.stats.deflects++;
            this.addScore(20);
            audio.deflect();
            this.spawnBurst(playerPos.clone(), 0x8ff6ff, 5, 0.24, 0.45, 0.55, 1.6);
          } else {
            audio.hit();
            this.spawnBurst(playerPos.clone(), 0xff9a55, 6, 0.28, 0.55, 0.9, 2.0);
            this.damagePlayer(16, playerPos.clone());
            if (this.state !== 'playing') return;
          }
        }
      }
    }
  }

  updateGeysers(dt) {
    const t = this.globalTime;
    const p = this.player;
    for (const gy of this.geysers) {
      if (!gy.alive) continue;
      if (gy.passed || gy.meshDead) continue;
      gy.spawnAge += dt;
      gy.cycleAge = gy.spawnAge % gy.cycleDuration;
      gy.lastState = gy.state;
      if (gy.cycleAge < gy.warnDuration) gy.state = 'warn';
      else if (gy.cycleAge < gy.warnDuration + gy.eruptDuration) gy.state = 'erupt';
      else gy.state = 'cooldown';

      if (gy.state === 'warn' && gy.lastState !== 'warn') audio.geyserWarn();
      if (gy.state === 'erupt' && gy.lastState !== 'erupt') {
        audio.geyserErupt();
        gy.columnMesh.visible = true;
      }
      if (gy.state !== 'erupt') gy.columnMesh.visible = false;

      gy.ventCore.scale.setScalar(
        0.55 * (gy.state === 'erupt'
          ? 1.7 + 0.35 * Math.sin(t * 18 + gy.phase)
          : 1 + 0.45 * Math.sin(t * 13 + gy.phase))
      );
      gy.ventRing.material.opacity = gy.state === 'erupt' ? 0.88 : 0.6;
      gy.ventRing.scale.setScalar(1 + (gy.state === 'erupt' ? 0.45 : 0.16) * Math.sin(t * 11 + gy.phase));
      gy.bubbles.forEach((b, k) => {
        b.mesh.scale.setScalar(
          b.baseScale * (gy.state === 'erupt'
            ? 1.8
            : 1 + 0.65 * Math.sin(t * 10 + gy.phase + k * 1.7))
        );
        b.mesh.rotation.x += dt * (gy.state === 'erupt' ? 4.5 : 2.0);
      });
      gy.group.rotation.z = gy.state === 'erupt'
        ? Math.sin(t * 12 + gy.phase) * 0.04
        : Math.sin(t * 2.1 + gy.phase) * 0.025;
      if (gy.state === 'erupt') {
        gy.columnMat.opacity = 0.74 + 0.18 * Math.sin(t * 16 + gy.phase);
        const thick = 1 + 0.14 * Math.sin(t * 14 + gy.phase);
        gy.columnMesh.scale.set(thick, 1, thick);
      }
      if (p.z > gy.spawnZ + 45) {
        gy.alive = false;
        gy.columnMesh.visible = false;
        this.dynamicRoot.remove(gy.group);
        this.dynamicRoot.remove(gy.columnMesh);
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
      if (kind === 'homingRock') {
        mesh = new THREE.Mesh(this.homingRockGeo, this.homingRockMat);
        mesh.scale.setScalar(0.88);
      } else {
        mesh = new THREE.Mesh(this.homingGeo, this.homingMat);
        mesh.scale.setScalar(0.62);
      }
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
      hitRadius: homing ? (kind === 'homingRock' ? 1.9 : 1.75) : 1.25,
      speed: homing ? 13 : speed
    });
  }

  // -----------------------------------------------------------------------
  // Boss roster — one unique model / attack pattern / phase tree per stage:
  //   Stage 1 · THE IRON HERON  (heron)   — wing turrets → exposed cores → beak homing plasma
  //   Stage 2 · CRUSHER CORE    (crusher) — spinning armor plates → laser reactor → homing rock shards
  //   Stage 3 · EMPEROR CROAK   (emperor) — fighter bay hatches/interceptors → sweeping plasma beams → core meltdown cascade
  // -----------------------------------------------------------------------
  updateBossEntities(dt) {
    const boss = this.boss;
    if (!boss) return;
    if (boss.defeated) {
      this.updateBossDefeat(dt);
      return;
    }

    const pPos = this.playerPos;
    if (boss.kind === 'crusher') this.updateCrusherCoreBoss(dt, boss, pPos);
    else if (boss.kind === 'emperor') this.updateEmperorCroakBoss(dt, boss, pPos);
    else this.updateIronHeronBoss(dt, boss, pPos);
  }

  // STAGE 1 — The Iron Heron: bird-shaped carrier dreadnought
  updateIronHeronBoss(dt, boss, pPos) {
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

    if (boss.phase === 2 && boss.hp <= boss.phase3Hp) {
      boss.phase = 3;
      boss.homingTimer = 0.9;
      boss.homingCooldown = 1.35;
      for (const c of boss.cores) {
        if (c.alive) c.cooldown = rand(1.45, 1.95);
      }
      this.say('slippy', STAGE.comms.bossPhase3[1]);
      this.flashScreen('#ffae5c', 0.22);
    }

    // Turret barrage — wing turrets fire at the player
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

    // Phase 3 desperation: homing plasma orbs erupt from the beak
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

  // STAGE 2 — Crusher Core: rotating octagonal asteroid dreadnought
  updateCrusherCoreBoss(dt, boss, pPos) {
    const t = this.globalTime;
    const reactor = boss.cores[0];

    // Rotating station body & spinning armor plate ring
    boss.hullSpin.rotation.z += dt * (boss.phase === 3 ? 1.25 : 0.55);
    boss.hullSpin.position.y = Math.sin(t * 1.3) * 0.28;
    boss.hullSpin.position.z = Math.sin(t * 0.6) * 0.15;
    boss.hullSpin.rotation.x = Math.sin(t * 0.7) * 0.04;
    boss.plateRing.rotation.z += dt * (boss.phase === 3 ? 2.1 : 1.0);
    boss.plateRing.position.y = Math.sin(t * 1.1 + 0.8) * 0.32;
    boss.engines.forEach((e, i) => e.scale.setScalar(0.5 * (1 + 0.35 * Math.sin(t * 5 + i * 1.1))));

    const ringAngle = boss.plateRing.rotation.z;
    boss.turrets.forEach(tr => {
      if (!tr.alive) return;
      tr.worldPos.set(
        Math.cos(tr.baseAngle + ringAngle) * tr.radius,
        Math.sin(tr.baseAngle + ringAngle) * tr.radius,
        boss.centerZ + tr.zOffset - 1.3
      );
      tr.node.rotation.z = Math.sin(t * 1.7 + tr.phaseOff) * 0.14;
      tr.glow.scale.setScalar(0.28 * (1 + 0.34 * Math.sin(t * 6 + tr.phaseOff)));
      tr.stud.scale.setScalar(0.5 * (1 + 0.12 * Math.sin(t * 3.4 + tr.phaseOff)));
    });

    // Reactor shielding / glow / overload visuals
    if (reactor && reactor.alive) {
      reactor.shell.scale.setScalar(2.55 * (1 + 0.06 * Math.sin(t * 2.0 + reactor.phaseOff)));
      reactor.shell.visible = boss.phase === 1;
      reactor.glow.visible = boss.phase >= 2;
      if (reactor.glow.visible) {
        reactor.glow.scale.setScalar((boss.phase === 3 ? 0.95 : 0.8) * (1 + 0.35 * Math.sin(t * (boss.phase === 3 ? 9 : 7) + reactor.phaseOff)));
      }
      if (reactor.ring.visible) {
        reactor.ring.scale.setScalar(1 + 0.12 * Math.sin(t * 3.2 + reactor.phaseOff));
        reactor.ring.material.opacity = 0.45 + 0.18 * Math.sin(t * 3.1 + reactor.phaseOff);
      }
      reactor.mat.emissiveIntensity = boss.phase === 3 ? 1.7 + 0.5 * Math.sin(t * 6)
        : boss.phase === 2 ? 1.25 + 0.2 * Math.sin(t * 4) : 0.55;
      reactor.worldPos.set(0, 0, boss.centerZ - 5.4);
    }

    // --- Phase transitions ---
    const platesAlive = boss.turrets.filter(x => x.alive).length;

    if (boss.phase === 1 && platesAlive === 0) {
      boss.phase = 2;
      if (reactor && reactor.alive) {
        reactor.mat.color.setHex(0xf55a2c);
        reactor.mat.emissive.setHex(0xe9721c);
        reactor.mat.emissiveIntensity = 1.45;
        reactor.glow.visible = true;
        reactor.shell.visible = false;
        reactor.ring.visible = true;
        reactor.fireTimer = rand(0.7, 1.6);
        reactor.cooldown = rand(1.9, 2.6);
      }
      this.say('lily', STAGE.comms.bossPhase2[1]);
      this.flashScreen('#ff7a4c', 0.25);
    }

    if (boss.phase === 2 && boss.hp <= boss.phase3Hp) {
      boss.phase = 3;
      boss.meltdownTimer = 0.8;
      if (reactor && reactor.alive) {
        reactor.mat.color.setHex(0xffa13c);
        reactor.mat.emissive.setHex(0xff5a1a);
        reactor.mat.emissiveIntensity = 2.2;
        reactor.cooldown = rand(1.15, 1.65);
      }
      this.say('slippy', STAGE.comms.bossPhase3[1]);
      this.flashScreen('#ffae5c', 0.22);
    }

    // Phase 1: spinning armor plates fire volatile rock bolts
    if (boss.phase === 1) {
      boss.turrets.forEach(tr => {
        if (!tr.alive) return;
        tr.fireTimer -= dt;
        if (tr.fireTimer <= 0) {
          tr.fireTimer = tr.cooldown * rand(0.85, 1.15);
          const dir = pPos.clone().sub(tr.worldPos);
          if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1);
          dir.normalize();
          const spawnPos = tr.worldPos.clone().addScaledVector(dir, 1.0);
          this.enemyBoltAt('boss', spawnPos, pPos, 20 + rand(-1, 1.5), false, 0.12);
        }
      });
    }

    // Phase 2+: exposed laser reactor fires twin heavy bursts
    if (reactor && reactor.alive && boss.phase >= 2) {
      reactor.fireTimer -= dt;
      if (reactor.fireTimer <= 0) {
        reactor.fireTimer = reactor.cooldown * rand(0.85, 1.15) * (boss.phase === 3 ? 0.75 : 1.0);
        const dir = pPos.clone().sub(reactor.worldPos);
        if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1);
        dir.normalize();
        const spawnPos = reactor.worldPos.clone().addScaledVector(dir, 1.2);
        this.enemyBoltAt('core', spawnPos, pPos, 24 + rand(-1, 1.5), false, 0.1);
        this.enemyBoltAt(
          'core',
          spawnPos.clone().add(new THREE.Vector3(rand(-1.2, 1.2), rand(-0.8, 0.8), 0)),
          pPos, 22 + rand(-1, 1), false, 0.16
        );
      }
    }

    // Phase 3: reactor overload — homing rock shards erupt around the station
    if (boss.phase === 3) {
      boss.meltdownTimer -= dt;
      if (boss.meltdownTimer <= 0) {
        boss.meltdownTimer = 1.25 + rand(-0.2, 0.25);
        const spawnPos = new THREE.Vector3(rand(-3.4, 3.4), rand(-3.0, 3.0), boss.centerZ - 5.6);
        this.enemyBoltAt('homingRock', spawnPos, pPos, 8, true, 0);
      }
    }
  }

  // STAGE 3 — Emperor Croak Flagship: twin-hulled command cruiser
  updateEmperorCroakBoss(dt, boss, pPos) {
    const t = this.globalTime;

    // Twin-hull cruiser motion + bridge sway + engine pulse
    boss.hullL.position.y = 0.2 + Math.sin(t * 1.4) * 0.22;
    boss.hullR.position.y = 0.2 + Math.sin(t * 1.4 + 0.4) * 0.22;
    boss.hullL.rotation.z = Math.sin(t * 0.9) * 0.05;
    boss.hullR.rotation.z = Math.sin(t * 0.9 + 0.6) * 0.05;
    boss.bridge.position.y = 0.3 + Math.sin(t * 1.8) * 0.12;
    boss.bridge.rotation.z = Math.sin(t * 1.1) * 0.035;
    boss.engines.forEach((e, i) => e.scale.setScalar(0.52 * (1 + 0.36 * Math.sin(t * 5 + i * 1.3))));
    boss.crest.scale.setScalar(0.95 * (1 + 0.18 * Math.sin(t * 4.2)));
    boss.emitters.forEach((em, i) => {
      em.glow.scale.setScalar(0.72 * (1 + 0.4 * Math.sin(t * (boss.phase === 3 ? 8 : 6) + i * 1.1)));
      em.emitterRing.scale.setScalar(1 + 0.16 * Math.sin(t * 3.6 + i * 0.8));
      em.emitterRing.material.opacity = 0.45 + 0.2 * Math.sin(t * 3.2 + i * 0.9);
    });

    boss.turrets.forEach(tr => {
      if (!tr.alive) return;
      tr.glow.scale.setScalar(0.5 * (1 + 0.3 * Math.sin(t * 6 + tr.phaseOff)));
      tr.door.rotation.z = Math.sin(t * 1.4 + tr.phaseOff) * 0.14;
      tr.bayRing.scale.setScalar(1 + 0.15 * Math.sin(t * 3.1 + tr.phaseOff));
      tr.bayRing.material.opacity = 0.4 + 0.25 * Math.sin(t * 3 + tr.phaseOff);
    });

    boss.cores.forEach(c => {
      if (!c.alive) return;
      c.shell.scale.setScalar(2.2 * (1 + 0.08 * Math.sin(t * 2.0 + c.phaseOff)));
      c.shell.visible = boss.phase === 1;
      c.glow.visible = boss.phase >= 2;
      if (c.glow.visible) {
        c.glow.scale.setScalar((boss.phase === 3 ? 0.85 : 0.68) * (1 + 0.38 * Math.sin(t * (boss.phase === 3 ? 10 : 6) + c.phaseOff)));
      }
      if (c.ring.visible) {
        c.ring.scale.setScalar(1 + 0.14 * Math.sin(t * 3.5 + c.phaseOff));
        c.ring.material.opacity = 0.45 + 0.16 * Math.sin(t * 3.4 + c.phaseOff);
      }
      c.mat.emissiveIntensity = boss.phase === 3 ? 1.8 + 0.6 * Math.sin(t * 7 + c.phaseOff)
        : boss.phase === 2 ? 1.3 + 0.25 * Math.sin(t * 4 + c.phaseOff) : 0.5;
    });

    // --- Phase transitions ---
    const hatchesAlive = boss.turrets.filter(x => x.alive).length;

    if (boss.phase === 1 && hatchesAlive === 0) {
      boss.phase = 2;
      for (const c of boss.cores) {
        if (c.alive) {
          c.mat.color.setHex(0xf1663c);
          c.mat.emissive.setHex(0xe94b1e);
          c.mat.emissiveIntensity = 1.45;
          c.glow.visible = true;
          c.shell.visible = false;
          c.ring.visible = true;
          c.fireTimer = rand(0.7, 1.6);
          c.cooldown = rand(2.0, 2.7);
        }
      }
      boss.beamTimer = Math.min(boss.beamTimer, 1.8);
      this.say('lily', STAGE.comms.bossPhase2[1]);
      this.flashScreen('#ff7a4c', 0.25);
    }

    if (boss.phase === 2 && boss.hp <= boss.phase3Hp) {
      boss.phase = 3;
      boss.meltdownStage = 1;
      boss.meltdownTimer = 0.7;
      boss.beamTimer = Math.min(boss.beamTimer, 1.2);
      for (const c of boss.cores) {
        if (c.alive) c.cooldown = rand(1.2, 1.7);
      }
      this.say('toadsworth', STAGE.comms.bossPhase3[1]);
      if (STAGE.comms.bossMeltdown) {
        this.sayOnce('bossMeltdown', STAGE.comms.bossMeltdown[0], STAGE.comms.bossMeltdown[1]);
      }
      this.flashScreen('#ffae5c', 0.22);
    }

    // Fighter bay hatches fire bursts and launch interceptors while bays stand
    if (boss.phase === 1) {
      boss.turrets.forEach(tr => {
        if (!tr.alive) return;
        tr.fireTimer -= dt;
        if (tr.fireTimer <= 0) {
          tr.fireTimer = tr.cooldown * rand(0.85, 1.15);
          const dir = pPos.clone().sub(tr.worldPos);
          if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1);
          dir.normalize();
          const spawnPos = tr.worldPos.clone().addScaledVector(dir, 1.2);
          this.enemyBoltAt('boss', spawnPos, pPos, 21 + rand(-1, 1.5), false, 0.09);
        }
        tr.spawnTimer -= dt;
        if (tr.spawnTimer <= 0) {
          tr.spawnTimer = rand(4.2, 5.8);
          this.launchInterceptor(boss, tr.def);
        }
      });
    }

    // Sweeping plasma beams — lateral corridor sweeps that barrel rolls deflect
    boss.beamTimer -= dt;
    if (boss.beamTimer <= 0 && boss.beams.length < 2) {
      boss.beamTimer = boss.phase === 3 ? 1.9 : boss.phase === 2 ? 2.6 : 3.4;
      const y = clamp(pPos.y + rand(-2.4, 2.4), STAGE.bounds.yMin + 1.2, STAGE.bounds.yMax - 1.2);
      this.spawnPlasmaBeam(boss, y);
    }
    this.updatePlasmaBeams(dt, boss, pPos);

    // Exposed reactor cores fire heavy plasma bolts (phase 2+)
    if (boss.phase >= 2) {
      boss.cores.forEach(c => {
        if (!c.alive) return;
        c.fireTimer -= dt;
        if (c.fireTimer <= 0) {
          c.fireTimer = c.cooldown * rand(0.85, 1.15) * (boss.phase === 3 ? 0.72 : 1.0);
          const dir = pPos.clone().sub(c.worldPos);
          if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1);
          dir.normalize();
          const spawnPos = c.worldPos.clone().addScaledVector(dir, 1.1);
          this.enemyBoltAt('core', spawnPos, pPos, 24 + rand(-1, 1.5), false, 0.1);
        }
      });
    }

    // Phase 3: multi-stage core meltdown cascade — eruptions accelerate as cores fail
    if (boss.phase === 3) {
      boss.meltdownTimer -= dt;
      if (boss.meltdownTimer <= 0) {
        boss.meltdownTimer = Math.max(0.55, 1.35 - boss.meltdownStage * 0.22);
        const aliveCores = boss.cores.filter(c => c.alive);
        const pos = new THREE.Vector3(
          rand(-6.5, 6.5),
          rand(-4.5, 4.5),
          boss.centerZ + rand(-9, -4)
        );
        this.spawnBurst(pos, Math.random() < 0.5 ? 0xff8246 : 0xffcfa0, Math.floor(rand(6, 9)), 0.45, 0.85, 1.5, 2.9);
        if (aliveCores.length > 0) {
          const c = aliveCores[Math.floor(rand(0, aliveCores.length))];
          this.enemyBoltAt(
            'homingRock',
            new THREE.Vector3(c.worldPos.x + rand(-1.5, 1.5), c.worldPos.y + rand(-1, 1), boss.centerZ - 5.8),
            pPos, 8, true, 0
          );
          if (boss.meltdownStage >= 2 && Math.random() < 0.5) {
            this.enemyBoltAt(
              'homingRock',
              new THREE.Vector3(rand(-5.2, 5.2), rand(-3.4, 3.4), boss.centerZ - 6.0),
              pPos, 8, true, 0
            );
          }
        }
        this.flashScreen('#ffcf9f', 0.1);
        audio.explode();
      }
    }
  }

  launchInterceptor(boss, hatchDef) {
    if (!boss || !boss.alive) return;
    let liveInterceptors = 0;
    for (const bg of this.bogeys) {
      if (bg.alive && bg.desc && bg.desc.type === 'interceptor') liveInterceptors++;
    }
    if (liveInterceptors >= 8) return;

    const mesh = E.buildInterceptor();
    mesh.group.scale.setScalar(0.72);
    const x = clamp(hatchDef.x + rand(-0.6, 0.6), -STAGE.bounds.x + 1.2, STAGE.bounds.x - 1.2);
    const y = clamp(hatchDef.y + rand(-0.35, 0.35), STAGE.bounds.yMin + 1.2, STAGE.bounds.yMax - 0.8);
    const z = boss.centerZ + hatchDef.z - 3.0;
    mesh.group.position.set(x, y, z);
    mesh.group.rotation.z = hatchDef.y >= 0 ? -0.18 : 0.18;
    this.dynamicRoot.add(mesh.group);
    this.bogeys.push({
      desc: { type: 'interceptor' }, mesh, hp: 16, maxHp: 16, alive: true,
      spawnZ: boss.centerZ - 10,
      phaseOffset: rand(0, 6.28), baseX: x, baseY: y,
      fireTimer: rand(1.2, 2.0), cooldown: rand(2.0, 2.7), hitRadius: 1.15
    });
    boss.interceptorsSpawned++;

    const hatchPos = new THREE.Vector3(hatchDef.x, hatchDef.y, boss.centerZ + hatchDef.z - 1.2);
    this.spawnBurst(hatchPos, 0x96ff74, 4, 0.25, 0.45, 0.7, 1.5);
    audio.hit();
  }

  spawnPlasmaBeam(boss, y) {
    const bx = STAGE.bounds.x;
    const mat = new THREE.MeshBasicMaterial({
      color: 0xff8a35, transparent: true, opacity: 0.85, fog: false, depthWrite: false
    });
    const mesh = new THREE.Mesh(this.beamGeo, mat);
    mesh.scale.set(5.0, 1.0, 1.0); // 10-unit plasma lance sweeping laterally across the arena
    const leftToRight = Math.random() < 0.5;
    const xStart = leftToRight ? -bx - 3.5 : bx + 3.5;
    const xEnd = leftToRight ? bx + 3.5 : -bx - 3.5;
    const z = boss.centerZ - STAGE.boss.clampOffset + 2.8;
    mesh.position.set(xStart, y, z);
    this.dynamicRoot.add(mesh);
    boss.beams.push({
      mesh, mat, y, z, xStart, xEnd, posX: xStart, age: 0, duration: 1.7,
      hitCooldown: 0, phaseOff: rand(0, 6.28)
    });
    audio.bossBeam();
    this.flashScreen('#ffaf6b', 0.12);
  }

  updatePlasmaBeams(dt, boss, pPos) {
    const p = this.player;
    for (let i = boss.beams.length - 1; i >= 0; i--) {
      const beam = boss.beams[i];
      beam.age += dt;
      const frac = clamp(beam.age / beam.duration, 0, 1);
      beam.posX = lerp(beam.xStart, beam.xEnd, frac);
      beam.mesh.position.x = beam.posX;
      beam.mesh.position.y = beam.y + Math.sin(beam.age * 4.2 + beam.phaseOff) * 0.16;
      beam.mesh.rotation.z = Math.sin(beam.age * 3.1 + beam.phaseOff) * 0.06;
      beam.mat.opacity = 0.78 + 0.12 * Math.sin(beam.age * 9 + beam.phaseOff);
      beam.hitCooldown = Math.max(0, beam.hitCooldown - dt);

      if (beam.hitCooldown <= 0 && this.state === 'playing') {
        const dx = Math.abs(beam.posX - p.x);
        const dy = Math.abs(beam.mesh.position.y - p.y);
        const dz = Math.abs(beam.z - p.z);
        if (dx <= 5.3 && dy <= 2.1 && dz <= 3.3) {
          const hitPos = new THREE.Vector3(beam.posX, beam.mesh.position.y, beam.z);
          if (p.rollTimer > 0) {
            // Barrel roll phase-deflects the sweeping plasma beam
            this.stats.deflects++;
            this.addScore(20);
            this.spawnBurst(hitPos, 0x9ff6ff, 5, 0.24, 0.45, 0.55, 1.6);
            audio.deflect();
            beam.hitCooldown = 0.45;
          } else {
            this.damagePlayer(12, hitPos);
            beam.hitCooldown = 1.05;
            if (this.state !== 'playing') break;
          }
        }
      }

      if (beam.age >= beam.duration || this.state !== 'playing') {
        this.dynamicRoot.remove(beam.mesh);
        beam.mat.dispose();
        boss.beams.splice(i, 1);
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
        rand(-boss.burstX, boss.burstX),
        rand(-boss.burstY, boss.burstY),
        boss.centerZ + rand(-9, 4)
      );
      this.spawnBurst(pos, Math.random() < 0.5 ? 0xff8246 : 0xffcfa0, Math.floor(rand(6, 10)), 0.45, 0.85, 1.6, 3.0);
      this.flashScreen('#ffcf9f', 0.1);
      audio.explode();
    }

    if (boss.kind === 'crusher') {
      boss.hullSpin.rotation.z += dt * 0.9;
      boss.hullSpin.position.y -= dt * 0.9;
      boss.hullSpin.position.z += dt * 0.35;
      boss.hullSpin.rotation.x += dt * 0.3;
      boss.plateRing.rotation.z += dt * 2.4;
      boss.plateRing.position.z += dt * 0.2;
      boss.reactorMesh.scale.setScalar(Math.max(0.05, boss.reactorMesh.scale.x - dt * 0.9));
      boss.reactorRing.material.opacity = Math.max(0, (boss.reactorRing.material.opacity || 0.6) - dt * 0.35);
      boss.engines.forEach(e => e.scale.setScalar(Math.max(0.02, e.scale.x - dt * 0.6)));
      boss.root.rotation.z += dt * 0.2;
    } else if (boss.kind === 'emperor') {
      boss.hullL.position.y -= dt * 1.05;
      boss.hullR.position.y -= dt * 0.9;
      boss.hullL.position.z += dt * 0.32;
      boss.hullR.position.z += dt * 0.26;
      boss.hullL.rotation.z += dt * 1.1;
      boss.hullR.rotation.z -= dt * 0.8;
      boss.hullLBody.rotation.x += dt * 0.35;
      boss.hullRBody.rotation.x += dt * 0.3;
      boss.bridge.rotation.z += dt * 0.7;
      boss.bridge.position.y -= dt * 0.75;
      boss.engines.forEach(e => e.scale.setScalar(Math.max(0.02, e.scale.x - dt * 0.65)));
      boss.emitters.forEach(em => em.glow.scale.setScalar(Math.max(0.02, em.glow.scale.x - dt * 0.5)));
      boss.root.rotation.z += dt * 0.12;
    } else {
      boss.hull.rotation.z += dt * 0.45;
      boss.hull.rotation.x += dt * 0.25;
      boss.hull.position.y -= dt * 1.05;
      boss.hull.position.z += dt * 0.35;
      boss.wingL.rotation.z += dt * 0.6;
      boss.wingR.rotation.z += dt * 0.5;
      boss.engines.forEach(e => e.scale.setScalar(Math.max(0.02, e.scale.x - dt * 0.6)));
    }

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
    this.stats.enemies++;
    this.stats.bogeys++;
    let score = 150;
    let primaryColor = 0xff643c;
    let secondaryColor = 0xffb450;
    const arch = bg.archetype || 'bogey';
    if (arch === 'dart') {
      score = 130; this.stats.darts++;
      primaryColor = 0x86d7ff; secondaryColor = 0xff8a31;
    } else if (arch === 'saucer') {
      score = 170; this.stats.saucers++;
      primaryColor = 0xb268ff; secondaryColor = 0x7be9ff;
    } else if (arch === 'gunship') {
      score = 220; this.stats.gunships++;
      primaryColor = 0xff8a32; secondaryColor = 0x8fd7ff;
      for (const pd of bg.pods) { pd.alive = false; pd.node.visible = false; }
    } else if (arch === 'barge') {
      score = 300; this.stats.barges++;
      primaryColor = 0xffaa3a; secondaryColor = 0xffc45a;
    }
    this.addScore(score);
    const pos = bg.mesh.group.position.clone();
    this.spawnBurst(pos, primaryColor, arch === 'barge' ? 12 : 9, 0.4, 0.8, 1.3, 2.8);
    this.spawnBurst(pos, secondaryColor, 4, 0.26, 0.55, 0.8, 2.0);
    audio.explode();
    this.flashScreen('#ff9a55', 0.16);
    this.dynamicRoot.remove(bg.mesh.group);
  }

  damageGunshipPod(bg, pod, dmg) {
    if (!bg.alive || !pod.alive) return;
    pod.hp -= dmg;
    if (pod.hp <= 0) { pod.hp = 0; this.killGunshipPod(bg, pod); }
  }

  killGunshipPod(bg, pod) {
    if (!pod.alive) return;
    pod.alive = false;
    pod.node.visible = false;
    this.stats.gunshipPods++;
    this.addScore(40);
    this.spawnBurst(pod.worldPos.clone(), 0x8fd7ff, 8, 0.35, 0.7, 1.2, 2.4);
    this.spawnBurst(pod.worldPos.clone(), 0xffb450, 4, 0.25, 0.5, 0.8, 1.8);
    audio.pillboxPop();
    audio.explode();
    this.flashScreen('#ffe36c', 0.15);
  }

  damageDebrisRing(ring, dmg) {
    if (!ring.alive) return;
    ring.hp -= dmg;
    if (ring.hp <= 0) { ring.hp = 0; this.killDebrisRing(ring); }
  }

  killDebrisRing(ring) {
    if (!ring.alive) return;
    ring.alive = false;
    ring.passed = true;
    ring.meshDead = true;
    this.stats.debrisRings++;
    this.stats.rocks++;
    const center = ring.center.clone();
    const ringQuat = ring.mesh.ringGroup.quaternion.clone();
    for (const chunk of ring.mesh.chunks) {
      const pos = chunk.basePos.clone().applyQuaternion(ringQuat).add(center);
      const mesh = new THREE.Mesh(chunk.mesh.geometry, chunk.mesh.material);
      mesh.scale.copy(chunk.baseScale);
      const vel = this.randomUnitDir().multiplyScalar(rand(2.8, 6.0));
      vel.y += rand(0.8, 2.0);
      const spin = new THREE.Vector3(rand(5, 10), rand(5, 10), rand(5, 10));
      this.spawnDebrisMesh(mesh, pos, vel, spin, rand(1.4, 2.2), 3.0);
      this.spawnBurst(pos, 0x9ca6b2, 4, 0.24, 0.55, 0.8, 1.8);
    }
    audio.rockShatter();
    audio.explode();
    this.flashScreen('#ffd79a', 0.16);
    this.spawnBurst(center, 0xffb46a, 10, 0.38, 0.8, 1.7, 2.9);
    this.addScore(ring.chain ? 300 : 180);
    if (ring.chain) {
      for (const r of this.rings) {
        if (r.chainOwner === ring && r.alive && !r.meshDead) {
          r.passed = true;
          r.meshDead = true;
          this.collectRing(r);
          this.dynamicRoot.remove(r.mesh.group);
        }
      }
      for (const crate of this.crates) {
        if (crate.fromHidden && crate.alive && !crate.meshDead &&
            Math.abs(crate.center.z - ring.center.z) < 0.05) {
          this.collectCrateEntity(crate);
          this.dynamicRoot.remove(crate.group);
        }
      }
      this.addScore(250);
      this.say('lily', STAGE.comms.ringChainClear[1]);
    }
    this.dynamicRoot.remove(ring.group);
  }

  damageLaserGateNode(lg, node, dmg) {
    if (!lg.alive || !lg.active || !node.alive) return;
    node.hp -= dmg;
    if (node.hp <= 0) { node.hp = 0; this.killLaserGateNode(lg, node); }
  }

  killLaserGateNode(lg, node) {
    if (!lg.alive || !lg.active) return;
    lg.active = false;
    lg.beamMesh.visible = false;
    lg.beamMat.opacity = 0;
    for (const n of lg.nodes) {
      n.alive = false;
      n.node.visible = false;
    }
    this.stats.laserGatesCleared++;
    this.addScore(200);
    this.spawnBurst(node.worldPos.clone(), 0x8ff3ff, 10, 0.35, 0.75, 1.3, 2.6);
    audio.laserGateDown();
    this.flashScreen('#d9f8ff', 0.18);
    this.say('lily', STAGE.comms.laserGateDown[1]);
  }

  damageMineClusterCapacitor(mc, dmg) {
    if (!mc.alive || !mc.capacitor.alive) return;
    mc.capacitor.hp -= dmg;
    if (mc.capacitor.hp <= 0) {
      mc.capacitor.hp = 0;
      this.killMineClusterChain(mc);
    }
  }

  killMineClusterChain(mc) {
    if (!mc.alive) return;
    mc.capacitor.alive = false;
    mc.capacitor.node.visible = false;
    let cleared = 0;
    for (const m of mc.members) {
      if (!m.alive) continue;
      m.alive = false;
      m.group.visible = false;
      this.stats.mines++;
      cleared++;
      this.spawnBurst(m.worldPos.clone(), 0xff8b3f, 7, 0.34, 0.7, 1.3, 2.4);
      this.spawnBurst(m.worldPos.clone(), 0xffd77a, 4, 0.24, 0.5, 0.9, 1.8);
    }
    for (const t of mc.tethers) {
      t.mesh.visible = false;
      t.mat.opacity = 0;
    }
    mc.alive = false;
    mc.meshDead = true;
    mc.passed = true;
    this.stats.mineClustersCleared++;
    this.addScore(250 + cleared * 25);
    this.spawnBurst(mc.capacitor.worldPos.clone(), 0xff4a2e, 12, 0.42, 0.85, 1.5, 2.9);
    audio.mineClusterChain();
    audio.explode();
    this.flashScreen('#ff8f4f', 0.18);
    this.say('lily', STAGE.comms.mineClusterChain[1]);
    this.dynamicRoot.remove(mc.group);
  }

  damageMineClusterMember(mc, member, dmg) {
    if (!mc.alive || !member.alive) return;
    member.hp -= dmg;
    if (member.hp <= 0) { member.hp = 0; this.killMineClusterMember(mc, member); }
  }

  killMineClusterMember(mc, member) {
    if (!member.alive) return;
    member.alive = false;
    member.group.visible = false;
    this.stats.mines++;
    this.addScore(30);
    this.spawnBurst(member.worldPos.clone(), 0xffa64c, 6, 0.3, 0.6, 1.1, 2.0);
    audio.explode();
    this.flashScreen('#ffcf55', 0.14);
    for (const t of mc.tethers) {
      if (t.mineIndex === mc.members.indexOf(member)) {
        t.mesh.visible = false;
        t.mat.opacity = 0;
      }
    }
  }

  killSeeker(sk) {
    if (!sk.alive) return;
    sk.alive = false;
    this.stats.enemies++;
    this.stats.bogeys++;
    this.stats.seekers++;
    this.addScore(100);
    const pos = sk.mesh.group.position.clone();
    this.spawnBurst(pos, 0xffd75a, 8, 0.34, 0.7, 1.1, 2.3);
    this.spawnBurst(pos, 0xc92636, 4, 0.24, 0.5, 0.8, 1.7);
    audio.explode();
    this.flashScreen('#ffb44f', 0.14);
    this.dynamicRoot.remove(sk.mesh.group);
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

    // Emperor Croak Flagship phase 3: multi-stage core meltdown cascade.
    // Each failing reactor accelerates eruptions, strips beams and lances the arena.
    const boss = this.boss;
    if (boss && boss.kind === 'emperor' && boss.phase === 3 && boss.alive) {
      boss.meltdownStage = Math.min(3, (boss.meltdownStage || 0) + 1);
      boss.meltdownTimer = Math.max(0.45, 1.15 - boss.meltdownStage * 0.2);
      boss.beamTimer = Math.max(0.2, boss.beamTimer - 0.55);

      const pos = c.worldPos.clone();
      this.spawnBurst(pos, 0xffb14e, 12, 0.55, 0.95, 2.0, 3.6);
      this.spawnBurst(pos, 0xffe3a6, 5, 0.34, 0.6, 1.2, 2.4);
      this.spawnBurst(pos, 0x96ff74, 4, 0.3, 0.55, 0.9, 2.2);
      this.flashScreen('#ffd07a', 0.24);
      audio.explode();
      if (STAGE.comms.bossMeltdown) {
        this.say('lily', STAGE.comms.bossMeltdown[1]);
      }
      boss.root.rotation.z += 0.12;
    }
  }

  bossDefeat() {
    const boss = this.boss;
    if (!boss || boss.defeated) return;
    boss.alive = false;
    boss.defeated = true;

    this.registerHit();
    const bonusBase = boss.score || 2500;
    this.addScore(bonusBase);
    this.stats.bossBonus = Math.round(bonusBase * this.player.multiplier);

    boss.defeatTimer = 1.8;
    boss.explosionTick = 0;

    audio.bossExplosion();
    this.flashScreen('#ffdfb0', 0.65);

    // Vaporize remaining boss fire / enemy bolts for a clean victory beat
    for (let i = this.enemyBolts.length - 1; i >= 0; i--) {
      this.dynamicRoot.remove(this.enemyBolts[i].mesh);
      this.enemyBolts.splice(i, 1);
    }

    // Clear active enemy interceptors so the finale beat stays clean
    for (const bg of this.bogeys) {
      if (bg.alive) {
        bg.alive = false;
        this.dynamicRoot.remove(bg.mesh.group);
      }
    }

    // Remove any sweeping plasma beams still live (Emperor Croak flagship)
    if (boss.beams) {
      for (const beam of boss.beams) {
        this.dynamicRoot.remove(beam.mesh);
        beam.mat.dispose();
      }
      boss.beams.length = 0;
    }

    for (let i = 0; i < (boss.burstCount || 7); i++) {
      const pos = new THREE.Vector3(
        rand(-(boss.burstX || 9), boss.burstX || 9),
        rand(-(boss.burstY || 4.8), boss.burstY || 4.8),
        boss.centerZ + rand(-9, 4)
      );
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

      // Hostile archetypes: interceptors, saucers, gunships (hull + pods), barges
      if (!consumed) {
        for (const bg of this.bogeys) {
          if (!bg.alive) continue;
          // Twin-pod gunship: side weapon pods take priority as destructible targets
          if (bg.archetype === 'gunship') {
            let hitPod = null;
            for (const pd of bg.pods) {
              if (!pd.alive) continue;
              if (segDistSq(b.prev, b.pos, pd.worldPos) <= pd.hitRadius * pd.hitRadius) {
                hitPod = pd;
                break;
              }
            }
            if (hitPod) {
              this.registerHit();
              this.addScore(18);
              this.markShotHit(b.shotIdx);
              this.spawnBurst(b.pos.clone(), 0x8fd7ff, 4, 0.2, 0.36, 0.45, 1.4);
              audio.hit();
              this.damageGunshipPod(bg, hitPod, b.dmg);
              consumed = true;
              break;
            }
          }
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

      // Kamikaze seeker drones (Stage 3+)
      if (!consumed) {
        for (const sk of this.seekers) {
          if (!sk.alive) continue;
          if (segDistSq(b.prev, b.pos, sk.mesh.group.position) <= sk.hitRadius * sk.hitRadius) {
            this.registerHit();
            this.addScore(20);
            this.markShotHit(b.shotIdx);
            this.spawnBurst(b.pos.clone(), 0xffa044, 4, 0.2, 0.36, 0.45, 1.4);
            audio.hit();
            sk.hp -= b.dmg;
            if (sk.hp <= 0) { sk.hp = 0; this.killSeeker(sk); }
            consumed = true;
            break;
          }
        }
      }

      // Spinning debris ring chunks — shoot the ring to shatter it / trigger chain
      if (!consumed) {
        for (const ring of this.debrisRings) {
          if (!ring.alive) continue;
          for (const chunk of ring.mesh.chunks) {
            const worldPos = chunk.basePos.clone().applyQuaternion(ring.mesh.ringGroup.quaternion).add(ring.center);
            const rr = 1.35;
            if (segDistSq(b.prev, b.pos, worldPos) <= rr * rr) {
              this.registerHit();
              this.addScore(12);
              this.markShotHit(b.shotIdx);
              this.spawnBurst(b.pos.clone(), 0x9aff88, 3, 0.18, 0.3, 0.35, 1.2);
              audio.hit();
              this.damageDebrisRing(ring, b.dmg);
              consumed = true;
              break;
            }
          }
          if (consumed) break;
        }
      }

      // Laser grid gates — either glowing emitter node shuts down the beam for bonus
      if (!consumed) {
        for (const lg of this.laserGates) {
          if (!lg.alive || !lg.active) continue;
          for (const node of lg.nodes) {
            if (!node.alive) continue;
            if (segDistSq(b.prev, b.pos, node.worldPos) <= node.hitRadius * node.hitRadius) {
              this.registerHit();
              this.addScore(18);
              this.markShotHit(b.shotIdx);
              this.spawnBurst(b.pos.clone(), 0x8ff3ff, 4, 0.2, 0.36, 0.45, 1.4);
              audio.hit();
              this.damageLaserGateNode(lg, node, b.dmg);
              consumed = true;
              break;
            }
          }
          if (consumed) break;
        }
      }

      // Tethered mine clusters — capacitor sniping chains the whole cluster
      if (!consumed) {
        for (const mc of this.mineClusters) {
          if (!mc.alive) continue;
          if (segDistSq(b.prev, b.pos, mc.capacitor.worldPos) <= mc.capacitor.hitRadius * mc.capacitor.hitRadius) {
            this.registerHit();
            this.addScore(18);
            this.markShotHit(b.shotIdx);
            this.spawnBurst(b.pos.clone(), 0xff723c, 4, 0.2, 0.36, 0.45, 1.4);
            audio.hit();
            this.damageMineClusterCapacitor(mc, b.dmg);
            consumed = true;
            break;
          }
          let hitMember = null;
          for (const m of mc.members) {
            if (!m.alive) continue;
            if (segDistSq(b.prev, b.pos, m.worldPos) <= m.hitRadius * m.hitRadius) { hitMember = m; break; }
          }
          if (hitMember) {
            this.registerHit();
            this.addScore(12);
            this.markShotHit(b.shotIdx);
            this.spawnBurst(b.pos.clone(), 0xffb14f, 3, 0.18, 0.3, 0.35, 1.2);
            audio.hit();
            this.damageMineClusterMember(mc, hitMember, b.dmg);
            consumed = true;
            break;
          }
        }
      }

      // Slalom pillars / rock columns take ballistic hits for points
      if (!consumed) {
        for (const pil of this.slalomPillars) {
          if (!pil.alive) continue;
          let hitSeg = null;
          for (const seg of pil.segments) {
            const worldPos = seg.mesh.position.clone().add(pil.basePos);
            const rr = seg.radius + 0.35;
            if (segDistSq(b.prev, b.pos, worldPos) <= rr * rr) { hitSeg = seg; break; }
          }
          if (hitSeg) {
            this.registerHit();
            this.addScore(12);
            this.markShotHit(b.shotIdx);
            this.spawnBurst(b.pos.clone(), 0x9aff88, 3, 0.18, 0.3, 0.35, 1.2);
            audio.hit();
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

  // -----------------------------------------------------------------------
  // Frame update
  // -----------------------------------------------------------------------
  update(dt) {
    this.globalTime += dt;

    if (this.state === 'intro') {
      this.updateIntro(dt);
      this.updateParticles(dt);
      this.updateDebris(dt);
      this.updateScenery(dt);
      return;
    }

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
        this.updateScenery(dt);
        return;
      }

      this.updateTurrets(dt);
      this.updateTowers(dt);
      this.updateRocks(dt);
      this.updateDebrisRings(dt);
      this.updateSeekers(dt);
      this.updateArches(dt);
      this.updateSlalomPillars(dt);
      this.updateLaserGates(dt);
      this.updateBulkheads(dt);
      this.updateMineClusters(dt);
      this.updateGeysers(dt);
      if (this.state !== 'playing') {
        this.updateParticles(dt);
        this.updateDebris(dt);
        this.updateScenery(dt);
        return;
      }
      this.updateBogeys(dt);
      this.updateBossEntities(dt);
      if (this.state !== 'playing') {
        this.updateParticles(dt);
        this.updateDebris(dt);
        this.updateScenery(dt);
        return;
      }

      this.updatePlayerBolts(dt);
      this.updateEnemyBolts(dt);
      if (this.state !== 'playing') {
        this.updateParticles(dt);
        this.updateDebris(dt);
        this.updateScenery(dt);
        return;
      }

      this.updateShockwaves(dt);
      this.updateParticles(dt);
      this.updateDebris(dt);
      this.updateCombo(dt);

      this.updateShipVisual(dt);
      this.updateCameraChase(dt);
      this.updateWingmenFollow(dt, true);
      this.updateComms(dt);
      this.updateAlarm(dt);
      this.updateUI();
      this.updateScenery(dt);
    } else {
      this.updateIdleScene(dt, this.state !== 'gameover');
      this.updateWingmenFollow(dt, this.state !== 'gameover');
      this.updateParticles(dt);
      this.updateDebris(dt);
      this.updateScenery(dt);
    }
  }
}

// Expose the game instance for debugging / automated smoke tests
const game = new Game();
window.__STARFROG__ = game;
