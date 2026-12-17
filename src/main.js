import * as THREE from 'three';

const $ = (id) => document.getElementById(id);
const canvas = $('game-canvas');
const menuScreen = $('menu-screen');
const menuStatus = $('menu-status');
const topHud = $('top-hud');
const bottomHud = $('bottom-hud');
const crosshair = $('crosshair');
const eventBanner = $('event-banner');
const dropScreen = $('drop-screen');
const zoneOptions = $('zone-options');
const endScreen = $('end-screen');
const toast = $('toast');

const WORLD_SCALE = 20;
const ISLAND_RADIUS = 112 * WORLD_SCALE;
const STORM_START_RADIUS = 108 * WORLD_SCALE;
const STORM_END_RADIUS = 18 * WORLD_SCALE;
const STORM_SHRINK_PER_SECOND = 0.105 * WORLD_SCALE;
const PLAYER_BOUNDARY = 106 * WORLD_SCALE;

const DEFAULT_ZONES = [
  { id: 'neon-harbor', name: 'Neon Harbor', detail: 'Coastline · cover and containers', x: -55 * WORLD_SCALE, z: -34 * WORLD_SCALE },
  { id: 'dusty-ridge', name: 'Dusty Ridge', detail: 'High ground · open sightlines', x: 54 * WORLD_SCALE, z: -36 * WORLD_SCALE },
  { id: 'pine-flats', name: 'Pine Flats', detail: 'Forest edge · scattered cabins', x: -48 * WORLD_SCALE, z: 52 * WORLD_SCALE },
  { id: 'relay-station', name: 'Relay Station', detail: 'Central tech site · quick rotations', x: 48 * WORLD_SCALE, z: 48 * WORLD_SCALE },
  { id: 'crater-camp', name: 'Crater Camp', detail: 'Central basin · balanced drop', x: 0, z: 5 * WORLD_SCALE }
];

const SIDE_OUTPOSTS = [
  { name: 'Windbreak Farm', x: -1500, z: -1400 },
  { name: 'Sunset Quarry', x: 1450, z: -1350 },
  { name: 'Frostline Depot', x: -1550, z: 1320 },
  { name: 'Canyon Watch', x: 1540, z: 1300 },
  { name: 'Skywatch Tower', x: 0, z: -1850 },
  { name: 'Dune Outpost', x: 1900, z: 0 },
  { name: 'Mossy Ruins', x: -1900, z: 0 },
  { name: 'South Shore Camp', x: 0, z: 1900 }
];

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x91b9ca);
scene.fog = new THREE.Fog(0x91b9ca, 700, 4200);
const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.1, 6000);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

scene.add(new THREE.HemisphereLight(0xd9f2ff, 0x536c53, 1.6));
const sun = new THREE.DirectionalLight(0xfff2d5, 1.6);
sun.position.set(-45, 90, 55);
scene.add(sun);

const shared = {
  body: new THREE.CylinderGeometry(0.48, 0.55, 1.25, 7),
  head: new THREE.SphereGeometry(0.34, 8, 6),
  arm: new THREE.CylinderGeometry(0.13, 0.16, 0.82, 6),
  leg: new THREE.CylinderGeometry(0.18, 0.2, 0.7, 6),
  trunk: new THREE.CylinderGeometry(0.22, 0.28, 1.7, 6),
  tree: new THREE.ConeGeometry(1.3, 3.3, 6),
  rock: new THREE.DodecahedronGeometry(1, 0),
  pulse: new THREE.SphereGeometry(0.16, 7, 6)
};
const mat = (color, roughness = 0.9, emissive = 0x000000) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.02, emissive, emissiveIntensity: emissive ? 0.5 : 0 });
const mats = {
  island: mat(0x719b62), water: mat(0x2a6e8b), sand: mat(0xb8a477), trunk: mat(0x74513a), leaf: mat(0x397d61), leaf2: mat(0x5d9866),
  buildingA: mat(0x879aa5), buildingB: mat(0x6a7d91), buildingC: mat(0xa78e68), roof: mat(0x394e64), stone: mat(0x6d777b),
  zone: new THREE.MeshBasicMaterial({ color: 0x55dfff, transparent: true, opacity: 0.16, side: THREE.DoubleSide }),
  zoneEdge: new THREE.MeshBasicMaterial({ color: 0x83edff, transparent: true, opacity: 0.8 }),
  storm: new THREE.MeshBasicMaterial({ color: 0x9c6bff, transparent: true, opacity: 0.78 }),
  pulse: new THREE.MeshStandardMaterial({ color: 0x7defff, emissive: 0x30caff, emissiveIntensity: 2.4, roughness: 0.25 })
};

const DEFAULT_GRAPHICS_SETTINGS = {
  mesh: 'medium',
  foliage: 'medium',
  shadows: 'off',
  effects: 'low',
  textures: 'low',
  distance: 'medium',
  renderScale: 80,
  sensitivity: 100
};
const graphicsSettings = loadGraphicsSettings();
let activeTerrainTexture = null;
let settingsOpen = false;
const appliedGraphicsSettings = { mesh: null, foliage: null, shadows: null, effects: null, textures: null, distance: null, renderScale: null };

const avatars = new Map();
const scanRings = [];
const keys = Object.create(null);
let socket = null;
let onlineMode = false;
let playing = false;
let myId = null;
let playerName = 'Player';
let yaw = 0;
let pitch = 0.12;
let jumpVelocity = 0;
let localBots = [];
let localPlayer = null;
let localLastDeparture = 0;
let localMatchStart = 0;
let lastLocalStormDamage = 0;
let localInvasionShown = false;
let localResultShown = false;
let localAliveCount = 61;
let lastInputSend = 0;
let lastToastTimer = null;
let bannerTimer = null;
let worldReady = false;
let stormRadius = STORM_START_RADIUS;
let currentServerPlayers = [];
let waitingForDrop = false;

