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
scene.background = new THREE.Color(0x8bc9ed);
scene.fog = new THREE.Fog(0x9bcbe2, 900, 5600);
const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.1, 9000);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.16;

scene.add(new THREE.HemisphereLight(0xdaf5ff, 0x536a45, 1.8));
const sun = new THREE.DirectionalLight(0xfff1cf, 2.25);
sun.position.set(-950, 1450, 820);
sun.target.position.set(0, 0, 0);
sun.castShadow = false;
scene.add(sun, sun.target);
const fillLight = new THREE.DirectionalLight(0x9acbff, 0.48);
fillLight.position.set(900, 500, -950);
scene.add(fillLight);

const shared = {
  body: new THREE.CapsuleGeometry(0.43, 0.72, 4, 8),
  head: new THREE.SphereGeometry(0.34, 12, 8),
  arm: new THREE.CapsuleGeometry(0.15, 0.52, 3, 6),
  leg: new THREE.CapsuleGeometry(0.19, 0.48, 3, 7),
  trunk: new THREE.CylinderGeometry(0.22, 0.3, 1.85, 7),
  tree: new THREE.ConeGeometry(1.55, 2.9, 7),
  treeUpper: new THREE.ConeGeometry(1.18, 2.35, 7),
  rock: new THREE.DodecahedronGeometry(1, 0),
  pulse: new THREE.SphereGeometry(0.16, 8, 7),
  visor: new THREE.SphereGeometry(0.285, 12, 8, 0, Math.PI * 2, 0.28, 0.86)
};
const mat = (color, roughness = 0.9, emissive = 0x000000) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.025, emissive, emissiveIntensity: emissive ? 0.65 : 0, flatShading: true });
const mats = {
  island: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, vertexColors: true, flatShading: true }),
  water: new THREE.MeshStandardMaterial({ color: 0x247fa8, roughness: 0.3, metalness: 0.12, flatShading: true }),
  sand: mat(0xe0c48a), trunk: mat(0x76503a), leaf: mat(0x2e7544), leaf2: mat(0x5b9b49),
  buildingA: mat(0xf0ca8b), buildingB: mat(0x8bd1d0), buildingC: mat(0xf0a36b), roof: mat(0x344b69), stone: mat(0x788b8d),
  asphalt: mat(0x454f58), roadEdge: mat(0xc8c7ac), window: new THREE.MeshStandardMaterial({ color: 0x8ee4f3, roughness: 0.22, metalness: 0.18, emissive: 0x246477, emissiveIntensity: 0.3 }),
  metalBlue: mat(0x398cb9, 0.55), metalRed: mat(0xc85e4e, 0.55), metalYellow: mat(0xe3b64d, 0.55),
  houseDetails: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.82, flatShading: true }),
  hillA: mat(0x63845a), hillB: mat(0x78955c), hillRock: mat(0x858d7f),
  zone: new THREE.MeshBasicMaterial({ color: 0x55dfff, transparent: true, opacity: 0.12, side: THREE.DoubleSide }),
  zoneEdge: new THREE.MeshBasicMaterial({ color: 0x9ff5ff, transparent: true, opacity: 0.95 }),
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
let aiming = false;
let reloadingUntil = 0;
let lastShotAt = 0;
let localAmmo = 24;
let localReserve = 96;
let localVelocity = new THREE.Vector3();
let localSlideUntil = 0;
let localSlideDirection = new THREE.Vector3();
let lootObjects = [];
let tracerEffects = [];
let hitFlashUntil = 0;
let localShield = 0;
let localMedkits = 1;
let battleBus = null;
let buildMode = false;
let buildType = 'wall';
let buildRotation = 0;
let buildMaterials = 100;
let buildPreview = null;
const buildPieces = new Map();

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
  context.fillStyle = '#ffffff';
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

function addRoadBetween(x1, z1, x2, z2, material = mats.asphalt, width = 11) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const length = Math.hypot(dx, dz);
  const angle = Math.atan2(dx, dz);
  const road = new THREE.Mesh(new THREE.BoxGeometry(width, 0.12, length), material);
  road.position.set((x1 + x2) / 2, 0.015, (z1 + z2) / 2);
  road.rotation.y = angle;
  road.receiveShadow = true;
  scene.add(road);
  for (const side of [-1, 1]) {
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.035, length), mats.roadEdge);
    edge.position.copy(road.position);
    edge.position.x += Math.cos(angle) * (width * 0.44) * side;
    edge.position.z -= Math.sin(angle) * (width * 0.44) * side;
    edge.rotation.y = angle;
    scene.add(edge);
  }
  const dashCount = Math.min(20, Math.floor(length / 130));
  for (let i = 0; i < dashCount; i++) {
    const t = (i + 0.5) / dashCount;
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.045, Math.min(13, length / (dashCount * 2.5))), mats.metalYellow);
    dash.position.set(x1 + dx * t, 0.09, z1 + dz * t);
    dash.rotation.y = angle;
    scene.add(dash);
  }
}

