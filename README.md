# STARFROG

**Play live:** https://jberros.github.io/starfrog/

A complete, playable 3D rail-shooter web game inspired by the 1993 SNES classic **Star Fox**.
Fly the **Ribbit-Wing** down the Tadpole Bay corridor, blast crimson bogey squadrons and ground
turrets, collect power-up rings, and bring down the carrier dreadnought **The Iron Heron**.

Zero build step: Three.js loads as an ES module via an `<script type="importmap">` CDN map,
and every asset (ship, enemies, boss, ocean, gates, rings, starfield, portraits) is generated
procedurally in code with flat-shaded, low-poly geometry and crisp vertex/face colors for an
authentic 16-bit Super FX chip look.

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

### Stage 1 — Tadpole Bay → Boss: The Iron Heron

- **World**: animated low-poly ocean waves, geometric gates, space mines, crimson bogey squadrons,
  ground turrets on the ocean floor, Gold Fly Rings and Laser Upgrade Rings, plus tall segmented
  obelisk towers along the corridor that tilt and topple across the flight path when shot or
  approached, and shootable rock clusters that shatter into spinning debris.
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

### HUD & Screens

- **Title screen**: STARFROG logo, stage teaser and blinking **PRESS START** button with controls.
- **In-game HUD**: Shields, Thruster (Boost gauge), Nova Bombs, Score, Hit combo multiplier,
  Laser level, Invert-Y / Sound status, stage zone progress, wingman status bars.
- **Boss HP bar**: The Iron Heron hull integrity + phase indicator (shown on arrival).
- **End-of-stage tally** and **Game Over** screens, both restartable with **PRESS START**.

---

## Audio

`audio.js` is a self-contained Web Audio synthesizer:

- **Chiptune music loop**: square-wave bassline (16 eighth notes) + triangle-wave lead melody
  (32 sixteenth-note steps) at 150 BPM with kick, snare and hi-hat noise percussion.
- **Retro SFX**: twin lasers (including hyper variants), barrel roll sweep, ring chimes,
  Nova Bomb detonation, radio voice blips, hits/explosions, tower collapse and rock-shatter
  rumbles, gate chime, shield alarm, boss explosion, Game Over and Stage Clear fanfares.

Audio unlocks on the first user gesture (PRESS START click or key press). Press `M` to mute.

---

## Project Structure

```
starfrog/
├── index.html    # UI layout, HUD / comm box / overlays, import map (Three.js CDN), entry point
├── style.css     # CRT scanlines, retro panel borders, blinking buttons, responsive HUD layout
├── main.js       # Game engine: chase camera, patrol corridor, input, entities, boss phases, HUD
├── entities.js   # Procedural low-poly geometry: Ribbit-Wing, bogeys, mines, turrets, towers, rock clusters, gates, rings, Iron Heron, ocean, islands, starfield
├── levels.js     # Stage 1 "Tadpole Bay" spawn script, tuning, boss config and radio comms lines
├── audio.js      # Web Audio chiptune synth + SFX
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
- **Boss arena**: player is clamped 20 units behind The Iron Heron while it is alive.
- **Nova Bomb shockwave**: an expanding low-poly torus ring scales out to 34 units; kills enemies
  within 30 units and vaporizes enemy bolts in flight.

---

*STARFROG is an original fan tribute to the 16-bit rail-shooter era. Not affiliated with Nintendo
or the Star Fox franchise.*