function addBox(x, y, z, sx, sy, sz, material, rotation = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material);
  mesh.position.set(x, y + sy / 2, z);
  mesh.rotation.y = rotation;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.shadowCaster = true;
  scene.add(mesh);
  return mesh;
}

function random(min, max) { return Math.random() * (max - min) + min; }

function loadGraphicsSettings() {
  try {
    const parsed = JSON.parse(localStorage.getItem('infiniteIslandGraphics') || '{}');
    const saved = parsed && typeof parsed === 'object' ? parsed : {};
    // Explicitly rebuild the settings object so obsolete saved fields (including FOV) are discarded.
    return {
      mesh: ['low', 'medium', 'high'].includes(saved.mesh) ? saved.mesh : DEFAULT_GRAPHICS_SETTINGS.mesh,
      foliage: ['off', 'low', 'medium', 'high'].includes(saved.foliage) ? saved.foliage : DEFAULT_GRAPHICS_SETTINGS.foliage,
      shadows: ['off', 'low', 'high'].includes(saved.shadows) ? saved.shadows : DEFAULT_GRAPHICS_SETTINGS.shadows,
      effects: ['off', 'low', 'high'].includes(saved.effects) ? saved.effects : DEFAULT_GRAPHICS_SETTINGS.effects,
      textures: ['off', 'low', 'high'].includes(saved.textures) ? saved.textures : DEFAULT_GRAPHICS_SETTINGS.textures,
      distance: ['low', 'medium', 'high'].includes(saved.distance) ? saved.distance : DEFAULT_GRAPHICS_SETTINGS.distance,
      renderScale: clampSetting(saved.renderScale, 50, 100, DEFAULT_GRAPHICS_SETTINGS.renderScale),
      sensitivity: clampSetting(saved.sensitivity, 50, 200, DEFAULT_GRAPHICS_SETTINGS.sensitivity)
    };
  } catch {
    return { ...DEFAULT_GRAPHICS_SETTINGS };
  }
}

function clampSetting(value, min, max, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
}

function saveGraphicsSettings() {
  try { localStorage.setItem('infiniteIslandGraphics', JSON.stringify(graphicsSettings)); }
  catch { /* settings still work for this session when storage is unavailable */ }
}

function createTerrainTexture(size) {
  const canvasTextureSource = document.createElement('canvas');
  canvasTextureSource.width = size;
  canvasTextureSource.height = size;
  const context = canvasTextureSource.getContext('2d');
  context.fillStyle = '#719b62';
  context.fillRect(0, 0, size, size);

  // Procedural, tile-free grass and soil variation. No external image assets are required.
  const patchCount = Math.round(size * size / 170);
  for (let i = 0; i < patchCount; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const radius = random(Math.max(1, size / 420), Math.max(2, size / 85));
    context.globalAlpha = random(0.025, 0.13);
    context.fillStyle = Math.random() > 0.52 ? '#d0c889' : '#315f45';
    context.beginPath();
    context.ellipse(x, y, radius * random(0.7, 1.7), radius, random(0, Math.PI), 0, Math.PI * 2);
    context.fill();
  }
  context.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(canvasTextureSource);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = graphicsSettings.textures === 'high' ? renderer.capabilities.getMaxAnisotropy() : 1;
  return texture;
}

function addRoadBetween(x1, z1, x2, z2, material, width = 8) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const length = Math.hypot(dx, dz);
  const road = new THREE.Mesh(new THREE.BoxGeometry(width, 0.045, length), material);
  road.position.set((x1 + x2) / 2, -0.105, (z1 + z2) / 2);
  road.rotation.y = Math.atan2(dx, dz);
  scene.add(road);
}

function buildInstancedNature() {
  // Thousands of low-poly trees are batched into only two draw calls.
  // This keeps the much larger island reasonably light on integrated GPUs.
  const treeCount = 12000;
  const trunkInstances = new THREE.InstancedMesh(shared.trunk, mats.trunk, treeCount);
  const crownInstances = new THREE.InstancedMesh(shared.tree, mats.leaf, treeCount);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  let placed = 0;
  while (placed < treeCount) {
    const angle = random(0, Math.PI * 2);
    const radius = Math.sqrt(random(330 * 330, (ISLAND_RADIUS - 180) ** 2));
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const nearMajor = DEFAULT_ZONES.some(zone => Math.hypot(x - zone.x, z - zone.z) < 210);
    const nearMinor = SIDE_OUTPOSTS.some(point => Math.hypot(x - point.x, z - point.z) < 135);
    if (nearMajor || nearMinor) continue;

    const scale = random(0.8, 1.45);
    dummy.position.set(x, 0.85 * scale, z);
    dummy.rotation.set(0, random(0, Math.PI * 2), 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    trunkInstances.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(x, 2.65 * scale, z);
    dummy.updateMatrix();
    crownInstances.setMatrixAt(placed, dummy.matrix);
    color.setHSL(random(0.29, 0.39), random(0.25, 0.48), random(0.25, 0.38));
    crownInstances.setColorAt(placed, color);
    placed++;
  }
  trunkInstances.instanceMatrix.needsUpdate = true;
  crownInstances.instanceMatrix.needsUpdate = true;
  if (crownInstances.instanceColor) crownInstances.instanceColor.needsUpdate = true;
  scene.add(trunkInstances, crownInstances);

  const rockCount = 1800;
  const rocks = new THREE.InstancedMesh(shared.rock, mats.stone, rockCount);
  for (let i = 0; i < rockCount; i++) {
    const angle = random(0, Math.PI * 2);
    const radius = random(300, ISLAND_RADIUS - 70);
    const scale = random(0.5, 1.35);
    dummy.position.set(Math.cos(angle) * radius, 0.4 * scale, Math.sin(angle) * radius);
    dummy.rotation.set(random(0, 1), random(0, 3), random(0, 1));
    dummy.scale.set(scale * random(0.7, 1.5), scale * random(0.45, 0.85), scale);
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
  }
  rocks.instanceMatrix.needsUpdate = true;
  scene.add(rocks);
  scene.userData.natureInstances = { trunkInstances, crownInstances, rocks };
}

function buildSideOutposts(roadMaterial) {
  const outpostMaterials = [mats.buildingA, mats.buildingB, mats.buildingC];
  SIDE_OUTPOSTS.forEach((point, index) => {
    const base = outpostMaterials[index % outpostMaterials.length];
    for (let i = 0; i < 3; i++) {
      const angle = (i / 3) * Math.PI * 2 + index * 0.31;
      const distance = 13 + (i % 2) * 5;
      const x = point.x + Math.cos(angle) * distance;
      const z = point.z + Math.sin(angle) * distance;
      const width = random(7, 11);
      const depth = random(7, 10);
      const height = random(4, 8);
      addBox(x, -0.12, z, width, height, depth, base, random(0, Math.PI));
      addBox(x, height - 0.1, z, width + 0.7, 0.4, depth + 0.7, mats.roof, random(0, Math.PI));
    }
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.1, 15, 6), mat(index % 2 ? 0xffc879 : 0x82eaff, 0.35, index % 2 ? 0x8a4b13 : 0x164c73));
    mast.position.set(point.x, 7.5, point.z);
    scene.add(mast);
    addRoadBetween(0, 0, point.x, point.z, roadMaterial, 7);
  });
}

