// entities.js — low-poly, flat-shaded 16-bit style geometry builders for STARFROG.
// Every asset is procedural (zero external models/textures) so the game ships as
// pure ES modules on GitHub Pages.

import * as THREE from 'three';

export const Z_AXIS = new THREE.Vector3(0, 0, 1);

// Shared low-poly primitives (reused to keep allocations low)
export const tetraGeo = new THREE.TetrahedronGeometry(1, 0);
export const octaGeo  = new THREE.OctahedronGeometry(1, 0);
export const icoGeo   = new THREE.IcosahedronGeometry(1, 0);

// Cone helpers: tip pointing along +Z / -Z (after rotating the default +Y cone)
export function conePlusZ(radius, height, radial = 4) {
  const g = new THREE.ConeGeometry(radius, height, radial);
  g.rotateX(Math.PI / 2);
  return g;
}
export function coneMinusZ(radius, height, radial = 4) {
  const g = new THREE.ConeGeometry(radius, height, radial);
  g.rotateX(-Math.PI / 2);
  return g;
}

// Crisp face colours: Phong flat-shaded material + emissive tint for the 16-bit glow
export function flatMat(color, emissive = 0x000000, emissiveIntensity = 1, extra = {}) {
  return new THREE.MeshPhongMaterial({
    color,
    emissive,
    emissiveIntensity,
    flatShading: true,
    shininess: 6,
    specular: 0x000000,
    ...extra
  });
}

export function glowMat(color, extra = {}) {
  return new THREE.MeshBasicMaterial({ color, fog: false, ...extra });
}

export function pointAlong(object, dir) {
  const d = dir.clone();
  if (d.lengthSq() < 1e-8) d.set(0, 0, 1);
  d.normalize();
  object.quaternion.setFromUnitVectors(Z_AXIS, d);
}

// Deterministic PRNG for scenery
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// OCEAN: crisp checkerboard-tiled low-poly water with animated vertex waves
// ---------------------------------------------------------------------------
export function buildOcean(length, oceanY, width = 78, nx = 20, nz = 56) {
  const xMin = -width / 2, xMax = width / 2;
  const zMin = -16, zMax = length + 22;
  const dx = (xMax - xMin) / nx;
  const dz = (zMax - zMin) / nz;

  // Tile palette: deep teal / teal / aqua / phosphor surf highlights
  const palette = [
    new THREE.Color(0x08475a),
    new THREE.Color(0x13687a),
    new THREE.Color(0x1f8191),
    new THREE.Color(0x36d6b7)
  ];

  const tris = nx * nz * 2;
  const positions = new Float32Array(tris * 9);
  const colors = new Float32Array(tris * 9);
  let pi = 0;

  const emitTri = (ax, az, bx, bz, cx, cz, col) => {
    const r = col.r, g = col.g, b = col.b;
    const coords = [ax, oceanY, az, bx, oceanY, bz, cx, oceanY, cz];
    for (let i = 0; i < 9; i++) {
      positions[pi + i] = coords[i];
    }
    for (let v = 0; v < 3; v++) {
      colors[pi + v * 3 + 0] = r;
      colors[pi + v * 3 + 1] = g;
      colors[pi + v * 3 + 2] = b;
    }
    pi += 9;
  };

  for (let ix = 0; ix < nx; ix++) {
    for (let iz = 0; iz < nz; iz++) {
      const x0 = xMin + ix * dx, x1 = x0 + dx;
      const z0 = zMin + iz * dz, z1 = z0 + dz;
      let pid = ((ix + iz) & 1) ? 1 : 0;
      if ((ix * 3 + iz * 7) % 11 === 0) pid = 2;
      if ((ix + iz) % 19 === 0) pid = 3;
      const col = palette[pid];
      emitTri(x0, z0, x1, z0, x1, z1, col);
      emitTri(x0, z0, x1, z1, x0, z1, col);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.MeshPhongMaterial({
    vertexColors: true,
    flatShading: true,
    shininess: 4,
    specular: 0x000000
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.userData.oceanY = oceanY;
  return mesh;
}

export function updateOcean(mesh, t, amp = 0.72) {
  const attr = mesh.geometry.attributes.position;
  const arr = attr.array;
  const oceanY = mesh.userData.oceanY;
  for (let i = 0; i < arr.length; i += 3) {
    const x = arr[i];
    const z = arr[i + 2];
    const wave =
      0.55 * Math.sin(x * 0.42 + z * 0.17 + t * 1.35) +
      0.35 * Math.sin(z * 0.27 - x * 0.45 - t * 1.9) +
      0.18 * Math.sin(x * 0.85 + t * 2.2);
    arr[i + 1] = oceanY + amp * wave;
  }
  attr.needsUpdate = true;
}

// ---------------------------------------------------------------------------
// BACKDROP: low-poly islands, starfield, tunnel boundary guide rails
// ---------------------------------------------------------------------------
export function buildIslands(oceanY, length) {
  const group = new THREE.Group();
  const rnd = mulberry32(0xFA0);
  const colors = [0x12485c, 0x175e66, 0x2c8b80, 0x2d4a5a];
  const mats = colors.map(c => flatMat(c, 0x000000, 0));

  for (let i = 0; i < 18; i++) {
    const side = rnd() < 0.5 ? -1 : 1;
    const x = side * (18 + rnd() * 18);
    const z = 10 + rnd() * (length + 30);
    const h = 2.6 + rnd() * 3.8;
    const r = 1.8 + rnd() * 2.6;
    const geo = new THREE.ConeGeometry(r, h, 5 + Math.floor(rnd() * 2));
    const mesh = new THREE.Mesh(geo, mats[i % mats.length]);
    mesh.position.set(x, oceanY + h * 0.5 + 0.25, z);
    mesh.rotation.y = rnd() * Math.PI;
    group.add(mesh);
  }
  // Floating angular rock shards for silhouette variety
  for (let i = 0; i < 10; i++) {
    const side = rnd() < 0.5 ? -1 : 1;
    const m = new THREE.Mesh(tetraGeo, flatMat(rnd() < 0.5 ? 0x226b60 : 0x3f5d68));
    m.scale.setScalar(1.6 + rnd() * 2.4);
    m.position.set(side * (21 + rnd() * 14), oceanY + 2.4 + rnd() * 2.2, 15 + rnd() * length);
    m.rotation.set(rnd() * 2, rnd() * 2, rnd() * 2);
    group.add(m);
  }
  return group;
}

export function buildStarfield(count = 680) {
  const rnd = mulberry32(0x5A7F);
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const starCols = [new THREE.Color(0xffffff), new THREE.Color(0xa6dcff), new THREE.Color(0xffe7a0), new THREE.Color(0xc8ffff)];
  for (let i = 0; i < count; i++) {
    // random direction * radius so the camera (inside the sphere) always sees stars
    const u = rnd() * 2 - 1;
    const theta = rnd() * Math.PI * 2;
    const r = Math.sqrt(1 - u * u);
    const radius = 95 + rnd() * 55;
    pos[i * 3] = r * Math.cos(theta) * radius;
    pos[i * 3 + 1] = u * radius;
    pos[i * 3 + 2] = r * Math.sin(theta) * radius;
    const sc = starCols[Math.floor(rnd() * starCols.length)];
    col[i * 3] = sc.r;
    col[i * 3 + 1] = sc.g;
    col[i * 3 + 2] = sc.b;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({
    size: 1.7,
    sizeAttenuation: false,
    vertexColors: true,
    fog: false,
    transparent: true,
    opacity: 0.92,
    depthWrite: false
  });
  return new THREE.Points(geo, mat);
}

export function buildTunnelGuides(bounds, length) {
  const bx = bounds.x;
  const yMin = bounds.yMin;
  const yMax = bounds.yMax;
  const pts = [];
  // side columns every ~26 units + two continuous rails (ceiling + terrain floor)
  for (let z = 6; z <= length; z += 26) {
    pts.push(-bx, yMin, z, -bx, yMax, z);
    pts.push(bx, yMin, z, bx, yMax, z);
  }
  const zStart = 0, zEnd = length + 20;
  pts.push(-bx, yMax, zStart, -bx, yMax, zEnd);
  pts.push(bx, yMax, zStart, bx, yMax, zEnd);
  pts.push(-bx, yMin, zStart, -bx, yMin, zEnd);
  pts.push(bx, yMin, zStart, bx, yMin, zEnd);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const mat = new THREE.LineBasicMaterial({
    color: 0x2c8dd0,
    transparent: true,
    opacity: 0.24,
    fog: false
  });
  const lines = new THREE.LineSegments(geo, mat);
  lines.frustumCulled = false;
  return lines;
}

// ---------------------------------------------------------------------------
// PLAYER CRAFT: "RIBBIT-WING" (white + emerald angular starfighter, nose = +Z)
// ---------------------------------------------------------------------------
function buildWingGeometry(side) {
  // Angular kite wing plate extending outward/backwards from the pivot.
  const v = (x, y, z) => [side * x, y, z];
  const verts = [
    v(0.05, 0.22, 0.10),
    v(0.95, 0.44, -0.75),
    v(2.55, 0.78, -2.20),
    v(2.40, 0.08, -2.35),
    v(2.20, -0.42, -1.95),
    v(0.80, -0.32, -0.68)
  ];
  const tris = [
    [0, 1, 5],
    [1, 2, 3],
    [1, 3, 5],
    [3, 4, 5]
  ];
  const pos = [];
  for (const tri of tris) {
    for (const idx of tri) pos.push(...verts[idx]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

export function buildRibbitWing() {
  const group = new THREE.Group();
  const whiteMat = flatMat(0xf6f8ef, 0x08111e, 0.24);
  const emeraldMat = flatMat(0x1ed88d, 0x0b4b29, 0.45);
  const darkMat = flatMat(0x10242f, 0x000000, 0);
  const neonEmerald = glowMat(0x8eff93);
  const neonHot = glowMat(0xd5ffb0);

  // Fuselage: elongated low-poly diamond (white)
  const hull = new THREE.Mesh(octaGeo, whiteMat);
  hull.scale.set(1.05, 0.72, 2.36);
  group.add(hull);

  // Emerald belly stripe + tail fin stripe (crisp two-tone hull)
  const belly = new THREE.Mesh(octaGeo, emeraldMat);
  belly.scale.set(0.58, 0.22, 1.85);
  belly.position.set(0, -0.33, 0.16);
  group.add(belly);

  // Emerald cockpit canopy pointing forward (+Z)
  const canopy = new THREE.Mesh(conePlusZ(0.40, 1.35, 4), emeraldMat);
  canopy.position.set(0, 0.26, 0.82);
  group.add(canopy);

  // Nose sensor glow
  const noseGlow = new THREE.Mesh(octaGeo, neonEmerald);
  noseGlow.scale.setScalar(0.17);
  noseGlow.position.set(0, 0, 2.26);
  group.add(noseGlow);

  // Articulating wings (pivot groups so the wings tilt with banking/rolls)
  const wingL = new THREE.Group();
  wingL.position.set(-0.65, 0.05, -0.15);
  const wingLMesh = new THREE.Mesh(buildWingGeometry(-1), whiteMat.clone());
  wingLMesh.material.side = THREE.DoubleSide;
  wingL.add(wingLMesh);
  const wingLTip = new THREE.Mesh(tetraGeo, emeraldMat);
  wingLTip.scale.set(0.55, 0.35, 0.72);
  wingLTip.position.set(-2.12, 0.66, -2.06);
  wingL.add(wingLTip);
  const wingLPod = new THREE.Mesh(octaGeo, neonEmerald);
  wingLPod.scale.setScalar(0.19);
  wingLPod.position.set(-2.52, 0.78, -2.20);
  wingL.add(wingLPod);
  group.add(wingL);

  const wingR = new THREE.Group();
  wingR.position.set(0.65, 0.05, -0.15);
  const wingRMesh = new THREE.Mesh(buildWingGeometry(1), whiteMat.clone());
  wingRMesh.material.side = THREE.DoubleSide;
  wingR.add(wingRMesh);
  const wingRTip = new THREE.Mesh(tetraGeo, emeraldMat);
  wingRTip.scale.set(0.55, 0.35, 0.72);
  wingRTip.position.set(2.12, 0.66, -2.06);
  wingR.add(wingRTip);
  const wingRPod = new THREE.Mesh(octaGeo, neonEmerald);
  wingRPod.scale.setScalar(0.19);
  wingRPod.position.set(2.52, 0.78, -2.20);
  wingR.add(wingRPod);
  group.add(wingR);

  // Twin rear thruster nozzles (cones pointing back along -Z) + hot engine glow
  const nozzleGeo = coneMinusZ(0.25, 0.95, 4);
  const nozzleL = new THREE.Mesh(nozzleGeo, darkMat);
  nozzleL.position.set(-0.38, -0.12, -2.26);
  const nozzleR = new THREE.Mesh(nozzleGeo, darkMat);
  nozzleR.position.set(0.38, -0.12, -2.26);
  group.add(nozzleL, nozzleR);

  const engineGlow = new THREE.Mesh(octaGeo, neonHot);
  engineGlow.scale.setScalar(0.28);
  engineGlow.position.set(0, -0.12, -2.55);
  group.add(engineGlow);

  // Emerald dorsal fin accent
  const fin = new THREE.Mesh(tetraGeo, emeraldMat);
  fin.scale.set(0.62, 0.34, 0.86);
  fin.position.set(0, 0.34, -1.45);
  group.add(fin);

  return {
    group,
    hull,
    belly,
    canopy,
    wingL,
    wingR,
    wingLPod,
    wingRPod,
    engineGlow,
    noseGlow
  };
}

// ---------------------------------------------------------------------------
// CRIMSON BOGEY FIGHTER (nose = +Z; main.js aims it at the player)
// ---------------------------------------------------------------------------
export function buildBogey() {
  const group = new THREE.Group();
  const crimson = flatMat(0xd42638, 0x96151c, 0.65);
  const darkCrimson = flatMat(0x7c1020, 0x4c0c14, 0.55);
  const glowOrange = glowMat(0xffb22a);

  const hull = new THREE.Mesh(octaGeo, crimson);
  hull.scale.set(0.86, 0.55, 1.9);
  group.add(hull);

  // Angular crimson wing blades
  const wingGeo = tetraGeo;
  const wingL = new THREE.Mesh(wingGeo, darkCrimson);
  wingL.scale.set(1.35, 0.26, 1.05);
  wingL.position.set(-1.28, 0.12, -0.72);
  wingL.rotation.x = 0.25;
  const wingR = new THREE.Mesh(wingGeo, darkCrimson);
  wingR.scale.set(1.35, 0.26, 1.05);
  wingR.position.set(1.28, 0.12, -0.72);
  wingR.rotation.x = -0.25;
  group.add(wingL, wingR);

  // Twin blade fins on nose
  const bladeL = new THREE.Mesh(tetraGeo, crimson);
  bladeL.scale.set(0.38, 0.24, 1.1);
  bladeL.position.set(-0.42, 0.18, 1.2);
  const bladeR = new THREE.Mesh(tetraGeo, crimson);
  bladeR.scale.set(0.38, 0.24, 1.1);
  bladeR.position.set(0.42, 0.18, 1.2);
  group.add(bladeL, bladeR);

  // Cockpit glow (amber eye)
  const eye = new THREE.Mesh(octaGeo, glowOrange);
  eye.scale.setScalar(0.32);
  eye.position.set(0, 0.32, 0.86);
  group.add(eye);

  // Rear engine glow
  const engine = new THREE.Mesh(octaGeo, glowOrange);
  engine.scale.setScalar(0.26);
  engine.position.set(0, -0.12, -1.82);
  group.add(engine);

  return { group, hull, wingL, wingR, eye, engine };
}

// ---------------------------------------------------------------------------
// SPACE MINE (amber/orange polyhedral orb with pulsing core)
// ---------------------------------------------------------------------------
export function buildMine() {
  const group = new THREE.Group();
  const coreMat = flatMat(0xd94f24, 0xff4f17, 0.55);
  const spikeMat = flatMat(0x8a2c18, 0x1e0d07, 0.2);

  const core = new THREE.Mesh(icoGeo, coreMat);
  core.scale.setScalar(0.95);
  group.add(core);

  // Bright pulsing beacon seated on the mine's front face
  const glow = new THREE.Mesh(icoGeo, glowMat(0xffc63c));
  glow.scale.setScalar(0.42);
  glow.position.set(0, 0, 1.08);
  group.add(glow);

  // Dark angular spikes ring the mine
  const spikeGeo = tetraGeo;
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Mesh(spikeGeo, spikeMat);
    s.scale.set(0.42, 0.42, 0.42);
    const a = (i / 4) * Math.PI * 2;
    s.position.set(Math.cos(a) * 0.96, Math.sin(a) * 0.96, 0);
    s.rotation.set(0.6, a, 0.4);
    group.add(s);
  }
  // Small orbit ring (low-poly torus) for that SNES hazard look
  const orbit = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.11, 3, 6), glowMat(0xffb03a));
  orbit.rotation.x = Math.PI / 2;
  group.add(orbit);

  return { group, core, glow, orbit, coreMat };
}

export function pulseMatEmissive(mat, value) {
  mat.emissiveIntensity = value;
}

// ---------------------------------------------------------------------------
// GROUND TURRET (steel pedestal + crimson aimed barrel + glow)
// ---------------------------------------------------------------------------
export function buildTurret() {
  const group = new THREE.Group();
  const steel = flatMat(0x3e5265, 0x10202c, 0.35);
  const crimson = flatMat(0xd12934, 0x771016, 0.55);
  const glowOrange = glowMat(0xff5f2f);

  // Pedestal base cone (points up; group origin sits near ocean surface)
  const baseGeo = new THREE.ConeGeometry(1.16, 2.8, 4);
  const pedestal = new THREE.Mesh(baseGeo, steel);
  pedestal.position.set(0, -1.35, 0);
  pedestal.scale.set(0.9, 1, 0.9);
  group.add(pedestal);

  // Turret dome (octahedron)
  const dome = new THREE.Mesh(octaGeo, crimson);
  dome.scale.set(1.0, 0.72, 0.9);
  dome.position.set(0, 0.42, 0);
  group.add(dome);

  // Crimson stripe plate on pedestal
  const stripe = new THREE.Mesh(tetraGeo, crimson);
  stripe.scale.set(0.5, 0.42, 0.7);
  stripe.position.set(0.45, -0.55, 0.2);
  group.add(stripe);

  // Barrel mesh: cone pointing +Z, oriented toward the player every frame
  const barrelMesh = new THREE.Mesh(conePlusZ(0.44, 1.9, 4), crimson);
  barrelMesh.position.set(0, 0.8, 0.1);
  group.add(barrelMesh);

  const glowMesh = new THREE.Mesh(icoGeo, glowOrange);
  glowMesh.scale.setScalar(0.46);
  glowMesh.position.set(0, 0, 0.92);
  barrelMesh.add(glowMesh);

  return { group, pedestal, dome, barrelMesh, glowMesh };
}

// ---------------------------------------------------------------------------
// FALLING TOWER / OBELISK: tall segmented low-poly column anchored at the seabed.
// Lower segments stay rooted; the upper stack pivots at a joint so it can tilt
// and topple horizontally across the flight corridor when shot or approached.
// ---------------------------------------------------------------------------
export function buildTower(height = 17.8, segmentCount = 7, lowerCount = 4) {
  const group = new THREE.Group();
  const segH = height / segmentCount;
  const jointY = lowerCount * segH;
  const upperCount = segmentCount - lowerCount;
  const upperLen = upperCount * segH;

  const stoneMat = flatMat(0x3e5265, 0x10202c, 0.35);
  const darkMat = flatMat(0x253345, 0x0e1820, 0.24);
  const crimsonMat = flatMat(0xd12934, 0x771016, 0.55);
  const crownMat = glowMat(0xffcf4a);

  const topGroup = new THREE.Group();
  topGroup.position.set(0, jointY, 0);
  group.add(topGroup);

  const segments = [];
  for (let i = 0; i < segmentCount; i++) {
    const frac0 = i / segmentCount;
    const frac1 = (i + 1) / segmentCount;
    const rBottom = 1.75 + (0.75 - 1.75) * frac0;
    const rTop = 1.75 + (0.75 - 1.75) * frac1;
    const geo = new THREE.CylinderGeometry(rTop, rBottom, segH * 0.9, 4);
    geo.rotateY(Math.PI / 4); // diamond-faced square obelisk segment
    const isUpper = i >= lowerCount;
    const mat = (i === lowerCount || i === 2) ? crimsonMat : (i % 2 ? darkMat : stoneMat);
    const mesh = new THREE.Mesh(geo, mat);
    const localY = isUpper
      ? ((i - lowerCount) + 0.5) * segH
      : (i + 0.5) * segH;
    mesh.position.set(0, localY, 0);
    (isUpper ? topGroup : group).add(mesh);
    segments.push({
      index: i,
      mesh,
      geometry: geo,
      material: mat,
      upper: isUpper,
      localY,
      radius: Math.max(rBottom, rTop),
      baseScale: mesh.scale.clone()
    });
  }

  // Crimson collar ring marking the articulated joint
  const collar = new THREE.Mesh(octaGeo, crimsonMat);
  collar.scale.set(1.65, 0.5, 1.55);
  collar.position.set(0, jointY, 0);
  group.add(collar);

  // Amber beacon crowning the obelisk summit
  const crown = new THREE.Mesh(octaGeo, crownMat);
  crown.scale.setScalar(0.78);
  crown.position.set(0, upperLen + 0.6, 0);
  topGroup.add(crown);

  return {
    group, topGroup, collar, crown, segments,
    height, segH, jointY, upperLen,
    segmentCount, lowerCount, upperCount,
    crownMat
  };
}

// ---------------------------------------------------------------------------
// SHOOTABLE ROCK CLUSTER: jagged low-poly boulder pile that shatters into
// spinning debris when blasted (returns rock metadata for debris spawning).
// ---------------------------------------------------------------------------
export function buildRockCluster(seed = 0x7A11) {
  const group = new THREE.Group();
  const rnd = mulberry32(seed);

  const slateMat = flatMat(0x5b6772, 0x2b3642, 0.22);
  const darkSlateMat = flatMat(0x394a56, 0x1a242c, 0.18);
  const rustMat = flatMat(0x8a5b3c, 0x3c2415, 0.30);
  const mossMat = flatMat(0x3f7a63, 0x1f3a2a, 0.25);
  const materials = [slateMat, darkSlateMat, rustMat, mossMat];
  const geos = [tetraGeo, octaGeo, icoGeo];

  const offsets = [
    [0.00,  0.25,  0.00], [1.15, -0.20,  0.45], [-1.00,  0.45, -0.35],
    [0.45,  1.05, -0.65], [-0.65, -0.60, 0.70], [0.15,   0.75,  0.85],
    [-0.25, -1.05, -0.35]
  ];
  const scales = [
    1.55, 1.15, 1.05, 0.82, 0.78, 0.70, 0.68
  ];

  const rocks = [];
  for (let i = 0; i < offsets.length; i++) {
    const geo = geos[i % geos.length];
    const mat = materials[i % materials.length];
    const mesh = new THREE.Mesh(geo, mat);
    const s = scales[i];
    mesh.scale.set(s, s * 0.86, s * 0.97);
    mesh.position.set(offsets[i][0], offsets[i][1], offsets[i][2]);
    mesh.rotation.set(rnd() * 2.6, rnd() * 2.6, rnd() * 2.6);
    group.add(mesh);
    rocks.push({
      mesh,
      basePos: mesh.position.clone(),
      baseScale: mesh.scale.clone(),
      phase: rnd() * 6.28,
      spin: 0.55 + rnd() * 1.15
    });
  }

  return { group, rocks, materials, radius: 2.35 };
}

// ---------------------------------------------------------------------------
// GATE: geometric low-poly ring gate (cyan / gold) that marks the flight tunnel
// ---------------------------------------------------------------------------
export function buildGate(radius, colorName = 'cyan') {
  const group = new THREE.Group();
  const cyan = colorName === 'cyan';
  const ringColor = cyan ? 0x36cff0 : 0xffc84a;
  const accentColor = cyan ? 0x88f2ff : 0xffe79b;
  const ringMat = flatMat(ringColor, ringColor, 1.25);
  const braceMat = flatMat(cyan ? 0x335d7a : 0x6f4520);
  const glow = glowMat(accentColor);

  const ringMesh = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.30, 3, 6), ringMat);
  group.add(ringMesh);

  // Inner translucent force ring
  const inner = new THREE.Mesh(
    new THREE.TorusGeometry(Math.max(0.8, radius - 0.7), 0.09, 3, 6),
    glowMat(accentColor, { transparent: true, opacity: 0.30 })
  );
  group.add(inner);

  // Angular brace pylons around the frame
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const brace = new THREE.Mesh(tetraGeo, braceMat);
    brace.scale.set(0.5, 0.5, 0.42);
    brace.position.set(Math.cos(a) * (radius + 0.55), Math.sin(a) * (radius + 0.55), 0);
    brace.rotation.z = a;
    group.add(brace);
  }

  // Phosphor node lights at cardinal points
  const nodes = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const n = new THREE.Mesh(octaGeo, glow);
    n.scale.setScalar(0.22);
    n.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0);
    nodes.push(n);
    group.add(n);
  }

  return { group, ringMesh, inner, nodes, radius, colorName };
}

