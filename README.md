# STARFROG

**Play live:** https://jberros.github.io/starfrog/

A complete, playable 3D rail-shooter web game inspired by the 1993 SNES classic **Star Fox**.
Fly the **Ribbit-Wing** through a three-stage campaign — Tadpole Bay, Meteor Belt and Orbital
Citadel — blast crimson bogey squadrons and ground turrets, collect power-up rings, and bring down
three unique dreadnoughts: **The Iron Heron**, **Crusher Core** and the **Emperor Croak Flagship**.

Zero build step: Three.js loads as an ES module via an `<script type="importmap">` CDN map,
and every asset (ship, wingmen, enemies, bosses, stage backgrounds, gates, rings, starfields,
portraits) is generated procedurally in code with flat-shaded, low-poly geometry and crisp
vertex/face colors for an authentic 16-bit Super FX chip look.

---

## Controls

| Action | Keys | Notes |
| --- | --- | --- |
| Steer | `W` `A` `S` `D` or Arrow Keys | Fly inside the bounded 3D flight tunnel (`A`/`←` steers left on screen, `D`/`→` steers right; wings bank with the turn) |
| Invert-Y toggle | `I` | Flips vertical steering (HUD shows INVERT-Y ON/OFF) |
| Fire twin lasers | `Space` or `J` | Hold to auto-fire. Twin green plasma bolts; upgrades to Twin Hyper-Lasers / Hyper Overdrive |
| Nova Bomb | `B` or `K` | Screen-clearing smart bomb with expanding shockwave ring (3 charges) |
| Barrel Roll | `Shift`, or double-tap `Q`/`E` or `Z`/`X` | 360° roll around the nose axis that deflects enemy laser fire |
| Boost | `E` or `R` (hold) | Faster Z advance; drains the Thruster gauge |
| Brake | `C` or `F` (hold) | Slows Z advance; rapidly recharges the Thruster gauge |
| Mute / unmute chiptune | `M` | Toggles all synthesized audio |
| Start / restart | `Enter`, `Space`, `J` or click **PRESS START** | Works on Title, Tally and Game Over screens |

Tip: `E` powers Boost on a single hold; pressing `E` twice quickly triggers a barrel roll
(the arcade-style double-tap roll input shares the E key with Boost).

### Power-ups

- **Gold Fly Rings** (amber): restore shields (+30, capped at 100) and top up wingman vitality.
- **Laser Upgrade Rings** (lime): upgrade twin lasers from `TWIN PLASMA` → `TWIN HYPER-LASER`
  → `HYPER OVERDRIVE` (bigger bolts, higher damage, faster cooldown).
- **Geometric gates**: cross the gate plane inside the ring opening to score a gate bonus and
  keep the hit multiplier rolling.

### Cinematic stage intro cutscene (before every level)

Every stage opens with a 3.5-second fly-in cutscene before controls unlock:

- The Ribbit-Wing and all three wingmen — **Slippy**, **Toadsworth** and **Lily** — sweep in from
  scattered flight positions and assemble into formation while the camera arcs around from a
  dramatic front-quarter angle.
- A bold SNES-style banner overlay announces **STAGE 1 — TADPOLE BAY**,
  **STAGE 2 — METEOR BELT** or **STAGE 3 — ORBITAL CITADEL**, alongside an animated wingman radio
  callout (e.g. "All ships check in! Entering Tadpole Bay!") with typewriter text and portrait.
- The camera then swings smoothly behind the Ribbit-Wing as the banner fades and controls go live.

### Stage 1 — Tadpole Bay → Boss: The Iron Heron

- **World**: blue/teal gradient sky dome, distant low-poly mountain silhouettes, drifting cloud
  polygons, coastal islands and animated checkerboard ocean waves below; plus geometric gates,
  space mines, crimson bogey squadrons, ground turrets, Gold Fly Rings and Laser Upgrade Rings,
  tall segmented obelisk towers and shootable rock clusters.