function addZone(zone, index) {
  const pad = new THREE.Mesh(new THREE.CircleGeometry(12, 28), mats.zone);
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(zone.x, 0.045, zone.z);
  scene.add(pad);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(11.6, 0.18, 4, 40), mats.zoneEdge);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(zone.x, 0.16, zone.z);
  scene.add(ring);
  // Small landmark tower makes each drop area easy to spot from the air.
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 5.5, 6), mat(index % 2 ? 0x8adfff : 0xffc879, 0.3, index % 2 ? 0x248aff : 0xff9f30));
  beacon.position.set(zone.x, 2.8, zone.z);
  scene.add(beacon);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 6), mats.pulse);
  cap.position.set(zone.x, 5.8, zone.z);
  scene.add(cap);
}

function buildWorld() {
  if (worldReady) return;
  worldReady = true;

  // The island is now 20x wider than the original prototype.
  const water = new THREE.Mesh(new THREE.PlaneGeometry(5600, 5600), mats.water);
  water.rotation.x = -Math.PI / 2;
  water.position.y = -1.25;
  scene.add(water);

  const island = new THREE.Mesh(new THREE.CircleGeometry(ISLAND_RADIUS, 128), mats.island);
  island.rotation.x = -Math.PI / 2;
  island.position.y = -0.2;
  island.receiveShadow = true;
  scene.add(island);
  const beach = new THREE.Mesh(new THREE.RingGeometry(ISLAND_RADIUS - 160, ISLAND_RADIUS, 128), mats.sand);
  beach.rotation.x = -Math.PI / 2;
  beach.position.y = -0.12;
  beach.receiveShadow = true;
  scene.add(beach);

  // Long dirt routes connect the main settlements and remote outposts.
  const roadMaterial = mat(0x9b987e);
  const majorRoadPoints = DEFAULT_ZONES.filter(zone => zone.id !== 'crater-camp');
  for (const zone of majorRoadPoints) addRoadBetween(0, 0, zone.x, zone.z, roadMaterial, 9);
  addRoadBetween(-ISLAND_RADIUS * 0.78, 0, ISLAND_RADIUS * 0.78, 0, roadMaterial, 7);
  addRoadBetween(0, -ISLAND_RADIUS * 0.78, 0, ISLAND_RADIUS * 0.78, roadMaterial, 7);

  // Five large settlements retain the original landing-zone names.
  const clusters = DEFAULT_ZONES.map((zone, index) => ({
    x: zone.x, z: zone.z,
    mat: [mats.buildingA, mats.buildingB, mats.buildingC, mats.buildingA, mats.buildingB][index]
  }));
  for (const c of clusters) {
    for (let i = 0; i < 6; i++) {
      const px = c.x + random(-24, 24);
      const pz = c.z + random(-22, 22);
      const w = random(7, 13);
      const h = random(4, 10);
      const d = random(7, 12);
      addBox(px, -0.15, pz, w, h, d, c.mat, random(0, Math.PI));
      addBox(px, h - 0.12, pz, w + 0.7, 0.45, d + 0.7, mats.roof, random(0, Math.PI));
      if (Math.random() > 0.35) addBox(px + random(-2, 2), 0.4, pz + d / 2 + 0.05, 1.3, 1.8, 0.14, mat(0x48c5e8, 0.35, 0x164c73));
    }
    for (let i = 0; i < 8; i++) {
      addBox(c.x + random(-30, 30), -0.1, c.z + random(-30, 30), 2.2, 1.6, 2.2, mats.roof, random(0, 2));
    }
  }

  buildSideOutposts(roadMaterial);
  buildInstancedNature();

  DEFAULT_ZONES.forEach(addZone);
  const storm = new THREE.Mesh(new THREE.TorusGeometry(1, 0.75, 5, 128), mats.storm);
  storm.rotation.x = Math.PI / 2;
  storm.position.y = 0.26;
  storm.name = 'storm-ring';
  scene.add(storm);
  scene.userData.stormRing = storm;
}