// ---------------------------------------------------------------------------
// POWER-UP RING: Gold Fly Ring (shield restore) / Laser Upgrade Ring
// ---------------------------------------------------------------------------
export function buildRing(kind = 'gold') {
  const group = new THREE.Group();
  const gold = kind === 'gold';
  const mainColor = gold ? 0xffc74e : 0x52ffc8;
  const glowColor = gold ? 0xfff08c : 0xc6ff5a;
  const mainMat = flatMat(mainColor, mainColor, 1.2);
  const glow = glowMat(glowColor);

  const ringMesh = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.42, 3, 6), mainMat);
  group.add(ringMesh);

  const inner = new THREE.Mesh(
    new THREE.TorusGeometry(1.55, 0.14, 3, 6),
    glowMat(glowColor, { transparent: true, opacity: 0.85 })
  );
  group.add(inner);

  const nodes = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const n = new THREE.Mesh(octaGeo, glow);
    n.scale.setScalar(0.26);
    n.position.set(Math.cos(a) * 2.15, Math.sin(a) * 2.15, 0);
    nodes.push(n);
    group.add(n);
  }

  // tiny central sign glyph (gold diamond / laser bolt)
  const core = new THREE.Mesh(tetraGeo, glow);
  core.scale.setScalar(0.34);
  core.position.set(0, 0, 0);
  group.add(core);

  return { group, ringMesh, inner, nodes, core, kind };
}

// ---------------------------------------------------------------------------
// BOSS: "THE IRON HERON" — Carrier Dreadnought
// Bird-shaped low-poly carrier facing the player along -Z.
// Returns refs to hull/wings/turrets/cores for phase scripting in main.js.
// ---------------------------------------------------------------------------
export function buildIronHeron() {
  const root = new THREE.Group();
  const steel = flatMat(0x46586c, 0x0d1c27, 0.42);
  const plate = flatMat(0x6b7c95, 0x182431, 0.35);
  const crimson = flatMat(0xc52134, 0x690f15, 0.68);
  const beakMat = flatMat(0xe6dbc0, 0x504a35, 0.45);
  const engineMat = glowMat(0xff6d46);

  // Main hull (long octahedral carrier body — extends 7.4 units forward/back)
  const hull = new THREE.Mesh(octaGeo, steel);
  hull.scale.set(8.2, 4.0, 7.4);
  hull.position.set(0, 0.15, 0);
  root.add(hull);

  // Armoured crimson plates bolted to hull
  const plates = [
    { pos: [0, 2.4, 1.8], scale: [2.4, 0.9, 2.7] },
    { pos: [-3.6, -0.3, 2.2], scale: [1.8, 0.6, 2.4] },
    { pos: [3.6, -0.3, 2.2], scale: [1.8, 0.6, 2.4] },
    { pos: [0, -2.4, 4.6], scale: [2.1, 0.7, 2.2] }
  ];
  for (const p of plates) {
    const m = new THREE.Mesh(tetraGeo, crimson);
    m.scale.set(...p.scale);
    m.position.set(...p.pos);
    root.add(m);
  }

  // Beak / nose cone pointing at the player (-Z)
  const beakGeo = new THREE.ConeGeometry(1.85, 5.4, 4);
  beakGeo.rotateX(-Math.PI / 2);
  const beak = new THREE.Mesh(beakGeo, beakMat);
  beak.position.set(0, 1.2, -5.4);
  root.add(beak);
  // Crimson beak stripe
  const beakStripe = new THREE.Mesh(tetraGeo, crimson);
  beakStripe.scale.set(0.65, 0.55, 1.4);
  beakStripe.position.set(0, 0.55, -8.0);
  root.add(beakStripe);

  // Heron wings sweeping rearward (animated flap in main.js)
  const wingR = new THREE.Group();
  wingR.position.set(5.4, 1.5, 0.6);
  const wingRBody = new THREE.Mesh(tetraGeo, plate);
  wingRBody.scale.set(3.4, 1.0, 4.5);
  wingRBody.position.set(1.6, 0.6, 3.4);
  wingR.add(wingRBody);
  const wingRTip = new THREE.Mesh(tetraGeo, crimson);
  wingRTip.scale.set(1.2, 0.55, 1.9);
  wingRTip.position.set(4.2, 1.9, 5.4);
  wingR.add(wingRTip);
  root.add(wingR);

  const wingL = new THREE.Group();
  wingL.position.set(-5.4, 1.5, 0.6);
  const wingLBody = new THREE.Mesh(tetraGeo, plate);
  wingLBody.scale.set(3.4, 1.0, 4.5);
  wingLBody.position.set(-1.6, 0.6, 3.4);
  wingL.add(wingLBody);
  const wingLTip = new THREE.Mesh(tetraGeo, crimson);
  wingLTip.scale.set(1.2, 0.55, 1.9);
  wingLTip.position.set(-4.2, 1.9, 5.4);
  wingL.add(wingLTip);
  root.add(wingL);

  // Rear engines / exhaust glow
  const engines = [];
  for (const sx of [-2.4, 2.4]) {
    const nozzle = new THREE.Mesh(conePlusZ(0.9, 3.0, 4), crimson);
    nozzle.position.set(sx, 0.1, 7.4);
    root.add(nozzle);
    const g = new THREE.Mesh(octaGeo, engineMat);
    g.scale.setScalar(0.5);
    g.position.set(sx, 0.1, 9.2);
    engines.push(g);
    root.add(g);
  }

  // --- Destructible turrets mounted on the carrier's front hull ---
  // Local node positions (boss group sits at world z = bossZ, facing -Z)
  const turretDefs = [
    { x: -6.0, y: 1.5, z: -7.8 },
    { x: 6.0, y: 1.5, z: -7.8 },
    { x: -3.1, y: -2.7, z: -7.8 },
    { x: 3.1, y: -2.7, z: -7.8 }
  ];
  const turrets = [];
  for (const td of turretDefs) {
    const node = new THREE.Group();
    node.position.set(td.x, td.y, td.z);

    const pedestal = new THREE.Mesh(octaGeo, steel);
    pedestal.scale.set(1.2, 0.85, 0.9);
    node.add(pedestal);

    const armour = new THREE.Mesh(tetraGeo, crimson);
    armour.scale.set(0.55, 0.4, 0.65);
    armour.position.set(0.2, 0.45, 0);
    node.add(armour);

    // barrel pointing at the player (-Z)
    const barrelGeo = new THREE.ConeGeometry(0.42, 1.9, 4);
    barrelGeo.rotateX(-Math.PI / 2);
    const barrel = new THREE.Mesh(barrelGeo, crimson);
    barrel.position.set(0, -0.25, -0.85);
    node.add(barrel);

    const glow = new THREE.Mesh(icoGeo, glowMat(0xff4a2e));
    glow.scale.setScalar(0.5);
    glow.position.set(0, -0.25, -1.55);
    node.add(glow);

    root.add(node);
    turrets.push({ node, pedestal, barrel, glow, def: td });
  }

  // --- Core weak points (shielded in phase 1, exposed in phases 2-3) ---
  const coreDefs = [
    { x: 0, y: 1.0, z: -8.35 },
    { x: -4.0, y: -0.25, z: -8.35 },
    { x: 4.0, y: -0.25, z: -8.35 }
  ];
  const cores = [];
  for (const cd of coreDefs) {
    const node = new THREE.Group();
    node.position.set(cd.x, cd.y, cd.z);

    const mat = flatMat(0x31788e, 0x18435a, 0.55); // dim shielded cyan
    const mesh = new THREE.Mesh(octaGeo, mat);
    mesh.scale.setScalar(1.05);
    node.add(mesh);

    const shell = new THREE.Mesh(
      tetraGeo,
      glowMat(0x2d92a6, { transparent: true, opacity: 0.18 })
    );
    shell.scale.setScalar(1.45);
    node.add(shell);

    const glow = new THREE.Mesh(icoGeo, glowMat(0xf54be0));
    glow.scale.setScalar(0.62);
    glow.position.set(0, 0, 0);
    glow.visible = false; // hidden until phase 2
    node.add(glow);

    root.add(node);
    cores.push({ node, mesh, shell, glow, mat, def: cd });
  }

  return {
    root,
    hull,
    plates,
    beak,
    wingL,
    wingR,
    engines,
    turrets,
    cores
  };
}

