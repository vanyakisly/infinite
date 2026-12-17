import http from 'node:http';
import { WebSocketServer } from 'ws';
import { randomUUID } from 'node:crypto';

const PORT = Number(process.env.PORT || 3000);
const MAX_PLAYERS = Math.max(10, Math.min(100, Number(process.env.MAX_PLAYERS || 100)));
const TICK_MS = 50;
const BOT_EXIT_INTERVAL_MS = 1800;
const INVASION_TRIGGER = Math.min(50, MAX_PLAYERS - 1);
const WORLD_SCALE = 20;
const STORM_START_RADIUS = 108 * WORLD_SCALE;
const STORM_END_RADIUS = 18 * WORLD_SCALE;
const STORM_SHRINK_PER_SECOND = 0.105 * WORLD_SCALE;
const PLAYER_BOUNDARY = 106 * WORLD_SCALE;

const ZONES = [
  { id: 'neon-harbor', name: 'Neon Harbor', detail: 'Coastline · cover and containers', x: -55 * WORLD_SCALE, z: -34 * WORLD_SCALE },
  { id: 'dusty-ridge', name: 'Dusty Ridge', detail: 'High ground · open sightlines', x: 54 * WORLD_SCALE, z: -36 * WORLD_SCALE },
  { id: 'pine-flats', name: 'Pine Flats', detail: 'Forest edge · scattered cabins', x: -48 * WORLD_SCALE, z: 52 * WORLD_SCALE },
  { id: 'relay-station', name: 'Relay Station', detail: 'Central tech site · quick rotations', x: 48 * WORLD_SCALE, z: 48 * WORLD_SCALE },
  { id: 'crater-camp', name: 'Crater Camp', detail: 'Central basin · balanced drop', x: 0, z: 5 * WORLD_SCALE }
];

const BOT_NAMES = [
  'PixelPilot', 'CloudRunner', 'MossByte', 'NovaMint', 'OrbitFox', 'BlueComet',
  'MapleBot', 'EchoDash', 'TurboTurtle', 'GlitchKit', 'SolarPanda', 'DriftByte',
  'LunarLynx', 'FrostChip', 'CobaltCrow', 'JellyCircuit', 'QuietComet', 'AstroMoth',
  'CopperCloud', 'TinyMeteor', 'VioletVolt', 'DuneDuck', 'StarlingAI', 'BouncyBot'
];

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ok: true, game: 'Infinite Island', maxPlayers: MAX_PLAYERS, alive: aliveCount(), invasion: invasionActive }));
  }
  if (req.url === '/stats') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ maxPlayers: MAX_PLAYERS, alive: aliveCount(), bots: [...players.values()].filter(p => p.isBot && p.alive).length, humans: [...players.values()].filter(p => !p.isBot && p.alive).length, invasion: invasionActive }));
  }
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Infinite Island game server is running. WebSocket endpoint is this address.');
});

const wss = new WebSocketServer({ server, maxPayload: 1024 * 8 });
const players = new Map();
let matchStarted = false;
let invasionActive = false;
let matchEnded = false;
let matchStartTime = 0;
let stormRadius = STORM_START_RADIUS;
let lastBotExit = 0;
let lastStateBroadcast = 0;
let nextStormDamage = 0;
let matchResetTimer = null;

function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
function random(min, max) { return Math.random() * (max - min) + min; }
function pick(list) { return list[Math.floor(Math.random() * list.length)]; }
function alivePlayers() { return [...players.values()].filter(p => p.alive); }
function aliveCount() { return alivePlayers().length; }
function aliveBots() { return [...players.values()].filter(p => p.alive && p.isBot); }
function aliveHumans() { return [...players.values()].filter(p => p.alive && !p.isBot); }

function safeSend(ws, payload) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(payload));
}

function broadcast(payload) {
  const wire = JSON.stringify(payload);
  for (const player of players.values()) {
    if (!player.isBot && player.socket?.readyState === 1) player.socket.send(wire);
  }
}

function publicPlayer(p) {
  return {
    id: p.id,
    name: p.name,
    x: Number(p.x.toFixed(2)),
    y: Number(p.y.toFixed(2)),
    z: Number(p.z.toFixed(2)),
    yaw: Number(p.yaw.toFixed(3)),
    health: Math.max(0, Math.round(p.health)),
    alive: p.alive,
    isBot: p.isBot,
    invader: Boolean(p.invader),
    dropping: Boolean(p.dropping),
    scanner: true,
    color: p.color
  };
}

function statePayload() {
  return {
    type: 'state',
    aliveCount: aliveCount(),
    maxPlayers: MAX_PLAYERS,
    stormRadius,
    invasionActive,
    players: alivePlayers().map(publicPlayer)
  };
}

