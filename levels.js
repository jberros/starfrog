// levels.js — Stage scripts for STARFROG's three-stage campaign.
// Spawn descriptors are intentionally data-driven: main.js instantiates them as the
// player advances along the Z corridor. z is world position; lead is how far ahead
// of the player the entity spawns (so it's visible before engagement).

export const STAGE_1 = {
  id: 1,
  key: 'bay',
  musicKey: 'stage1',
  name: 'TADPOLE BAY',
  bossName: 'THE IRON HERON',
  accent: '#58f2c8',
  accentGlow: '#ffd05a',
  backgroundColor: 0x052838,          // blue/teal sky fallback beneath the gradient sky dome
  fogColor: 0x0a3a4f,
  fogDensity: 0.0025,
  skyLight: 0x9ddcff,
  groundLight: 0x18293c,
  sunColor: 0xffffff,
  sunIntensity: 1.04,
  hemiIntensity: 1.04,
  length: 640,
  baseSpeed: 15,                 // units/sec along +Z on rails
  startZ: 15,
  bounds: { x: 13.5, yMin: -9.0, yMax: 7.5 },
  oceanY: -9.6,
  introRadio: ['slippy', 'All ships check in! Entering Tadpole Bay!'],
  boss: {
    kind: 'heron',               // The Iron Heron — bird-shaped Carrier Dreadnought
    z: 560,                      // boss carrier world centre
    triggerLead: 45,             // spawns when player.z >= boss.z - triggerLead
    clampOffset: 20,             // player cannot advance closer than boss.z - clampOffset
    turretHp: 75,
    coreHp: 75,
    phase3Hp: 160,
    score: 2500,
    burstCount: 7,
    burstX: 9,
    burstY: 4.5
  },
  laserNames: { 1: 'TWIN PLASMA', 2: 'TWIN HYPER-LASER', 3: 'HYPER OVERDRIVE' },
  laserDamage: { 1: 4, 2: 6, 3: 8 },
  laserCooldown: { 1: 0.22, 2: 0.17, 3: 0.13 },

  spawns: [
    // --- opening approach ---
    { type: 'gate',  z: 48,  x: 0.0,  y: 0.2,  r: 4.4, color: 'cyan', lead: 40 },
    { type: 'ring',  kind: 'gold', z: 70, x: -4.4, y: 0.4, lead: 30 },
    { type: 'rocks', z: 64,  x: 6.2,  y: 3.4, lead: 36 },
    { type: 'bogey', z: 86,  count: 4, lead: 22 },
    { type: 'tower', z: 104, x: -7.4, height: 17.8, lead: 44 },
    { type: 'mine',  z: 118, x: 6.2,  y: 1.4, lead: 24 },
    { type: 'mine',  z: 128, x: -6.2, y: -1.2, lead: 24 },
    { type: 'gate',  z: 138, x: 4.2,  y: 0.5,  r: 4.2, color: 'gold', lead: 40 },
    { type: 'rocks', z: 140, x: -6.8, y: -2.8, lead: 36 },
    { type: 'turret', z: 152, x: -8.6, lead: 40 },
    { type: 'turret', z: 168, x: 8.4,  lead: 40 },

    // --- first laser upgrade ring + second bogey squad ---
    { type: 'bogey', z: 178, count: 4, lead: 22 },
    { type: 'tower', z: 196, x: 7.6, height: 18.2, lead: 44 },
    { type: 'ring',  kind: 'laser', z: 212, x: 3.4, y: 1.2, lead: 30 },
    { type: 'rocks', z: 224, x: 6.6, y: 4.8, lead: 36 },
    { type: 'mine',  z: 228, x: -4.8, y: -1.8, lead: 24 },
    { type: 'gate',  z: 240, x: -3.2, y: 0.6, r: 4.2, color: 'cyan', lead: 40 },
    { type: 'turret', z: 250, x: 7.6,  lead: 40 },
    { type: 'bogey', z: 272, count: 5, lead: 22 },

    // --- mid corridor: gold ring, gates, turret gauntlet ---
    { type: 'tower', z: 284, x: -7.4, height: 17.6, lead: 44 },
    { type: 'ring',  kind: 'gold', z: 302, x: 4.2, y: -1.4, lead: 30 },
    { type: 'gate',  z: 314, x: 2.4,  y: -0.4, r: 4.4, color: 'cyan', lead: 40 },
    { type: 'turret', z: 326, x: -7.8, lead: 40 },
    { type: 'rocks', z: 332, x: -6.2, y: 4.4, lead: 36 },
    { type: 'mine',  z: 340, x: 4.8,  y: 1.1, lead: 24 },
    { type: 'mine',  z: 350, x: -4.2, y: -2.4, lead: 24 },
    { type: 'bogey', z: 362, count: 5, lead: 22 },

    // --- fast lane: second laser upgrade + final gauntlet ---
    { type: 'tower', z: 372, x: 7.4, height: 17.8, lead: 44 },
    { type: 'ring',  kind: 'laser', z: 394, x: -2.4, y: 1.2, lead: 30 },
    { type: 'gate',  z: 404, x: -3.8, y: 1.0,  r: 4.2, color: 'gold', lead: 40 },
    { type: 'turret', z: 414, x: 8.4,  lead: 40 },
    { type: 'rocks', z: 418, x: 7.2,  y: -3.6, lead: 36 },
    { type: 'mine',  z: 428, x: 0.8,  y: 3.2, lead: 24 },
    { type: 'mine',  z: 438, x: -6.2, y: -1.0, lead: 24 },
    { type: 'turret', z: 446, x: -8.2, lead: 40 },
    { type: 'tower', z: 452, x: -7.6, height: 18.4, lead: 44 },
    { type: 'bogey', z: 456, count: 5, lead: 22 },
    { type: 'gate',  z: 466, x: 1.2,  y: -0.6, r: 4.4, color: 'cyan', lead: 40 },
    { type: 'ring',  kind: 'gold', z: 482, x: -4.4, y: 0.8, lead: 30 },
    { type: 'rocks', z: 486, x: -6.4, y: 4.2, lead: 36 },
    { type: 'mine',  z: 494, x: 5.2,  y: 1.4, lead: 24 },
    { type: 'tower', z: 504, x: 7.2, height: 18.0, lead: 44 },

    // Boss spawns via boss.z - triggerLead (player.z >= 515): THE IRON HERON
  ],

  // Radio comm lines keyed to gameplay events (speaker, text)
  comms: {
    start: ['toadsworth', 'Strap in, pilot. Tadpole Bay is crawling with bogeys.'],
    bogey1: ['slippy', 'Ribbit! Bogeys on your tail!'],
    bogeyLater: ['slippy', 'Ribbit! Bogey squad dead ahead — keep that combo alive!'],
    mines: ['slippy', 'Jumps! Space mines! Shoot them wide before they drift in!'],
    turretHint: ['toadsworth', 'Ground turrets below! Dive low and fire!'],
    towerHint: ['toadsworth', 'Obelisk towers ahead! Shoot them or steer clear before they topple across the channel!'],
    rockHint: ['lily', 'Rock clusters in the channel — blast them into spinning shards!'],
    gateClear: ['lily', 'Gate clean! Keep racking up the multiplier!'],
    gateMiss: ['lily', 'Missed the gate window — line up the next one.'],
    goldRing: ['toadsworth', 'Shield restored. Smooth flying, pilot.'],
    laserRing: ['lily', 'Hyper-Lasers online! Twin bolts locked and loaded.'],
    laserRing3: ['lily', 'Hyper Overdrive engaged! Maximum twin-laser output!'],
    bossArrive: ['toadsworth', 'Carrier Dreadnought dead ahead — THE IRON HERON!'],
    bossPhase2: ['lily', 'Core exposed! Hit the weak point!'],
    bossPhase3: ['slippy', 'He\'s charging! Do a barrel roll!'],
    bossDown: ['toadsworth', 'The Iron Heron is down! Outstanding flying, pilot!'],
    shieldsLow: ['slippy', 'Ribbit! Shields critical — find a Gold Fly Ring!'],
    novaHint: ['lily', 'Nova Bomb clears the screen! Save one for the boss!']
  },

  wingmen: ['SLIPPY', 'TOADSWORTH', 'LILY']
};