// ---------------------------------------------------------------------------
// WINGMEN: distinct low-poly escort fighters for the stage-intro formation
// ---------------------------------------------------------------------------
export function buildWingman(who = 'slippy') {
  const group = new THREE.Group();
  const palettes = {
    slippy: {
      hull: 0x9fd65a, hullEm: 0x3f7a24, belly: 0x6fcb3c, wing: 0x2f8c4e,
      wingEm: 0x14421f, accent: 0xf0ff7c, glow: 0xf6ff82, eye: 0x7cff6a, dark: 0x102422
    },
    toadsworth: {
      hull: 0xb98f44, hullEm: 0x5a3f20, belly: 0xd9ad50, wing: 0x8a5b2a,
      wingEm: 0x3d2612, accent: 0xf5c13c, glow: 0xffc944, eye: 0xffd24a, dark: 0x12141c
    },
    lily: {
      hull: 0xe07fae, hullEm: 0x7a2b52, belly: 0xf3aac8, wing: 0x9d4b7c,
      wingEm: 0x4b2042, accent: 0xffe6f2, glow: 0xff9ad2, eye: 0xffe0ec, dark: 0x102022
    }
  };
  const pal = palettes[who] || palettes.slippy;
  const hullMat = flatMat(pal.hull, pal.hullEm, 0.48);
  const wingMat = flatMat(pal.wing, pal.wingEm, 0.34);
  const bellyMat = flatMat(pal.belly, pal.hullEm, 0.36);
  const accentMat = flatMat(pal.accent, pal.accent, 0.65);
  const darkMat = flatMat(pal.dark, 0x000000, 0);
  const glow = glowMat(pal.glow);
  const eyeGlow = glowMat(pal.eye);

  // Fuselage
  const hull = new THREE.Mesh(octaGeo, hullMat);
  hull.scale.set(0.95, 0.64, 2.15);
  group.add(hull);

  // Belly stripe
  const belly = new THREE.Mesh(octaGeo, bellyMat);
  belly.scale.set(0.48, 0.2, 1.65);
  belly.position.set(0, -0.3, 0.12);
  group.add(belly);

  // Canopy cone pointing forward (+Z)
  const canopy = new THREE.Mesh(conePlusZ(0.34, 1.25, 4), accentMat);
  canopy.position.set(0, 0.25, 0.82);
  group.add(canopy);

  // Nose sensor glow
  const noseGlow = new THREE.Mesh(octaGeo, glow);
  noseGlow.scale.setScalar(0.16);
  noseGlow.position.set(0, 0, 2.0);
  group.add(noseGlow);

  // Articulating wings (pivot groups so tips tilt during formation flight)
  const wingL = new THREE.Group();
  wingL.position.set(-0.62, 0.06, -0.16);
  const wingLMesh = new THREE.Mesh(tetraGeo, wingMat);
  wingLMesh.scale.set(1.55, 0.28, 1.5);
  wingLMesh.position.set(-1.35, 0.18, -0.72);
  wingLMesh.rotation.x = 0.2;
  wingL.add(wingLMesh);
  const wingLTip = new THREE.Mesh(octaGeo, accentMat);
  wingLTip.scale.setScalar(0.28);
  wingLTip.position.set(-2.2, 0.46, -1.25);
  wingL.add(wingLTip);
  const wingLPod = new THREE.Mesh(octaGeo, glow);
  wingLPod.scale.setScalar(0.17);
  wingLPod.position.set(-2.55, 0.5, -1.4);
  wingL.add(wingLPod);
  group.add(wingL);

  const wingR = new THREE.Group();
  wingR.position.set(0.62, 0.06, -0.16);
  const wingRMesh = new THREE.Mesh(tetraGeo, wingMat);
  wingRMesh.scale.set(1.55, 0.28, 1.5);
  wingRMesh.position.set(1.35, 0.18, -0.72);
  wingRMesh.rotation.x = -0.2;
  wingR.add(wingRMesh);
  const wingRTip = new THREE.Mesh(octaGeo, accentMat);
  wingRTip.scale.setScalar(0.28);
  wingRTip.position.set(2.2, 0.46, -1.25);
  wingR.add(wingRTip);
  const wingRPod = new THREE.Mesh(octaGeo, glow);
  wingRPod.scale.setScalar(0.17);
  wingRPod.position.set(2.55, 0.5, -1.4);
  wingR.add(wingRPod);
  group.add(wingR);

  // Twin rear thruster nozzles + engine glow
  const nozzleGeo = coneMinusZ(0.22, 0.9, 4);
  const nozzleL = new THREE.Mesh(nozzleGeo, darkMat);
  nozzleL.position.set(-0.34, -0.12, -2.08);
  group.add(nozzleL);
  const nozzleR = new THREE.Mesh(nozzleGeo, darkMat);
  nozzleR.position.set(0.34, -0.12, -2.08);
  group.add(nozzleR);
  const engineGlow = new THREE.Mesh(octaGeo, glow);
  engineGlow.scale.setScalar(0.26);
  engineGlow.position.set(0, -0.12, -2.34);
  group.add(engineGlow);

  if (who === 'slippy') {
    // Slippy: visor strap + flight goggles + comm antenna
    const visor = new THREE.Mesh(tetraGeo, darkMat);
    visor.scale.set(1.4, 0.18, 0.3);
    visor.position.set(0, 0.48, 0.55);
    visor.rotation.z = 0.25;
    group.add(visor);
    const gogglesMat = glowMat(0x48b8e4);
    const gL = new THREE.Mesh(octaGeo, gogglesMat);
    gL.scale.setScalar(0.14);
    gL.position.set(-0.74, 0.34, 0.62);
    group.add(gL);
    const gR = new THREE.Mesh(octaGeo, gogglesMat);
    gR.scale.setScalar(0.14);
    gR.position.set(0.74, 0.34, 0.62);
    group.add(gR);
    const antenna = new THREE.Mesh(tetraGeo, accentMat);
    antenna.scale.set(0.2, 0.55, 0.2);
    antenna.position.set(0.6, 0.76, -0.25);
    antenna.rotation.z = -0.35;
    group.add(antenna);
  } else if (who === 'toadsworth') {
    // Toadsworth: heavier escort hull, top hat canopy, gold band, monocle, bow tie
    hull.scale.set(1.08, 0.72, 2.1);
    wingLMesh.scale.set(1.85, 0.4, 1.55);
    wingRMesh.scale.set(1.85, 0.4, 1.55);
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.56, 0.78, 5), darkMat);
    hat.position.set(0, 1.18, 0.25);
    group.add(hat);
    const brim = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.12, 3, 6), darkMat);
    brim.rotation.x = Math.PI / 2;
    brim.position.set(0, 0.8, 0.25);
    group.add(brim);
    const hatBand = new THREE.Mesh(new THREE.TorusGeometry(0.545, 0.075, 3, 6), accentMat);
    hatBand.rotation.x = Math.PI / 2;
    hatBand.position.set(0, 1.1, 0.25);
    group.add(hatBand);
    const feather = new THREE.Mesh(tetraGeo, accentMat);
    feather.scale.set(0.25, 0.6, 0.25);
    feather.position.set(0.52, 1.55, 0.1);
    feather.rotation.z = 0.35;
    group.add(feather);
    const monocle = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.08, 3, 6), eyeGlow);
    monocle.position.set(-0.55, 0.7, 0.72);
    group.add(monocle);
    const monocleGlass = new THREE.Mesh(octaGeo, eyeGlow);
    monocleGlass.scale.setScalar(0.12);
    monocleGlass.position.set(-0.55, 0.7, 0.75);
    group.add(monocleGlass);
    const bow = new THREE.Mesh(tetraGeo, accentMat);
    bow.scale.set(0.4, 0.28, 0.3);
    bow.position.set(0, 0.32, -0.45);
    bow.rotation.x = 0.6;
    group.add(bow);
  } else {
    // Lily: slender magenta escort with flower crown, ribbon bow, eyelashes
    hull.scale.set(0.82, 0.56, 2.25);
    for (let i = 0; i < 5; i++) {
      const pet = new THREE.Mesh(tetraGeo, accentMat);
      pet.scale.set(0.26, 0.2, 0.42);
      const a = (i / 5) * Math.PI * 2;
      pet.position.set(Math.cos(a) * 0.48, 0.72 + Math.sin(a) * 0.26, 0.62);
      pet.rotation.set(0.4, a, 0.3);
      group.add(pet);
    }
    const flowerCore = new THREE.Mesh(octaGeo, eyeGlow);
    flowerCore.scale.setScalar(0.16);
    flowerCore.position.set(0, 0.72, 0.78);
    group.add(flowerCore);
    const ribbon = new THREE.Mesh(tetraGeo, accentMat);
    ribbon.scale.set(0.48, 0.25, 0.32);
    ribbon.position.set(0, 0.12, -1.1);
    ribbon.rotation.x = 0.5;
    ribbon.rotation.z = 0.4;
    group.add(ribbon);
    const eyelash = new THREE.Mesh(tetraGeo, accentMat);
    eyelash.scale.set(0.16, 0.45, 0.16);
    eyelash.position.set(0.45, 0.82, 0.35);
    eyelash.rotation.z = -0.2;
    group.add(eyelash);
  }

  return { group, hull, belly, canopy, wingL, wingR, wingLPod, wingRPod, engineGlow, noseGlow, who };
}

// ---------------------------------------------------------------------------
// STAGE BACKGROUNDS: multi-layered 16-bit low-poly environments
// ---------------------------------------------------------------------------
const clamp01 = v => Math.max(0, Math.min(1, v));

function gradientColor(stops, t) {
  const s = clamp01(t) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(s));
  const f = s - i;
  return new THREE.Color(stops[i]).lerp(new THREE.Color(stops[i + 1]), f);
}

// Gradient sky dome — faceted low-poly sphere with vertex-coloured bands (follows camera)
export function buildGradientSkyDome(stops, radius = 560, widthSegments = 16, heightSegments = 10) {
  const geo = new THREE.SphereGeometry(radius, widthSegments, heightSegments);
  const pos = geo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const yNorm = pos.getY(i) / radius; // -1..1
    const t = clamp01((yNorm + 1) / 2);
    const c = gradientColor(stops, t);
    cols[i * 3] = c.r;
    cols[i * 3 + 1] = c.g;
    cols[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.BackSide,
    fog: false,
    depthWrite: false
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}

// Stage 1: distant low-poly mountain silhouettes along the horizon
export function buildMountains(oceanY, length) {
  const group = new THREE.Group();
  const rnd = mulberry32(0x14A2);
  const mats = [
    flatMat(0x1d3350, 0x0c2a3f, 0.28, { fog: false }),
    flatMat(0x233e5b, 0x102e46, 0.26, { fog: false }),
    flatMat(0x2b4a66, 0x11374d, 0.24, { fog: false }),
    flatMat(0x183048, 0x082738, 0.32, { fog: false })
  ];
  const ridges = [];

  for (const side of [-1, 1]) {
    for (let i = 0; i < 12; i++) {
      const x = side * (38 + rnd() * 28);
      const z = 22 + rnd() * (length + 110);
      const h = 11 + rnd() * 17;
      const r = 6 + rnd() * 8;
      const seg = 5 + Math.floor(rnd() * 2);
      const geo = new THREE.ConeGeometry(r, h, seg);
      geo.rotateY(rnd() * Math.PI);
      const mesh = new THREE.Mesh(geo, mats[Math.floor(rnd() * mats.length)]);
      mesh.position.set(x, oceanY + h * 0.5 - 0.6, z);
      mesh.rotation.z = (rnd() - 0.5) * 0.08;
      group.add(mesh);
      ridges.push(mesh);
    }
  }

  // Far horizon ridge ahead — layered silhouettes beyond the corridor
  const horizonDefs = [
    { x: -48, z: length + 95, h: 26, r: 13 },
    { x: -30, z: length + 110, h: 20, r: 10 },
    { x: -12, z: length + 122, h: 24, r: 12 },
    { x: 12, z: length + 118, h: 19, r: 10 },
    { x: 32, z: length + 104, h: 23, r: 11 },
    { x: 58, z: length + 125, h: 17, r: 9 },
    { x: -62, z: length + 130, h: 14, r: 7 },
    { x: 0, z: length + 150, h: 31, r: 15 }
  ];
  for (const d of horizonDefs) {
    const geo = new THREE.ConeGeometry(d.r, d.h, 5);
    geo.rotateY(rnd() * Math.PI);
    const mesh = new THREE.Mesh(geo, mats[Math.floor(rnd() * mats.length)]);
    mesh.position.set(d.x, oceanY + d.h * 0.5 - 1.2, d.z);
    group.add(mesh);
    ridges.push(mesh);
  }
  return { group, ridges };
}

// Stage 1: floating low-poly cloud polygons
export function buildClouds(length) {
  const group = new THREE.Group();
  const rnd = mulberry32(0xC10D);
  const mats = [
    flatMat(0xf2faff, 0xdaf6ff, 0.6, { fog: false }),
    flatMat(0xdcf6ff, 0xb8f1ff, 0.42, { fog: false }),
    flatMat(0xe9fbff, 0xc9f4ff, 0.48, { fog: false })
  ];
  const geos = [tetraGeo, octaGeo, icoGeo];
  const clouds = [];

  for (let i = 0; i < 14; i++) {
    const cluster = new THREE.Group();
    const side = rnd() < 0.5 ? -1 : 1;
    const x = side * (9 + rnd() * 27);
    const y = 11 + rnd() * 13;
    const z = 16 + rnd() * (length + 34);
    cluster.position.set(x, y, z);
    const pieces = 2 + Math.floor(rnd() * 3);
    for (let j = 0; j < pieces; j++) {
      const mesh = new THREE.Mesh(geos[(i + j) % geos.length], mats[(i + j) % mats.length]);
      mesh.scale.set(2.7 + rnd() * 3.2, 0.65 + rnd() * 0.95, 1.7 + rnd() * 2.6);
      mesh.position.set((j - (pieces - 1) / 2) * 2.2 + rnd() * 0.5, rnd() * 0.8 - 0.4, rnd() * 1.3 - 0.65);
      mesh.rotation.set(rnd() * 0.7 - 0.35, rnd() * 0.9 - 0.45, rnd() * 0.6 - 0.3);
      cluster.add(mesh);
    }
    group.add(cluster);
    clouds.push({
      group: cluster, baseX: x, baseY: y, baseZ: z,
      drift: 2.2 + rnd() * 3.2, phase: rnd() * 6.28, bob: 0.6 + rnd() * 0.8
    });
  }
  return { group, clouds };
}

// Stage 2: distant ringed planet
export function buildRingedPlanet(length) {
  const root = new THREE.Group();
  const planetMat = flatMat(0x7844b2, 0x5b2fb8, 0.95, { fog: false });
  const bandMat = flatMat(0x532c9c, 0x3a1c71, 0.5, { fog: false });
  const ringMat = flatMat(0x9d73ff, 0x9d73ff, 1.25, { fog: false });
  const ringMat2 = flatMat(0xd8c27a, 0xd8c27a, 1.05, { fog: false });

  const sphere = new THREE.Mesh(new THREE.SphereGeometry(20, 12, 8), planetMat);
  sphere.scale.set(1.12, 1.0, 1.0);
  sphere.rotation.y = 0.35;
  root.add(sphere);

  // Equatorial band ring around the planet (low-poly torus)
  const equator = new THREE.Mesh(new THREE.TorusGeometry(21.2, 1.3, 3, 12), bandMat);
  equator.rotation.x = Math.PI / 2;
  root.add(equator);

  // Tilted ring system
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(33, 3.4, 3, 14), ringMat);
  ring1.rotation.x = 0.42;
  ring1.rotation.z = 0.2;
  root.add(ring1);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(40, 1.4, 3, 14), ringMat2);
  ring2.rotation.x = 0.42;
  ring2.rotation.z = 0.2;
  root.add(ring2);

  // Small orbiting moon shard
  const moon = new THREE.Mesh(tetraGeo, flatMat(0xc7b8ff, 0xa68fe8, 0.5, { fog: false }));
  moon.scale.setScalar(2.4);
  moon.position.set(12, 6, 2);
  moon.rotation.set(0.4, 0.7, 0.2);
  root.add(moon);

  root.position.set(-34, 32, length + 125);
  return { root, sphere, equator, rings: [ring1, ring2], moon };
}

