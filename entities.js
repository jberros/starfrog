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