export const STAGE_2 = {
  id: 2,
  key: 'meteor',
  musicKey: 'stage2',
  name: 'METEOR BELT',
  bossName: 'CRUSHER CORE',
  accent: '#c86bff',
  accentGlow: '#ffcf78',
  backgroundColor: 0x120726,
  fogColor: 0x211538,
  fogDensity: 0.0021,
  skyLight: 0x8a63ff,
  groundLight: 0x1c123c,
  sunColor: 0xd8a8ff,
  sunIntensity: 0.86,
  hemiIntensity: 0.96,
  length: 600,
  baseSpeed: 16,
  startZ: 15,
  bounds: { x: 14.0, yMin: -8.5, yMax: 8.0 },
  oceanY: -9.0,
  introRadio: ['toadsworth', 'All ships check in! Entering Meteor Belt!'],
  boss: {
    kind: 'crusher',             // Crusher Core — rotating octagonal Asteroid Dreadnought
    z: 540,
    triggerLead: 45,
    clampOffset: 20,
    turretHp: 60,                // 8 spinning armor plates
    coreHp: 180,                 // central laser reactor
    phase3Hp: 120,               // reactor overload threshold
    score: 2800,
    burstCount: 8,
    burstX: 9,
    burstY: 4.8
  },
  laserNames: { 1: 'TWIN PLASMA', 2: 'TWIN HYPER-LASER', 3: 'HYPER OVERDRIVE' },
  laserDamage: { 1: 4, 2: 6, 3: 8 },
  laserCooldown: { 1: 0.22, 2: 0.17, 3: 0.13 },

  spawns: [
    // --- entry into the belt ---
    { type: 'gate',  z: 48,  x: 0.0,  y: 0.2,  r: 4.4, color: 'cyan', lead: 40 },
    { type: 'ring',  kind: 'gold', z: 72, x: -4.8, y: 0.5, lead: 30 },
    { type: 'rocks', z: 66,  x: 6.4,  y: 4.0, lead: 36 },
    { type: 'bogey', z: 90,  count: 4, lead: 22 },
    { type: 'tower', z: 108, x: -7.8, height: 17.5, lead: 44 },
    { type: 'mine',  z: 122, x: 5.8,  y: 1.6, lead: 24 },
    { type: 'mine',  z: 132, x: -5.8, y: -1.2, lead: 24 },
    { type: 'gate',  z: 142, x: 4.0,  y: 0.6,  r: 4.2, color: 'gold', lead: 40 },
    { type: 'rocks', z: 146, x: -7.0, y: -2.6, lead: 36 },
    { type: 'turret', z: 156, x: -8.8, lead: 40 },
    { type: 'turret', z: 172, x: 8.6,  lead: 40 },

    // --- first laser upgrade ring + second bogey squad ---
    { type: 'bogey', z: 182, count: 4, lead: 22 },
    { type: 'tower', z: 200, x: 7.6, height: 18.4, lead: 44 },
    { type: 'ring',  kind: 'laser', z: 216, x: 3.2, y: 1.0, lead: 30 },
    { type: 'rocks', z: 228, x: 6.8, y: 4.6, lead: 36 },
    { type: 'mine',  z: 232, x: -4.6, y: -1.6, lead: 24 },
    { type: 'gate',  z: 244, x: -3.4, y: 0.5, r: 4.2, color: 'cyan', lead: 40 },
    { type: 'turret', z: 254, x: 7.8,  lead: 40 },
    { type: 'bogey', z: 276, count: 5, lead: 22 },

    // --- mid belt: gold ring, gates, asteroid gauntlet ---
    { type: 'tower', z: 288, x: -7.6, height: 17.8, lead: 44 },
    { type: 'ring',  kind: 'gold', z: 306, x: 4.4, y: -1.2, lead: 30 },
    { type: 'gate',  z: 318, x: 2.6,  y: -0.5, r: 4.4, color: 'cyan', lead: 40 },
    { type: 'turret', z: 330, x: -7.8, lead: 40 },
    { type: 'rocks', z: 336, x: -6.0, y: 4.2, lead: 36 },
    { type: 'mine',  z: 344, x: 4.6,  y: 1.2, lead: 24 },
    { type: 'mine',  z: 354, x: -4.0, y: -2.2, lead: 24 },
    { type: 'bogey', z: 366, count: 5, lead: 22 },

    // --- fast belt: second laser upgrade + final gauntlet ---
    { type: 'tower', z: 376, x: 7.6, height: 18.0, lead: 44 },
    { type: 'ring',  kind: 'laser', z: 398, x: -2.2, y: 1.0, lead: 30 },
    { type: 'gate',  z: 408, x: -3.6, y: 0.9,  r: 4.2, color: 'gold', lead: 40 },
    { type: 'turret', z: 418, x: 8.2,  lead: 40 },
    { type: 'rocks', z: 422, x: 7.4,  y: -3.4, lead: 36 },
    { type: 'mine',  z: 432, x: 1.0,  y: 3.0, lead: 24 },
    { type: 'mine',  z: 442, x: -6.0, y: -1.0, lead: 24 },
    { type: 'turret', z: 450, x: -8.0, lead: 40 },
    { type: 'tower', z: 456, x: -7.4, height: 18.6, lead: 44 },
    { type: 'bogey', z: 460, count: 5, lead: 22 },
    { type: 'gate',  z: 470, x: 1.4,  y: -0.4, r: 4.4, color: 'cyan', lead: 40 },
    { type: 'ring',  kind: 'gold', z: 486, x: -4.2, y: 0.6, lead: 30 },
    { type: 'rocks', z: 490, x: -6.2, y: 4.0, lead: 36 },
    { type: 'mine',  z: 498, x: 5.0,  y: 1.2, lead: 24 },
    { type: 'tower', z: 508, x: 7.0, height: 18.2, lead: 44 },

    // Boss spawns via boss.z - triggerLead (player.z >= 495): CRUSHER CORE
  ],

  comms: {
    start: ['toadsworth', 'Strap in, pilot. Meteor Belt debris is thick — watch the drifting rocks.'],
    bogey1: ['slippy', 'Ribbit! Bogey squadrons closing in!'],
    bogeyLater: ['slippy', 'Ribbit! More bogeys dead ahead — hold that multiplier!'],
    mines: ['slippy', 'Jump! Space mines drifting in — blast them wide!'],
    turretHint: ['toadsworth', 'Asteroid turrets below! Dive low and fire!'],
    towerHint: ['toadsworth', 'Rock obelisks ahead! Shoot them down before they topple into the lane!'],
    rockHint: ['lily', 'Asteroid clusters in the corridor — shatter them before they drift in!'],
    gateClear: ['lily', 'Gate clean! Cosmic multiplier rolling!'],
    gateMiss: ['lily', 'Missed the gate window — line up the next one.'],
    goldRing: ['toadsworth', 'Shields restored. Smooth flying through the belt, pilot.'],
    laserRing: ['lily', 'Hyper-Lasers online! Twin bolts locked and loaded.'],
    laserRing3: ['lily', 'Hyper Overdrive engaged! Maximum twin-laser output!'],
    bossArrive: ['toadsworth', 'Asteroid Dreadnought dead ahead — CRUSHER CORE!'],
    bossPhase2: ['lily', 'Armor plates shredded! The central laser reactor is exposed!'],
    bossPhase3: ['slippy', 'Reactor overload! Watch the spinning rock shards — barrel roll!'],
    bossDown: ['toadsworth', 'Crusher Core cracked! Outstanding flying, pilot!'],
    shieldsLow: ['slippy', 'Ribbit! Shields critical — find a Gold Fly Ring!'],
    novaHint: ['lily', 'Nova Bomb clears the screen! Save one for the Crusher Core!']
  },

  wingmen: ['SLIPPY', 'TOADSWORTH', 'LILY']
};