// Stage 2: drifting background asteroid clusters
export function buildAsteroidDriftField(length) {
  const group = new THREE.Group();
  const rnd = mulberry32(0xA5E7);
  const rockMats = [
    flatMat(0x323a50, 0x151a26, 0.16, { fog: false }),
    flatMat(0x262f44, 0x0f131c, 0.14, { fog: false }),
    flatMat(0x424b62, 0x1d2636, 0.2, { fog: false })
  ];
  const geos = [tetraGeo, octaGeo, icoGeo];
  const clusters = [];

  for (let i = 0; i < 16; i++) {
    const cluster = new THREE.Group();
    const side = rnd() < 0.5 ? -1 : 1;
    const x = side * (20 + rnd() * 32);
    const y = -4 + rnd() * 14;
    const z = 10 + rnd() * (length + 50);
    cluster.position.set(x, y, z);
    const count = 3 + Math.floor(rnd() * 3);
    for (let j = 0; j < count; j++) {
      const mesh = new THREE.Mesh(geos[Math.floor(rnd() * geos.length)], rockMats[Math.floor(rnd() * rockMats.length)]);
      const sc = 1.7 + rnd() * 3.4;
      mesh.scale.set(sc, sc * (0.65 + rnd() * 0.3), sc * (0.8 + rnd() * 0.3));
      mesh.position.set(rnd() * 3.6 - 1.8, rnd() * 2.2 - 1.1, rnd() * 2.8 - 1.4);
      mesh.rotation.set(rnd() * 2.6, rnd() * 2.6, rnd() * 2.6);
      cluster.add(mesh);
    }
    group.add(cluster);
    clusters.push({
      group: cluster, baseX: x, baseY: y, baseZ: z, phase: rnd() * 6.28,
      driftX: 1.6 + rnd() * 2.4, driftY: 1.0 + rnd() * 1.6, driftZ: 1.8 + rnd() * 2.6,
      spin: 0.12 + rnd() * 0.3
    });
  }
  return { group, clusters };
}

// Stage 2: cosmic dust particles drifting through the belt
export function buildCosmicDust(length, count = 300) {
  const rnd = mulberry32(0xD057);
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const dustCols = [
    new THREE.Color(0xb76de0), new THREE.Color(0x8a5cff),
    new THREE.Color(0xf64bb0), new THREE.Color(0xd6c58a), new THREE.Color(0x7d9cff)
  ];
  for (let i = 0; i < count; i++) {
    pos[i * 3] = -46 + rnd() * 92;
    pos[i * 3 + 1] = -10 + rnd() * 26;
    pos[i * 3 + 2] = -6 + rnd() * (length + 70);
    const c = dustCols[Math.floor(rnd() * dustCols.length)];
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({
    size: 1.45,
    sizeAttenuation: false,
    vertexColors: true,
    fog: false,
    transparent: true,
    opacity: 0.8,
    depthWrite: false
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}

// Stage 3: crimson-and-obsidian metallic trench walls + glowing energy conduits
export function buildCitadelTrench(bounds, length) {
  const group = new THREE.Group();
  const bx = bounds.x;
  const yMin = bounds.yMin;
  const yMax = bounds.yMax;
  const obsidian = flatMat(0x141a23, 0x060912, 0.2);
  const darkSteel = flatMat(0x232b36, 0x0c1218, 0.25);
  const crimson = flatMat(0x9f1626, 0x5c0f1c, 0.85);
  const conduitColors = [0xff6238, 0x9ff2ff, 0xffb23a, 0x78d8ff];

  const conduits = [];
  const ribs = [];
  const panels = [];
  const beams = [];
  const floorY = yMin - 0.55;
  const span = 26;
  const zEnd = length + 20;

  for (let z = 0; z < zEnd; z += span) {
    const zLen = Math.min(span, zEnd - z) + 1.2;
    const zc = z + zLen / 2;
    const segIndex = Math.floor(z / span);
    const alt = segIndex % 2 === 0;

    // Floor deck panel (obsidian / dark steel alternating)
    const floor = new THREE.Mesh(new THREE.BoxGeometry(bx * 2 + 3.4, 1.15, zLen), alt ? obsidian : darkSteel);
    floor.position.set(0, floorY, zc);
    group.add(floor);
    panels.push(floor);

    // Glowing deck seams across the floor
    for (const s of [-1, 1]) {
      const seamMat = new THREE.MeshBasicMaterial({
        color: 0xff5d36, transparent: true, opacity: 0.55, fog: false
      });
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.16, zLen - 1.4), seamMat);
      seam.position.set(s * bx * 0.55, floorY + 0.68, zc);
      group.add(seam);
      conduits.push({
        mesh: seam, mat: seamMat, base: 0.55, amp: 0.18,
        phase: (segIndex * 0.77 + s * 0.3) % 6.28, kind: 'seam'
      });
    }

    // Tall trench walls on both sides
    for (const side of [-1, 1]) {
      const wallMat = alt ? obsidian : darkSteel;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(1.8, 22.0, zLen), wallMat);
      wall.position.set(side * (bx + 1.0), (yMin + yMax) / 2 + 3.0, zc);
      group.add(wall);
      panels.push(wall);

      // Crimson trim strips upper + lower
      const trimTop = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.9, zLen), crimson);
      trimTop.position.set(side * (bx + 0.12), yMax + 2.6, zc);
      group.add(trimTop);
      const trimLow = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.9, zLen), crimson);
      trimLow.position.set(side * (bx + 0.12), yMin + 0.35, zc);
      group.add(trimLow);

      // Vertical crimson rib at segment boundary
      const rib = new THREE.Mesh(new THREE.BoxGeometry(1.1, 19.6, 1.35), crimson);
      rib.position.set(side * (bx - 0.35), (yMin + yMax) / 2 + 1.8, z + 0.6);
      rib.rotation.z = side * 0.04;
      group.add(rib);
      ribs.push(rib);

      // Glowing energy conduit strip along wall inner face (alternating crimson / cyan)
      const conduitY = 1.0 + Math.cos(segIndex * 1.31 + side * 0.9) * 4.6;
      const color = conduitColors[(segIndex + (side > 0 ? 1 : 0)) % conduitColors.length];
      const cMat = new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0.72, fog: false
      });
      const conduit = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.92, Math.max(3, zLen - 3.2)), cMat);
      conduit.position.set(side * (bx - 0.05), conduitY, zc);
      group.add(conduit);
      conduits.push({
        mesh: conduit, mat: cMat, base: 0.72, amp: 0.24,
        phase: (segIndex * 1.7 + side * 0.8) % 6.28, kind: 'conduit'
      });

      // Glowing conduit node lamp
      const nodeGlow = new THREE.Mesh(octaGeo, glowMat(color));
      nodeGlow.scale.setScalar(0.34);
      nodeGlow.position.set(side * (bx - 0.05), conduitY, z + zLen - 2.0);
      group.add(nodeGlow);
      conduits.push({
        mesh: nodeGlow, mat: null, base: 0.34, amp: 0.14,
        phase: (segIndex * 1.9 + side) % 6.28, kind: 'node'
      });
    }

    // Overhead ceiling girder spanning the trench
    const beam = new THREE.Mesh(new THREE.BoxGeometry(bx * 2 + 5.0, 1.3, 1.7), alt ? darkSteel : obsidian);
    beam.position.set(0, yMax + 2.2, z + 0.9);
    group.add(beam);
    beams.push(beam);

    const beamTrimMat = new THREE.MeshBasicMaterial({
      color: 0xff5d36, transparent: true, opacity: 0.5, fog: false
    });
    const beamTrim = new THREE.Mesh(new THREE.BoxGeometry(bx * 2 + 3.0, 0.2, 0.7), beamTrimMat);
    beamTrim.position.set(0, yMax + 1.55, z + 0.9);
    group.add(beamTrim);
    conduits.push({
      mesh: beamTrim, mat: beamTrimMat, base: 0.5, amp: 0.18,
      phase: (segIndex * 1.1) % 6.28, kind: 'ceiling'
    });
  }

  return { group, conduits, ribs, panels, beams, floorY };
}

// Stage 3: distant star-fortress superstructure on the horizon
export function buildStarFortress(length, oceanY) {
  const group = new THREE.Group();
  const rnd = mulberry32(0xF07E);
  const obsidian = flatMat(0x141822, 0x05080c, 0.2, { fog: false });
  const darkSteel = flatMat(0x232c39, 0x0b1218, 0.25, { fog: false });
  const crimson = flatMat(0x961827, 0x5c0f1c, 0.8, { fog: false });
  const ember = glowMat(0xff5a2c);
  const cyan = glowMat(0x9fd8ff);
  const baseY = oceanY - 7; // -16
  const fz = length + 90;

  // Main spire
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 16.0, 58, 8), obsidian);
  spire.position.set(0, baseY + 29, fz);
  group.add(spire);

  // Crimson tier bands wrapping the spire
  const band1 = new THREE.Mesh(new THREE.TorusGeometry(14.5, 1.6, 4, 12), crimson);
  band1.rotation.x = Math.PI / 2;
  band1.position.set(0, baseY + 12, fz);
  group.add(band1);
  const band2 = new THREE.Mesh(new THREE.TorusGeometry(10.5, 1.4, 4, 10), crimson);
  band2.rotation.x = Math.PI / 2;
  band2.position.set(0, baseY + 35, fz);
  group.add(band2);

  // Upper tier tower
  const tier = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 9.0, 24, 7), darkSteel);
  tier.position.set(0, baseY + 70, fz);
  group.add(tier);

  // Crown spires
  const crownGeo = new THREE.ConeGeometry(4.0, 15, 6);
  const crown = new THREE.Mesh(crownGeo, crimson);
  crown.position.set(0, baseY + 89.5, fz);
  group.add(crown);
  const crown2 = new THREE.Mesh(new THREE.ConeGeometry(4.0, 15, 6), darkSteel);
  crown2.scale.setScalar(0.72);
  crown2.position.set(-9.5, baseY + 76.5, fz + 4);
  group.add(crown2);
  const crown3 = new THREE.Mesh(new THREE.ConeGeometry(4.0, 15, 6), darkSteel);
  crown3.scale.setScalar(0.64);
  crown3.position.set(9.5, baseY + 76, fz + 4);
  group.add(crown3);

  // Flanking bastion towers
  const bastionDefs = [
    { x: -27, z: fz + 18, h: 30, rBase: 8, rTop: 5, mat: darkSteel },
    { x: 27, z: fz + 18, h: 26, rBase: 7, rTop: 4, mat: obsidian },
    { x: -44, z: fz + 34, h: 20, rBase: 6, rTop: 3.5, mat: obsidian },
    { x: 44, z: fz + 34, h: 22, rBase: 6.5, rTop: 3.5, mat: darkSteel },
    { x: -58, z: fz + 42, h: 15, rBase: 5, rTop: 2.5, mat: obsidian },
    { x: 58, z: fz + 42, h: 16, rBase: 5, rTop: 2.5, mat: darkSteel }
  ];
  for (const d of bastionDefs) {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(d.rTop, d.rBase, d.h, 6), d.mat);
    tower.position.set(d.x, baseY + d.h * 0.5 + 2, d.z);
    group.add(tower);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(d.rTop * 0.9, 7.5, 5), crimson);
    tip.position.set(d.x, baseY + d.h + 7.75, d.z);
    group.add(tip);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(d.rBase * 0.86, 0.9, 4, 8), crimson);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(d.x, baseY + d.h * 0.4 + 2, d.z);
    group.add(collar);
  }

  // Superstructure fins / docking arms
  const fins = [];
  for (let i = 0; i < 6; i++) {
    const fin = new THREE.Mesh(tetraGeo, i % 2 === 0 ? crimson : obsidian);
    fin.scale.set(6.5, 3.2, 9.0);
    const side = i % 2 === 0 ? -1 : 1;
    fin.position.set(side * (15 + rnd() * 14), baseY + 28 + rnd() * 18, fz + 10 + rnd() * 16);
    fin.rotation.set(rnd() * 0.5 - 0.25, rnd() * 1.2, rnd() * 0.5);
    group.add(fin);
    fins.push(fin);
  }

  // Glowing fortress windows / energy nodes
  const glowNodes = [];
  const nodeDefs = [
    { pos: [0, baseY + 10, fz - 5], size: 1.35, mat: ember },
    { pos: [0, baseY + 28, fz - 5], size: 1.15, mat: cyan },
    { pos: [0, baseY + 46, fz - 5], size: 1.4, mat: ember },
    { pos: [0, baseY + 64, fz - 5], size: 1.1, mat: cyan },
    { pos: [0, baseY + 82, fz - 5], size: 1.55, mat: ember },
    { pos: [-27, baseY + 18, fz + 14], size: 1.1, mat: ember },
    { pos: [27, baseY + 16, fz + 14], size: 1.0, mat: cyan },
    { pos: [-44, baseY + 12, fz + 30], size: 0.85, mat: ember },
    { pos: [44, baseY + 13, fz + 30], size: 0.85, mat: cyan },
    { pos: [-58, baseY + 9, fz + 38], size: 0.75, mat: ember },
    { pos: [58, baseY + 9, fz + 38], size: 0.75, mat: cyan }
  ];
  for (let i = 0; i < nodeDefs.length; i++) {
    const n = nodeDefs[i];
    const mesh = new THREE.Mesh(octaGeo, n.mat);
    mesh.scale.setScalar(n.size);
    mesh.position.set(n.pos[0], n.pos[1], n.pos[2]);
    group.add(mesh);
    glowNodes.push({
      mesh, baseScale: n.size, amp: n.size * 0.24, phase: i * 0.83
    });
  }

  // Glowing conduit ribbons on the fortress face
  const strips = [];
  for (let i = 0; i < 6; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: i % 2 === 0 ? 0xff6a32 : 0x9fe0ff,
      transparent: true, opacity: 0.55, fog: false
    });
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.7, 10, 0.35), mat);
    strip.position.set(-24 + i * 9.6, baseY + 8 + (i % 3) * 14, fz - 8.5);
    group.add(strip);
    strips.push({ mesh: strip, mat, base: 0.55, amp: 0.25, phase: i * 0.9 });
  }

  return { group, spire, tier, crown, bastions: bastionDefs, fins, bands: [band1, band2], glowNodes, strips };
}