- **Wingmen radio comms**: SNES-style bottom-screen portrait box featuring animated frog pilots
  **Slippy**, **Toadsworth** and **Lily** — pixel portraits blink, bob and mouth-talk while
  typewriter dialogue prints with synthesized voice blips ("Ribbit! Bogeys on your tail!",
  "Do a barrel roll!").
- **Hit multiplier**: consecutive hits build a combo; every 10 hits raises the score multiplier
  up to ×4. Taking damage resets the combo.
- **The Iron Heron boss**: a bird-shaped Carrier Dreadnought with three phases —
  1. **Phase 1**: destroy its four hull-mounted turrets while the three cores stay shielded.
  2. **Phase 2**: the cores are exposed as glowing weak points and begin firing heavier plasma.
  3. **Phase 3**: desperation — homing plasma orbs launch from the beak. Barrel rolls deflect
     them, or shoot them down for bonus points (they also count as laser targets).
  Defeat the carrier to trigger the multi-explosion finale and the **Stage 1 Clear** tally
  (score, bogeys, mines, turrets, rings, gates, accuracy, shields, Nova Bombs, boss bounty, flight time).

### Stage 2 — Meteor Belt → Boss: Crusher Core

- **World**: deep indigo-violet nebula skybox, a distant ringed planet with orbiting rings and
  moon, drifting background asteroid clusters, cosmic dust particles and stage-2 enemy waves.
- **Crusher Core boss**: a rotating octagonal rock-and-steel Asteroid Dreadnought —
  1. **Phase 1**: eight spinning armor plates orbit the station; blast them all off while the
     central laser reactor stays shielded.
  2. **Phase 2**: the reactor exposes a glowing ring and fires twin heavy laser bursts.
  3. **Phase 3**: reactor overload — homing rock shards erupt around the station; barrel rolls
     deflect them as the station spins faster.
  Defeating Crusher Core advances the campaign to Orbital Citadel.

### Stage 3 — Orbital Citadel → Boss: Emperor Croak Flagship

- **World**: crimson-and-obsidian metallic trench walls, glowing energy conduits and a distant
  star-fortress superstructure framed against a dark starfield.
- **Emperor Croak Flagship boss**: a heavy twin-hulled command cruiser —
  1. **Phase 1**: destroy four fighter bay hatches; they fire bursts and launch elite obsidian/green
     interceptors while the three reactor cores remain shielded. Sweeping lateral plasma beams
     lance across the arena — barrel rolls phase-deflect them.
  2. **Phase 2**: all fighter bays down — the reactor cores expose glowing rings and fire heavy
     plasma bolts.
  3. **Phase 3**: multi-stage core meltdown cascade — each failing reactor accelerates eruptions
     and beam pressure until the flagship explodes.
  Defeating the flagship triggers the **Stage 3 Clear** tally and offers **PRESS START — PLAY AGAIN**
  for the complete campaign.

### HUD & Screens

- **Title screen**: STARFROG logo, three-stage teaser and blinking **PRESS START** button with controls.
- **In-game HUD**: Shields, Thruster (Boost gauge), Nova Bombs, Score, Hit combo multiplier,
  Laser level, Invert-Y / Sound status, stage zone progress, wingman status bars.
- **Stage intro overlay**: SNES-style stage banner plus animated wingman radio callout box.
- **Boss HP bar**: dynamic boss name for the current stage + hull integrity and phase indicator
  (shown on arrival, with the Boss Battle theme auto-engaged).
- **End-of-stage tally** and **Game Over** screens; tally shows the next stage prompt until the
  campaign completes and can restart with **PRESS START**.

---

## Audio

`audio.js` is a self-contained Web Audio synthesizer:

- **Per-stage space chiptune tracks**: distinct loops selected by stage — Stage 1 upbeat space-adventure
  anthem (brassy square lead + cosmic arpeggios), Stage 2 atmospheric dark synth groove (deep bass
  pulses + eerie arpeggios), Stage 3 tense fast minor-key sci-fi assault theme, a dedicated
  **Stage Intro fanfare** (per-stage) and an urgent heavy-rhythm **Boss Battle** theme that
  automatically engages whenever a stage boss arrives.
