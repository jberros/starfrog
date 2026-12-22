// levels.js — Stage scripts for STARFROG's single sequential campaign.
// One mission, four escalating phases across three existing stage runs:
//   Phase 1 OPENING PATROL          (Tadpole Bay — darts/turrets, arches/pillars, sparse towers)
//   Phase 2 MID-CANYON GAUNTLET     (Meteor Belt — saucers/gunships, debris rings, laser gates)
//   Phase 3 HEAVY ASSAULT           (Orbital Citadel — seekers/barges, bulkheads, mine clusters)
//   Phase 4 CORE APPROACH & BOSS    (Orbital Citadel core approach — geysers, fast gate, pillars, boss)
// Spawn descriptors are data-driven: main.js instantiates them as the player advances
// along the Z corridor. z is world position; lead is how far ahead of the player the
// entity spawns (so it is visible before engagement). Every hazard keeps clear lanes
// and the opening runway stays empty until the first gate at z=48.
//
// Shared vocabulary used by main.js spawnOne/new hazard handlers:
//   enemies: dart, saucer, gunship, seeker, barge, turret(variant rail/pillbox)
//   obstacles: arch, pillars, tower, debrisRing, ringChain, laserGate, bulkhead,
//              mineCluster, geyser
//   interactive objects: ring, crate, gate (bonus gates preserved from baseline)