// Build the complete multi-layered backdrop for a stage key: 'bay' | 'meteor' | 'citadel'
export function buildStageScenery(key, stage) {
  const root = new THREE.Group();
  const out = { root, key };

  out.tunnelGuides = buildTunnelGuides(stage.bounds, stage.length);
  root.add(out.tunnelGuides);

  if (key === 'bay') {
    // Tadpole Bay: blue/teal gradient sky dome, mountain silhouettes, clouds, islands, ocean waves
    out.dome = buildGradientSkyDome([0x052838, 0x146a86, 0x3aa2c4, 0x8fdff4], 560, 16, 10);
    root.add(out.dome);
    out.oceanMesh = buildOcean(stage.length, stage.oceanY);
    root.add(out.oceanMesh);
    out.islands = buildIslands(stage.oceanY, stage.length);
    root.add(out.islands);
    out.mountains = buildMountains(stage.oceanY, stage.length);
    root.add(out.mountains.group);
    out.clouds = buildClouds(stage.length);
    root.add(out.clouds.group);
  } else if (key === 'meteor') {
    // Meteor Belt: indigo-violet nebula skybox, ringed planet, drifting asteroids, cosmic dust
    out.dome = buildGradientSkyDome([0x14103a, 0x26185a, 0x4b267e, 0x7a46a8, 0x9a5ec0], 560, 16, 10);
    root.add(out.dome);
    out.starfield = buildStarfield(680);
    root.add(out.starfield);
    out.planet = buildRingedPlanet(stage.length);
    root.add(out.planet.root);
    out.asteroidField = buildAsteroidDriftField(stage.length);
    root.add(out.asteroidField.group);
    out.dust = buildCosmicDust(stage.length, 300);
    root.add(out.dust);
  } else {
    // Orbital Citadel: crimson/obsidian trench walls, star-fortress, glowing energy conduits
    out.dome = buildGradientSkyDome([0x070204, 0x1c0810, 0x3a1220, 0x6b2430, 0x8f3338], 560, 16, 10);
    root.add(out.dome);
    out.starfield = buildStarfield(460);
    root.add(out.starfield);
    out.trench = buildCitadelTrench(stage.bounds, stage.length);
    root.add(out.trench.group);
    out.fortress = buildStarFortress(stage.length, stage.oceanY);
    root.add(out.fortress.group);
  }

  return out;
}

export function updateStageScenery(scenery, t, dt, cameraPos) {
  if (!scenery) return;

  if (scenery.dome && cameraPos) scenery.dome.position.copy(cameraPos);
  if (scenery.starfield) {
    if (cameraPos) scenery.starfield.position.copy(cameraPos);
    scenery.starfield.rotation.z = t * 0.06;
    scenery.starfield.material.opacity = 0.84 + 0.1 * Math.sin(t * 2.1);
  }

  if (scenery.key === 'bay') {
    if (scenery.oceanMesh) updateOcean(scenery.oceanMesh, t, 0.74);
    if (scenery.clouds) {
      for (const cl of scenery.clouds.clouds) {
        cl.group.position.x = cl.baseX + Math.sin(t * 0.38 + cl.phase) * cl.drift;
        cl.group.position.y = cl.baseY + Math.sin(t * 0.62 + cl.phase * 1.3) * cl.bob;
        cl.group.position.z = cl.baseZ + Math.cos(t * 0.21 + cl.phase * 0.8) * 2.2;
        cl.group.rotation.z = Math.sin(t * 0.5 + cl.phase) * 0.12;
        cl.group.rotation.y = Math.cos(t * 0.3 + cl.phase) * 0.08;
      }
    }
  } else if (scenery.key === 'meteor') {
    const pl = scenery.planet;
    if (pl) {
      pl.sphere.rotation.y = 0.35 + t * 0.22;
      pl.equator.rotation.z = t * 0.12;
      pl.rings[0].rotation.x = 0.42 + Math.sin(t * 0.18) * 0.05;
      pl.rings[1].rotation.x = 0.42 + Math.sin(t * 0.22 + 0.7) * 0.06;
      pl.root.position.y = 32 + Math.sin(t * 0.4) * 1.4;
      pl.moon.position.x = 12 + Math.sin(t * 0.5) * 3.5;
      pl.moon.position.y = 6 + Math.cos(t * 0.5) * 2.2;
      pl.moon.rotation.z += dt * 0.8;
    }
    if (scenery.asteroidField) {
      for (const cl of scenery.asteroidField.clusters) {
        cl.group.position.x = cl.baseX + Math.sin(t * 0.29 + cl.phase) * cl.driftX;
        cl.group.position.y = cl.baseY + Math.sin(t * 0.21 + cl.phase * 1.4) * cl.driftY;
        cl.group.position.z = cl.baseZ + Math.cos(t * 0.17 + cl.phase * 0.7) * cl.driftZ;
        cl.group.rotation.y += dt * cl.spin;
        cl.group.rotation.z += dt * cl.spin * 0.4;
      }
    }
    const dust = scenery.dust;
    if (dust) {
      dust.position.x = Math.sin(t * 0.26) * 1.6;
      dust.position.z = Math.cos(t * 0.19) * 2.1;
      dust.rotation.z = Math.sin(t * 0.13) * 0.06;
      dust.material.opacity = 0.78 + 0.16 * Math.sin(t * 1.7);
    }
  } else {
    const trench = scenery.trench;
    if (trench) {
      for (const c of trench.conduits) {
        if (c.kind === 'node') {
          c.mesh.scale.setScalar(c.base + c.amp * Math.sin(t * 2.7 + c.phase));
        } else if (c.mat) {
          c.mat.opacity = clamp01(c.base + c.amp * Math.sin(t * 2.3 + c.phase));
        }
      }
    }
    const fortress = scenery.fortress;
    if (fortress) {
      for (const g of fortress.glowNodes) {
        g.mesh.scale.setScalar(g.baseScale + g.amp * Math.sin(t * 3.1 + g.phase));
      }
      for (const st of fortress.strips) {
        st.mat.opacity = clamp01(st.base + st.amp * Math.sin(t * 2.6 + st.phase));
      }
    }
  }
}

// ---------------------------------------------------------------------------
// STAGE 2 BOSS: CRUSHER CORE — rotating octagonal rock-and-steel Asteroid
// Dreadnought with 8 spinning armor plates orbiting a central laser reactor.
// ---------------------------------------------------------------------------
export function buildCrusherCore() {
  const root = new THREE.Group();
  const rockMat = flatMat(0x3d4658, 0x161b25, 0.2);
  const darkRockMat = flatMat(0x27303e, 0x0f1218, 0.16);
  const steelMat = flatMat(0x4a5a6f, 0x152030, 0.35);
  const plateSteel = flatMat(0x5b6b84, 0x1b2b3d, 0.45);
  const crimsonMat = flatMat(0xb62531, 0x6f1420, 0.82);
  const reactorMat = flatMat(0x4c1b26, 0x2a0e15, 0.55);
  const reactorGlowMat = glowMat(0xff7b3a);
  const engineGlowMat = glowMat(0xff512a);

  // Rotating octagonal rock-and-steel station body (octagonal prism axis along Z)
  const hullSpin = new THREE.Group();
  const octGeo = new THREE.CylinderGeometry(7.4, 8.2, 7.2, 8);
  octGeo.rotateX(Math.PI / 2);
  const hull = new THREE.Mesh(octGeo, rockMat);
  hull.position.set(0, 0.1, 0.5);
  hullSpin.add(hull);

  // Steel octagonal rim facing the player
  const rim = new THREE.Mesh(new THREE.TorusGeometry(7.8, 1.4, 4, 8), steelMat);
  rim.position.set(0, 0.1, -1.7);
  hullSpin.add(rim);

  // Crimson armor bands bolted around the hull sides/rear
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const plate = new THREE.Mesh(tetraGeo, i % 2 === 0 ? crimsonMat : darkRockMat);
    plate.scale.set(1.9, 1.25, 2.4);
    plate.position.set(Math.cos(a) * 6.3, Math.sin(a) * 4.6, 3.0 + i * 0.18);
    plate.rotation.set(0.3, a, a * 0.5);
    hullSpin.add(plate);
  }

  // Rear thrusters
  const engines = [];
  for (const sx of [-3.0, 3.0]) {
    const nozzle = new THREE.Mesh(conePlusZ(0.9, 2.8, 4), crimsonMat);
    nozzle.position.set(sx, -0.3, 5.0);
    hullSpin.add(nozzle);
    const g = new THREE.Mesh(octaGeo, engineGlowMat);
    g.scale.setScalar(0.5);
    g.position.set(sx, -0.3, 6.6);
    hullSpin.add(g);
    engines.push(g);
  }
  root.add(hullSpin);

  // Spinning armor plate ring orbiting the central reactor
  const plateRing = new THREE.Group();
  plateRing.position.set(0, 0, -3.9);
  const plates = [];
  const plateGeos = [tetraGeo, octaGeo];
  for (let i = 0; i < 8; i++) {
    const node = new THREE.Group();
    const baseAngle = (i / 8) * Math.PI * 2;
    const radius = 5.4;
    node.position.set(Math.cos(baseAngle) * radius, Math.sin(baseAngle) * radius, 0);
    const mesh = new THREE.Mesh(plateGeos[i % 2], i % 2 === 0 ? darkRockMat : plateSteel);
    mesh.scale.set(1.75, 1.55, 3.3);
    mesh.position.set(0, 0, -0.7);
    mesh.rotation.set(0.2 + i * 0.27, i * 0.45, 0.35);
    node.add(mesh);
    const stud = new THREE.Mesh(octaGeo, crimsonMat);
    stud.scale.setScalar(0.5);
    stud.position.set(0, 0, -1.35);
    node.add(stud);
    const glow = new THREE.Mesh(icoGeo, glowMat(0xff8c34));
    glow.scale.setScalar(0.28);
    glow.position.set(0, 0, -1.75);
    node.add(glow);
    plateRing.add(node);
    plates.push({ node, mesh, stud, glow, baseAngle, radius, zOffset: -3.9 });
  }
  root.add(plateRing);

  // Central laser reactor core (shielded until plates are blasted off)
  const reactorNode = new THREE.Group();
  reactorNode.position.set(0, 0, -5.4);
  const reactorMesh = new THREE.Mesh(octaGeo, reactorMat);
  reactorMesh.scale.setScalar(1.75);
  reactorNode.add(reactorMesh);
  const shell = new THREE.Mesh(tetraGeo, glowMat(0x5a2232, { transparent: true, opacity: 0.22 }));
  shell.scale.setScalar(2.55);
  reactorNode.add(shell);
  const glow = new THREE.Mesh(icoGeo, reactorGlowMat);
  glow.scale.setScalar(0.95);
  glow.position.set(0, 0, -0.35);
  glow.visible = false;
  reactorNode.add(glow);
  const reactorRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.75, 0.2, 3, 8),
    glowMat(0xff7c38, { transparent: true, opacity: 0.65 })
  );
  reactorRing.position.set(0, 0, -1.7);
  reactorRing.visible = false;
  reactorNode.add(reactorRing);
  root.add(reactorNode);

  return {
    root, hullSpin, hull, rim, plateRing, plates,
    reactorNode, reactorMesh, shell, glow, reactorRing, reactorMat, engines
  };
}