export const STAGE_3 = {
  id: 3,
  key: 'citadel',
  musicKey: 'stage3',
  name: 'ORBITAL CITADEL',
  bossName: 'EMPEROR CROAK FLAGSHIP',
  accent: '#ff6d4b',
  accentGlow: '#ffc94a',
  backgroundColor: 0x090204,
  fogColor: 0x2a0a0e,
  fogDensity: 0.0023,
  skyLight: 0xff7b55,
  groundLight: 0x24080a,
  sunColor: 0xffb56e,
  sunIntensity: 0.92,
  hemiIntensity: 1.0,
  length: 620,
  baseSpeed: 16.5,
  startZ: 15,
  bounds: { x: 14.5, yMin: -8.5, yMax: 8.0 },
  oceanY: -9.0,
  introRadio: ['lily', 'All ships check in! Entering Orbital Citadel!'],
  boss: {
    kind: 'emperor',             // Emperor Croak Flagship — twin-hulled command cruiser
    z: 565,
    triggerLead: 45,
    clampOffset: 20,
    turretHp: 90,                // 4 fighter bay hatches
    coreHp: 110,                 // 3 reactor cores (multi-stage meltdown)
    phase3Hp: 240,
    score: 3200,
    burstCount: 10,
    burstX: 13,
    burstY: 5.2
  },
  laserNames: { 1: 'TWIN PLASMA', 2: 'TWIN HYPER-LASER', 3: 'HYPER OVERDRIVE' },
  laserDamage: { 1: 4, 2: 6, 3: 8 },
  laserCooldown: { 1: 0.22, 2: 0.17, 3: 0.13 },

  spawns: [
    // --- trench approach ---
    { type: 'gate',  z: 52,  x: 0.0,  y: 0.2,  r: 4.4, color: 'cyan', lead: 40 },
    { type: 'ring',  kind: 'gold', z: 80, x: -4.6, y: 0.5, lead: 30 },
    { type: 'bogey', z: 94,  count: 4, lead: 22 },
    { type: 'mine',  z: 112, x: 5.6,  y: 1.5, lead: 24 },
    { type: 'turret', z: 128, x: -9.2, lead: 40 },
    { type: 'tower', z: 136, x: 7.8, height: 18.6, lead: 44 },
    { type: 'mine',  z: 150, x: -5.4, y: -1.4, lead: 24 },
    { type: 'gate',  z: 160, x: 3.8,  y: 0.5,  r: 4.2, color: 'cyan', lead: 40 },
    { type: 'bogey', z: 176, count: 4, lead: 22 },
    { type: 'tower', z: 196, x: -8.0, height: 18.8, lead: 44 },

    // --- laser upgrade ring + first citadel gauntlet ---
    { type: 'ring',  kind: 'laser', z: 214, x: 2.8, y: 1.0, lead: 30 },
    { type: 'rocks', z: 230, x: 6.8, y: 4.4, lead: 36 },
    { type: 'mine',  z: 238, x: -4.2, y: -1.6, lead: 24 },
    { type: 'turret', z: 242, x: 9.0, lead: 40 },
    { type: 'gate',  z: 262, x: -3.4, y: 0.8, r: 4.4, color: 'gold', lead: 40 },
    { type: 'bogey', z: 286, count: 5, lead: 22 },
    { type: 'tower', z: 300, x: 8.0, height: 18.4, lead: 44 },
    { type: 'ring',  kind: 'gold', z: 320, x: 4.2, y: -1.2, lead: 30 },
    { type: 'turret', z: 334, x: -8.8, lead: 40 },
    { type: 'gate',  z: 344, x: 2.4,  y: -0.4, r: 4.2, color: 'cyan', lead: 40 },

    // --- mid trench: mines, towers, turret gauntlet ---
    { type: 'rocks', z: 352, x: -6.0, y: 4.2, lead: 36 },
    { type: 'mine',  z: 360, x: 4.8,  y: 1.2, lead: 24 },
    { type: 'mine',  z: 370, x: -4.0, y: -2.2, lead: 24 },
    { type: 'bogey', z: 382, count: 5, lead: 22 },
    { type: 'tower', z: 398, x: -7.8, height: 18.0, lead: 44 },
    { type: 'ring',  kind: 'laser', z: 416, x: -2.4, y: 1.0, lead: 30 },
    { type: 'gate',  z: 426, x: -3.6, y: 0.9,  r: 4.2, color: 'gold', lead: 40 },
    { type: 'turret', z: 434, x: 9.0,  lead: 40 },
    { type: 'rocks', z: 440, x: 7.2,  y: -3.4, lead: 36 },
    { type: 'mine',  z: 450, x: 1.0,  y: 3.0, lead: 24 },
    { type: 'mine',  z: 460, x: -6.0, y: -1.0, lead: 24 },
    { type: 'turret', z: 468, x: -8.6, lead: 40 },
    { type: 'tower', z: 472, x: 7.6, height: 18.6, lead: 44 },
    { type: 'bogey', z: 476, count: 5, lead: 22 },

    // --- citadel core approach ---
    { type: 'gate',  z: 486, x: 1.2,  y: -0.6, r: 4.4, color: 'cyan', lead: 40 },
    { type: 'ring',  kind: 'gold', z: 502, x: -4.4, y: 0.8, lead: 30 },
    { type: 'rocks', z: 506, x: -6.4, y: 4.2, lead: 36 },
    { type: 'mine',  z: 512, x: 5.2,  y: 1.4, lead: 24 },
    { type: 'tower', z: 516, x: 7.2, height: 18.8, lead: 44 },

    // Boss spawns via boss.z - triggerLead (player.z >= 520): EMPEROR CROAK FLAGSHIP
  ],

  comms: {
    start: ['lily', 'Strap in, pilot. Orbital Citadel defenses are hot — watch those sweep beams.'],
    bogey1: ['slippy', 'Ribbit! Bogey squadrons on your six!'],
    bogeyLater: ['slippy', 'Ribbit! Bogey wave dead ahead — keep that combo alive!'],
    mines: ['slippy', 'Jump! Space mines inbound — blast them wide!'],
    turretHint: ['toadsworth', 'Citadel turrets below! Dive low and fire!'],
    towerHint: ['toadsworth', 'Trench obelisks ahead! Shoot them down before they topple across the lane!'],
    rockHint: ['lily', 'Rock clusters in the trench — blast them into spinning shards!'],
    gateClear: ['lily', 'Gate clean! Citadel multiplier rolling!'],
    gateMiss: ['lily', 'Missed the gate window — line up the next one.'],
    goldRing: ['toadsworth', 'Shield restored. Smooth flying, pilot.'],
    laserRing: ['lily', 'Hyper-Lasers online! Twin bolts locked and loaded.'],
    laserRing3: ['lily', 'Hyper Overdrive engaged! Maximum twin-laser output!'],
    bossArrive: ['toadsworth', 'Command cruiser on approach — the EMPEROR CROAK FLAGSHIP!'],
    bossPhase2: ['lily', 'Fighter bays down! Flagship reactor cores exposed!'],
    bossPhase3: ['toadsworth', 'Core meltdown cascade! Sweep beams incoming — keep rolling!'],
    bossMeltdown: ['lily', 'Reactor meltdown cascading — keep firing, pilot!'],
    bossDown: ['toadsworth', 'Emperor Croak Flagship is down! The Citadel is ours!'],
    shieldsLow: ['slippy', 'Ribbit! Shields critical — find a Gold Fly Ring!'],
    novaHint: ['lily', 'Nova Bomb clears the screen! Save one for the Emperor Croak Flagship!']
  },

  wingmen: ['SLIPPY', 'TOADSWORTH', 'LILY']
};

export const STAGES = [STAGE_1, STAGE_2, STAGE_3];
export const STAGE_COUNT = STAGES.length;