function addSkyAndClouds() {
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(8800, 32, 18),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      vertexShader: `varying vec3 vDir; void main(){ vDir=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `varying vec3 vDir; void main(){ float h=clamp(vDir.y*0.72+0.28,0.0,1.0); vec3 horizon=vec3(0.77,0.88,0.91); vec3 zenith=vec3(0.19,0.48,0.78); vec3 c=mix(horizon,zenith,pow(h,0.72)); gl_FragColor=vec4(c,1.0); }`
    })
  );
  sky.name = 'gradient-sky';
  scene.add(sky);
  const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(36, 20, 14), new THREE.MeshBasicMaterial({ color: 0xfff1c6 }));
  sunDisc.position.set(-2800, 1750, -3400);
  scene.add(sunDisc);
  const sunGlow = new THREE.Mesh(new THREE.SphereGeometry(68, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffe5aa, transparent: true, opacity: 0.16, depthWrite: false }));
  sunGlow.position.copy(sunDisc.position);
  scene.add(sunGlow);

  const cloudMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true, transparent: true, opacity: 0.88 });
  const puffGeometry = new THREE.IcosahedronGeometry(1, 1);
  const clouds = [];
  // A handful of instanced cloud banks keeps the sky detailed without hundreds of draw calls.
  for (let i = 0; i < 9; i++) {
    const count = 10 + Math.floor(Math.random() * 7);
    const bank = new THREE.InstancedMesh(puffGeometry, cloudMaterial, count);
    const dummy = new THREE.Object3D();
    for (let j = 0; j < count; j++) {
      dummy.position.set((j - count / 2) * random(10, 16), random(-4, 5), random(-11, 11));
      const size = random(12, 23);
      dummy.scale.set(size * 1.55, size * 0.72, size);
      dummy.rotation.y = random(0, Math.PI);
      dummy.updateMatrix();
      bank.setMatrixAt(j, dummy.matrix);
    }
    const a = random(0, Math.PI * 2), r = random(850, 3000);
    bank.position.set(Math.cos(a) * r, random(125, 245), Math.sin(a) * r);
    bank.userData.drift = random(1.2, 3.4);
    bank.instanceMatrix.needsUpdate = true;
    scene.add(bank); clouds.push(bank);
  }
  scene.userData.clouds = clouds;
}

function makeMergedColoredGeometry(parts) {
  const positions = [], normals = [], colors = [];
  for (const part of parts) {
    const geometry = part.geometry.clone();
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(...part.position),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...part.rotation)),
      new THREE.Vector3(...part.scale)
    );
    geometry.applyMatrix4(matrix);
    const flat = geometry.toNonIndexed();
    const pos = flat.attributes.position;
    const nor = flat.attributes.normal;
    const tint = new THREE.Color(part.color);
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      normals.push(nor.getX(i), nor.getY(i), nor.getZ(i));
      colors.push(tint.r, tint.g, tint.b);
    }
    geometry.dispose(); flat.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  merged.computeBoundingSphere();
  return merged;
}

function addDetailedHouse(x, z, palette, scale = 1, rotation = 0, style = 0) {
  const width = random(12, 17) * scale;
  const depth = random(11, 16) * scale;
  const height = random(7, 9) * scale;
  const wallColor = palette.color.getHex();
  const roofColors = [0x394b63, 0x8e5142, 0x4c5f56, 0x596b85];
  const roofColor = roofColors[style % roofColors.length];
  const parts = [];
  const addPart = (geometry, position, partScale, color, partRotation = [0, 0, 0]) => parts.push({ geometry, position, scale: partScale, color, rotation: partRotation });
  addPart(new THREE.BoxGeometry(width + 1.3 * scale, 0.7 * scale, depth + 1.3 * scale), [0, 0.1 * scale, 0], [1,1,1], 0x788b8d);
  addPart(new THREE.BoxGeometry(width, height, depth), [0, height / 2 + 0.42 * scale, 0], [1,1,1], wallColor);
  // Gable roof panels form one merged draw-call with the rest of the building.
  for (const side of [-1, 1]) addPart(new THREE.BoxGeometry(width * 0.61, 0.72 * scale, depth + 2 * scale), [0, height + 1.03 * scale, side * depth * 0.245], [1,1,1], roofColor, [side * 0.42, 0, 0]);
  addPart(new THREE.BoxGeometry(1.7 * scale, 2.7 * scale, 0.2 * scale), [0, 1.78 * scale, depth * 0.5 + 0.12 * scale], [1,1,1], 0x69452f);
  for (const side of [-1, 1]) {
    addPart(new THREE.BoxGeometry(2.35 * scale, 1.75 * scale, 0.22 * scale), [side * width * 0.29, height * 0.56, depth * 0.5 + 0.14 * scale], [1,1,1], 0xf0e6cd);
    addPart(new THREE.BoxGeometry(1.88 * scale, 1.32 * scale, 0.25 * scale), [side * width * 0.29, height * 0.56, depth * 0.5 + 0.19 * scale], [1,1,1], 0x79cfe0);
  }
  addPart(new THREE.BoxGeometry(width * 0.52, 0.35 * scale, 2.5 * scale), [0, 0.66 * scale, depth * 0.5 + 1.15 * scale], [1,1,1], 0x788b8d);
  const merged = makeMergedColoredGeometry(parts);
  const building = new THREE.Mesh(merged, mats.houseDetails);
  building.position.set(x, 0, z);
  building.rotation.y = rotation;
  building.castShadow = true;
  building.receiveShadow = true;
  building.userData.shadowCaster = true;
  scene.add(building);
  return { x, z, width, depth, height };
}

function addPOISign(name, x, z, color = '#ffd66f') {
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 512; signCanvas.height = 128;
  const ctx = signCanvas.getContext('2d');
  ctx.fillStyle = '#172c43'; ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = color; ctx.fillRect(0, 0, 14, 128);
  ctx.fillStyle = '#ffffff'; ctx.font = '900 42px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(name.toUpperCase().slice(0, 22), 268, 66);
  const tex = new THREE.CanvasTexture(signCanvas); tex.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Mesh(new THREE.BoxGeometry(25, 6.4, 0.65), mat(0x26394b));
  board.position.set(x, 13, z);
  scene.add(board);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(23.8, 5.4), new THREE.MeshBasicMaterial({ map: tex }));
  face.position.set(x, 13, z + 0.36);
  scene.add(face);
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.38, 10, 7), mat(0x657b89));
    post.position.set(x + side * 9, 5, z);
    scene.add(post);
  }
}

function buildInstancedNature() {
  const treeCount = 12000;
  const trunkInstances = new THREE.InstancedMesh(shared.trunk, mats.trunk, treeCount);
  const crownInstances = new THREE.InstancedMesh(shared.tree, mats.leaf, treeCount);
  const crownUpperInstances = new THREE.InstancedMesh(shared.treeUpper, mats.leaf2, treeCount);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  let placed = 0;
  while (placed < treeCount) {
    const angle = random(0, Math.PI * 2);
    const radius = Math.sqrt(random(330 * 330, (ISLAND_RADIUS - 180) ** 2));
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const nearMajor = DEFAULT_ZONES.some(zone => Math.hypot(x - zone.x, z - zone.z) < 260);
    const nearMinor = SIDE_OUTPOSTS.some(point => Math.hypot(x - point.x, z - point.z) < 165);
    if (nearMajor || nearMinor) continue;
    const scale = random(0.78, 1.5);
    const rotation = random(0, Math.PI * 2);
    dummy.position.set(x, 0.92 * scale, z);
    dummy.rotation.set(0, rotation, 0);
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    trunkInstances.setMatrixAt(placed, dummy.matrix);
    dummy.position.set(x, 2.72 * scale, z);
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    crownInstances.setMatrixAt(placed, dummy.matrix);
    dummy.position.set(x, 4.0 * scale, z);
    dummy.scale.set(scale * 0.82, scale * 0.82, scale * 0.82);
    dummy.updateMatrix();
    crownUpperInstances.setMatrixAt(placed, dummy.matrix);
    color.setHSL(random(0.25, 0.36), random(0.34, 0.58), random(0.25, 0.4));
    crownInstances.setColorAt(placed, color);
    color.setHSL(random(0.25, 0.37), random(0.32, 0.55), random(0.32, 0.48));
    crownUpperInstances.setColorAt(placed, color);
    placed++;
  }
  trunkInstances.instanceMatrix.needsUpdate = true;
  crownInstances.instanceMatrix.needsUpdate = true;
  crownUpperInstances.instanceMatrix.needsUpdate = true;
  if (crownInstances.instanceColor) crownInstances.instanceColor.needsUpdate = true;
  if (crownUpperInstances.instanceColor) crownUpperInstances.instanceColor.needsUpdate = true;
  scene.add(trunkInstances, crownInstances, crownUpperInstances);

  const rockCount = 1800;
  const rocks = new THREE.InstancedMesh(shared.rock, mats.stone, rockCount);
  for (let i = 0; i < rockCount; i++) {
    const angle = random(0, Math.PI * 2);
    const radius = random(300, ISLAND_RADIUS - 70);
    const scale = random(0.5, 1.65);
    dummy.position.set(Math.cos(angle) * radius, 0.45 * scale, Math.sin(angle) * radius);
    dummy.rotation.set(random(0, 1), random(0, 3), random(0, 1));
    dummy.scale.set(scale * random(0.7, 1.7), scale * random(0.45, 0.95), scale);
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
  }
  rocks.instanceMatrix.needsUpdate = true;
  scene.add(rocks);
  scene.userData.natureInstances = { trunkInstances, crownInstances, crownUpperInstances, rocks };

  // Larger landmark ridges are instanced into just two draw calls.
  const hillGeo = new THREE.DodecahedronGeometry(1, 1);
  const hills = new THREE.InstancedMesh(hillGeo, mats.hillA, 48);
  const hillTops = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), mats.hillRock, 16);
  for (let i = 0; i < 48; i++) {
    const angle = random(0, Math.PI * 2), radius = random(1050, 2110);
    const x = Math.cos(angle) * radius, z = Math.sin(angle) * radius;
    const dummy = new THREE.Object3D();
    const sx = random(55, 125), sy = random(28, 85), sz = random(60, 140);
    dummy.position.set(x, sy * 0.72, z); dummy.scale.set(sx, sy, sz); dummy.rotation.y = random(0, Math.PI * 2); dummy.updateMatrix();
    hills.setMatrixAt(i, dummy.matrix);
    const tint = new THREE.Color().setHSL(random(0.24,0.31), random(0.16,0.3), random(0.36,0.48));
    hills.setColorAt(i, tint);
    if (i % 3 === 0 && i / 3 < 16) {
      dummy.position.set(x + random(-18,18), sy * 1.15, z + random(-18,18));
      dummy.scale.set(sx * 0.42, sy * 0.42, sz * 0.4); dummy.updateMatrix();
      hillTops.setMatrixAt(i / 3, dummy.matrix);
    }
  }
  hills.instanceMatrix.needsUpdate = true; hillTops.instanceMatrix.needsUpdate = true;
  if (hills.instanceColor) hills.instanceColor.needsUpdate = true;
  scene.add(hills, hillTops);

}

function buildSideOutposts(roadMaterial) {
  const outpostMaterials = [mats.buildingA, mats.buildingB, mats.buildingC];
  SIDE_OUTPOSTS.forEach((point, index) => {
    const base = outpostMaterials[index % outpostMaterials.length];
    for (let i = 0; i < 2; i++) {
      const angle = (i / 2) * Math.PI * 2 + index * 0.31;
      const distance = 21 + (i % 2) * 9;
      const x = point.x + Math.cos(angle) * distance;
      const z = point.z + Math.sin(angle) * distance;
      addDetailedHouse(x, z, base, random(0.72, 0.92), random(0, Math.PI), index + i);
    }
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 24, 8), mat(index % 2 ? 0xffc879 : 0x82eaff, 0.35, index % 2 ? 0x8a4b13 : 0x164c73));
    mast.position.set(point.x, 12, point.z);
    scene.add(mast);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(2.4, 10, 8), mats.pulse);
    beacon.position.set(point.x, 25, point.z);
    scene.add(beacon);
    addRoadBetween(0, 0, point.x, point.z, roadMaterial, 8);
  });
}

function addZone(zone, index) {
  const pad = new THREE.Mesh(new THREE.CircleGeometry(19, 40), mats.zone);
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(zone.x, 0.07, zone.z);
  scene.add(pad);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(18.6, 0.42, 5, 56), mats.zoneEdge);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(zone.x, 0.19, zone.z);
  scene.add(ring);
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.55, 12, 8), mat(index % 2 ? 0x8adfff : 0xffc879, 0.3, index % 2 ? 0x248aff : 0xff9f30));
  beacon.position.set(zone.x, 6.2, zone.z);
  scene.add(beacon);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(1.05, 10, 8), mats.pulse);
  cap.position.set(zone.x, 12.5, zone.z);
  scene.add(cap);
  addPOISign(zone.name, zone.x, zone.z + 38, index % 2 ? '#72e9ff' : '#ffd66f');
}

const LOOT_LAYOUT = [
  { id: 'harbor-cache-a', x: -1163, z: -687, kind: 'ammo' },
  { id: 'harbor-cache-b', x: -1212, z: -755, kind: 'shield' },
  { id: 'ridge-cache-a', x: 1145, z: -812, kind: 'ammo' },
  { id: 'ridge-cache-b', x: 1202, z: -732, kind: 'heal' },
  { id: 'pine-cache-a', x: -1063, z: 1102, kind: 'ammo' },
  { id: 'pine-cache-b', x: -968, z: 1163, kind: 'shield' },
  { id: 'relay-cache-a', x: 1055, z: 967, kind: 'ammo' },
  { id: 'relay-cache-b', x: 968, z: 1157, kind: 'heal' },
  { id: 'crater-cache-a', x: 52, z: 60, kind: 'ammo' },
  { id: 'crater-cache-b', x: -62, z: 145, kind: 'shield' },
  { id: 'quarry-cache', x: 1450, z: -1350, kind: 'ammo' },
  { id: 'ruins-cache', x: -1900, z: 0, kind: 'heal' },
  { id: 'farm-wood-cache', x: -1500, z: -1400, kind: 'wood' },
  { id: 'depot-wood-cache', x: -1550, z: 1320, kind: 'wood' },
  { id: 'tower-wood-cache', x: 0, z: -1850, kind: 'wood' },
  { id: 'shore-wood-cache', x: 0, z: 1900, kind: 'wood' }
];

function buildLootCaches() {
  lootObjects = [];
  const lootMat = mat(0x26384a, 0.58, 0x101f2c);
  const trim = mat(0xf3c85d, 0.38, 0x6b4312);
  const glow = new THREE.MeshStandardMaterial({ color: 0x8aeaff, emissive: 0x20aaff, emissiveIntensity: 1.6, roughness: 0.25 });
  for (const item of LOOT_LAYOUT) {
    const group = new THREE.Group();
    group.position.set(item.x, 0, item.z);
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.15, 1.5), lootMat);
    base.position.y = 0.68; base.castShadow = true; base.receiveShadow = true; group.add(base);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.24, 1.58), trim);
    lid.position.y = 1.34; group.add(lid);
    for (const side of [-1, 1]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.13, 1.15, 1.59), trim);
      band.position.set(side * 0.75, 0.72, 0); group.add(band);
    }
    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.25, 0), glow);
    beacon.position.y = 1.85; group.add(beacon);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.055, 5, 28), new THREE.MeshBasicMaterial({ color: 0x64e9ff, transparent: true, opacity: 0.82 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.08; group.add(ring);
    scene.add(group);
    lootObjects.push({ ...item, mesh: group, ring, beacon, collected: false });
  }
}

function buildGeometryFor(type) {
  if (type === 'floor') return new THREE.BoxGeometry(7.4, 0.28, 7.4);
  if (type === 'ramp') return new THREE.BoxGeometry(7.4, 0.3, 8.2);
  return new THREE.BoxGeometry(7.4, 4.4, 0.28);
}

function applyBuildTransform(mesh, type, piece) {
  mesh.position.set(piece.x, type === 'wall' ? 2.2 : type === 'ramp' ? 1.75 : 0.14, piece.z);
  mesh.rotation.set(type === 'ramp' ? -0.48 : 0, piece.yaw || 0, 0);
}

function addBuildPiece(piece) {
  if (!piece || !piece.id || buildPieces.has(piece.id)) return;
  const material = mat(0xb98755, 0.9);
  const mesh = new THREE.Mesh(buildGeometryFor(piece.type), material);
  applyBuildTransform(mesh, piece.type, piece);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.buildPieceId = piece.id;
  mesh.userData.buildType = piece.type;
  scene.add(mesh);
  buildPieces.set(piece.id, mesh);
}

function syncBuildPieces(pieces) {
  if (!Array.isArray(pieces)) return;
  for (const piece of pieces) addBuildPiece(piece);
}

function getBuildPosition() {
  if (!localPlayer) return { x: 0, z: 0 };
  const distance = buildType === 'floor' ? 0 : 8.2;
  const x = localPlayer.x + Math.sin(yaw) * distance;
  const z = localPlayer.z + Math.cos(yaw) * distance;
  return { x: Math.round(x / 8) * 8, z: Math.round(z / 8) * 8 };
}

function updateBuildHud() {
  $('build-panel').classList.toggle('hidden', !buildMode);
  $('build-piece-name').textContent = buildType.toUpperCase();
  $('build-materials').textContent = String(buildMaterials);
}

function toggleBuildMode() {
  if (!playing || settingsOpen || waitingForDrop || !localPlayer?.alive || localPlayer.dropping) return;
  buildMode = !buildMode;
  aiming = false;
  $('crosshair').classList.toggle('aiming', false);
  updateBuildHud();
  showToast(buildMode ? 'Build mode · choose a piece and place it.' : 'Weapon mode · Pulse Rifle ready.', 1300);
  updateBuildPreview();
}

function cycleBuildType() {
  const types = ['wall', 'floor', 'ramp'];
  buildType = types[(types.indexOf(buildType) + 1) % types.length];
  updateBuildHud();
  updateBuildPreview(true);
}

function rotateBuildPiece() {
  buildRotation = (buildRotation + Math.PI / 2) % (Math.PI * 2);
  updateBuildPreview();
}

function updateBuildPreview(rebuild = false) {
  if (rebuild && buildPreview) {
    scene.remove(buildPreview);
    buildPreview.geometry.dispose();
    buildPreview.material.dispose();
    buildPreview = null;
  }
  if (!buildPreview) {
    buildPreview = new THREE.Mesh(buildGeometryFor(buildType), new THREE.MeshBasicMaterial({ color: 0x8ceaff, wireframe: true, transparent: true, opacity: 0.68, depthWrite: false }));
    scene.add(buildPreview);
  }
  if (!buildMode || !localPlayer || localPlayer.dropping) {
    buildPreview.visible = false;
    return;
  }
  buildPreview.visible = true;
  const position = getBuildPosition();
  applyBuildTransform(buildPreview, buildType, { ...position, yaw: yaw + buildRotation });
}

function placeBuildPiece() {
  if (!buildMode || !playing || waitingForDrop || !localPlayer?.alive || localPlayer.dropping) return;
  if (buildMaterials < 10) { showToast('Not enough wood · collect more materials.', 1100); return; }
  const position = getBuildPosition();
  const rotation = yaw + buildRotation;
  if (onlineMode) {
    send({ type: 'build', pieceType: buildType, rotation: buildRotation });
  } else {
    const piece = { id: `local-build-${Date.now()}-${Math.random()}`, type: buildType, x: position.x, y: 0, z: position.z, yaw: rotation };
    addBuildPiece(piece);
    buildMaterials -= 10;
    updateBuildHud();
  }
}

function buildBattleBus() {
  const bus = new THREE.Group();
  const bodyMat = mat(0x315f87, 0.55, 0x061b2c);
  const roofMat = mat(0xf2c65f, 0.55);
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x8de8f4, roughness: 0.16, metalness: 0.25, emissive: 0x1c607a, emissiveIntensity: 0.32 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(14, 5.2, 6.4), bodyMat);
  body.position.y = 0; bus.add(body);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(14.4, 0.55, 6.7), roofMat);
  roof.position.y = 2.65; bus.add(roof);
  for (let i = 0; i < 5; i++) {
    const window = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.8, 1.0), glassMat);
    window.position.set(-5.2 + i * 2.5, 0.7, 3.22); bus.add(window);
    const farWindow = window.clone(); farWindow.position.z = -3.22; bus.add(farWindow);
  }
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.4, 5.4), glassMat);
  windshield.position.set(7.05, 0.65, 0); bus.add(windshield);
  for (const x of [-4.6, 4.7]) for (const z of [-3.05, 3.05]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.48, 10), darkBusWheelMaterial());
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(x, -2.45, z); bus.add(wheel);
  }
  // Three large lift balloons and suspension cables make the airborne bus readable from below.
  const balloonMat = new THREE.MeshStandardMaterial({ color: 0x5fb6d5, roughness: 0.32, metalness: 0.1 });
  for (const [x, z, color] of [[-4.5, 0, 0x69c6e0], [0, 0, 0x7ed7e7], [4.5, 0, 0x5ba9d0]]) {
    const balloon = new THREE.Mesh(new THREE.SphereGeometry(3.8, 12, 9), new THREE.MeshStandardMaterial({ color, roughness: 0.35 }));
    balloon.position.set(x, 9.6, z); balloon.scale.set(1.05, 1.25, 1.0); bus.add(balloon);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 5.5, 5), roofMat);
    cable.position.set(x, 5.8, z); bus.add(cable);
  }
  const beacon = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.22, 0.22), new THREE.MeshBasicMaterial({ color: 0xffd86e }));
  beacon.position.set(0, 3.05, 0); bus.add(beacon);
  bus.position.set(-2600, 560, -240);
  bus.rotation.y = 0;
  bus.traverse(object => { if (object.isMesh) { object.castShadow = true; object.receiveShadow = true; } });
  scene.add(bus);
  battleBus = bus;
}

function darkBusWheelMaterial() { return mat(0x182430, 0.98); }

function buildWorld() {
  if (worldReady) return;
  worldReady = true;
  addSkyAndClouds();
  buildBattleBus();

  // Deep, reflective-looking ocean and a broad golden shoreline.
  const water = new THREE.Mesh(new THREE.PlaneGeometry(7600, 7600), mats.water);
  water.rotation.x = -Math.PI / 2;
  water.position.y = -2.15;
  scene.add(water);
  const waveLines = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const wave = new THREE.Mesh(new THREE.RingGeometry(ISLAND_RADIUS + 90 + i * 65, ISLAND_RADIUS + 92 + i * 65, 160), new THREE.MeshBasicMaterial({ color: 0x8cdbed, transparent: true, opacity: 0.13 - i * 0.015, side: THREE.DoubleSide }));
    wave.rotation.x = -Math.PI / 2;
    wave.position.y = -1.85 + i * 0.006;
    waveLines.add(wave);
  }
  scene.add(waveLines);

  const terrain = new THREE.PlaneGeometry(ISLAND_RADIUS * 2, ISLAND_RADIUS * 2, 176, 176);
  const positions = terrain.attributes.position;
  const colors = [];
  const color = new THREE.Color();
  const green = new THREE.Color();
  const dry = new THREE.Color(0.79, 0.68, 0.43);
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const z = -positions.getY(i);
    const radius = Math.hypot(x, z);
    const broad = Math.sin(x * 0.0031) * Math.cos(z * 0.0027);
    const fine = Math.sin((x + z) * 0.011) * Math.cos((x - z) * 0.009);
    const shoreFade = THREE.MathUtils.smoothstep(radius, ISLAND_RADIUS - 260, ISLAND_RADIUS - 20);
    green.setRGB(0.43 + broad * 0.035 + fine * 0.012, 0.59 + broad * 0.055 + fine * 0.02, 0.30 + fine * 0.018);
    color.copy(green).lerp(dry, shoreFade * 0.92);
    colors.push(color.r, color.g, color.b);
  }
  terrain.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const kept = [];
  const row = 177;
  for (let iy = 0; iy < 176; iy++) {
    for (let ix = 0; ix < 176; ix++) {
      const cx = (ix + 0.5) / 176 * 2 - 1;
      const cy = (iy + 0.5) / 176 * 2 - 1;
      if (Math.hypot(cx, cy) > 0.999) continue;
      const a = iy * row + ix, b = a + 1, c = a + row, d = c + 1;
      kept.push(a, c, b, b, c, d);
    }
  }
  terrain.setIndex(kept);
  terrain.rotateX(-Math.PI / 2);
  terrain.computeVertexNormals();
  const island = new THREE.Mesh(terrain, mats.island);
  island.position.y = -0.12;
  island.receiveShadow = true;
  scene.add(island);

  const beach = new THREE.Mesh(new THREE.RingGeometry(ISLAND_RADIUS - 120, ISLAND_RADIUS + 18, 180), mats.sand);
  beach.rotation.x = -Math.PI / 2;
  beach.position.y = -0.08;
  beach.receiveShadow = true;
  scene.add(beach);

  // Jagged low-poly sea cliffs add a clear shoreline silhouette.
  const cliffGeometry = new THREE.DodecahedronGeometry(1, 0);
  const cliffs = new THREE.InstancedMesh(cliffGeometry, mats.stone, 150);
  const cliffDummy = new THREE.Object3D();
  for (let i = 0; i < 150; i++) {
    const angle = (i / 150) * Math.PI * 2;
    const r = ISLAND_RADIUS - random(15, 65), scale = random(18, 38);
    cliffDummy.position.set(Math.cos(angle) * r, random(-1, 8), Math.sin(angle) * r);
    cliffDummy.scale.set(scale * 0.9, scale * random(0.8, 1.8), scale * 0.8);
    cliffDummy.rotation.set(random(-0.2,0.2), angle, random(-0.15,0.15));
    cliffDummy.updateMatrix(); cliffs.setMatrixAt(i, cliffDummy.matrix);
  }
  cliffs.instanceMatrix.needsUpdate = true;
  scene.add(cliffs);

  const majorRoadPoints = DEFAULT_ZONES.filter(zone => zone.id !== 'crater-camp');
  for (const zone of majorRoadPoints) addRoadBetween(0, 0, zone.x, zone.z, mats.asphalt, 12);
  addRoadBetween(-ISLAND_RADIUS * 0.78, 0, ISLAND_RADIUS * 0.78, 0, mats.asphalt, 10);
  addRoadBetween(0, -ISLAND_RADIUS * 0.78, 0, ISLAND_RADIUS * 0.78, mats.asphalt, 10);

  const palettes = [mats.buildingA, mats.buildingB, mats.buildingC, mats.buildingA, mats.buildingB];
  DEFAULT_ZONES.forEach((zone, index) => {
    const count = index === 4 ? 5 : 6;
    for (let i = 0; i < count; i++) {
      const angle = random(0, Math.PI * 2);
      const radius = random(26, 74);
      addDetailedHouse(zone.x + Math.cos(angle) * radius, zone.z + Math.sin(angle) * radius, palettes[index], random(0.82, 1.2), random(0, Math.PI), index + i);
    }
    // Colorful cargo containers, water tanks and satellite structures make each POI distinct.
    for (let j = 0; j < 5; j++) {
      const angle = j * Math.PI * 2 / 5 + index * 0.42;
      const x = zone.x + Math.cos(angle) * random(78, 105);
      const z = zone.z + Math.sin(angle) * random(78, 105);
      const containerMat = [mats.metalBlue, mats.metalRed, mats.metalYellow][(j + index) % 3];
      const container = new THREE.Mesh(new THREE.BoxGeometry(random(12, 18), 5.5, 7), containerMat);
      container.position.set(x, 2.75, z);
      container.rotation.y = random(0, Math.PI);
      scene.add(container);
    }
  });

  // A few high-contrast landmarks visible over the tree line.
  const relayBase = DEFAULT_ZONES.find(z => z.id === 'relay-station');
  const tower = new THREE.Group();
  const towerPole = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.2, 58, 8), mat(0x667e91));
  towerPole.position.y = 29; tower.add(towerPole);
  for (let y = 12; y <= 50; y += 12) {
    const cross = new THREE.Mesh(new THREE.BoxGeometry(26 - y * 0.18, 0.7, 0.7), mat(0xdbe8e7));
    cross.position.y = y; tower.add(cross);
  }
  const dish = new THREE.Mesh(new THREE.SphereGeometry(7, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xe4e8db, 0.4));
  dish.position.set(0, 55, 0); dish.rotation.x = Math.PI; tower.add(dish);
  tower.position.set(relayBase.x + 115, 0, relayBase.z - 55);
  scene.add(tower);

  const harbor = DEFAULT_ZONES.find(z => z.id === 'neon-harbor');
  const dock = new THREE.Mesh(new THREE.BoxGeometry(135, 2.4, 34), mat(0x80674e));
  dock.position.set(harbor.x - 110, 0.4, harbor.z - 35);
  scene.add(dock);
  for (let i = 0; i < 4; i++) {
    const piling = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2, 15, 7), mats.trunk);
    piling.position.set(harbor.x - 165 + i * 35, -5.3, harbor.z - 35);
    scene.add(piling);
  }

  buildSideOutposts(mats.asphalt);
  buildLootCaches();
  buildInstancedNature();
  DEFAULT_ZONES.forEach(addZone);

  const storm = new THREE.Mesh(new THREE.TorusGeometry(1, 0.004, 6, 180), mats.storm);
  storm.rotation.x = Math.PI / 2;
  storm.position.y = 0.42;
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
      nature.crownUpperInstances.count = treeCount;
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
      nature.crownUpperInstances.castShadow = natureCastsShadows;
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
      mats.island.color.setHex(0xffffff);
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
  // A compact procedural character rig. Pivots are independent so the model can
  // blend idle, locomotion, aim, jump, glide, slide and reload poses.
  const root = new THREE.Group();
  const suitMat = colorMaterial(isLocal ? '#39c9ed' : data.color);
  const darkMat = mat(0x202b3b, 0.8);
  const bootMat = mat(0x111a27, 0.72);
  const trimMat = mat(0xf0c66c, 0.48, 0x4b3008);
  const fabricMat = mat(0x3d5266, 0.96);
  const visorMat = new THREE.MeshStandardMaterial({ color: 0x173d5a, metalness: 0.62, roughness: 0.18, emissive: 0x0a4664, emissiveIntensity: 0.42 });
  const glowMat = new THREE.MeshStandardMaterial({ color: 0x73eaff, emissive: 0x2cb9ee, emissiveIntensity: 1.8, roughness: 0.3 });
  const add = (parent, geometry, material, position, scale = null) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position);
    if (scale) mesh.scale.set(...scale);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  add(root, new THREE.BoxGeometry(0.68, 0.32, 0.43), darkMat, [0, 0.84, 0]);
  const torsoPivot = new THREE.Group();
  torsoPivot.position.y = 1.32;
  root.add(torsoPivot);
  add(torsoPivot, new THREE.CapsuleGeometry(0.4, 0.66, 4, 8), suitMat, [0, 0, 0], [1.02, 1.06, 0.86]);
  add(torsoPivot, new THREE.BoxGeometry(0.67, 0.43, 0.18), fabricMat, [0, 0, 0.28]);
  add(torsoPivot, new THREE.BoxGeometry(0.7, 0.13, 0.13), darkMat, [0, -0.39, 0.02]);
  add(torsoPivot, new THREE.BoxGeometry(0.17, 0.15, 0.07), trimMat, [0, -0.39, 0.11]);
  add(torsoPivot, new THREE.SphereGeometry(0.31, 10, 8), mat(0xc88f70), [0, 0.76, 0], [0.94, 1.02, 0.9]);
  add(torsoPivot, new THREE.SphereGeometry(0.36, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.67), suitMat, [0, 0.85, 0]);
  add(torsoPivot, new THREE.BoxGeometry(0.54, 0.22, 0.1), visorMat, [0, 0.71, 0.285]);
  add(torsoPivot, new THREE.BoxGeometry(0.38, 0.035, 0.035), glowMat, [0, 0.71, 0.345]);
  const variant = [...String(data.id || data.name || 'explorer')].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 3;
  if (variant === 0) add(torsoPivot, new THREE.BoxGeometry(0.12, 0.29, 0.12), trimMat, [0, 1.17, -0.02]);
  else if (variant === 1) add(torsoPivot, new THREE.ConeGeometry(0.11, 0.28, 6), trimMat, [0, 1.14, -0.02]);
  else add(torsoPivot, new THREE.BoxGeometry(0.17, 0.24, 0.16), trimMat, [0.37, 0.17, -0.34]);
  add(torsoPivot, new THREE.BoxGeometry(0.59, 0.65, 0.27), darkMat, [0, -0.04, -0.43]);
  for (const side of [-1, 1]) add(torsoPivot, new THREE.CylinderGeometry(0.09, 0.09, 0.45, 7), fabricMat, [side * 0.19, -0.04, -0.59]);

  const makeArm = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.49, 1.58, 0.02);
    root.add(pivot);
    add(pivot, new THREE.CapsuleGeometry(0.16, 0.4, 3, 7), suitMat, [0, -0.27, 0]);
    add(pivot, new THREE.CapsuleGeometry(0.125, 0.35, 3, 7), fabricMat, [0, -0.72, 0.06]);
    add(pivot, new THREE.SphereGeometry(0.13, 7, 6), darkMat, [0, -0.98, 0.13]);
    return pivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Original compact Pulse Rifle made from a receiver, barrel, grip and energy rail.
  const weapon = new THREE.Group();
  weapon.position.set(0.01, -0.91, 0.29);
  rightArm.add(weapon);
  add(weapon, new THREE.BoxGeometry(0.22, 0.18, 0.72), darkMat, [0, 0, 0.19]);
  add(weapon, new THREE.BoxGeometry(0.105, 0.1, 0.42), fabricMat, [0, 0.025, 0.77]);
  add(weapon, new THREE.BoxGeometry(0.13, 0.22, 0.14), darkMat, [0, -0.17, 0.26]);
  add(weapon, new THREE.BoxGeometry(0.2, 0.05, 0.25), glowMat, [0, 0.12, 0.29]);
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: 0x94f4ff, transparent: true, opacity: 0.9 }));
  muzzle.position.set(0, 0.02, 0.98);
  muzzle.visible = false;
  weapon.add(muzzle);

  const makeLeg = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.23, 0.82, 0);
    root.add(pivot);
    add(pivot, new THREE.CapsuleGeometry(0.18, 0.43, 3, 7), suitMat, [0, -0.27, 0]);
    add(pivot, new THREE.CapsuleGeometry(0.15, 0.37, 3, 7), darkMat, [0, -0.69, 0.03]);
    add(pivot, new THREE.BoxGeometry(0.36, 0.19, 0.52), bootMat, [0, -0.94, 0.12]);
    return pivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  const canopy = new THREE.Group();
  const canopyMaterial = new THREE.MeshStandardMaterial({ color: 0x7adfff, emissive: 0x174c77, emissiveIntensity: 0.55, metalness: 0.18, roughness: 0.28, side: THREE.DoubleSide, transparent: true, opacity: 0.78, depthWrite: false });
  add(canopy, new THREE.SphereGeometry(2.35, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), canopyMaterial, [0, 5.0, 0]);
  for (const side of [-1, 1]) {
    const cord = add(canopy, new THREE.CylinderGeometry(0.018, 0.018, 3.4, 5), darkMat, [side * 1.18, 3.25, 0]);
    cord.rotation.z = side * 0.34;
  }
  canopy.visible = Boolean(data.dropping);
  root.add(canopy);

  root.userData.animationRig = {
    torsoPivot, leftArm, rightArm, leftLeg, rightLeg, weapon, muzzle,
    muzzleUntil: 0, canopy
  };
  scene.add(root);
  return {
    root, canopy, data: { ...data },
    target: new THREE.Vector3(data.x || 0, data.y || 0, data.z || 0),
    isLocal, walkPhase: Math.random() * Math.PI * 2
  };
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
  $('shield-number').textContent = `${Math.round(localShield)} SHIELD`;
  $('shield-fill').style.width = `${Math.max(0, Math.min(100, localShield))}%`;
  $('storm-label').textContent = `${Math.round((storm / STORM_START_RADIUS) * 100)}%`;
}

function setGameVisible(modeText) {
  playing = true;
  menuScreen.classList.add('hidden');
  endScreen.classList.add('hidden');
  topHud.classList.remove('hidden');
  bottomHud.classList.remove('hidden');
  crosshair.classList.remove('hidden');
  $('compass-panel').classList.remove('hidden');
  $('minimap-panel').classList.remove('hidden');
  $('connection-label').textContent = modeText;
  drawTacticalHud();
  updateWeaponHud();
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
      if (Array.isArray(message.builds)) syncBuildPieces(message.builds);
      if (Number.isFinite(message.materials)) buildMaterials = message.materials;
      updateBuildHud();
      menuStatus.textContent = 'Connected.';
      showToast(message.invader ? 'Invasion slot reserved. Choose your landing zone.' : 'Joined the match.');
      if (message.invader || message.dropSelect) showDropChoice(message.zones || DEFAULT_ZONES);
      break;
    case 'state':
      onlineMode = true;
      stormRadius = message.stormRadius || stormRadius;
      currentServerPlayers = message.players || [];
      syncLootAvailability(message.loot || []);
      const incoming = new Set();
      for (const p of currentServerPlayers) {
        incoming.add(p.id);
        syncAvatar(p);
        if (p.id === myId) {
          localPlayer = { ...p };
          yaw = p.yaw;
          if (Number.isFinite(p.ammo)) localAmmo = p.ammo;
          if (Number.isFinite(p.reserve)) localReserve = p.reserve;
          if (Number.isFinite(p.shield)) localShield = p.shield;
          if (Number.isFinite(p.medkits)) localMedkits = p.medkits;
          if (Number.isFinite(p.materials)) buildMaterials = p.materials;
          updateBuildHud();
          updateInventoryHud();
          updateHud(message.aliveCount, p.health, stormRadius);
          updateWeaponHud();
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
      showToast(`Dropping at ${message.zone}. Pulse Rifle ready after touchdown.`);
      break;
    case 'landed':
      showToast(message.message || 'Landing complete. Pulse Rifle ready.');
      break;
    case 'scan_fx':
      addScanRing(message.x, message.z);
      break;
    case 'scan_result':
      showToast(`Scanner found ${message.count} nearby signal${message.count === 1 ? '' : 's'}.`);
      break;
    case 'build_piece':
      addBuildPiece(message.piece);
      break;
    case 'materials':
      if (Number.isFinite(message.materials)) buildMaterials = message.materials;
      updateBuildHud();
      break;
    case 'build_error':
      showToast(message.message || 'Cannot place that structure.', 1300);
      break;
    case 'weapon_state':
      localAmmo = Number(message.ammo ?? localAmmo);
      localReserve = Number(message.reserve ?? localReserve);
      updateWeaponHud();
      break;
    case 'weapon_fx': {
      createTracer(new THREE.Vector3(message.sx, message.sy, message.sz), new THREE.Vector3(message.ex, message.ey, message.ez), Boolean(message.hit));
      const shooter = avatars.get(message.from);
      const rig = shooter?.root.userData.animationRig;
      if (rig && message.from !== myId) {
        rig.muzzle.visible = true;
        rig.muzzleUntil = performance.now() + 70;
      }
      break;
    }
    case 'hit_confirm':
      $('crosshair').classList.add('hit-confirm');
      setTimeout(() => $('crosshair').classList.remove('hit-confirm'), 150);
      if (message.eliminated) addFeed(`YOU  ›  ${message.target} · PULSE RIFLE`);
      showToast(message.eliminated ? `ELIMINATION · ${message.target}` : `HIT · ${message.damage} DAMAGE`, 900);
      break;
    case 'loot_result':
      if (message.ok) {
        if (Number.isFinite(message.ammo)) localAmmo = message.ammo;
        if (Number.isFinite(message.reserve)) localReserve = message.reserve;
        if (Number.isFinite(message.health) && localPlayer) localPlayer.health = message.health;
        if (Number.isFinite(message.shield)) localShield = message.shield;
        if (Number.isFinite(message.medkits)) localMedkits = message.medkits;
        if (Number.isFinite(message.materials)) buildMaterials = message.materials;
        updateBuildHud();
        updateInventoryHud();
        if (message.kind === 'ammo') showToast('Ammo cache · energy reserves increased');
        else if (message.kind === 'shield') showToast('Shield cell collected · +35 shield');
        else if (message.kind === 'wood') showToast('Wood cache collected · +40 building materials');
        else showToast('Medkit collected · press 2 to use');
        updateWeaponHud();
        if (localPlayer) updateHud(Number($('alive-count').textContent), localPlayer.health, stormRadius);
      } else showToast(message.message || 'That cache is no longer available.', 1500);
      break;
    case 'loot_collected': {
      const item = lootObjects.find(entry => entry.id === message.pickupId);
      if (item) { item.collected = true; item.mesh.visible = false; }
      if (message.player && message.player !== playerName) addFeed(`${message.player} opened a loot cache`);
      break;
    }
    case 'item_state':
      if (Number.isFinite(message.health) && localPlayer) localPlayer.health = message.health;
      if (Number.isFinite(message.medkits)) localMedkits = message.medkits;
      updateInventoryHud();
      if (localPlayer) updateHud(Number($('alive-count').textContent), localPlayer.health, stormRadius);
      showToast(message.message || 'Inventory updated.', 1200);
      break;
    case 'bot_hit':
      if (Number.isFinite(message.health) && localPlayer) localPlayer.health = message.health;
      if (Number.isFinite(message.shield)) localShield = message.shield;
      updateHud(Number($('alive-count').textContent), message.health ?? localPlayer?.health ?? 0, stormRadius);
      showToast(`UNDER FIRE · -${message.damage} HP`, 900);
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
      for (const mesh of buildPieces.values()) { scene.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); }
      buildPieces.clear();
      buildMaterials = 100;
      buildMode = false;
      updateBuildHud();
      if (buildPreview) buildPreview.visible = false;
      waitingForDrop = true;
      showDropChoice(message.zones || DEFAULT_ZONES);
      showToast('A new match is starting. Choose your next drop.');
      break;
    case 'match_started':
      showDropChoice(message.zones || DEFAULT_ZONES);
      showToast('New match started. Good luck.');
      break;
  }
}

function startPractice() {
  onlineMode = false;
  myId = 'local-player';
  playerName = $('player-name').value.trim().slice(0, 16) || 'Player';
  setGameVisible('PRACTICE');
  localPlayer = { id: myId, name: playerName, x: 0, y: 460, z: 0, yaw: 0, health: 100, alive: true, isBot: false, color: '#62e6ff', dropping: true };
  localAmmo = 24;
  localReserve = 96;
  localShield = 0;
  localMedkits = 1;
  buildMode = false;
  buildMaterials = 100;
  buildRotation = 0;
  for (const mesh of buildPieces.values()) { scene.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); }
  buildPieces.clear();
  updateBuildHud();
  yaw = 0;
  pitch = 0.12;
  aiming = false;
  $('crosshair').classList.remove('aiming');
  localVelocity.set(0, 0, 0);
  jumpVelocity = 0;
  for (const cache of lootObjects) { cache.collected = false; cache.mesh.visible = true; }
  localBots = [];
  for (let i = 0; i < 60; i++) {
    const angle = Math.random() * Math.PI * 2;
    const radius = random(440, 1880);
    localBots.push({
      id: `practice-bot-${i}`, name: `Bot_${String(i + 1).padStart(2, '0')}`,
      x: Math.cos(angle) * radius, y: 0, z: Math.sin(angle) * radius,
      yaw: random(0, Math.PI * 2), health: 100, alive: true, isBot: true,
      color: ['#ffb35c', '#d27cff', '#66d6b0', '#ff7d8f', '#88a9ff', '#e8d56b'][i % 6],
      tx: random(-1600, 1600), tz: random(-1600, 1600), speed: random(28, 42), nextAttack: performance.now() + random(2500, 5500)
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
  localAliveCount = 61;
  updateHud(61, 100, STORM_START_RADIUS);
  updateWeaponHud();
  updateInventoryHud();
  updateBuildHud();
  showToast('Battle bus overhead · choose a landing zone.');
  showDropChoice(DEFAULT_ZONES);
}

function startLocalDrop(zone) {
  if (!localPlayer) return;
  localPlayer.x = zone.x + random(-5, 5);
  localPlayer.z = zone.z + random(-5, 5);
  localPlayer.y = 460;
  localPlayer.dropping = true;
  localPlayer.invader = true;
  syncAvatar(localPlayer);
  showToast(`Diving toward ${zone.name} · glide will deploy on approach.`);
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
      avatar.data.moving = distance > 3;
    }
    const playerDistance = Math.hypot(localPlayer.x - bot.x, localPlayer.z - bot.z);
    if (!waitingForDrop && !localPlayer.dropping && playerDistance < 520) {
      bot.yaw = Math.atan2(localPlayer.x - bot.x, localPlayer.z - bot.z);
      if (now >= bot.nextAttack) {
        bot.nextAttack = now + random(1900, 3100);
        if (Math.random() < 0.58) {
          const damage = Math.round(random(4, 8));
          const absorbed = Math.min(localShield, damage);
          localShield -= absorbed;
          localPlayer.health = Math.max(0, localPlayer.health - (damage - absorbed));
          addFeed(`${bot.name} · pulse hit`);
          if (localPlayer.health <= 0) {
            localPlayer.alive = false;
            $('end-title').textContent = 'MATCH OVER';
            $('end-copy').textContent = 'A rival explorer won the encounter. Queue another drop.';
            endScreen.classList.remove('hidden');
            document.exitPointerLock?.();
          }
        }
      }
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
  if (!playing || waitingForDrop || !localPlayer?.alive || localPlayer.dropping) return;
  if (onlineMode) send({ type: 'scan' });
  else scanLocal();
}

function updateWeaponHud() {
  $('ammo-count').textContent = String(localAmmo);
  $('reserve-count').textContent = String(localReserve);
  $('weapon-label').textContent = reloadingUntil > performance.now() ? 'RELOADING…' : 'PULSE RIFLE';
}

function updateInventoryHud() {
  const count = $('medkit-count');
  if (count) count.textContent = String(localMedkits);
}

function useMedkit() {
  if (!playing || settingsOpen || waitingForDrop || !localPlayer?.alive || localPlayer.dropping) return;
  if (onlineMode) {
    send({ type: 'use_medkit' });
    return;
  }
  if (localMedkits <= 0 || localPlayer.health >= 100) {
    showToast('No medkit available or health is already full.', 1100);
    return;
  }
  localMedkits--;
  localPlayer.health = Math.min(100, localPlayer.health + 50);
  updateInventoryHud();
  updateHud(localAliveCount, localPlayer.health, stormRadius);
  showToast('Medkit used · +50 health.');
}

function createTracer(start, end, hit = false) {
  const geometry = new THREE.BufferGeometry().setFromPoints([start.clone(), end.clone()]);
  const material = new THREE.LineBasicMaterial({ color: hit ? 0xffe18a : 0x80eeff, transparent: true, opacity: 0.96 });
  const line = new THREE.Line(geometry, material);
  line.frustumCulled = false;
  scene.add(line);
  tracerEffects.push({ line, expires: performance.now() + 115 });
}

function triggerMuzzle() {
  const avatar = avatars.get(myId);
  const rig = avatar?.root.userData.animationRig;
  if (rig) {
    rig.muzzle.visible = true;
    rig.muzzleUntil = performance.now() + 75;
  }
}

function findPracticeTarget(direction) {
  let best = null;
  let bestProjection = Infinity;
  const origin = camera.position.clone();
  for (const bot of localBots) {
    if (!bot.alive) continue;
    const point = new THREE.Vector3(bot.x, 1.28 + (bot.y || 0), bot.z);
    const offset = point.sub(origin);
    const projection = offset.dot(direction);
    if (projection <= 0 || projection > 680 || projection >= bestProjection) continue;
    const lateral = offset.addScaledVector(direction, -projection).length();
    const radius = Math.max(1.4, projection * 0.013);
    if (lateral <= radius) {
      best = bot;
      bestProjection = projection;
    }
  }
  return best;
}

function fireWeapon() {
  const now = performance.now();
  if (!playing || buildMode || settingsOpen || waitingForDrop || !localPlayer?.alive || localPlayer.dropping) return;
  if (now < lastShotAt + (aiming ? 145 : 175) || reloadingUntil > now) return;
  if (localAmmo <= 0) {
    startReload();
    return;
  }
  lastShotAt = now;
  localAmmo--;
  updateWeaponHud();
  triggerMuzzle();
  const direction = new THREE.Vector3();
  camera.getWorldDirection(direction).normalize();
  const start = camera.position.clone();
  const target = onlineMode ? null : findPracticeTarget(direction);
  const end = target
    ? new THREE.Vector3(target.x, 1.28, target.z)
    : start.clone().addScaledVector(direction, 480);
  if (!onlineMode) createTracer(start, end, Boolean(target));
  if (onlineMode) {
    send({ type: 'fire', yaw, pitch, aiming });
  } else if (target) {
    target.health = Math.max(0, target.health - (aiming ? 24 : 20));
    hitFlashUntil = now + 110;
    $('crosshair').classList.add('hit-confirm');
    setTimeout(() => $('crosshair').classList.remove('hit-confirm'), 130);
    if (target.health <= 0) {
      target.alive = false;
      removeAvatar(target.id);
      addFeed(`YOU  ›  ${target.name} · PULSE RIFLE`);
      showToast(`${target.name} eliminated`, 1500);
    } else {
      showToast(`HIT · ${Math.round(target.health)} HP`, 550);
    }
  }
}

function startReload() {
  const now = performance.now();
  if (!playing || waitingForDrop || reloadingUntil > now || localAmmo >= 24 || localReserve <= 0) return;
  reloadingUntil = now + 1250;
  updateWeaponHud();
  showToast('Reloading Pulse Rifle…', 900);
  if (onlineMode) send({ type: 'reload' });
}

function interactLoot() {
  if (!playing || settingsOpen || waitingForDrop || !localPlayer?.alive || localPlayer.dropping) return;
  let nearest = null;
  let nearestDistance = Infinity;
  for (const item of lootObjects) {
    if (item.collected) continue;
    const distance = Math.hypot(item.x - localPlayer.x, item.z - localPlayer.z);
    if (distance < nearestDistance) { nearest = item; nearestDistance = distance; }
  }
  if (!nearest || nearestDistance > 28) {
    showToast('No loot cache nearby.', 1000);
    return;
  }
  if (onlineMode) {
    send({ type: 'collect', pickupId: nearest.id });
    return;
  }
  nearest.collected = true;
  nearest.mesh.visible = false;
  grantLoot(nearest.kind);
}

function grantLoot(kind) {
  if (kind === 'ammo') {
    const before = localReserve;
    localReserve = Math.min(180, localReserve + 36);
    showToast(`Ammo cache · +${localReserve - before} energy rounds`);
  } else if (kind === 'shield') {
    localShield = Math.min(100, localShield + 35);
    showToast('Shield cell collected · +35 shield');
  } else if (kind === 'wood') {
    const before = buildMaterials;
    buildMaterials = Math.min(500, buildMaterials + 40);
    updateBuildHud();
    showToast(`Wood cache · +${buildMaterials - before} materials`);
  } else {
    localMedkits = Math.min(3, localMedkits + 1);
    showToast('Medkit collected · press 2 to use');
    updateInventoryHud();
  }
  updateWeaponHud();
  if (localPlayer) updateHud(localAliveCount, localPlayer.health, stormRadius);
}

function syncLootAvailability(available) {
  if (!Array.isArray(available)) return;
  const ids = new Set(available.map(item => item.id));
  for (const item of lootObjects) {
    if (!ids.has(item.id)) {
      item.collected = true;
      item.mesh.visible = false;
    }
  }
}

function updateDrop(dt) {
  if (onlineMode || !localPlayer?.dropping) return;
  localPlayer.y = Math.max(0, localPlayer.y - 82 * dt);
  const avatar = avatars.get(myId);
  if (avatar) {
    avatar.target.set(localPlayer.x, localPlayer.y, localPlayer.z);
    avatar.data.y = localPlayer.y;
  }
  if (localPlayer.y <= 0) {
    localPlayer.dropping = false;
    if (avatar) {
      avatar.canopy.visible = false;
      avatar.data.dropping = false;
      avatar.data.y = 0;
    }
    showToast('Touchdown · Pulse Rifle ready. Find a loot cache with F.');
  }
}

function localCollidesWithBuild(x, z, radius = 0.82) {
  for (const piece of buildPieces.values()) {
    if (piece.userData.buildType !== 'wall') continue;
    const dx = x - piece.position.x;
    const dz = z - piece.position.z;
    const c = Math.cos(piece.rotation.y);
    const s = Math.sin(piece.rotation.y);
    const localX = dx * c - dz * s;
    const localZ = dx * s + dz * c;
    if (Math.abs(localX) <= 3.7 + radius && Math.abs(localZ) <= 0.14 + radius) return true;
  }
  return false;
}

function updateMovement(dt, now) {
  if (settingsOpen || !playing || !localPlayer || waitingForDrop || !localPlayer.alive || localPlayer.dropping) return;
  const forward = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  const strafe = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  const jump = Boolean(keys.Space);
  const sprint = Boolean(keys.ShiftLeft || keys.ShiftRight) && !aiming;
  const wantsSlide = Boolean(keys.ControlLeft || keys.ControlRight) && (forward || strafe);
  if (wantsSlide && now > localSlideUntil && localVelocity.length() > 18) {
    localSlideUntil = now + 620;
    localSlideDirection.set(localVelocity.x, 0, localVelocity.z).normalize();
  }
  const sliding = now < localSlideUntil;
  if (onlineMode) {
    if (now - lastInputSend > 50) {
      send({ type: 'input', forward, strafe, yaw, pitch, jump, sprint, slide: sliding, aiming, moving: Boolean(forward || strafe) });
      lastInputSend = now;
    }
    localPlayer.moving = Boolean(forward || strafe);
    localPlayer.sprinting = sprint;
    localPlayer.aiming = aiming;
    localPlayer.sliding = sliding;
    localPlayer.jumping = localPlayer.y > 0.1;
    const avatar = avatars.get(myId);
    if (avatar) {
      avatar.data.yaw = yaw;
      avatar.data.moving = localPlayer.moving;
      avatar.data.sprinting = sprint;
      avatar.data.aiming = aiming;
      avatar.data.sliding = sliding;
      avatar.data.jumping = localPlayer.jumping;
    }
    return;
  }

  const magnitude = Math.hypot(forward, strafe);
  const f = magnitude ? forward / Math.max(1, magnitude) : 0;
  const st = magnitude ? strafe / Math.max(1, magnitude) : 0;
  const worldX = Math.sin(yaw) * f + Math.cos(yaw) * st;
  const worldZ = Math.cos(yaw) * f - Math.sin(yaw) * st;
  const targetSpeed = sliding ? 78 : aiming ? 25 : sprint ? 58 : 38;
  const targetX = sliding ? localSlideDirection.x * 78 : worldX * targetSpeed;
  const targetZ = sliding ? localSlideDirection.z * 78 : worldZ * targetSpeed;
  const response = magnitude || sliding ? 1 - Math.exp(-13 * dt) : 1 - Math.exp(-8 * dt);
  localVelocity.x = THREE.MathUtils.lerp(localVelocity.x, targetX, response);
  localVelocity.z = THREE.MathUtils.lerp(localVelocity.z, targetZ, response);
  const nextX = localPlayer.x + localVelocity.x * dt;
  const nextZ = localPlayer.z + localVelocity.z * dt;
  if (!localCollidesWithBuild(nextX, nextZ)) { localPlayer.x = nextX; localPlayer.z = nextZ; }
  const radius = Math.hypot(localPlayer.x, localPlayer.z);
  if (radius > PLAYER_BOUNDARY) {
    localPlayer.x *= PLAYER_BOUNDARY / radius;
    localPlayer.z *= PLAYER_BOUNDARY / radius;
  }
  if (jump && localPlayer.y <= 0.01) jumpVelocity = 31;
  jumpVelocity -= 88 * dt;
  localPlayer.y = Math.max(0, localPlayer.y + jumpVelocity * dt);
  if (localPlayer.y === 0) jumpVelocity = 0;
  localPlayer.yaw = yaw;
  localPlayer.moving = Math.hypot(localVelocity.x, localVelocity.z) > 3;
  localPlayer.sprinting = sprint && localPlayer.moving;
  localPlayer.aiming = aiming;
  localPlayer.sliding = sliding;
  localPlayer.jumping = localPlayer.y > 0.1;
  const avatar = avatars.get(myId);
  if (avatar) {
    avatar.target.set(localPlayer.x, localPlayer.y, localPlayer.z);
    avatar.data.yaw = yaw;
    avatar.data.moving = localPlayer.moving;
    avatar.data.sprinting = localPlayer.sprinting;
    avatar.data.aiming = aiming;
    avatar.data.sliding = sliding;
    avatar.data.jumping = localPlayer.jumping;
  }
}

function updateCamera(dt) {
  if (!playing) {
    const t = performance.now() * 0.000045;
    camera.position.set(Math.sin(t) * 1950, 720 + Math.sin(t * 1.7) * 35, Math.cos(t) * 1950);
    camera.lookAt(0, 18, 0);
    return;
  }
  const p = localPlayer || { x: 0, y: 0, z: 0 };
  const forwardX = Math.sin(yaw), forwardZ = Math.cos(yaw);
  const rightX = Math.cos(yaw), rightZ = -Math.sin(yaw);
  const distance = aiming ? 5.6 : 8.1;
  const shoulder = aiming ? 1.18 : 0.48;
  const desired = new THREE.Vector3(
    p.x - forwardX * distance + rightX * shoulder,
    p.y + (aiming ? 2.45 : 4.05) + Math.sin(pitch) * 1.3,
    p.z - forwardZ * distance + rightZ * shoulder
  );
  camera.position.lerp(desired, 1 - Math.pow(0.0004, dt));
  const target = new THREE.Vector3(
    p.x + forwardX * (aiming ? 34 : 3.4),
    p.y + (aiming ? 1.62 : 1.5) + Math.sin(pitch) * (aiming ? 31 : 4.6),
    p.z + forwardZ * (aiming ? 34 : 3.4)
  );
  camera.lookAt(target);
  const desiredFov = aiming ? 54 : 68;
  if (Math.abs(camera.fov - desiredFov) > 0.1) {
    camera.fov = THREE.MathUtils.lerp(camera.fov, desiredFov, 1 - Math.pow(0.001, dt));
    camera.updateProjectionMatrix();
  }
}

function updateVisuals(dt) {
  const nowMs = performance.now();
  const now = nowMs * 0.001;
  for (const avatar of avatars.values()) {
    avatar.root.position.lerp(avatar.target, 1 - Math.pow(0.001, dt));
    const desiredYaw = avatar.data.yaw || 0;
    avatar.root.rotation.y = THREE.MathUtils.lerp(avatar.root.rotation.y, desiredYaw, 1 - Math.pow(0.0001, dt));
    const rig = avatar.root.userData.animationRig;
    avatar.canopy.visible = Boolean(avatar.data.dropping || avatar.data.y > 3);
    if (!rig) continue;
    const displacement = Math.hypot(avatar.target.x - avatar.root.position.x, avatar.target.z - avatar.root.position.z);
    const moving = Boolean(avatar.data.moving) || displacement > 0.04;
    const sprinting = Boolean(avatar.data.sprinting);
    const aimingPose = Boolean(avatar.data.aiming) || avatar.isLocal && aiming;
    const sliding = Boolean(avatar.data.sliding);
    const jumping = Boolean(avatar.data.jumping) || avatar.root.position.y > 0.2;
    const phase = now * (sprinting ? 14.5 : 10.5) + (avatar.walkPhase || 0);
    const amplitude = moving ? (sprinting ? 0.92 : 0.62) : 0.035;
    const swing = Math.sin(phase) * amplitude;
    const airborne = jumping || avatar.data.dropping;
    rig.leftLeg.rotation.x = THREE.MathUtils.lerp(rig.leftLeg.rotation.x, airborne ? -0.55 : sliding ? 0.75 : swing, 0.24);
    rig.rightLeg.rotation.x = THREE.MathUtils.lerp(rig.rightLeg.rotation.x, airborne ? 0.68 : sliding ? 0.92 : -swing, 0.24);
    const armTarget = aimingPose ? -1.08 : airborne ? -0.52 : sliding ? -0.6 : swing * 0.72;
    rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, armTarget, 0.2);
    rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, aimingPose ? -0.92 : airborne ? -0.35 : sliding ? -0.5 : -swing * 0.78, 0.2);
    rig.rightArm.rotation.z = THREE.MathUtils.lerp(rig.rightArm.rotation.z, aimingPose ? -0.08 : 0.05, 0.16);
    rig.leftArm.rotation.z = THREE.MathUtils.lerp(rig.leftArm.rotation.z, aimingPose ? 0.12 : -0.05, 0.16);
    rig.torsoPivot.rotation.x = THREE.MathUtils.lerp(rig.torsoPivot.rotation.x, sliding ? 0.36 : sprinting ? -0.12 : aimingPose ? -0.035 : Math.sin(now * 2.2) * 0.018, 0.12);
    rig.torsoPivot.position.y = 1.34 + (!moving ? Math.sin(now * 2.3 + avatar.walkPhase) * 0.025 : 0);
    rig.weapon.rotation.x = THREE.MathUtils.lerp(rig.weapon.rotation.x, aimingPose ? -0.03 : 0, 0.18);
    if (rig.muzzle.visible && nowMs > rig.muzzleUntil) rig.muzzle.visible = false;
    if (avatar.isLocal && reloadingUntil > nowMs) {
      rig.weapon.rotation.z = Math.sin(nowMs * 0.018) * 0.12;
      rig.rightArm.rotation.z += Math.sin(nowMs * 0.016) * 0.04;
    } else rig.weapon.rotation.z = THREE.MathUtils.lerp(rig.weapon.rotation.z, 0, 0.18);
    const airborneNow = Boolean(avatar.data.jumping || avatar.data.dropping || avatar.root.position.y > 0.2);
    const wasAirborne = Boolean(avatar.root.userData.wasAirborne);
    if (wasAirborne && !airborneNow) avatar.root.userData.landUntil = nowMs + 180;
    avatar.root.userData.wasAirborne = airborneNow;
    const landing = Math.max(0, (avatar.root.userData.landUntil || 0) - nowMs);
    const squash = landing > 0 ? 1 - Math.sin((landing / 180) * Math.PI) * 0.09 : 1;
    avatar.root.scale.y = THREE.MathUtils.lerp(avatar.root.scale.y, squash, 0.32);
    rig.canopy = avatar.canopy;
    if (avatar.canopy.visible) {
      avatar.canopy.rotation.y = Math.sin(now * 0.7) * 0.08;
      avatar.canopy.scale.setScalar(1 + Math.sin(now * 3 + avatar.walkPhase) * 0.018);
    }
  }

  if (battleBus) {
    battleBus.position.x += 88 * dt;
    battleBus.position.y = 560 + Math.sin(now * 0.7) * 8;
    if (battleBus.position.x > 2650) battleBus.position.x = -2650;
  }
  if (buildMode) updateBuildPreview();
  const stormRing = scene.userData.stormRing;
  if (stormRing) {
    stormRing.scale.set(stormRadius, 1, stormRadius);
    if (graphicsSettings.effects === 'high') stormRing.material.opacity = 0.62 + Math.sin(now * 2.1) * 0.08;
  }
  for (const item of lootObjects) {
    if (item.collected || !item.mesh.visible) continue;
    item.beacon.position.y = 1.85 + Math.sin(now * 2.4 + item.x) * 0.16;
    item.ring.rotation.z = now * 0.28;
  }
  const lootPrompt = $('loot-prompt');
  if (playing && !waitingForDrop && localPlayer?.alive && !localPlayer.dropping) {
    let closeCache = false;
    for (const item of lootObjects) {
      if (!item.collected && item.mesh.visible && Math.hypot(item.x - localPlayer.x, item.z - localPlayer.z) < 30) {
        closeCache = true;
        break;
      }
    }
    lootPrompt.classList.toggle('hidden', !closeCache);
  } else {
    lootPrompt.classList.add('hidden');
  }
  for (let i = tracerEffects.length - 1; i >= 0; i--) {
    const effect = tracerEffects[i];
    if (nowMs >= effect.expires) {
      scene.remove(effect.line);
      effect.line.geometry.dispose();
      effect.line.material.dispose();
      tracerEffects.splice(i, 1);
    }
  }
}

function animate(nowMs) {
  requestAnimationFrame(animate);
  const now = nowMs / 1000;
  if (playing && nowMs - (animate.lastHudDraw || 0) > 140) {
    drawTacticalHud();
    animate.lastHudDraw = nowMs;
  }
  const dt = Math.min(0.05, Math.max(0.001, now - (animate.lastTime || now)));
  animate.lastTime = now;
  updateDrop(dt);
  updateMovement(dt, nowMs);
  if (!onlineMode && playing && !settingsOpen) processLocalBots(dt, nowMs);
  if (reloadingUntil && nowMs >= reloadingUntil) {
    reloadingUntil = 0;
    if (!onlineMode) {
      const needed = 24 - localAmmo;
      const loaded = Math.min(needed, localReserve);
      localAmmo += loaded;
      localReserve -= loaded;
      updateWeaponHud();
    }
  }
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
  if (event.code === 'KeyB' && !event.repeat) { toggleBuildMode(); return; }
  if (buildMode && event.code === 'KeyG' && !event.repeat) { cycleBuildType(); return; }
  if (buildMode && event.code === 'KeyZ' && !event.repeat) { rotateBuildPiece(); return; }
  keys[event.code] = true;
  if (event.code === 'KeyE' && !event.repeat) activateScanner();
  if (event.code === 'KeyF' && !event.repeat) interactLoot();
  if (event.code === 'KeyR' && !event.repeat) startReload();
  if (event.code === 'Digit2' && !event.repeat) useMedkit();
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
});
window.addEventListener('keyup', (event) => { keys[event.code] = false; });
canvas.addEventListener('click', () => {
  if (!playing || waitingForDrop || settingsOpen) return;
  if (document.pointerLockElement !== canvas) canvas.requestPointerLock?.();
});
window.addEventListener('mousedown', (event) => {
  if (!playing || settingsOpen || waitingForDrop || document.pointerLockElement !== canvas) return;
  if (event.button === 0) {
    if (buildMode) placeBuildPiece();
    else fireWeapon();
  }
  if (event.button === 2 && !buildMode) {
    aiming = true;
    $('crosshair').classList.add('aiming');
  }
});
window.addEventListener('mouseup', (event) => {
  if (event.button === 2) {
    aiming = false;
    $('crosshair').classList.remove('aiming');
  }
});
window.addEventListener('contextmenu', (event) => { if (playing) event.preventDefault(); });
document.addEventListener('mousemove', (event) => {
  if (document.pointerLockElement !== canvas || !playing || waitingForDrop || settingsOpen) return;
  const sensitivity = graphicsSettings.sensitivity / 100;
  yaw -= event.movementX * 0.0025 * sensitivity;
  pitch = Math.max(-0.12, Math.min(0.65, pitch + event.movementY * 0.0018 * sensitivity));
});
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement === canvas) showToast('Mouse locked · left click fire · right click aim', 1800);
  else {
    aiming = false;
    $('crosshair').classList.remove('aiming');
  }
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