// ---------------------------------------------------------------------------
// STAGE 3 BOSS: EMPEROR CROAK FLAGSHIP — heavy twin-hulled command cruiser with
// fighter bay hatches, reactor cores and plasma beam emitters.
// ---------------------------------------------------------------------------
export function buildEmperorCroakFlagship() {
  const root = new THREE.Group();
  const obsidian = flatMat(0x1c222c, 0x071018, 0.25);
  const steel = flatMat(0x39485c, 0x121d2a, 0.4);
  const crimson = flatMat(0xba2231, 0x6e1220, 0.78);
  const imperial = flatMat(0x1ed88d, 0x0b4b29, 0.5);
  const engineGlowMat = glowMat(0xff5e32);
  const hatchGlowMat = glowMat(0xd6ff6c);
  const reactorGlowMat = glowMat(0xff8a35);
  const plasmaGlowMat = glowMat(0xff8a35);
  const reactorMat = flatMat(0x2d4b5e, 0x174b3a, 0.5);

  // --- Twin hulls ---
  const hullL = new THREE.Group();
  hullL.position.set(-7.6, 0.2, 0.4);
  const hullLBody = new THREE.Mesh(octaGeo, obsidian);
  hullLBody.scale.set(4.6, 3.2, 9.2);
  hullL.add(hullLBody);
  const hullLPlates = [];
  const plateDefsL = [
    { pos: [0, 1.7, -3.8], scale: [2.2, 0.7, 2.6] },
    { pos: [-2.9, 0.4, -1.2], scale: [1.6, 0.65, 2.4] },
    { pos: [0, -1.8, 2.4], scale: [1.7, 0.6, 1.9] }
  ];
  for (const p of plateDefsL) {
    const m = new THREE.Mesh(tetraGeo, crimson);
    m.scale.set(...p.scale);
    m.position.set(...p.pos);
    hullL.add(m);
    hullLPlates.push(m);
  }
  root.add(hullL);

  const hullR = new THREE.Group();
  hullR.position.set(7.6, 0.2, 0.4);
  const hullRBody = new THREE.Mesh(octaGeo, obsidian);
  hullRBody.scale.set(4.6, 3.2, 9.2);
  hullR.add(hullRBody);
  const hullRPlates = [];
  const plateDefsR = [
    { pos: [0, 1.7, -3.8], scale: [2.2, 0.7, 2.6] },
    { pos: [2.9, 0.4, -1.2], scale: [1.6, 0.65, 2.4] },
    { pos: [0, -1.8, 2.4], scale: [1.7, 0.6, 1.9] }
  ];
  for (const p of plateDefsR) {
    const m = new THREE.Mesh(tetraGeo, crimson);
    m.scale.set(...p.scale);
    m.position.set(...p.pos);
    hullR.add(m);
    hullRPlates.push(m);
  }
  root.add(hullR);

  // --- Central bridge spine + command tower ---
  const bridge = new THREE.Group();
  bridge.position.set(0, 0.3, 0.2);
  const spine = new THREE.Mesh(octaGeo, steel);
  spine.scale.set(3.4, 2.9, 8.7);
  bridge.add(spine);
  // Imperial frog crest glowing on the spine front
  const crestMat = glowMat(0x9eff88);
  const crest = new THREE.Mesh(octaGeo, crestMat);
  crest.scale.setScalar(0.95);
  crest.position.set(0, 0.9, -4.2);
  bridge.add(crest);
  // Command spire tower
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.8, 5.8, 6), obsidian);
  tower.position.set(0, 3.2, 1.0);
  bridge.add(tower);
  const towerCrown = new THREE.Mesh(new THREE.ConeGeometry(2.2, 4.2, 4), crimson);
  towerCrown.position.set(0, 8.3, 1.0);
  bridge.add(towerCrown);
  root.add(bridge);

  // --- Rear engines on both hulls ---
  const engines = [];
  for (const hullGrp of [hullL, hullR]) {
    const nozzle = new THREE.Mesh(conePlusZ(0.9, 2.8, 4), crimson);
    nozzle.position.set(0, -0.6, 8.6);
    hullGrp.add(nozzle);
    const g = new THREE.Mesh(octaGeo, engineGlowMat);
    g.scale.setScalar(0.52);
    g.position.set(0, -0.6, 10.2);
    hullGrp.add(g);
    engines.push(g);
  }

  // --- Fighter bay hatches (destructible; launch interceptors) ---
  const hatchDefs = [
    { x: -6.8, y: 2.1, z: -7.4 },
    { x: -6.8, y: -2.2, z: -7.4 },
    { x: 6.8, y: 2.1, z: -7.4 },
    { x: 6.8, y: -2.2, z: -7.4 }
  ];
  const hatches = [];
  for (const hd of hatchDefs) {
    const node = new THREE.Group();
    node.position.set(hd.x, hd.y, hd.z);
    const frame = new THREE.Mesh(octaGeo, obsidian);
    frame.scale.set(2.4, 1.5, 0.9);
    node.add(frame);
    const door = new THREE.Mesh(tetraGeo, crimson);
    door.scale.set(1.6, 1.2, 0.85);
    door.position.set(0, 0, -0.65);
    node.add(door);
    const glow = new THREE.Mesh(octaGeo, hatchGlowMat);
    glow.scale.setScalar(0.5);
    glow.position.set(0, 0, -1.25);
    node.add(glow);
    const bayRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.14, 3, 6),
      glowMat(0xd6ff6c, { transparent: true, opacity: 0.55 })
    );
    bayRing.position.set(0, 0, -1.2);
    node.add(bayRing);
    root.add(node);
    hatches.push({ node, frame, door, glow, bayRing, def: hd });
  }

  // --- Reactor cores (shielded phase 1; exposed phase 2; meltdown phase 3) ---
  const coreDefs = [
    { x: 0, y: 0.7, z: -8.4 },
    { x: -3.7, y: -0.5, z: -7.8 },
    { x: 3.7, y: -0.5, z: -7.8 }
  ];
  const cores = [];
  for (const cd of coreDefs) {
    const node = new THREE.Group();
    node.position.set(cd.x, cd.y, cd.z);
    const mesh = new THREE.Mesh(octaGeo, reactorMat);
    mesh.scale.setScalar(1.5);
    node.add(mesh);
    const shell = new THREE.Mesh(tetraGeo, glowMat(0x264657, { transparent: true, opacity: 0.2 }));
    shell.scale.setScalar(2.2);
    node.add(shell);
    const glow = new THREE.Mesh(icoGeo, reactorGlowMat);
    glow.scale.setScalar(0.85);
    glow.position.set(0, 0, -0.3);
    glow.visible = false;
    node.add(glow);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.1, 0.17, 3, 8),
      glowMat(0xff8a35, { transparent: true, opacity: 0.6 })
    );
    ring.position.set(0, 0, -1.2);
    ring.visible = false;
    node.add(ring);
    root.add(node);
    cores.push({ node, mesh, shell, glow, ring, mat: reactorMat, def: cd });
  }

  // --- Sweeping plasma beam emitter nodes ---
  const emitterDefs = [
    { x: 0, y: 2.2, z: -8.6 },
    { x: -5.3, y: 0.8, z: -8.0 },
    { x: 5.3, y: 0.8, z: -8.0 }
  ];
  const emitters = [];
  for (const ed of emitterDefs) {
    const node = new THREE.Group();
    node.position.set(ed.x, ed.y, ed.z);
    const glow = new THREE.Mesh(octaGeo, plasmaGlowMat);
    glow.scale.setScalar(0.72);
    node.add(glow);
    const emitterRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.8, 0.14, 3, 6),
      glowMat(0xff8a35, { transparent: true, opacity: 0.65 })
    );
    emitterRing.position.set(0, 0, -0.4);
    node.add(emitterRing);
    root.add(node);
    emitters.push({ node, glow, emitterRing, def: ed });
  }

  // Imperial dorsal fins / hull accents
  for (const hullGrp of [hullL, hullR]) {
    for (let i = 0; i < 2; i++) {
      const fin = new THREE.Mesh(tetraGeo, imperial);
      fin.scale.set(1.2, 0.5, 2.4);
      fin.position.set((i === 0 ? -2.8 : 2.8), 1.45, 2.6 + i * 0.8);
      fin.rotation.set(0.15, 0.45 * (i === 0 ? -1 : 1), 0.25);
      hullGrp.add(fin);
    }
  }

  return {
    root, hullL, hullR, hullLBody, hullRBody, hullLPlates, hullRPlates,
    bridge, spine, tower, towerCrown, crest, crestMat,
    engines, hatches, hatchGlowMat, cores, emitters, plasmaGlowMat
  };
}

// ---------------------------------------------------------------------------
// EMPEROR CROAK INTERCEPTOR — elite obsidian/green fighter launched from hatches
// (same interface as buildBogey so updateBogeys / killBogey handle it seamlessly)
// ---------------------------------------------------------------------------
export function buildInterceptor() {
  const group = new THREE.Group();
  const obsidian = flatMat(0x1e2634, 0x091018, 0.22);
  const crimson = flatMat(0xd02a39, 0x7c1020, 0.7);
  const imperialGreen = flatMat(0x38c95c, 0x1c5b30, 0.55);
  const glowGreen = glowMat(0x96ff74);

  const hull = new THREE.Mesh(octaGeo, obsidian);
  hull.scale.set(0.82, 0.52, 2.0);
  group.add(hull);

  const wingL = new THREE.Mesh(tetraGeo, crimson);
  wingL.scale.set(1.5, 0.24, 1.15);
  wingL.position.set(-1.2, 0.12, -0.8);
  wingL.rotation.x = 0.22;
  const wingR = new THREE.Mesh(tetraGeo, crimson);
  wingR.scale.set(1.5, 0.24, 1.15);
  wingR.position.set(1.2, 0.12, -0.8);
  wingR.rotation.x = -0.22;
  group.add(wingL, wingR);

  // Imperial green nose stripes
  const stripeL = new THREE.Mesh(tetraGeo, imperialGreen);
  stripeL.scale.set(0.3, 0.22, 0.9);
  stripeL.position.set(-0.45, 0.25, 1.05);
  const stripeR = new THREE.Mesh(tetraGeo, imperialGreen);
  stripeR.scale.set(0.3, 0.22, 0.9);
  stripeR.position.set(0.45, 0.25, 1.05);
  group.add(stripeL, stripeR);

  const eye = new THREE.Mesh(octaGeo, glowGreen);
  eye.scale.setScalar(0.3);
  eye.position.set(0, 0.3, 0.9);
  group.add(eye);

  const engine = new THREE.Mesh(octaGeo, glowGreen);
  engine.scale.setScalar(0.26);
  engine.position.set(0, -0.12, -1.9);
  group.add(engine);

  // Twin tail fins
  const tailL = new THREE.Mesh(tetraGeo, crimson);
  tailL.scale.set(0.35, 0.45, 0.7);
  tailL.position.set(-0.42, 0.22, -1.45);
  const tailR = new THREE.Mesh(tetraGeo, crimson);
  tailR.scale.set(0.35, 0.45, 0.7);
  tailR.position.set(0.42, 0.22, -1.45);
  group.add(tailL, tailR);

  return { group, hull, wingL, wingR, eye, engine };
}

// ---------------------------------------------------------------------------
// ENEMY ARCHETYPE 1: INTERCEPTOR DART — sleek needle-nosed delta fighter
// ---------------------------------------------------------------------------
export function buildInterceptorDart() {
  const group = new THREE.Group();
  const cobalt = flatMat(0x3c73b6, 0x12365c, 0.55);
  const armor = flatMat(0x263c64, 0x0c1828, 0.28);
  const amber = flatMat(0xffb23a, 0xd97c1c, 0.6);
  const eyeGlow = glowMat(0xffe6a2);
  const engineGlow = glowMat(0xff8a31);

  const hull = new THREE.Mesh(octaGeo, cobalt);
  hull.scale.set(0.58, 0.4, 1.85);
  group.add(hull);

  // Needle nose cone extending along +Z
  const nose = new THREE.Mesh(conePlusZ(0.22, 1.55, 4), armor);
  nose.position.set(0, 0, 1.1);
  group.add(nose);
  const noseTip = new THREE.Mesh(octaGeo, eyeGlow);
  noseTip.scale.setScalar(0.16);
  noseTip.position.set(0, 0, 2.32);
  group.add(noseTip);

  // Swept delta wing blades
  const wingL = new THREE.Mesh(tetraGeo, armor);
  wingL.scale.set(1.35, 0.16, 1.05);
  wingL.position.set(-1.04, 0.1, -0.62);
  wingL.rotation.set(0.22, 0, 0.35);
  const wingR = new THREE.Mesh(tetraGeo, armor);
  wingR.scale.set(1.35, 0.16, 1.05);
  wingR.position.set(1.04, 0.1, -0.62);
  wingR.rotation.set(-0.22, 0, -0.35);
  group.add(wingL, wingR);

  const chevL = new THREE.Mesh(tetraGeo, amber);
  chevL.scale.set(0.48, 0.18, 0.72);
  chevL.position.set(-1.55, 0.18, -0.82);
  chevL.rotation.set(0.15, 0, 0.6);
  const chevR = new THREE.Mesh(tetraGeo, amber);
  chevR.scale.set(0.48, 0.18, 0.72);
  chevR.position.set(1.55, 0.18, -0.82);
  chevR.rotation.set(-0.15, 0, -0.6);
  group.add(chevL, chevR);

  const eye = new THREE.Mesh(octaGeo, eyeGlow);
  eye.scale.setScalar(0.27);
  eye.position.set(0, 0.28, 1.15);
  group.add(eye);

  const engine = new THREE.Mesh(octaGeo, engineGlow);
  engine.scale.setScalar(0.23);
  engine.position.set(0, -0.1, -1.95);
  group.add(engine);

  return { group, hull, nose, wingL, wingR, eye, engine, chevL, chevR };
}

// ---------------------------------------------------------------------------
// ENEMY ARCHETYPE 2A: CANYON WALL RAIL TURRET — steel wall bracket + aimed barrel
// ---------------------------------------------------------------------------
export function buildRailTurret(side = 1) {
  const group = new THREE.Group();
  const steel = flatMat(0x44576b, 0x102030, 0.35);
  const darkSteel = flatMat(0x2c3a4c, 0x09141c, 0.24);
  const crimson = flatMat(0xd12934, 0x771016, 0.6);
  const glowOrange = glowMat(0xff5f2f);
  const armX = -side * 0.9;

  const mount = new THREE.Mesh(octaGeo, steel);
  mount.scale.set(1.5, 1.35, 1.2);
  mount.position.set(-side * 0.3, 0, 0.1);
  group.add(mount);

  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 2.4, 4), darkSteel);
  rail.rotation.x = Math.PI / 2;
  rail.position.set(-side * 0.65, 0.2, 0.5);
  group.add(rail);

  const pedestal = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.9, 4), steel);
  pedestal.position.set(armX, -0.75, 0.1);
  group.add(pedestal);

  const dome = new THREE.Mesh(octaGeo, crimson);
  dome.scale.set(1.0, 0.72, 0.9);
  dome.position.set(armX, 0.4, 0.1);
  group.add(dome);

  const stripe = new THREE.Mesh(tetraGeo, crimson);
  stripe.scale.set(0.5, 0.42, 0.7);
  stripe.position.set(armX + side * 0.25, 0.25, 0.3);
  group.add(stripe);

  const barrelMesh = new THREE.Mesh(conePlusZ(0.44, 1.9, 4), crimson);
  barrelMesh.position.set(armX, 0.8, 0.35);
  group.add(barrelMesh);

  const glowMesh = new THREE.Mesh(icoGeo, glowOrange);
  glowMesh.scale.setScalar(0.46);
  glowMesh.position.set(0, 0, 0.92);
  barrelMesh.add(glowMesh);

  const beacon = new THREE.Mesh(octaGeo, glowMat(0xffa844));
  beacon.scale.setScalar(0.26);
  beacon.position.set(armX, 1.05, 1.75);
  group.add(beacon);

  return { group, mount, rail, pedestal, dome, stripe, barrelMesh, glowMesh, beacon, armX };
}

// ---------------------------------------------------------------------------
// ENEMY ARCHETYPE 2B: POP-UP PILLBOX — trench pillbox that rises to fire snipers
// ---------------------------------------------------------------------------
export function buildPopUpPillbox() {
  const group = new THREE.Group();
  const trenchMat = flatMat(0x283a4e, 0x0f1a24, 0.24);
  const steel = flatMat(0x46586c, 0x10202c, 0.35);
  const crimson = flatMat(0xd12934, 0x771016, 0.6);
  const glowOrange = glowMat(0xff5f2f);

  const trenchBase = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.9, 2.6), trenchMat);
  trenchBase.position.set(0, -0.65, 0);
  group.add(trenchBase);

  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 1.15, 2.2, 4), steel);
  pedestal.position.set(0, 0.35, 0);
  group.add(pedestal);

  const dome = new THREE.Mesh(octaGeo, crimson);
  dome.scale.set(0.95, 0.7, 0.9);
  dome.position.set(0, 1.55, 0.15);
  group.add(dome);

  const stripe = new THREE.Mesh(tetraGeo, crimson);
  stripe.scale.set(0.45, 0.4, 0.65);
  stripe.position.set(0.45, 0.65, 0.3);
  group.add(stripe);

  const barrelMesh = new THREE.Mesh(conePlusZ(0.44, 1.9, 4), crimson);
  barrelMesh.position.set(0, 1.9, 0.25);
  group.add(barrelMesh);

  const glowMesh = new THREE.Mesh(icoGeo, glowOrange);
  glowMesh.scale.setScalar(0.46);
  glowMesh.position.set(0, 0, 0.92);
  barrelMesh.add(glowMesh);

  const hatch = new THREE.Mesh(octaGeo, glowMat(0xffc24f));
  hatch.scale.setScalar(0.3);
  hatch.position.set(0, 1.15, 0.85);
  group.add(hatch);

  return { group, trenchBase, pedestal, dome, stripe, barrelMesh, glowMesh, hatch };
}