- **Retro SFX**: twin lasers (including hyper variants), barrel roll sweep, ring chimes,
  Nova Bomb detonation, radio voice blips, hits/explosions, tower collapse and rock-shatter
  rumbles, gate chime, shield alarm, boss beam sweep, boss explosion, Game Over and Stage Clear fanfares.

Audio unlocks on the first user gesture (PRESS START click or key press). Press `M` to mute.

---

## Project Structure

```
starfrog/
├── index.html    # UI layout, HUD / comm box / overlays, import map (Three.js CDN), entry point
├── style.css     # CRT scanlines, retro panel borders, blinking buttons, responsive HUD layout
├── main.js       # Game engine: chase camera, patrol corridor, input, entities, boss phases, HUD
├── entities.js   # Procedural low-poly geometry: Ribbit-Wing, wingmen, bogeys, interceptors, mines, turrets, towers, rock clusters, gates, rings, Iron Heron, Crusher Core, Emperor Croak Flagship, stage backgrounds (sky domes, mountains, clouds, ocean, ringed planet, asteroid fields, cosmic dust, citadel trench, star fortress), islands, starfields
├── levels.js     # Three-stage campaign scripts (Tadpole Bay, Meteor Belt, Orbital Citadel): spawn tables, tuning, boss configs, intro radio and comms lines
├── audio.js      # Web Audio per-stage chiptune synth + intro fanfare + boss theme + SFX
└── README.md
```

All module paths are relative (`./main.js`, `./style.css`, etc.) so the game works unchanged
under a GitHub Pages project subpath such as `/starfrog/`.

---

## Run Locally

ES modules need HTTP serving (not `file://`):

```bash
cd starfrog
python3 -m http.server 8765
# open http://localhost:8765/
```

Any static server works (`npx serve`, GitHub Pages, etc.). No build, no dependencies to install.

---

## Technical Notes

- **Three.js 0.166.1** via import map (`https://unpkg.com/three@0.166.1/build/three.module.js`),
  loaded as an ES module with zero bundler/build step.
- **Renderer pixel ratio 1** plus CRT scanline overlay for the 16-bit SNES feel.
- **Flat shading** (`flatShading: true`) with `MeshPhongMaterial` face colors and `MeshBasicMaterial`
  neon emissive parts; ocean tiles use per-face vertex colors in a checkerboard teal/aqua palette.
- **On-rails corridor**: player advances along +Z at 15 units/sec (boost ×1.7, brake ×0.52),
  bounded in X ±13.5 and Y −9.0…+7.5; behind-the-ship chase camera (62° FOV, 900-unit far plane)
  smoothly lerps lateral/pitch offsets with widened steering look-ahead and rolls with banking.
- **Scaled enemies**: crimson bogey fighters, space mines and ground turrets render ~40% smaller
  (0.6× scale) to fit the wider corridor, with matching hit radii and muzzle offsets.
- **Interactive obstacles**: tall segmented low-poly obelisk towers (`tower` spawns) pivot and
  topple horizontally across the flight path when shot or approached, colliding with the ship if
  it lingers in their arc; shootable rock clusters (`rocks` spawns) burst into spinning debris
  chunks and shards when blasted or rammed. The tally reports towers toppled and rock clusters
  shattered.
- **Boss arena**: player is clamped 20 units behind whichever stage boss (The Iron Heron,
  Crusher Core or Emperor Croak Flagship) is alive.
- **Nova Bomb shockwave**: an expanding low-poly torus ring scales out to 34 units; kills enemies
  within 30 units and vaporizes enemy bolts in flight.

---

*STARFROG is an original fan tribute to the 16-bit rail-shooter era. Not affiliated with Nintendo
or the Star Fox franchise.*