export const STAGE_1 = {
  id: 1,
  key: 'bay',
  musicKey: 'stage1',
  phaseName: 'OPENING PATROL',
  name: 'OPENING PATROL — TADPOLE BAY',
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
  introRadio: ['slippy', 'All ships check in! Opening Patrol — Tadpole Bay!'],
  phases: [
    { id: 1, name: 'OPENING PATROL', start: 15, end: 540 }
  ],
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
    // --- SAFE OPENING RUNWAY: only bonus objects until the first hazard at z=96 ---
    { type: 'gate', z: 48,  x: 0.0,  y: 0.2,  r: 4.4, color: 'cyan', lead: 40, phase: 1 },
    { type: 'ring', kind: 'gold', z: 70, x: -4.4, y: 0.4, lead: 30, phase: 1 },

    // --- PHASE 1 / OBSTACLE 1: Overhead Planetary Arches & Canyon Slalom Pillars ---
    // Off-center rock bridges block only the overhead band; slalom columns stagger left/right.
    { type: 'arch', z: 96, x: -5.4, y: 6.1, span: 7.6, lead: 38, phase: 1 },
    { type: 'pillars', z: 128, columns: [{ x: -6.2, z: -4.3 }, { x: 2.0, z: 0.2 }, { x: 7.8, z: 4.4 }], height: 17.2, lead: 38, phase: 1 },
    { type: 'arch', z: 164, x: 5.8, y: 5.8, span: 7.2, lead: 38, phase: 1 },
    { type: 'pillars', z: 196, columns: [{ x: -7.4, z: -4.2 }, { x: -1.6, z: 0.3 }, { x: 6.4, z: 4.2 }], height: 17.4, lead: 38, phase: 1 },

    // --- PHASE 1 / OBSTACLE 2: Segmented Falling Obelisk Towers (occasional, generous reaction) ---
    { type: 'tower', z: 226, x: -8.4, height: 17.4, lead: 48, triggerDist: 24, phase: 1 },
    { type: 'pillars', z: 270, columns: [{ x: -7.0, z: -3.8 }, { x: 0.6, z: 0.0 }, { x: 7.2, z: 4.2 }], height: 17.2, lead: 38, phase: 1 },
    { type: 'arch', z: 306, x: -5.2, y: 6.0, span: 7.4, lead: 38, phase: 1 },
    { type: 'tower', z: 338, x: 8.2, height: 17.8, lead: 48, triggerDist: 24, phase: 1 },
    { type: 'pillars', z: 374, columns: [{ x: -7.2, z: -4.0 }, { x: -1.8, z: 0.4 }, { x: 6.0, z: 4.0 }], height: 17.4, lead: 38, phase: 1 },
    { type: 'arch', z: 410, x: 5.6, y: 5.8, span: 7.4, lead: 38, phase: 1 },
    { type: 'tower', z: 446, x: -8.4, height: 17.6, lead: 48, triggerDist: 24, phase: 1 },
    { type: 'pillars', z: 478, columns: [{ x: -6.4, z: -3.6 }, { x: 2.2, z: 0.3 }, { x: 7.6, z: 3.8 }], height: 17.2, lead: 38, phase: 1 },

    // --- PHASE 1 ENEMIES: Interceptor Darts enter in readable V-formations ---
    { type: 'dart', z: 78,  count: 4, formation: 'v', lead: 24, phase: 1 },
    { type: 'dart', z: 160, count: 4, formation: 'v', lead: 22, phase: 1 },
    { type: 'dart', z: 254, count: 5, formation: 'v', lead: 22, phase: 1 },
    { type: 'dart', z: 362, count: 5, formation: 'v', lead: 22, phase: 1 },
    { type: 'dart', z: 470, count: 4, formation: 'v', lead: 22, phase: 1 },

    // --- PHASE 1 ENEMIES: Rail turrets & pop-up pillboxes, sparse in Stage 1 ---
    { type: 'turret', variant: 'rail',    z: 144, x: -11.0, y: 3.0, lead: 40, phase: 1 },
    { type: 'turret', variant: 'pillbox', z: 182, x: 6.4, lead: 40, phase: 1 },
    { type: 'turret', variant: 'rail',    z: 296, x: 10.8,  y: 3.2, lead: 40, phase: 1 },
    { type: 'turret', variant: 'pillbox', z: 348, x: -6.6, lead: 40, phase: 1 },

    // Boss spawns via boss.z - triggerLead (player.z >= 515): THE IRON HERON
  ],

  comms: {
    start: ['toadsworth', 'Strap in, pilot. Opening Patrol begins over Tadpole Bay — darts and canyon rails ahead!'],
    bogey1: ['slippy', 'Ribbit! Interceptor Darts forming up — break that V formation!'],
    bogeyLater: ['slippy', 'Ribbit! Dart squad dead ahead — keep that combo alive!'],
    mines: ['slippy', 'Jump! Space mines! Shoot them wide before they drift in!'],
    turretHint: ['toadsworth', 'Rail turrets and pillboxes ahead! Telegraph glow then sniper bolts — roll or fire back!'],
    towerHint: ['toadsworth', 'Segmented obelisk towers ahead! Shoot them or steer clear before they topple across the channel!'],
    rockHint: ['lily', 'Rock clusters in the channel — blast them into spinning shards!'],
    archHint: ['toadsworth', 'Planetary arches overhead! Duck under the underside or barrel-roll the rock bridge!'],
    pillarsHint: ['toadsworth', 'Slalom pillars staggered across the canyon — bank low left/right and barrel-roll through!'],
    debrisRingHint: ['lily', 'Spinning debris ring! Fly the hollow center and grab what it hides!'],
    ringChainHint: ['lily', 'Debris ring chain — hollow center hides a bonus ring and supply crate!'],
    crateHint: ['toadsworth', 'Supply crate dead ahead — fly through the cache to refit shields and thrusters!'],
    laserGateHint: ['lily', 'Laser grid gate! Stay out of the beam lane or shoot either glowing emitter node!'],
    laserGateDown: ['lily', 'Emitter node down — laser grid offline! Bonus banked!'],
    bulkheadHint: ['toadsworth', 'Sliding blast bulkhead! Time the open window and fly the center gap!'],
    mineClusterHint: ['toadsworth', 'Tethered mine cluster! Snipe the red capacitor to chain-detonate the whole cluster!'],
    mineClusterChain: ['lily', 'Capacitor crack — chain detonation cleared the cluster!'],
    geyserHint: ['toadsworth', 'Thermal vent bubbling — watch the 1.2 second warning glow, then clear the plasma lane!'],
    seekerHint: ['slippy', 'Ribbit! Kamikaze seekers locking on — pop them before they dash!'],
    saucerHint: ['lily', 'Strafing saucers inbound — watch the radial four-bolt bursts!'],
    gunshipHint: ['toadsworth', 'Twin-pod gunship! Blast both side weapon pods, then break the hull!'],
    bargeHint: ['toadsworth', 'Minelayer barge with dart escorts! Shoot the carrier and clear the mines it drops behind it!'],
    phase4: ['toadsworth', 'Core Approach! Thermal vents, fast laser gates and slalom pillars guard the Emperor Croak Flagship!'],
    gateClear: ['lily', 'Gate clean! Keep racking up the multiplier!'],
    gateMiss: ['lily', 'Missed the gate window — line up the next one.'],
    goldRing: ['toadsworth', 'Shield restored. Smooth flying, pilot.'],
    laserRing: ['lily', 'Hyper-Lasers online! Twin bolts locked and loaded.'],
    laserRing3: ['lily', 'Hyper Overdrive engaged! Maximum twin-laser output!'],
    crateCollected: ['toadsworth', 'Supply cache secured — shields topped off and thrusters boosted!'],
    bulkheadClear: ['toadsworth', 'Timed bulkhead fly-through clean!'],
    geyserCleared: ['toadsworth', 'Thermal plume cleared! Nice lane discipline!'],
    ringChainClear: ['lily', 'Ring chain shattered! Hidden ring and supply crate recovered — bonus banked!'],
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
  phaseName: 'MID-CANYON GAUNTLET',
  name: 'MID-CANYON GAUNTLET — METEOR BELT',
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
  introRadio: ['toadsworth', 'All ships check in! Mid-Canyon Gauntlet — Meteor Belt!'],
  phases: [
    { id: 2, name: 'MID-CANYON GAUNTLET', start: 15, end: 520 }
  ],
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
    // --- SAFE OPENING RUNWAY: bonus objects until debris ring at z=88 ---
    { type: 'gate', z: 48,  x: 0.0,  y: 0.2,  r: 4.4, color: 'cyan', lead: 40, phase: 2 },
    { type: 'ring', kind: 'gold', z: 72, x: -4.8, y: 0.5, lead: 30, phase: 2 },

    // --- PHASE 2 / OBSTACLE 3: Spinning Asteroid / Debris Rings (hollow center rewards) ---
    { type: 'debrisRing', z: 88,  x: 0.0,  y: 0.4,  hollow: 3.4, outer: 5.8, innerItem: 'gold',  lead: 40, phase: 2 },
    { type: 'debrisRing', z: 136, x: 0.8,  y: -0.2, hollow: 3.4, outer: 5.6, innerItem: 'crate', lead: 40, phase: 2 },
    { type: 'debrisRing', z: 184, x: -0.8, y: 0.4,  hollow: 3.4, outer: 5.8, innerItem: 'laser', lead: 40, phase: 2 },
    { type: 'ringChain',  z: 232, x: 0.0,  y: 0.2,  hollow: 3.4, outer: 5.8, ringKind: 'gold', withCrate: true, lead: 40, phase: 2 },

    // --- PHASE 2 / OBSTACLE 4: Laser Grid Gates (single-lane beams, shootable nodes) ---
    { type: 'laserGate', z: 268, orientation: 'horizontal', y: 1.6,  color: 'cyan', lead: 40, phase: 2 },
    { type: 'laserGate', z: 304, orientation: 'vertical',   x: -4.4, color: 'cyan', lead: 40, phase: 2 },
    { type: 'laserGate', z: 340, orientation: 'horizontal', y: -1.4, color: 'gold', lead: 40, phase: 2 },
    { type: 'laserGate', z: 376, orientation: 'vertical',   x: 4.2,  color: 'cyan', lead: 40, phase: 2 },
    { type: 'ringChain', z: 408, x: 0.0, y: 0.2, hollow: 3.4, outer: 5.8, ringKind: 'laser', withCrate: true, lead: 40, phase: 2 },
    { type: 'laserGate', z: 444, orientation: 'horizontal', y: 1.2, color: 'gold', lead: 40, phase: 2 },

    // --- PHASE 2 ENEMIES: Stage 2+ saucers, gunships, corkscrew darts, paired choke turrets ---
    { type: 'dart',    z: 78,  count: 4, formation: 'corkscrew', lead: 24, phase: 2 },
    { type: 'saucer',  z: 122, count: 2, lead: 26, phase: 2 },
    { type: 'dart',    z: 168, count: 4, formation: 'corkscrew', lead: 24, phase: 2 },
    { type: 'gunship', z: 204, count: 1, lead: 26, phase: 2 },
    { type: 'saucer',  z: 262, count: 2, lead: 26, phase: 2 },
    { type: 'dart',    z: 300, count: 5, formation: 'corkscrew', lead: 24, phase: 2 },
    { type: 'gunship', z: 336, count: 1, lead: 26, phase: 2 },
    { type: 'saucer',  z: 352, count: 2, lead: 26, phase: 2 },
    { type: 'dart',    z: 376, count: 5, formation: 'corkscrew', lead: 24, phase: 2 },
    { type: 'gunship', z: 434, count: 1, lead: 26, phase: 2 },
    { type: 'dart',    z: 470, count: 4, formation: 'corkscrew', lead: 24, phase: 2 },
    { type: 'saucer',  z: 500, count: 2, lead: 26, phase: 2 },

    // --- PHASE 2 ENEMIES: Rail/pop-up turret pairs flanking each laser gate choke ---
    { type: 'turret', variant: 'pillbox', z: 262, x: 8.4,   lead: 40, phase: 2 },
    { type: 'turret', variant: 'rail',    z: 274, x: -10.8, y: 3.0, lead: 40, phase: 2 },
    { type: 'turret', variant: 'pillbox', z: 298, x: -8.8,  lead: 40, phase: 2 },
    { type: 'turret', variant: 'rail',    z: 310, x: 10.8,  y: 2.6, lead: 40, phase: 2 },
    { type: 'turret', variant: 'pillbox', z: 334, x: 8.6,   lead: 40, phase: 2 },
    { type: 'turret', variant: 'rail',    z: 346, x: -10.8, y: 3.2, lead: 40, phase: 2 },
    { type: 'turret', variant: 'pillbox', z: 370, x: -9.0,  lead: 40, phase: 2 },
    { type: 'turret', variant: 'rail',    z: 382, x: 10.8,  y: 2.8, lead: 40, phase: 2 },
    { type: 'turret', variant: 'pillbox', z: 438, x: 8.4,   lead: 40, phase: 2 },
    { type: 'turret', variant: 'rail',    z: 450, x: -10.8, y: 3.0, lead: 40, phase: 2 },

    // Boss spawns via boss.z - triggerLead (player.z >= 495): CRUSHER CORE
  ],

  comms: {
    start: ['toadsworth', 'Strap in, pilot. Mid-Canyon Gauntlet through Meteor Belt — debris rings, laser grids and gunships ahead!'],
    bogey1: ['slippy', 'Ribbit! Corkscrew Dart squadron closing in — watch the weave!'],
    bogeyLater: ['slippy', 'Ribbit! More Dart corkscrew dead ahead — hold that multiplier!'],
    mines: ['slippy', 'Jump! Space mines drifting in — blast them wide!'],
    turretHint: ['toadsworth', 'Rail turrets and pillboxes flanking the choke! Telegraph glow then sniper bolts!'],
    towerHint: ['toadsworth', 'Rock obelisks ahead! Shoot them down before they topple into the lane!'],
    rockHint: ['lily', 'Asteroid clusters in the corridor — shatter them before they drift in!'],
    archHint: ['toadsworth', 'Planetary arches overhead! Duck under or barrel-roll the bridge!'],
    pillarsHint: ['toadsworth', 'Slalom pillars staggered across the canyon — bank low and barrel-roll through!'],
    debrisRingHint: ['lily', 'Spinning debris ring! Fly the hollow center to collect the hidden bonus ring or crate!'],
    ringChainHint: ['lily', 'Debris ring chain — hollow center hides a bonus ring and supply crate!'],
    crateHint: ['toadsworth', 'Supply crate dead ahead — fly through the cache to refit shields and thrusters!'],
    laserGateHint: ['lily', 'Laser grid gate! Stay out of the beam lane or shoot either glowing emitter node!'],
    laserGateDown: ['lily', 'Emitter node down — laser grid offline! Bonus banked!'],
    bulkheadHint: ['toadsworth', 'Sliding blast bulkhead! Time the open window and fly the center gap!'],
    mineClusterHint: ['toadsworth', 'Tethered mine cluster! Snipe the red capacitor to chain-detonate the whole cluster!'],
    mineClusterChain: ['lily', 'Capacitor crack — chain detonation cleared the cluster!'],
    geyserHint: ['toadsworth', 'Thermal vent bubbling — watch the 1.2 second warning glow, then clear the plasma lane!'],
    seekerHint: ['slippy', 'Ribbit! Kamikaze seekers locking on — pop them before they dash!'],
    saucerHint: ['lily', 'Strafing saucers inbound — watch the radial four-bolt bursts!'],
    gunshipHint: ['toadsworth', 'Twin-pod gunship! Blast both side weapon pods, then break the hull!'],
    bargeHint: ['toadsworth', 'Minelayer barge with dart escorts! Shoot the carrier and clear the mines it drops behind it!'],
    phase4: ['toadsworth', 'Core Approach! Thermal vents and fast laser gates guard the boss lane!'],
    gateClear: ['lily', 'Gate clean! Cosmic multiplier rolling!'],
    gateMiss: ['lily', 'Missed the gate window — line up the next one.'],
    goldRing: ['toadsworth', 'Shields restored. Smooth flying through the belt, pilot.'],
    laserRing: ['lily', 'Hyper-Lasers online! Twin bolts locked and loaded.'],
    laserRing3: ['lily', 'Hyper Overdrive engaged! Maximum twin-laser output!'],
    crateCollected: ['toadsworth', 'Supply cache secured — shields topped off and thrusters boosted!'],
    bulkheadClear: ['toadsworth', 'Timed bulkhead fly-through clean!'],
    geyserCleared: ['toadsworth', 'Thermal plume cleared! Nice lane discipline!'],
    ringChainClear: ['lily', 'Ring chain shattered! Hidden ring and supply crate recovered — bonus banked!'],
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
  phaseName: 'HEAVY ASSAULT',
  name: 'HEAVY ASSAULT — ORBITAL CITADEL',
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
  introRadio: ['lily', 'All ships check in! Heavy Assault — Orbital Citadel!'],
  phases: [
    { id: 3, name: 'HEAVY ASSAULT', start: 15, end: 420 },
    { id: 4, name: 'CORE APPROACH & BOSS', start: 420, end: 545 }
  ],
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
    // --- PHASE 3 HEAVY ASSAULT / SAFE OPENING RUNWAY ---
    { type: 'gate', z: 52, x: 0.0, y: 0.2, r: 4.4, color: 'cyan', lead: 40, phase: 3 },
    { type: 'ring', kind: 'gold', z: 80, x: -4.6, y: 0.5, lead: 30, phase: 3 },

    // --- PHASE 3 / OBSTACLE 5: Sliding Blast Bulkheads + OBSTACLE 6: Tethered Mine Clusters ---
    { type: 'bulkhead',   z: 116, timingOffset: 0.55, lead: 44, phase: 3 },
    { type: 'mineCluster', z: 166, count: 5, lead: 32, phase: 3 },
    { type: 'bulkhead',   z: 216, timingOffset: 1.35, lead: 44, phase: 3 },
    { type: 'ring', kind: 'laser', z: 232, x: 0.0, y: -0.8, lead: 30, phase: 3 },
    { type: 'mineCluster', z: 264, count: 4, lead: 32, phase: 3 },
    { type: 'bulkhead',   z: 294, timingOffset: 2.15, lead: 44, phase: 3 },
    { type: 'ring', kind: 'gold', z: 312, x: -4.4, y: 0.4, lead: 30, phase: 3 },
    { type: 'mineCluster', z: 334, count: 6, lead: 32, phase: 3 },
    { type: 'crate', z: 360, x: 0.0, y: 1.0, lead: 30, phase: 3 },
    { type: 'bulkhead', z: 396, timingOffset: 0.95, lead: 44, phase: 3 },

    // --- PHASE 3 ENEMIES: Stage 3+ seekers and minelayer barges + escorts ---
    { type: 'seeker', z: 156, count: 3, lead: 24, phase: 3 },
    { type: 'dart',   z: 200, count: 4, formation: 'corkscrew', lead: 24, phase: 3 },
    { type: 'saucer', z: 240, count: 2, lead: 26, phase: 3 },
    { type: 'barge',  z: 266, count: 1, escorts: 3, escortFormation: 'corkscrew', lead: 30, phase: 3 },
    { type: 'dart',   z: 298, count: 5, formation: 'corkscrew', lead: 24, phase: 3 },
    { type: 'gunship', z: 328, count: 1, lead: 26, phase: 3 },
    { type: 'saucer', z: 364, count: 2, lead: 26, phase: 3 },
    { type: 'dart',   z: 394, count: 5, formation: 'corkscrew', lead: 24, phase: 3 },

    // --- PHASE 3 ENEMIES: Paired rail/pillbox choke points flanking each bulkhead ---
    { type: 'turret', variant: 'rail',    z: 114, x: -10.8, y: 3.0, lead: 40, phase: 3 },
    { type: 'turret', variant: 'pillbox', z: 122, x: 8.4,   lead: 40, phase: 3 },
    { type: 'turret', variant: 'rail',    z: 210, x: 10.8,  y: 2.8, lead: 40, phase: 3 },
    { type: 'turret', variant: 'pillbox', z: 224, x: -8.8,  lead: 40, phase: 3 },
    { type: 'turret', variant: 'rail',    z: 288, x: -10.6, y: 3.0, lead: 40, phase: 3 },
    { type: 'turret', variant: 'pillbox', z: 300, x: 8.6,   lead: 40, phase: 3 },
    { type: 'turret', variant: 'rail',    z: 390, x: 10.6,  y: 2.9, lead: 40, phase: 3 },
    { type: 'turret', variant: 'pillbox', z: 402, x: -8.8,  lead: 40, phase: 3 },

    // --- PHASE 4 CORE APPROACH & BOSS: OBSTACLE 7 thermal geysers + fast gate + slalom pillars ---
    { type: 'crate', z: 422, x: 0.0, y: 1.0, lead: 30, phase: 4 },
    { type: 'geyser', z: 446, x: -6.4, side: 'ground',  lead: 30, phase: 4 },
    { type: 'pillars', z: 470, columns: [{ x: -6.8, z: -4.0 }, { x: 1.6, z: 0.6 }, { x: 7.2, z: 4.4 }], height: 17.2, lead: 38, phase: 4 },
    { type: 'ring', kind: 'laser', z: 486, x: -1.8, y: 0.8, lead: 30, phase: 4 },
    { type: 'laserGate', z: 496, orientation: 'vertical', x: 3.4, color: 'cyan', fast: true, lead: 40, phase: 4 },
    { type: 'geyser', z: 508, x: 6.4, side: 'ceiling', lead: 30, phase: 4 },

    // --- PHASE 4 ENEMIES: high-intensity combined waves before Emperor Croak ---
    { type: 'seeker',  z: 428, count: 3, lead: 24, phase: 4 },
    { type: 'dart',    z: 452, count: 4, formation: 'corkscrew', lead: 24, phase: 4 },
    { type: 'barge',   z: 478, count: 1, escorts: 3, escortFormation: 'corkscrew', lead: 30, phase: 4 },
    { type: 'saucer',  z: 480, count: 2, lead: 26, phase: 4 },
    { type: 'gunship', z: 504, count: 1, lead: 26, phase: 4 },

    // --- PHASE 4 ENEMIES: Paired choke turrets around pillars / fast laser gate ---
    { type: 'turret', variant: 'pillbox', z: 460, x: -8.4,  lead: 40, phase: 4 },
    { type: 'turret', variant: 'rail',    z: 468, x: 10.6,  y: 3.0, lead: 40, phase: 4 },
    { type: 'turret', variant: 'pillbox', z: 490, x: 8.6,   lead: 40, phase: 4 },
    { type: 'turret', variant: 'rail',    z: 502, x: -10.6, y: 2.8, lead: 40, phase: 4 },

    // Boss spawns via boss.z - triggerLead (player.z >= 520): EMPEROR CROAK FLAGSHIP
  ],

  comms: {
    start: ['lily', 'Strap in, pilot. Heavy Assault inside Orbital Citadel — bulkheads, tethered mines, and seekers ahead!'],
    bogey1: ['slippy', 'Ribbit! Corkscrew Dart squadron on your six!'],
    bogeyLater: ['slippy', 'Ribbit! Dart wave dead ahead — keep that combo alive!'],
    mines: ['slippy', 'Jump! Space mines inbound — blast them wide!'],
    turretHint: ['toadsworth', 'Citadel rail turrets and pillboxes flanking the choke! Telegraph glow then sniper bolts!'],
    towerHint: ['toadsworth', 'Trench obelisks ahead! Shoot them down before they topple across the lane!'],
    rockHint: ['lily', 'Rock clusters in the trench — blast them into spinning shards!'],
    archHint: ['toadsworth', 'Planetary arches overhead! Duck under or barrel-roll the bridge!'],
    pillarsHint: ['toadsworth', 'Slalom pillars staggered across the trench — bank low and barrel-roll through!'],
    debrisRingHint: ['lily', 'Spinning debris ring! Fly the hollow center for the hidden bonus!'],
    ringChainHint: ['lily', 'Debris ring chain — hollow center hides a bonus ring and supply crate!'],
    crateHint: ['toadsworth', 'Supply crate dead ahead — fly through the cache to refit shields and thrusters!'],
    laserGateHint: ['lily', 'Laser grid gate! Stay out of the beam lane or shoot either glowing emitter node!'],
    laserGateDown: ['lily', 'Emitter node down — laser grid offline! Bonus banked!'],
    bulkheadHint: ['toadsworth', 'Sliding blast bulkhead! Time the open window and fly the center gap!'],
    mineClusterHint: ['toadsworth', 'Tethered mine cluster! Snipe the red capacitor to chain-detonate the whole cluster!'],
    mineClusterChain: ['lily', 'Capacitor crack — chain detonation cleared the cluster!'],
    geyserHint: ['toadsworth', 'Thermal vent bubbling — watch the 1.2 second warning glow, then clear the plasma lane!'],
    seekerHint: ['slippy', 'Ribbit! Kamikaze seekers locking on — pop them before they dash!'],
    saucerHint: ['lily', 'Strafing saucers inbound — watch the radial four-bolt bursts!'],
    gunshipHint: ['toadsworth', 'Twin-pod gunship! Blast both side weapon pods, then break the hull!'],
    bargeHint: ['toadsworth', 'Minelayer barge with dart escorts! Shoot the carrier and clear the mines it drops behind it!'],
    phase4: ['toadsworth', 'Core Approach! Thermal vents, fast dual-node laser gates and slalom pillars guard the Emperor Croak Flagship!'],
    gateClear: ['lily', 'Gate clean! Citadel multiplier rolling!'],
    gateMiss: ['lily', 'Missed the gate window — line up the next one.'],
    goldRing: ['toadsworth', 'Shield restored. Smooth flying, pilot.'],
    laserRing: ['lily', 'Hyper-Lasers online! Twin bolts locked and loaded.'],
    laserRing3: ['lily', 'Hyper Overdrive engaged! Maximum twin-laser output!'],
    crateCollected: ['toadsworth', 'Supply cache secured — shields topped off and thrusters boosted!'],
    bulkheadClear: ['toadsworth', 'Timed bulkhead fly-through clean!'],
    geyserCleared: ['toadsworth', 'Thermal plume cleared! Nice lane discipline!'],
    ringChainClear: ['lily', 'Ring chain shattered! Hidden ring and supply crate recovered — bonus banked!'],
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
