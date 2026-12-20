// levels.js — Stage scripts for STARFROG.
// Spawn descriptors are intentionally data-driven: main.js instantiates them as the
// player advances along the Z corridor. z is world position; lead is how far ahead
// of the player the entity spawns (so it's visible before engagement).

export const STAGE_1 = {
  name: 'TADPOLE BAY',
  bossName: 'THE IRON HERON',
  length: 640,
  baseSpeed: 15,                 // units/sec along +Z on rails
  startZ: 15,
  bounds: { x: 13.5, yMin: -9.0, yMax: 7.5 },
  oceanY: -9.6,
  boss: {
    z: 560,                      // boss carrier world centre
    triggerLead: 45,             // spawns when player.z >= boss.z - triggerLead
    clampOffset: 20              // player cannot advance closer than boss.z - clampOffset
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