function applyGraphicsSettings() {
  if (appliedGraphicsSettings.mesh !== graphicsSettings.mesh) {
    const rockCounts = { low: 400, medium: 950, high: 1800 }[graphicsSettings.mesh];
    const nature = scene.userData.natureInstances;
    if (nature) nature.rocks.count = rockCounts;
    appliedGraphicsSettings.mesh = graphicsSettings.mesh;
  }

  // Foliage is independently adjustable from rock/world mesh detail.
  if (appliedGraphicsSettings.foliage !== graphicsSettings.foliage) {
    const foliageCounts = { off: 0, low: 2600, medium: 6800, high: 12000 };
    const treeCount = foliageCounts[graphicsSettings.foliage];
    const nature = scene.userData.natureInstances;
    if (nature) {
      nature.trunkInstances.count = treeCount;
      nature.crownInstances.count = treeCount;
    }
    appliedGraphicsSettings.foliage = graphicsSettings.foliage;
  }

  // Effects control scanner pulse waves and the storm-ring shimmer.
  if (appliedGraphicsSettings.effects !== graphicsSettings.effects) {
    const stormRing = scene.userData.stormRing;
    if (stormRing) {
      stormRing.material.opacity = graphicsSettings.effects === 'off' ? 0.48 : 0.68;
    }
    appliedGraphicsSettings.effects = graphicsSettings.effects;
  }

  // Directional shadow maps. Tree/rock shadow casting is reserved for High to
  // avoid an excessive shadow pass on integrated graphics.
  if (appliedGraphicsSettings.shadows !== graphicsSettings.shadows) {
    const shadowsEnabled = graphicsSettings.shadows !== 'off';
    renderer.shadowMap.enabled = shadowsEnabled;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    sun.castShadow = shadowsEnabled;
    const shadowResolution = graphicsSettings.shadows === 'high' ? 2048 : 512;
    sun.shadow.mapSize.set(shadowResolution, shadowResolution);
    sun.shadow.camera.left = -2500;
    sun.shadow.camera.right = 2500;
    sun.shadow.camera.top = 2500;
    sun.shadow.camera.bottom = -2500;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 9000;
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -0.00018;
    sun.shadow.normalBias = 0.025;
    sun.shadow.radius = graphicsSettings.shadows === 'high' ? 3 : 1;
    const nature = scene.userData.natureInstances;
    if (nature) {
      const natureCastsShadows = graphicsSettings.shadows === 'high';
      nature.trunkInstances.castShadow = natureCastsShadows;
      nature.crownInstances.castShadow = natureCastsShadows;
      nature.rocks.castShadow = natureCastsShadows;
    }
    scene.traverse((object) => {
      if (object.isMesh && !object.isInstancedMesh) {
        object.castShadow = shadowsEnabled && object.userData.shadowCaster === true;
        if (object !== scene.userData.stormRing) object.receiveShadow = shadowsEnabled;
      }
    });
    appliedGraphicsSettings.shadows = graphicsSettings.shadows;
  }

  // The terrain gets a generated texture at the chosen resolution.
  if (appliedGraphicsSettings.textures !== graphicsSettings.textures) {
    if (activeTerrainTexture) {
      activeTerrainTexture.dispose();
      activeTerrainTexture = null;
    }
    if (graphicsSettings.textures === 'off') {
      mats.island.map = null;
      mats.island.color.setHex(0x719b62);
    } else {
      const textureSize = graphicsSettings.textures === 'high' ? 1024 : 256;
      activeTerrainTexture = createTerrainTexture(textureSize);
      mats.island.map = activeTerrainTexture;
      mats.island.color.setHex(0xffffff);
    }
    mats.island.needsUpdate = true;
    appliedGraphicsSettings.textures = graphicsSettings.textures;
  }

  let projectionChanged = false;
  if (appliedGraphicsSettings.distance !== graphicsSettings.distance) {
    const distanceSettings = {
      low: { near: 300, far: 2200, camera: 3200 },
      medium: { near: 700, far: 4200, camera: 6000 },
      high: { near: 1050, far: 6500, camera: 8500 }
    }[graphicsSettings.distance];
    scene.fog.near = distanceSettings.near;
    scene.fog.far = distanceSettings.far;
    camera.far = distanceSettings.camera;
    appliedGraphicsSettings.distance = graphicsSettings.distance;
    projectionChanged = true;
  }
  if (projectionChanged) camera.updateProjectionMatrix();
  if (appliedGraphicsSettings.renderScale !== graphicsSettings.renderScale) {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5) * (graphicsSettings.renderScale / 100));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    appliedGraphicsSettings.renderScale = graphicsSettings.renderScale;
  }
  syncSettingsControls();
}

function syncSettingsControls() {
  $('setting-mesh').value = graphicsSettings.mesh;
  $('setting-foliage').value = graphicsSettings.foliage;
  $('setting-shadows').value = graphicsSettings.shadows;
  $('setting-effects').value = graphicsSettings.effects;
  $('setting-textures').value = graphicsSettings.textures;
  $('setting-distance').value = graphicsSettings.distance;
  $('setting-render-scale').value = String(graphicsSettings.renderScale);
  $('setting-sensitivity').value = String(graphicsSettings.sensitivity);
  $('render-scale-value').textContent = `${graphicsSettings.renderScale}%`;
  $('sensitivity-value').textContent = `${graphicsSettings.sensitivity}%`;
}

function updateGraphicsSetting(name, value) {
  if (name === 'renderScale') value = clampSetting(value, 50, 100, DEFAULT_GRAPHICS_SETTINGS.renderScale);
  if (name === 'sensitivity') value = clampSetting(value, 50, 200, DEFAULT_GRAPHICS_SETTINGS.sensitivity);
  graphicsSettings[name] = value;
  saveGraphicsSettings();
  applyGraphicsSettings();
}

function openSettings() {
  settingsOpen = true;
  keys.KeyW = keys.KeyA = keys.KeyS = keys.KeyD = keys.Space = false;
  $('settings-screen').classList.remove('hidden');
  document.exitPointerLock?.();
  syncSettingsControls();
}