// ---------------------------------------------------------------------------
// ENEMY ARCHETYPE 3: SPINNING DISC SAUCER — metallic UFO strafing drone
// ---------------------------------------------------------------------------
export function buildDiscSaucer() {
  const group = new THREE.Group();
  const steel = flatMat(0x5a6e8a, 0x142638, 0.42);
  const violet = flatMat(0x8f48d6, 0x421e77, 0.65);
  const cyanGlow = glowMat(0x7be9ff);
  const amberGlow = glowMat(0xffc84a);

  const spinGroup = new THREE.Group();
  group.add(spinGroup);

  const hullGeo = new THREE.CylinderGeometry(2.2, 1.55, 0.58, 8);
  hullGeo.rotateX(Math.PI / 2); // disc plane faces the player along +Z/-Z
  const hull = new THREE.Mesh(hullGeo, steel);
  spinGroup.add(hull);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(2.25, 0.22, 3, 8), violet);
  rim.position.set(0, 0, 0.34);
  spinGroup.add(rim);

  const dome = new THREE.Mesh(octaGeo, violet);
  dome.scale.set(0.8, 0.62, 0.55);
  dome.position.set(0, 0, -0.42);
  spinGroup.add(dome);

  const coreGlow = new THREE.Mesh(icoGeo, cyanGlow);
  coreGlow.scale.setScalar(0.54);
  coreGlow.position.set(0, 0, -0.82);
  spinGroup.add(coreGlow);

  const glowNodes = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const n = new THREE.Mesh(octaGeo, i % 2 === 0 ? cyanGlow : amberGlow);
    n.scale.setScalar(0.24);
    n.position.set(Math.cos(a) * 2.15, Math.sin(a) * 2.15, 0.48);
    spinGroup.add(n);
    glowNodes.push(n);
  }

  return { group, spinGroup, hull, rim, dome, coreGlow, glowNodes };
}

// ---------------------------------------------------------------------------
// ENEMY ARCHETYPE 4: TWIN-POD GUNSHIP — armored bruiser w/ destructible pods
// ---------------------------------------------------------------------------
export function buildTwinPodGunship() {
  const group = new THREE.Group();
  const armor = flatMat(0x273343, 0x0d1826, 0.3);
  const steel = flatMat(0x4b6078, 0x142a3c, 0.42);
  const crimson = flatMat(0xb42631, 0x681220, 0.72);
  const orangeGlow = glowMat(0xff8a33);
  const cyanGlow = glowMat(0x8ff3ff);

  const hull = new THREE.Mesh(octaGeo, steel);
  hull.scale.set(1.15, 0.82, 2.6);
  group.add(hull);

  const armorFront = new THREE.Mesh(tetraGeo, crimson);
  armorFront.scale.set(0.9, 0.48, 1.3);
  armorFront.position.set(0, 0.32, 1.1);
  armorFront.rotation.set(0.3, 0, 0.2);
  group.add(armorFront);

  const wingL = new THREE.Mesh(tetraGeo, armor);
  wingL.scale.set(1.45, 0.34, 1.05);
  wingL.position.set(-1.45, 0.18, -0.9);
  wingL.rotation.set(0.22, 0, 0.4);
  const wingR = new THREE.Mesh(tetraGeo, armor);
  wingR.scale.set(1.45, 0.34, 1.05);
  wingR.position.set(1.45, 0.18, -0.9);
  wingR.rotation.set(-0.22, 0, -0.4);
  group.add(wingL, wingR);

  // Twin rear engines
  const nozzleGeo = coneMinusZ(0.55, 1.6, 4);
  const engineL = new THREE.Mesh(nozzleGeo, crimson);
  engineL.position.set(-1.32, -0.28, -2.35);
  const engineR = new THREE.Mesh(nozzleGeo, crimson);
  engineR.position.set(1.32, -0.28, -2.35);
  group.add(engineL, engineR);

  const engineGlowL = new THREE.Mesh(octaGeo, orangeGlow);
  engineGlowL.scale.setScalar(0.42);
  engineGlowL.position.set(-1.32, -0.28, -2.62);
  const engineGlowR = new THREE.Mesh(octaGeo, orangeGlow);
  engineGlowR.scale.setScalar(0.42);
  engineGlowR.position.set(1.32, -0.28, -2.62);
  group.add(engineGlowL, engineGlowR);

  // Destructible side weapon pods
  const podL = new THREE.Group();
  podL.position.set(-2.15, 0.18, 0.55);
  const podLBody = new THREE.Mesh(octaGeo, crimson);
  podLBody.scale.set(0.95, 0.72, 1.15);
  podL.add(podLBody);
  const podLGlow = new THREE.Mesh(octaGeo, cyanGlow);
  podLGlow.scale.setScalar(0.36);
  podLGlow.position.set(0, 0, 1.15);
  podL.add(podLGlow);
  group.add(podL);

  const podR = new THREE.Group();
  podR.position.set(2.15, 0.18, 0.55);
  const podRBody = new THREE.Mesh(octaGeo, crimson);
  podRBody.scale.set(0.95, 0.72, 1.15);
  podR.add(podRBody);
  const podRGlow = new THREE.Mesh(octaGeo, cyanGlow);
  podRGlow.scale.setScalar(0.36);
  podRGlow.position.set(0, 0, 1.15);
  podR.add(podRGlow);
  group.add(podR);

  const eye = new THREE.Mesh(octaGeo, cyanGlow);
  eye.scale.setScalar(0.28);
  eye.position.set(0, 0.3, 1.55);
  group.add(eye);

  return {
    group, hull, armorFront, wingL, wingR,
    engineL, engineR, engineGlowL, engineGlowR,
    podL, podR, podLBody, podRBody, podLGlow, podRGlow, eye
  };
}

// ---------------------------------------------------------------------------
// ENEMY ARCHETYPE 5: KAMIKAZE SEEKER DRONE — small crimson/amber spiked rusher
// ---------------------------------------------------------------------------
export function buildKamikazeSeeker() {
  const group = new THREE.Group();
  const crimson = flatMat(0xc92636, 0x7a1018, 0.72);
  const amber = flatMat(0xffb21f, 0xd97c16, 0.65);
  const dark = flatMat(0x3d1118, 0x160608, 0.25);
  const glowAmber = glowMat(0xffd75a);

  const hull = new THREE.Mesh(tetraGeo, crimson);
  hull.scale.set(0.86, 0.72, 0.95);
  hull.rotation.set(0.18, 0.35, 0.12);
  group.add(hull);

  const spikes = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const s = new THREE.Mesh(tetraGeo, i % 2 === 0 ? amber : dark);
    s.scale.set(0.34, 0.42, 0.34);
    s.position.set(Math.cos(a) * 0.58, Math.sin(a) * 0.58, 0.12 + Math.sin(a * 2) * 0.1);
    s.rotation.set(0.7, a, 0.5);
    group.add(s);
    spikes.push(s);
  }

  const eye = new THREE.Mesh(icoGeo, glowAmber);
  eye.scale.setScalar(0.34);
  eye.position.set(0, 0.12, 0.98);
  group.add(eye);

  const engine = new THREE.Mesh(octaGeo, glowAmber);
  engine.scale.setScalar(0.2);
  engine.position.set(0, -0.12, -0.7);
  group.add(engine);

  return { group, hull, spikes, eye, engine };
}

// ---------------------------------------------------------------------------
// ENEMY ARCHETYPE 6: MINELAYER BARGE — bulky slow carrier w/ mine dispenser bay
// ---------------------------------------------------------------------------
export function buildMinelayerBarge() {
  const group = new THREE.Group();
  const rustOlive = flatMat(0x6f5b3b, 0x2a2012, 0.3);
  const darkSteel = flatMat(0x2c3542, 0x10161c, 0.25);
  const amberStripe = flatMat(0xffb33c, 0xd9851f, 0.55);
  const crimson = flatMat(0xb22b34, 0x681018, 0.65);
  const amberGlow = glowMat(0xffc45a);
  const engineGlow = glowMat(0xff7b28);

  const hull = new THREE.Mesh(octaGeo, rustOlive);
  hull.scale.set(2.15, 1.0, 3.45);
  group.add(hull);

  const armorPlates = [];
  const plateDefs = [
    { pos: [-1.9, 0.6, -0.4], scale: [1.35, 0.62, 1.75], rot: [0.2, 0.8, 0.25] },
    { pos: [1.9, 0.6, -0.4], scale: [1.35, 0.62, 1.75], rot: [-0.2, -0.8, -0.25] },
    { pos: [-1.2, -0.55, 1.0], scale: [1.1, 0.5, 1.4], rot: [0.3, 0.3, 0.2] },
    { pos: [1.2, -0.55, 1.0], scale: [1.1, 0.5, 1.4], rot: [-0.3, -0.3, -0.2] }
  ];
  for (let i = 0; i < plateDefs.length; i++) {
    const d = plateDefs[i];
    const m = new THREE.Mesh(tetraGeo, i % 2 === 0 ? darkSteel : crimson);
    m.scale.set(...d.scale);
    m.position.set(...d.pos);
    m.rotation.set(...d.rot);
    group.add(m);
    armorPlates.push(m);
  }

  const stripe = new THREE.Mesh(octaGeo, amberStripe);
  stripe.scale.set(2.2, 0.32, 0.85);
  stripe.position.set(0, 0.78, -0.1);
  group.add(stripe);

  const dispenser = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.75, 1.1), darkSteel);
  dispenser.position.set(0, -0.45, -2.55);
  group.add(dispenser);
  const dispenserGlow = new THREE.Mesh(octaGeo, amberGlow);
  dispenserGlow.scale.setScalar(0.38);
  dispenserGlow.position.set(0, -0.45, -3.15);
  group.add(dispenserGlow);

  const nozzleGeo = coneMinusZ(0.55, 1.45, 4);
  const engineL = new THREE.Mesh(nozzleGeo, crimson);
  engineL.position.set(-1.65, -0.2, -3.35);
  const engineR = new THREE.Mesh(nozzleGeo, crimson);
  engineR.position.set(1.65, -0.2, -3.35);
  group.add(engineL, engineR);

  const engineGlowL = new THREE.Mesh(octaGeo, engineGlow);
  engineGlowL.scale.setScalar(0.4);
  engineGlowL.position.set(-1.65, -0.2, -3.62);
  const engineGlowR = new THREE.Mesh(octaGeo, engineGlow);
  engineGlowR.scale.setScalar(0.4);
  engineGlowR.position.set(1.65, -0.2, -3.62);
  group.add(engineGlowL, engineGlowR);

  const eye = new THREE.Mesh(octaGeo, amberGlow);
  eye.scale.setScalar(0.32);
  eye.position.set(0, 0.34, 1.55);
  group.add(eye);

  return {
    group, hull, armorPlates, stripe, dispenser, dispenserGlow,
    engineL, engineR, engineGlowL, engineGlowR, eye
  };
}

// ---------------------------------------------------------------------------
// OBSTACLE 1A: OVERHEAD PLANETARY ARCH — wide rock bridge spanning an off-center band
// ---------------------------------------------------------------------------
export function buildPlanetaryArch(span = 7.5) {
  const group = new THREE.Group();
  const slate = flatMat(0x5d6c7a, 0x27343e, 0.22);
  const dark = flatMat(0x3d4b58, 0x19252f, 0.18);
  const moss = flatMat(0x4a7b62, 0x23402e, 0.25);
  const rust = flatMat(0x7a5c41, 0x322010, 0.25);
  const amberGlow = glowMat(0xffc84a);
  const mats = [slate, dark, moss, rust];
  const halfSpan = span / 2;
  const slabW = halfSpan * 0.35;

  const blocks = [];
  const positions = [
    { x: -halfSpan * 0.65, y: 0.25, z: 0, sx: slabW, sy: 1.65, sz: 1.55 },
    { x: 0, y: 0.15, z: 0, sx: slabW * 1.15, sy: 1.85, sz: 1.75 },
    { x: halfSpan * 0.65, y: 0.25, z: 0, sx: slabW, sy: 1.65, sz: 1.55 }
  ];
  for (let i = 0; i < positions.length; i++) {
    const p = positions[i];
    const m = new THREE.Mesh(octaGeo, mats[i % mats.length]);
    m.scale.set(p.sx, p.sy, p.sz);
    m.position.set(p.x, p.y, p.z);
    m.rotation.set(0.12 + i * 0.1, 0.22 - i * 0.18, 0.16);
    group.add(m);
    blocks.push(m);
  }

  // Stalactite rock teeth hanging under the bridge underside
  for (let i = 0; i < 4; i++) {
    const tooth = new THREE.Mesh(tetraGeo, mats[(i + 1) % mats.length]);
    tooth.scale.set(0.72, 0.92, 0.68);
    tooth.position.set(-halfSpan * 0.72 + i * (halfSpan * 0.48), -0.72, 0.12 + (i % 2) * 0.2);
    tooth.rotation.set(0.6, 0.3 + i * 0.5, 0.4);
    group.add(tooth);
    blocks.push(tooth);
  }

  const glowNodes = [];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Mesh(octaGeo, amberGlow);
    g.scale.setScalar(0.32);
    g.position.set(-halfSpan * 0.5 + i * halfSpan * 0.5, -1.25, 0.35);
    group.add(g);
    glowNodes.push(g);
  }

  return { group, blocks, glowNodes, span, halfSpan };
}

// ---------------------------------------------------------------------------
// OBSTACLE 1B: CANYON SLALOM PILLAR — staggered rock/steel slalom column
// ---------------------------------------------------------------------------
export function buildSlalomPillar(height = 17.2, radius = 1.55) {
  const group = new THREE.Group();
  const stoneMat = flatMat(0x3e5265, 0x10202c, 0.35);
  const darkMat = flatMat(0x253345, 0x0e1820, 0.24);
  const crimsonMat = flatMat(0xd12934, 0x771016, 0.6);
  const crownMat = glowMat(0xffc84a);
  const segCount = 5;
  const segH = height / segCount;
  const segments = [];

  for (let i = 0; i < segCount; i++) {
    const frac = i / segCount;
    const rBottom = radius * (1.12 - frac * 0.34);
    const rTop = radius * (1.12 - (frac + 1 / segCount) * 0.34);
    const geo = new THREE.CylinderGeometry(rTop, rBottom, segH * 0.94, 4);
    geo.rotateY(Math.PI / 4);
    const mat = i === 1 ? crimsonMat : (i % 2 ? darkMat : stoneMat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, (i + 0.5) * segH, 0);
    group.add(mesh);
    segments.push({
      mesh, geometry: geo, material: mat, index: i,
      radius: Math.max(rBottom, rTop), baseY: mesh.position.y
    });
  }

  const band = new THREE.Mesh(octaGeo, crimsonMat);
  band.scale.set(radius * 1.05, 0.55, radius * 1.05);
  band.position.set(0, segH * 1.62, 0);
  group.add(band);

  const crown = new THREE.Mesh(octaGeo, crownMat);
  crown.scale.setScalar(0.72);
  crown.position.set(0, height + 0.45, 0);
  group.add(crown);

  return { group, segments, band, crown, crownMat, height, radius, segCount, segH };
}