function broadcastState() { broadcast(statePayload()); }

function makePlayer({ id = randomUUID(), name, isBot = false, socket = null, invader = false, x, z }) {
  const angle = random(0, Math.PI * 2);
  const radius = random(240, 1760);
  return {
    id,
    name,
    isBot,
    socket,
    x: x ?? Math.cos(angle) * radius,
    y: 0,
    z: z ?? Math.sin(angle) * radius,
    yaw: random(0, Math.PI * 2),
    pitch: 0,
    health: 100,
    alive: true,
    invader,
    waitingDrop: false,
    dropping: false,
    input: { forward: 0, strafe: 0, jump: false },
    speed: isBot ? random(3.3, 5.0) : 9,
    nextScan: 0,
    jumpVelocity: 0,
    jumpHeld: false,
        targetX: random(-1100, 1100),
    targetZ: random(-1100, 1100),
    color: isBot ? pick(['#ffb35c', '#d27cff', '#66d6b0', '#ff7d8f', '#88a9ff', '#e8d56b']) : pick(['#57dcff', '#7c9dff', '#7ef0c2', '#e4a1ff', '#ffc879'])
  };
}

function startMatch() {
  if (matchStarted) return;
  matchStarted = true;
  matchStartTime = Date.now();
  lastBotExit = matchStartTime;
  nextStormDamage = matchStartTime + 1000;

  const humansWaiting = [...wss.clients].filter(ws => ws.readyState === 1 && ws._wantsJoin);
  const botCount = Math.max(0, MAX_PLAYERS - humansWaiting.length);
  for (let i = 0; i < botCount; i++) {
    const baseName = BOT_NAMES[i % BOT_NAMES.length];
    const name = i < BOT_NAMES.length ? baseName : `${baseName}${Math.floor(i / BOT_NAMES.length) + 1}`;
    const bot = makePlayer({ name, isBot: true });
    players.set(bot.id, bot);
  }
}

function maybeStartInvasion() {
  if (invasionActive || !matchStarted || matchEnded) return;
  const remaining = aliveCount();
  if (remaining <= INVASION_TRIGGER && remaining >= 20) {
    invasionActive = true;
    broadcast({
      type: 'invasion_event',
      title: 'INFINITES ARE INVADING',
      subtitle: 'New players are dropping into the match.',
      aliveCount: remaining,
      zones: ZONES
    });
    console.log(`[match] Invasion event triggered with ${remaining} players alive.`);
  }
}

function startNextMatch() {
  for (const p of players.values()) {
    if (!p.isBot && p.socket?.readyState === 1) safeSend(p.socket, { type: 'match_reset' });
  }
  for (const [id, p] of players) {
    if (p.isBot || !p.socket || p.socket.readyState !== 1) players.delete(id);
  }
  matchStarted = false;
  invasionActive = false;
  matchEnded = false;
  matchStartTime = 0;
  stormRadius = STORM_START_RADIUS;
  lastBotExit = 0;
  nextStormDamage = 0;
  for (const p of players.values()) {
    p.alive = true;
    p.health = 100;
    p.invader = false;
    p.waitingDrop = false;
    p.dropping = false;
    p.x = random(-1400, 1400);
    p.z = random(-1400, 1400);
    p.y = 0;
  }
  if (players.size > 0) {
    matchStarted = false;
    startMatch();
    broadcast({ type: 'match_started', maxPlayers: MAX_PLAYERS });
    broadcastState();
  }
}

function endPlayer(target, byName = 'the island') {
  if (!target || !target.alive) return;
  target.alive = false;
  target.health = 0;
  broadcast({ type: 'player_left', name: target.name, reason: byName, isBot: target.isBot });
  if (!target.isBot && target.socket) safeSend(target.socket, { type: 'you_eliminated', reason: byName });
  const remaining = aliveCount();
  maybeStartInvasion();
  if (remaining <= 1 && matchStarted && !matchEnded) {
    matchEnded = true;
    const winner = alivePlayers()[0];
    broadcast({ type: 'match_over', winner: winner?.name || 'Nobody' });
    if (matchResetTimer) clearTimeout(matchResetTimer);
    matchResetTimer = setTimeout(startNextMatch, 18000);
  }
}