function closeSettings() {
  settingsOpen = false;
  $('settings-screen').classList.add('hidden');
  if (playing) showToast('Settings saved · click the game to resume.', 2200);
}

function colorMaterial(color) {
  try { return mat(new THREE.Color(color || '#65d9ff')); }
  catch { return mat(0x65d9ff); }
}

function createAvatar(data, isLocal = false) {
  const root = new THREE.Group();
  const bodyMat = colorMaterial(isLocal ? '#66e5ff' : data.color);
  const darkMat = mat(0x172b3d);
  const headMat = mat(0xe1b99a);
  const body = new THREE.Mesh(shared.body, bodyMat);
  body.position.y = 1.02;
  root.add(body);
  const head = new THREE.Mesh(shared.head, headMat);
  head.position.y = 1.88;
  root.add(head);
  const leftArm = new THREE.Mesh(shared.arm, bodyMat);
  leftArm.position.set(-0.59, 1.07, 0.02);
  leftArm.rotation.z = -0.22;
  root.add(leftArm);
  const rightArm = new THREE.Mesh(shared.arm, bodyMat);
  rightArm.position.set(0.59, 1.07, 0.02);
  rightArm.rotation.z = 0.22;
  root.add(rightArm);
  const leftLeg = new THREE.Mesh(shared.leg, darkMat);
  leftLeg.position.set(-0.24, 0.34, 0);
  root.add(leftLeg);
  const rightLeg = new THREE.Mesh(shared.leg, darkMat);
  rightLeg.position.set(0.24, 0.34, 0);
  root.add(rightLeg);
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.26), darkMat);
  pack.position.set(0, 1.12, -0.47);
  root.add(pack);
  if (isLocal || data.invader) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.14, 0.29), mats.pulse);
    stripe.position.set(0, 1.25, -0.48);
    root.add(stripe);
  }
  const canopy = new THREE.Group();
  const canopyMesh = new THREE.Mesh(new THREE.SphereGeometry(2.15, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x67dfff, side: THREE.DoubleSide, transparent: true, opacity: 0.84 }));
  canopyMesh.position.y = 5.2;
  canopy.add(canopyMesh);
  canopy.visible = Boolean(data.dropping);
  root.add(canopy);
  scene.add(root);
  return { root, canopy, data: { ...data }, target: new THREE.Vector3(data.x || 0, data.y || 0, data.z || 0), isLocal };
}

function removeAvatar(id) {
  const avatar = avatars.get(id);
  if (!avatar) return;
  scene.remove(avatar.root);
  avatars.delete(id);
}

function syncAvatar(data) {
  let avatar = avatars.get(data.id);
  if (!avatar) {
    avatar = createAvatar(data, data.id === myId);
    avatars.set(data.id, avatar);
  }
  avatar.data = { ...avatar.data, ...data };
  avatar.target.set(data.x, data.y, data.z);
  avatar.canopy.visible = Boolean(data.dropping);
  if (!data.alive) removeAvatar(data.id);
}

function addScanRing(x, z) {
  if (graphicsSettings.effects === 'off') return;
  const waves = graphicsSettings.effects === 'high'
    ? [{ delay: 0, color: 0x80efff }, { delay: 0.12, color: 0xa5f4ff }, { delay: 0.24, color: 0x63bfff }]
    : [{ delay: 0, color: 0x80efff }];
  for (const wave of waves) {
    const geometry = new THREE.TorusGeometry(1, 0.055, 4, 42);
    const material = new THREE.MeshBasicMaterial({ color: wave.color, transparent: true, opacity: 0.88 });
    const ring = new THREE.Mesh(geometry, material);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(x, 0.35, z);
    ring.scale.setScalar(0.2);
    scene.add(ring);
    scanRings.push({ mesh: ring, age: -wave.delay, duration: 0.85 });
  }
}

function showToast(message, duration = 2600) {
  toast.textContent = message;
  toast.classList.remove('hidden');
  if (lastToastTimer) clearTimeout(lastToastTimer);
  lastToastTimer = setTimeout(() => toast.classList.add('hidden'), duration);
}

function addFeed(message) {
  const line = document.createElement('div');
  line.className = 'feed-line';
  line.textContent = message.replace(/<\/?b>/g, '');
  $('kill-feed').prepend(line);
  while ($('kill-feed').children.length > 4) $('kill-feed').lastElementChild.remove();
  setTimeout(() => line.remove(), 6500);
}

function showInvasionBanner() {
  eventBanner.classList.remove('hidden');
  if (bannerTimer) clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => eventBanner.classList.add('hidden'), 8500);
}