// ---------------------------------------------------------------------------
// OBSTACLE 2: SPINNING ASTEROID / DEBRIS RING — hollow-center rock/scrap ring
// ---------------------------------------------------------------------------
export function buildDebrisRing(seed = 0x7B2A, hollowRadius = 3.4, outerRadius = 5.8, chunkCount = 10) {
  const group = new THREE.Group();
  const rnd = mulberry32(seed);
  const rockMat = flatMat(0x5b6772, 0x2b3642, 0.22);
  const darkRockMat = flatMat(0x394a56, 0x1a242c, 0.18);
  const rustScrapMat = flatMat(0x8a5b3c, 0x3c2415, 0.30);
  const steelScrapMat = flatMat(0x46586c, 0x142030, 0.28);
  const materials = [rockMat, darkRockMat, rustScrapMat, steelScrapMat];
  const geos = [tetraGeo, octaGeo, icoGeo];

  const ringGroup = new THREE.Group();
  group.add(ringGroup);
  const chunks = [];

  for (let i = 0; i < chunkCount; i++) {
    const angle = (i / chunkCount) * Math.PI * 2;
    const r = outerRadius - 0.55 + rnd() * 0.25;
    const geo = geos[i % geos.length];
    const mat = materials[i % materials.length];
    const mesh = new THREE.Mesh(geo, mat);
    const s = 0.78 + rnd() * 0.48;
    mesh.scale.set(s, s * (0.74 + rnd() * 0.2), s * (0.9 + rnd() * 0.15));
    mesh.position.set(Math.cos(angle) * r, Math.sin(angle) * r, (rnd() - 0.5) * 0.55);
    mesh.rotation.set(rnd() * 2.5, rnd() * 2.5, rnd() * 2.5);
    ringGroup.add(mesh);
    chunks.push({
      mesh, basePos: mesh.position.clone(), baseScale: mesh.scale.clone(),
      phase: rnd() * 6.28, spin: 0.5 + rnd() * 0.8
    });
  }

  const hollowRing = new THREE.Mesh(
    new THREE.TorusGeometry(hollowRadius, 0.11, 3, 8),
    glowMat(0x7fe9ff, { transparent: true, opacity: 0.35 })
  );
  ringGroup.add(hollowRing);

  const outerRing = new THREE.Mesh(
    new THREE.TorusGeometry(outerRadius - 0.55, 0.16, 3, 8),
    glowMat(0xffc84a, { transparent: true, opacity: 0.32 })
  );
  ringGroup.add(outerRing);

  return { group, ringGroup, chunks, hollowRing, outerRing, hollowRadius, outerRadius, radius: outerRadius };
}

// ---------------------------------------------------------------------------
// INTERACTIVE SUPPLY CRATE — floating bonus cache hidden in rings / corridors
// ---------------------------------------------------------------------------
export function buildSupplyCrate() {
  const group = new THREE.Group();
  const hullMat = flatMat(0x4aa86a, 0x1a5b31, 0.55);
  const stripeMat = flatMat(0xffb940, 0xd9861f, 0.7);
  const darkMat = flatMat(0x1d3c3a, 0x0b1a18, 0.25);
  const glowCyan = glowMat(0x9ff3ff);

  const hull = new THREE.Mesh(octaGeo, hullMat);
  hull.scale.set(0.95, 0.72, 0.95);
  group.add(hull);

  const stripe = new THREE.Mesh(octaGeo, stripeMat);
  stripe.scale.set(1.05, 0.28, 1.05);
  stripe.position.set(0, 0, 0.22);
  group.add(stripe);

  const darkPlate = new THREE.Mesh(tetraGeo, darkMat);
  darkPlate.scale.set(0.55, 0.42, 0.62);
  darkPlate.position.set(0, -0.35, -0.3);
  darkPlate.rotation.set(0.4, 0.2, 0.1);
  group.add(darkPlate);

  const glow = new THREE.Mesh(icoGeo, glowCyan);
  glow.scale.setScalar(0.36);
  glow.position.set(0, 0, 0.85);
  group.add(glow);

  const beacon = new THREE.Mesh(octaGeo, glowMat(0xffd75a));
  beacon.scale.setScalar(0.24);
  beacon.position.set(0, 0.52, 0.55);
  group.add(beacon);

  return { group, hull, stripe, darkPlate, glow, beacon };
}

// ---------------------------------------------------------------------------
// OBSTACLE 4: LASER GRID GATE — single-lane energy beam with two shootable nodes
// ---------------------------------------------------------------------------
export function buildLaserGridGate(orientation = 'horizontal', halfSpan = 10, colorName = 'cyan') {
  const group = new THREE.Group();
  const cyan = colorName === 'cyan';
  const beamColor = cyan ? 0x6fe4ff : 0xffc84a;
  const nodeColor = cyan ? 0x8ff3ff : 0xffe089;
  const steel = flatMat(cyan ? 0x335d7a : 0x6f4520, 0x122029, 0.28);
  const darkMat = flatMat(0x203242, 0x081018, 0.22);
  const glowNode = glowMat(nodeColor);
  const beamMat = glowMat(beamColor, { transparent: true, opacity: 0.78 });
  const beamLen = halfSpan * 2;
  const beamGeo = new THREE.CylinderGeometry(0.28, 0.28, 1, 5);

  let beamMesh;
  if (orientation === 'horizontal') {
    beamGeo.rotateZ(Math.PI / 2);
    beamMesh = new THREE.Mesh(beamGeo, beamMat);
    beamMesh.scale.set(Math.max(1, beamLen), 1, 1);
  } else {
    beamMesh = new THREE.Mesh(beamGeo, beamMat);
    beamMesh.scale.set(1, Math.max(1, beamLen), 1);
  }
  group.add(beamMesh);

  const nodes = [];
  for (let i = 0; i < 2; i++) {
    const sign = i === 0 ? -1 : 1;
    const nodeGroup = new THREE.Group();
    const basePos = orientation === 'horizontal'
      ? new THREE.Vector3(sign * halfSpan, 0, 0)
      : new THREE.Vector3(0, sign * halfSpan, 0);
    nodeGroup.position.copy(basePos);

    const bracket = new THREE.Mesh(tetraGeo, steel);
    bracket.scale.set(0.95, 0.95, 0.45);
    bracket.position.set(0, 0, 0.55);
    bracket.rotation.set(0.3, sign * 0.4, 0.2);
    nodeGroup.add(bracket);

    const mount = new THREE.Mesh(octaGeo, darkMat);
    mount.scale.set(1.1, 0.65, 0.7);
    mount.position.set(0, 0, 0.15);
    nodeGroup.add(mount);

    const core = new THREE.Mesh(octaGeo, glowNode);
    core.scale.setScalar(0.55);
    core.position.set(0, 0, 0.82);
    nodeGroup.add(core);

    const glowRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.75, 0.12, 3, 6),
      glowMat(nodeColor, { transparent: true, opacity: 0.62 })
    );
    glowRing.position.set(0, 0, 0.75);
    nodeGroup.add(glowRing);

    group.add(nodeGroup);
    nodes.push({ node: nodeGroup, bracket, mount, core, glowRing, basePos });
  }

  return { group, beamMesh, beamMat, nodes, orientation, halfSpan, beamLen };
}

// ---------------------------------------------------------------------------
// OBSTACLE 5: SLIDING BLAST BULKHEAD / MECHANICAL IRIS DOOR
// ---------------------------------------------------------------------------
export function buildBlastBulkhead(panelWidth = 15.5, panelHeight = 20.5) {
  const group = new THREE.Group();
  const steel = flatMat(0x495b72, 0x15202c, 0.42);
  const dark = flatMat(0x263540, 0x0d141c, 0.25);
  const crimson = flatMat(0xc52834, 0x771522, 0.72);
  const amberGlow = glowMat(0xffc24f);
  const cyanGlow = glowMat(0x8ff3ff);

  // Central mechanical iris hub
  const hub = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.28, 4, 8), steel);
  hub.position.set(0, 0, 0.35);
  group.add(hub);

  const hubRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.15, 0.14, 3, 8),
    glowMat(0xffc24f, { transparent: true, opacity: 0.55 })
  );
  hubRing.position.set(0, 0, 0.5);
  group.add(hubRing);

  const hubGlow = new THREE.Mesh(icoGeo, cyanGlow);
  hubGlow.scale.setScalar(0.42);
  hubGlow.position.set(0, 0, 0.9);
  group.add(hubGlow);

  const panels = [];
  for (const side of [-1, 1]) {
    const panelGroup = new THREE.Group();
    const slab = new THREE.Mesh(new THREE.BoxGeometry(panelWidth, panelHeight, 0.8), steel);
    panelGroup.add(slab);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(panelWidth, 0.7, 0.9), crimson);
    stripe.position.set(0, panelHeight * 0.22, 0.12);
    panelGroup.add(stripe);

    const plateL = new THREE.Mesh(tetraGeo, dark);
    plateL.scale.set(panelWidth * 0.28, 1.8, 1.25);
    plateL.position.set(-side * panelWidth * 0.22, -panelHeight * 0.22, -0.25);
    plateL.rotation.set(0.2, side * 0.18, 0.2);
    panelGroup.add(plateL);

    const plateR = new THREE.Mesh(tetraGeo, dark);
    plateR.scale.set(panelWidth * 0.24, 1.5, 1.25);
    plateR.position.set(side * panelWidth * 0.16, panelHeight * 0.1, -0.25);
    plateR.rotation.set(-0.2, -side * 0.18, -0.2);
    panelGroup.add(plateR);

    // Glowing sliding-edge strip facing the iris center
    const edgeStrip = new THREE.Mesh(new THREE.BoxGeometry(0.28, panelHeight * 0.94, 1.1), glowMat(0xffc24f, { transparent: true, opacity: 0.74 }));
    edgeStrip.position.set(-side * panelWidth * 0.5, 0, 0.55);
    panelGroup.add(edgeStrip);

    const tooth = new THREE.Mesh(tetraGeo, crimson);
    tooth.scale.set(0.85, 1.2, 1.1);
    tooth.position.set(-side * (panelWidth * 0.5 - 0.35), 0, 0.85);
    tooth.rotation.set(0.3, side * 0.4, 0.2);
    panelGroup.add(tooth);

    group.add(panelGroup);
    panels.push({ node: panelGroup, slab, stripe, edgeStrip, tooth, plateL, plateR, side });
  }

  return { group, panels, hub, hubRing, hubGlow, panelWidth, panelHeight };
}

// ---------------------------------------------------------------------------
// OBSTACLE 6: TETHERED MINE CLUSTER — capacitor + 4-6 tethered proximity mines
// ---------------------------------------------------------------------------
export function buildMineCluster(count = 5, seed = 0x3C11) {
  const group = new THREE.Group();
  const rnd = mulberry32(seed);
  const steelMat = flatMat(0x3e5265, 0x10202c, 0.35);
  const crimsonMat = flatMat(0xc12c2c, 0xd51a18, 1.25);
  const glowRed = glowMat(0xff4a2e);

  const capacitorNode = new THREE.Group();
  capacitorNode.position.set(0, 0, 0);
  group.add(capacitorNode);

  const capacitorMesh = new THREE.Mesh(octaGeo, crimsonMat);
  capacitorMesh.scale.setScalar(1.05);
  capacitorNode.add(capacitorMesh);

  const capacitorRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.25, 0.16, 3, 8),
    glowMat(0xff4a2e, { transparent: true, opacity: 0.72 })
  );
  capacitorRing.position.set(0, 0, 0.95);
  capacitorNode.add(capacitorRing);

  const capacitorGlow = new THREE.Mesh(icoGeo, glowRed);
  capacitorGlow.scale.setScalar(0.52);
  capacitorGlow.position.set(0, 0, 0.35);
  capacitorNode.add(capacitorGlow);

  const holder = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.15, 1.8, 4), steelMat);
  holder.rotation.x = Math.PI / 2;
  capacitorNode.add(holder);

  const mines = [];
  const tethers = [];
  const n = Math.max(4, Math.min(6, Math.floor(count)));
  const radius = 4.4;
  const tetherGeo = new THREE.CylinderGeometry(0.09, 0.09, 1, 4);
  tetherGeo.rotateX(Math.PI / 2); // axis along +Z for pointAlong direction assembly

  for (let i = 0; i < n; i++) {
    const angle = (i / n) * Math.PI * 2 + 0.35;
    const localPos = new THREE.Vector3(
      Math.cos(angle) * radius,
      Math.sin(angle) * radius,
      (rnd() - 0.5) * 0.35
    );
    const mine = buildMine();
    mine.group.scale.setScalar(0.62);
    mine.group.position.copy(localPos);
    mine.group.rotation.set(rnd() * 2, rnd() * 2, rnd() * 2);
    group.add(mine.group);
    mines.push({
      group: mine.group, core: mine.core, glow: mine.glow, orbit: mine.orbit,
      coreMat: mine.coreMat, localPos: localPos.clone(), angle,
      phase: rnd() * 6.28, spin: 0.8 + rnd() * 1.1
    });

    const tetherMat = glowMat(0xff7a3c, { transparent: true, opacity: 0.72 });
    const tether = new THREE.Mesh(tetherGeo, tetherMat);
    const dir = localPos.clone();
    if (dir.lengthSq() < 1e-6) dir.set(1, 0, 0);
    const len = dir.length();
    dir.normalize();
    tether.scale.set(1, 1, Math.max(0.2, len));
    tether.position.copy(localPos.clone().multiplyScalar(0.5));
    pointAlong(tether, dir);
    group.add(tether);
    tethers.push({ mesh: tether, mat: tetherMat, mineIndex: i, baseOpacity: 0.72 });
  }

  return {
    group, capacitorNode, capacitorMesh, capacitorGlow, capacitorRing,
    capacitorMat: crimsonMat, holder, mines, tethers, count: n, radius
  };
}

// ---------------------------------------------------------------------------
// OBSTACLE 7: ERUPTING THERMAL GEYSER / PLASMA PLUME VENT
// ---------------------------------------------------------------------------
export function buildThermalGeyser(side = 'ground') {
  const group = new THREE.Group();
  const steel = flatMat(0x49596c, 0x0f1c27, 0.35);
  const dark = flatMat(0x26353f, 0x081018, 0.24);
  const crust = flatMat(0x7a5438, 0x2c180c, 0.25);
  const amberGlow = glowMat(0xffa444);
  const hotGlow = glowMat(0xff8a35);

  const ventBase = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 1.15, 0.85, 6), steel);
  ventBase.position.set(0, 0, 0);
  group.add(ventBase);

  const ventCore = new THREE.Mesh(octaGeo, amberGlow);
  ventCore.scale.setScalar(0.55);
  ventCore.position.set(0, 0.62, 0);
  group.add(ventCore);

  const ventRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.05, 0.13, 3, 6),
    glowMat(0xffc84a, { transparent: true, opacity: 0.6 })
  );
  ventRing.position.set(0, 0.55, 0.25);
  group.add(ventRing);

  const bubbles = [];
  const offsets = [
    [-0.55, 0.4, 0.2], [0.52, 0.6, -0.2], [-0.1, 0.3, 0.65], [0.2, 1.0, 0.12]
  ];
  for (let i = 0; i < offsets.length; i++) {
    const b = new THREE.Mesh(i % 2 === 0 ? tetraGeo : octaGeo, i % 2 === 0 ? crust : hotGlow);
    b.scale.setScalar(0.24 + (i % 2) * 0.12);
    b.position.set(...offsets[i]);
    b.rotation.set(0.4 + i * 0.5, i * 0.8, 0.3);
    group.add(b);
    bubbles.push({ mesh: b, baseScale: b.scale.x, phase: i * 1.3 });
  }

  const grille = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.9, 4), dark);
  grille.position.set(0, -0.28, 0.35);
  group.add(grille);

  return { group, ventBase, ventCore, ventRing, bubbles, grille, side };
}