function handleJoin(ws, rawName) {
  if (ws._joined) return;
  ws._joined = true;
  const name = String(rawName || 'Player').replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 16) || 'Player';
  ws._wantsJoin = true;

  if (!matchStarted) startMatch();
  maybeStartInvasion();

  if (matchEnded) {
    safeSend(ws, { type: 'server_message', message: 'The match is ending. Please reconnect when the next match starts.' });
    ws.close(1013, 'Match ending');
    return;
  }

  if (invasionActive) {
    if (aliveCount() >= MAX_PLAYERS) {
      safeSend(ws, { type: 'server_message', message: 'The island is full right now. Try again shortly.' });
      ws.close(1013, 'Match full');
      return;
    }
    const p = makePlayer({ name, isBot: false, socket: ws, invader: true, x: 0, z: 0 });
    p.y = 48;
    p.waitingDrop = true;
    p.dropping = true;
    p.speed = 9;
    players.set(p.id, p);
    ws.playerId = p.id;
    safeSend(ws, { type: 'welcome', id: p.id, name, maxPlayers: MAX_PLAYERS, aliveCount: aliveCount(), stormRadius, invasionActive, invader: true, zones: ZONES });
    safeSend(ws, { type: 'drop_select', zones: ZONES, message: 'Choose where your squad drops.' });
    broadcast({ type: 'server_message', message: `${name} joined the invasion.` });
    broadcastState();
    return;
  }

  // Before the invasion, human joiners take a bot's place in the 100-player lobby.
  if (aliveCount() >= MAX_PLAYERS) {
    const replaceableBot = pick(aliveBots());
    if (replaceableBot) players.delete(replaceableBot.id);
  }
  if (aliveCount() >= MAX_PLAYERS) {
    safeSend(ws, { type: 'server_message', message: 'This match is full. Try joining after the invasion begins.' });
    ws.close(1013, 'Match full');
    return;
  }

  const p = makePlayer({ name, isBot: false, socket: ws });
  players.set(p.id, p);
  ws.playerId = p.id;
  safeSend(ws, { type: 'welcome', id: p.id, name, maxPlayers: MAX_PLAYERS, aliveCount: aliveCount(), stormRadius, invasionActive: false, invader: false, zones: ZONES });
  safeSend(ws, { type: 'server_message', message: 'You are in. Find cover and watch the storm.' });
  broadcastState();
}

function handleInput(player, message) {
  const forward = Number(message.forward);
  const strafe = Number(message.strafe);
  const yaw = Number(message.yaw);
  const pitch = Number(message.pitch);
  if (Number.isFinite(yaw)) player.yaw = yaw;
  if (Number.isFinite(pitch)) player.pitch = clamp(pitch, -0.25, 0.75);
  player.input.forward = Number.isFinite(forward) ? clamp(forward, -1, 1) : 0;
  player.input.strafe = Number.isFinite(strafe) ? clamp(strafe, -1, 1) : 0;
  player.input.jump = Boolean(message.jump);
}

function chooseDrop(player, zoneId) {
  if (!player || !player.alive || !player.waitingDrop) return;
  const zone = ZONES.find(z => z.id === zoneId);
  if (!zone) return;
  player.x = zone.x + random(-5, 5);
  player.z = zone.z + random(-5, 5);
  player.y = 48;
  player.waitingDrop = false;
  player.dropping = true;
  player.invader = true;
  broadcast({ type: 'server_message', message: `${player.name} is dropping at ${zone.name}.` });
  safeSend(player.socket, { type: 'drop_started', zone: zone.name, equipment: 'Signal Scanner and Drift Glider' });
  broadcastState();
}

function runScan(player) {
  const now = Date.now();
  if (!player || !player.alive || player.waitingDrop || player.dropping || now < player.nextScan) return;
  player.nextScan = now + 3500;
  const nearby = alivePlayers().filter(target => {
    if (target.id === player.id || target.waitingDrop || target.dropping) return false;
    return Math.hypot(target.x - player.x, target.z - player.z) <= 32;
  });
  broadcast({ type: 'scan_fx', from: player.id, x: player.x, y: player.y + 0.1, z: player.z });
  safeSend(player.socket, { type: 'scan_result', count: nearby.length });
}

function moveHuman(player, dt) {
  if (player.waitingDrop || player.dropping) return;
  if (player.input.jump && !player.jumpHeld && player.y <= 0.01) player.jumpVelocity = 6.8;
  player.jumpHeld = player.input.jump;
  player.jumpVelocity = (player.jumpVelocity || 0) - 17 * dt;
  player.y = Math.max(0, player.y + player.jumpVelocity * dt);
  if (player.y === 0) player.jumpVelocity = 0;
  const f = player.input.forward;
  const s = player.input.strafe;
  const mag = Math.hypot(f, s);
  if (mag > 0.01) {
    const forward = f / Math.max(1, mag);
    const strafe = s / Math.max(1, mag);
    const vx = Math.sin(player.yaw) * forward + Math.cos(player.yaw) * strafe;
    const vz = Math.cos(player.yaw) * forward - Math.sin(player.yaw) * strafe;
    player.x += vx * player.speed * dt;
    player.z += vz * player.speed * dt;
    const r = Math.hypot(player.x, player.z);
    if (r > PLAYER_BOUNDARY) { player.x *= PLAYER_BOUNDARY / r; player.z *= PLAYER_BOUNDARY / r; }
  }
}