function showDropChoice(zones = DEFAULT_ZONES) {
  waitingForDrop = true;
  zoneOptions.replaceChildren();
  for (const zone of zones) {
    const button = document.createElement('button');
    button.className = 'zone-button';
    button.innerHTML = `<strong>${escapeHtml(zone.name)}</strong><span>${escapeHtml(zone.detail || 'Choose this landing area')}</span>`;
    button.addEventListener('click', () => {
      waitingForDrop = false;
      dropScreen.classList.add('hidden');
      if (onlineMode) send({ type: 'choose_drop', zoneId: zone.id });
      else startLocalDrop(zone);
    });
    zoneOptions.append(button);
  }
  dropScreen.classList.remove('hidden');
  document.exitPointerLock?.();
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function updateHud(alive, health, storm = stormRadius) {
  $('alive-count').textContent = String(alive);
  $('health-number').textContent = String(Math.max(0, Math.round(health)));
  $('health-fill').style.width = `${Math.max(0, Math.min(100, health))}%`;
  $('storm-label').textContent = `${Math.round((storm / STORM_START_RADIUS) * 100)}%`;
}

function setGameVisible(modeText) {
  playing = true;
  menuScreen.classList.add('hidden');
  endScreen.classList.add('hidden');
  topHud.classList.remove('hidden');
  bottomHud.classList.remove('hidden');
  crosshair.classList.remove('hidden');
  $('connection-label').textContent = modeText;
}

function normaliseServerUrl(value) {
  let url = value.trim();
  if (!url) return '';
  if (url.startsWith('https://')) url = `wss://${url.slice(8)}`;
  else if (url.startsWith('http://')) url = `ws://${url.slice(7)}`;
  else if (!/^wss?:\/\//i.test(url)) url = `${location.protocol === 'https:' ? 'wss://' : 'ws://'}${url}`;
  return url.replace(/\/$/, '');
}

function send(payload) {
  if (socket && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(payload));
}

function startOnline() {
  const url = normaliseServerUrl($('server-url').value);
  if (!url) {
    menuStatus.textContent = 'Enter your WebSocket server URL first, or use Practice with Bots.';
    return;
  }
  try { localStorage.setItem('infiniteIslandServer', url); } catch { /* storage is optional */ }
  playerName = $('player-name').value.trim().slice(0, 16) || 'Player';
  menuStatus.textContent = 'Connecting to the island server…';
  const playButton = $('play-online');
  playButton.disabled = true;
  socket = new WebSocket(url);
  socket.addEventListener('open', () => {
    send({ type: 'join', name: playerName });
  });
  socket.addEventListener('message', (event) => {
    let message;
    try { message = JSON.parse(event.data); } catch { return; }
    handleServerMessage(message);
  });
  socket.addEventListener('error', () => {
    menuStatus.textContent = 'Could not connect. Check the server URL and make sure the server is running.';
    playButton.disabled = false;
  });
  socket.addEventListener('close', (event) => {
    playButton.disabled = false;
    if (playing && event.code !== 1000) showToast('Connection to the server was lost.');
    if (!playing) menuStatus.textContent = `Server connection closed (${event.reason || event.code}).`;
  });
}

function handleServerMessage(message) {
  switch (message.type) {
    case 'welcome':
      onlineMode = true;
      myId = message.id;
      stormRadius = message.stormRadius || STORM_START_RADIUS;
      setGameVisible('ONLINE');
      menuStatus.textContent = 'Connected.';
      showToast(message.invader ? 'Invasion slot reserved. Choose your landing zone.' : 'Joined the match.');
      if (message.invader) showDropChoice(message.zones || DEFAULT_ZONES);
      break;
    case 'state':
      onlineMode = true;
      stormRadius = message.stormRadius || stormRadius;
      currentServerPlayers = message.players || [];
      const incoming = new Set();
      for (const p of currentServerPlayers) {
        incoming.add(p.id);
        syncAvatar(p);
        if (p.id === myId) {
          localPlayer = { ...p };
          yaw = p.yaw;
          updateHud(message.aliveCount, p.health, stormRadius);
        }
      }
      for (const [id] of avatars) if (!incoming.has(id)) removeAvatar(id);
      if (!localPlayer) updateHud(message.aliveCount, 100, stormRadius);
      break;
    case 'invasion_event':
      showInvasionBanner();
      addFeed(`INFINITES ARE INVADING · ${message.aliveCount} LEFT`);
      showToast('Invasion phase is live. New players can now drop in.');
      break;
    case 'drop_select':
      showDropChoice(message.zones || DEFAULT_ZONES);
      break;
    case 'drop_started':
      showToast(`Dropping at ${message.zone}. Signal scanner ready.`);
      break;
    case 'landed':
      showToast(message.message || 'Landing complete.');
      break;
    case 'scan_fx':
      addScanRing(message.x, message.z);
      break;
    case 'scan_result':
      showToast(`Scanner found ${message.count} nearby signal${message.count === 1 ? '' : 's'}.`);
      break;
    case 'storm_damage':
      updateHud(Number($('alive-count').textContent), message.health ?? 0, stormRadius);
      break;
    case 'player_left':
      addFeed(`${message.name} departed · ${message.reason}`);
      break;
    case 'you_eliminated':
      document.exitPointerLock?.();
      showToast(`You left the match: ${message.reason}. You can spectate this match.`, 6000);
      break;
    case 'server_message':
      showToast(message.message);
      break;
    case 'match_over':
      $('end-title').textContent = message.winner === playerName ? 'VICTORY' : 'MATCH OVER';
      $('end-copy').textContent = `${message.winner} is the last player standing. The next match will start soon.`;
      endScreen.classList.remove('hidden');
      document.exitPointerLock?.();
      break;
    case 'match_reset':
      showToast('A new match is starting.');
      break;
    case 'match_started':
      showToast('New match started. Good luck.');
      break;
  }
}

function startPractice() {
  onlineMode = false;
  myId = 'local-player';
  playerName = $('player-name').value.trim().slice(0, 16) || 'Player';
  setGameVisible('PRACTICE');
  localPlayer = { id: myId, name: playerName, x: 0, y: 0, z: 0, yaw: 0, health: 100, alive: true, isBot: false, color: '#62e6ff' };
  localBots = [];
  for (let i = 0; i < 60; i++) {
    const angle = Math.random() * Math.PI * 2;
    const radius = random(440, 1880);
    localBots.push({
      id: `practice-bot-${i}`, name: `Bot_${String(i + 1).padStart(2, '0')}`,
      x: Math.cos(angle) * radius, y: 0, z: Math.sin(angle) * radius,
      yaw: random(0, Math.PI * 2), health: 100, alive: true, isBot: true,
      color: ['#ffb35c', '#d27cff', '#66d6b0', '#ff7d8f', '#88a9ff', '#e8d56b'][i % 6],
      tx: random(-1200, 1200), tz: random(-1200, 1200), speed: random(3.3, 5.0), nextAttack: 0
    });
  }
  avatars.clear();
  syncAvatar(localPlayer);
  for (const bot of localBots) syncAvatar(bot);
  localLastDeparture = performance.now();
  localMatchStart = localLastDeparture;
  lastLocalStormDamage = localLastDeparture;
  localInvasionShown = false;
  localResultShown = false;
  updateHud(61, 100, STORM_START_RADIUS);
  showToast('Practice match loaded. No server needed.');
}

function startLocalDrop(zone) {
  if (!localPlayer) return;
  localPlayer.x = zone.x + random(-5, 5);
  localPlayer.z = zone.z + random(-5, 5);
  localPlayer.y = 48;
  localPlayer.dropping = true;
  localPlayer.invader = true;
  syncAvatar(localPlayer);
  showToast(`Dropping at ${zone.name}. Signal scanner ready.`);
}

function processLocalBots(dt, now) {
  if (!localPlayer || !localPlayer.alive) return;
  const elapsed = (now - localMatchStart) / 1000;
  stormRadius = Math.max(STORM_END_RADIUS, STORM_START_RADIUS - elapsed * STORM_SHRINK_PER_SECOND);
  if (now - lastLocalStormDamage >= 1000) {
    lastLocalStormDamage = now;
    if (Math.hypot(localPlayer.x, localPlayer.z) > stormRadius) {
      localPlayer.health = Math.max(0, localPlayer.health - 5);
      if (localPlayer.health <= 0) {
        localPlayer.alive = false;
        showToast('You were caught outside the safe zone.', 4500);
        $('end-title').textContent = 'MATCH OVER';
        $('end-copy').textContent = 'The storm closed in. Try another run.';
        endScreen.classList.remove('hidden');
        localResultShown = true;
        document.exitPointerLock?.();
      }
    }
  }
  let aliveBots = 0;
  for (const bot of localBots) {
    if (!bot.alive) continue;
    aliveBots++;
    const dx = bot.tx - bot.x;
    const dz = bot.tz - bot.z;
    const distance = Math.hypot(dx, dz) || 1;
    if (distance < 4 || Math.random() < 0.003) {
      bot.tx = random(-1200, 1200);
      bot.tz = random(-1200, 1200);
    }
    bot.x += dx / distance * bot.speed * dt;
    bot.z += dz / distance * bot.speed * dt;
    bot.yaw = Math.atan2(dx, dz);
    const avatar = avatars.get(bot.id);
    if (avatar) {
      avatar.target.set(bot.x, bot.y, bot.z);
      avatar.data.yaw = bot.yaw;
    }
  }
  if (now - localLastDeparture > 2100 && aliveBots > 0) {
    localLastDeparture = now;
    const candidates = localBots.filter(b => b.alive);
    const victim = candidates[Math.floor(Math.random() * candidates.length)];
    if (victim) {
      if (Math.random() < 0.62 || candidates.length <= 5) {
        victim.alive = false;
        removeAvatar(victim.id);
        aliveBots--;
        addFeed(`${victim.name} departed · evacuation shuttle`);
      }
    }
  }
  localAliveCount = aliveBots + (localPlayer.alive ? 1 : 0);
  updateHud(localAliveCount, localPlayer.health, stormRadius);
  if (!localInvasionShown && localAliveCount <= 50 && localAliveCount >= 20) {
    localInvasionShown = true;
    showInvasionBanner();
    addFeed(`INFINITES ARE INVADING · ${localAliveCount} LEFT`);
    showToast('Invasion phase is live. Online players could now join as invaders.');
  }
  if (localAliveCount <= 1 && localPlayer.alive && !localResultShown) {
    localResultShown = true;
    $('end-title').textContent = 'VICTORY';
    $('end-copy').textContent = 'You were the last explorer on the island.';
    endScreen.classList.remove('hidden');
    document.exitPointerLock?.();
  }
}

function scanLocal() {
  if (!localPlayer || !localPlayer.alive) return;
  const nearby = localBots.filter(bot => bot.alive && Math.hypot(bot.x - localPlayer.x, bot.z - localPlayer.z) <= 32);
  addScanRing(localPlayer.x, localPlayer.z);
  showToast(`Scanner found ${nearby.length} nearby signal${nearby.length === 1 ? '' : 's'}.`);
}

function activateScanner() {
  if (!playing || waitingForDrop || !localPlayer?.alive) return;
  if (onlineMode) send({ type: 'scan' });
  else scanLocal();
}

function updateMovement(dt, now) {
  if (settingsOpen || !playing || !localPlayer || waitingForDrop || !localPlayer.alive) return;
  const forward = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  const strafe = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  const jump = Boolean(keys.Space);
  if (onlineMode) {
    if (now - lastInputSend > 50) {
      send({ type: 'input', forward, strafe, yaw, pitch, jump });
      lastInputSend = now;
    }
    return;
  }
  const magnitude = Math.hypot(forward, strafe) || 1;
  if (forward || strafe) {
    const f = forward / magnitude, s = strafe / magnitude;
    localPlayer.x += (Math.sin(yaw) * f + Math.cos(yaw) * s) * 9 * dt;
    localPlayer.z += (Math.cos(yaw) * f - Math.sin(yaw) * s) * 9 * dt;
  }
  const radius = Math.hypot(localPlayer.x, localPlayer.z);
  if (radius > PLAYER_BOUNDARY) { localPlayer.x *= PLAYER_BOUNDARY / radius; localPlayer.z *= PLAYER_BOUNDARY / radius; }
  if (jump && localPlayer.y <= 0.01) jumpVelocity = 6.8;
  jumpVelocity -= 17 * dt;
  localPlayer.y = Math.max(0, localPlayer.y + jumpVelocity * dt);
  if (localPlayer.y === 0) jumpVelocity = 0;
  const avatar = avatars.get(myId);
  if (avatar) {
    avatar.target.set(localPlayer.x, localPlayer.y, localPlayer.z);
    avatar.data.yaw = yaw;
  }
}

function updateCamera(dt) {
  const p = localPlayer || { x: 0, y: 0, z: 0 };
  const forwardX = Math.sin(yaw), forwardZ = Math.cos(yaw);
  const desired = new THREE.Vector3(
    p.x - forwardX * 7.6,
    p.y + 4.1 + Math.sin(pitch) * 2,
    p.z - forwardZ * 7.6
  );
  camera.position.lerp(desired, 1 - Math.pow(0.001, dt));
  const target = new THREE.Vector3(p.x + forwardX * 2.4, p.y + 1.35 + Math.sin(pitch) * 4.5, p.z + forwardZ * 2.4);
  camera.lookAt(target);
}

function updateVisuals(dt) {
  for (const avatar of avatars.values()) {
    avatar.root.position.lerp(avatar.target, 1 - Math.pow(0.001, dt));
    avatar.root.rotation.y = avatar.data.yaw || 0;
    avatar.canopy.visible = Boolean(avatar.data.dropping || avatar.data.y > 3);
    if (avatar.data.id !== myId && avatar.data.dropping) avatar.canopy.visible = true;
  }
  for (let i = scanRings.length - 1; i >= 0; i--) {
    const ring = scanRings[i];
    ring.age += dt;
    if (ring.age < 0) continue;
    const scale = 0.2 + ring.age * 44;
    ring.mesh.scale.set(scale, scale, 1);
    ring.mesh.material.opacity = Math.max(0, 0.88 * (1 - ring.age / ring.duration));
    if (ring.age >= ring.duration) {
      scene.remove(ring.mesh);
      ring.mesh.geometry.dispose();
      ring.mesh.material.dispose();
      scanRings.splice(i, 1);
    }
  }
  const ring = scene.userData.stormRing;
  if (ring) {
    ring.scale.set(stormRadius, stormRadius, 1);
    if (graphicsSettings.effects === 'high') ring.material.opacity = 0.58 + Math.sin(performance.now() * 0.0024) * 0.14;
    else if (graphicsSettings.effects === 'low') ring.material.opacity = 0.68;
    else ring.material.opacity = 0.48;
  }
}

function animate(nowMs) {
  requestAnimationFrame(animate);
  const now = nowMs / 1000;
  const dt = Math.min(0.05, Math.max(0.001, now - (animate.lastTime || now)));
  animate.lastTime = now;
  updateMovement(dt, nowMs);
  if (!onlineMode && playing && !settingsOpen) processLocalBots(dt, nowMs);
  if (onlineMode && localPlayer?.dropping) {
    // The server owns the drop movement; this just keeps the local HUD responsive.
  }
  updateCamera(dt);
  updateVisuals(dt);
  renderer.render(scene, camera);
}

$('play-online').addEventListener('click', startOnline);
$('play-practice').addEventListener('click', startPractice);
$('return-menu').addEventListener('click', () => window.location.reload());
$('open-settings').addEventListener('click', openSettings);
$('hud-open-settings').addEventListener('click', openSettings);
$('close-settings').addEventListener('click', closeSettings);
$('close-settings-bottom').addEventListener('click', closeSettings);
$('settings-screen').addEventListener('click', (event) => {
  if (event.target === $('settings-screen')) closeSettings();
});
$('reset-settings').addEventListener('click', () => {
  Object.assign(graphicsSettings, DEFAULT_GRAPHICS_SETTINGS);
  saveGraphicsSettings();
  applyGraphicsSettings();
  showToast('Graphics settings reset to defaults.');
});
$('setting-mesh').addEventListener('change', (event) => updateGraphicsSetting('mesh', event.target.value));
$('setting-foliage').addEventListener('change', (event) => updateGraphicsSetting('foliage', event.target.value));
$('setting-shadows').addEventListener('change', (event) => updateGraphicsSetting('shadows', event.target.value));
$('setting-effects').addEventListener('change', (event) => updateGraphicsSetting('effects', event.target.value));
$('setting-textures').addEventListener('change', (event) => updateGraphicsSetting('textures', event.target.value));
$('setting-distance').addEventListener('change', (event) => updateGraphicsSetting('distance', event.target.value));
$('setting-render-scale').addEventListener('input', (event) => updateGraphicsSetting('renderScale', event.target.value));
$('setting-sensitivity').addEventListener('input', (event) => updateGraphicsSetting('sensitivity', event.target.value));

try {
  const saved = localStorage.getItem('infiniteIslandServer');
  if (saved) $('server-url').value = saved;
} catch { /* storage is optional */ }

window.addEventListener('keydown', (event) => {
  if (settingsOpen) {
    if (event.code === 'Escape') closeSettings();
    return;
  }
  if (event.code === 'KeyP' && playing && !event.repeat) { openSettings(); return; }
  keys[event.code] = true;
  if (event.code === 'KeyE' && !event.repeat) activateScanner();
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
});
window.addEventListener('keyup', (event) => { keys[event.code] = false; });
canvas.addEventListener('click', () => {
  if (!playing || waitingForDrop) return;
  if (settingsOpen) return;
  if (document.pointerLockElement !== canvas) {
    canvas.requestPointerLock?.();
    return;
  }
});
document.addEventListener('mousemove', (event) => {
  if (document.pointerLockElement !== canvas || !playing || waitingForDrop || settingsOpen) return;
  const sensitivity = graphicsSettings.sensitivity / 100;
  yaw -= event.movementX * 0.0025 * sensitivity;
  pitch = Math.max(-0.12, Math.min(0.65, pitch + event.movementY * 0.0018 * sensitivity));
});
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement === canvas) showToast('Mouse locked · press ESC to release', 1600);
});
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5) * (graphicsSettings.renderScale / 100));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
});

buildWorld();
applyGraphicsSettings();
requestAnimationFrame(animate);