function moveBots(dt, now) {
  for (const bot of aliveBots()) {
    if (bot.waitingDrop || bot.dropping) continue;
    const centerDistance = Math.hypot(bot.x, bot.z);
    const targetDistance = Math.hypot(bot.targetX - bot.x, bot.targetZ - bot.z);
    if (targetDistance < 5 || Math.random() < 0.006 || centerDistance > stormRadius * 0.82) {
      const angle = random(0, Math.PI * 2);
      const radius = centerDistance > stormRadius * 0.82 ? random(0, stormRadius * 0.45) : random(8, Math.max(12, stormRadius * 0.68));
      bot.targetX = Math.cos(angle) * radius;
      bot.targetZ = Math.sin(angle) * radius;
    }
    const dx = bot.targetX - bot.x;
    const dz = bot.targetZ - bot.z;
    const distance = Math.hypot(dx, dz) || 1;
    bot.yaw = Math.atan2(dx, dz);
    bot.x += (dx / distance) * bot.speed * dt;
    bot.z += (dz / distance) * bot.speed * dt;
  }
}

function simulateBotDepartures(now) {
  if (now - lastBotExit < BOT_EXIT_INTERVAL_MS) return;
  lastBotExit = now;
  const bots = aliveBots();
  if (bots.length < 1) return;
  // Bots periodically board an evacuation shuttle so the match can reach its invasion phase.
  const departingBot = pick(bots);
  if (departingBot && (Math.random() < 0.62 || bots.length <= 5)) {
    endPlayer(departingBot, 'evacuation shuttle');
  }
}

function updateStorm(now, dt) {
  const elapsed = (now - matchStartTime) / 1000;
  stormRadius = Math.max(STORM_END_RADIUS, STORM_START_RADIUS - elapsed * STORM_SHRINK_PER_SECOND);
  if (now < nextStormDamage) return;
  nextStormDamage = now + 1000;
  for (const p of alivePlayers()) {
    if (p.waitingDrop || p.dropping) continue;
    if (Math.hypot(p.x, p.z) > stormRadius) {
      p.health -= 5;
      if (!p.isBot) safeSend(p.socket, { type: 'storm_damage', health: Math.max(0, p.health) });
      if (p.health <= 0) endPlayer(p, 'the storm');
    }
  }
}

function tick() {
  if (!matchStarted || matchEnded) return;
  const now = Date.now();
  const dt = TICK_MS / 1000;
  for (const p of aliveHumans()) moveHuman(p, dt);
  for (const p of alivePlayers()) {
    if (p.dropping) {
      p.y = Math.max(0, p.y - 7.5 * dt);
      if (p.y <= 0) {
        p.dropping = false;
        if (!p.isBot) safeSend(p.socket, { type: 'landed', message: 'Landing complete. Signal scanner ready.' });
      }
    }
  }
  moveBots(dt, now);
  simulateBotDepartures(now);
  updateStorm(now, dt);
  maybeStartInvasion();
  if (now - lastStateBroadcast >= 100) {
    lastStateBroadcast = now;
    broadcastState();
  }
}

wss.on('connection', (ws) => {
  ws._joined = false;
  ws.on('message', (buffer) => {
    let message;
    try { message = JSON.parse(buffer.toString()); }
    catch { return; }
    if (!message || typeof message.type !== 'string') return;
    if (message.type === 'join') {
      handleJoin(ws, message.name);
      return;
    }
    const player = ws.playerId ? players.get(ws.playerId) : null;
    if (!player || !player.alive) return;
    if (message.type === 'input') handleInput(player, message);
    else if (message.type === 'scan') runScan(player);
    else if (message.type === 'choose_drop') chooseDrop(player, message.zoneId);
  });
  ws.on('close', () => {
    const player = ws.playerId ? players.get(ws.playerId) : null;
    if (player && !player.isBot) {
      endPlayer(player, 'disconnect');
      players.delete(player.id);
      broadcastState();
    }
  });
  ws.on('error', (error) => console.warn('[ws] client error:', error.message));
});

setInterval(tick, TICK_MS);
server.listen(PORT, '0.0.0.0', () => {
  console.log(`[server] Infinite Island listening on :${PORT} (max ${MAX_PLAYERS})`);
});
