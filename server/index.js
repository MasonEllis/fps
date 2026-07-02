import express from 'express';
import { createServer } from 'http';
import { WebSocketServer } from 'ws';
import { fileURLToPath } from 'url';
import path from 'path';
import {
  ARENA_SIZE, SPAWN_POINTS, POWERUP_SPOTS, GAME_CONFIG,
  raycastWorld, rayCylinderIntersect, PLAYER_HEIGHT, PLAYER_RADIUS,
} from '../shared/map.js';
import {
  spawnPracticeBots, removePracticeBots, hasPracticeBots,
  tickBots, tickBotRespawns,
} from './bots.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;

const app = express();
app.use(express.static(path.join(__dirname, '../public')));
app.use('/shared', express.static(path.join(__dirname, '../shared')));

const httpServer = createServer(app);
const wss = new WebSocketServer({ server: httpServer });

const PLAYER_COLORS = [
  0xe74c3c, 0x3498db, 0x2ecc71, 0xf39c12, 0x9b59b6,
  0x1abc9c, 0xe91e63, 0xff5722, 0x00bcd4, 0xcddc39,
  0x795548, 0x607d8b, 0xffc107, 0x8bc34a, 0x673ab7, 0x03a9f4,
];

const SNAPSHOT_HZ = 20;
const now = () => Date.now();

const rooms = new Map();

function createRoom(code, mode = 'public') {
  const room = {
    code,
    mode,
    players: new Map(),
    powerups: POWERUP_SPOTS.map((s) => ({ ...s, active: true, respawnAt: 0 })),
    nextId: 1,
  };
  rooms.set(code, room);
  return room;
}

const publicRoom = createRoom('PUBLIC', 'public');
const practiceRoom = createRoom('PRACTICE', 'practice');

function humanCount(room) {
  return [...room.players.values()].filter((p) => !p.isBot).length;
}

function pickSpawn(room) {
  let best = SPAWN_POINTS[0];
  let bestScore = -1;
  for (const sp of SPAWN_POINTS) {
    let nearest = Infinity;
    for (const p of room.players.values()) {
      if (!p.alive) continue;
      const dx = p.pos.x - sp.x, dz = p.pos.z - sp.z;
      nearest = Math.min(nearest, dx * dx + dz * dz);
    }
    const score = nearest === Infinity ? Math.random() * 1000 : nearest;
    if (score > bestScore) { bestScore = score; best = sp; }
  }
  return best;
}

function broadcast(room, msg, exceptId = null) {
  const data = JSON.stringify(msg);
  for (const p of room.players.values()) {
    if (p.id === exceptId || !p.ws) continue;
    if (p.ws.readyState === 1) p.ws.send(data);
  }
}

function send(player, msg) {
  if (player.ws?.readyState === 1) player.ws.send(JSON.stringify(msg));
}

function relayVoiceChunk(room, from, msg) {
  if (typeof msg.chunk !== 'string' || msg.chunk.length > 28000) return;
  broadcast(room, {
    type: 'voiceChunk',
    from: from.id,
    chunk: msg.chunk,
    rate: Number(msg.rate) || 48000,
  }, from.id);
}

function spawnPlayer(room, player) {
  const sp = pickSpawn(room);
  player.pos = { x: sp.x, y: sp.y, z: sp.z };
  player.yaw = sp.yaw;
  player.pitch = 0;
  player.hp = GAME_CONFIG.maxHealth;
  player.alive = true;
  player.deadUntil = 0;
  player.damageUntil = 0;
  player.speedUntil = 0;
  if (player.isBot && room.mode === 'practice') {
    player.lives = GAME_CONFIG.lives;
    player.eliminated = false;
  }
  broadcast(room, {
    type: 'respawn', id: player.id,
    pos: [sp.x, sp.y, sp.z], yaw: sp.yaw, hp: player.hp, lives: player.lives,
  });
}

function handleJoin(room, ws, name) {
  const humansBefore = humanCount(room);
  const humanIdx = humansBefore;
  const id = room.nextId++;
  const player = {
    ws, id, isBot: false,
    name: String(name || 'Player').slice(0, 16) || 'Player',
    color: PLAYER_COLORS[humanIdx % PLAYER_COLORS.length],
    pos: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0,
    hp: GAME_CONFIG.maxHealth,
    lives: GAME_CONFIG.lives,
    kills: 0, deaths: 0,
    alive: false, eliminated: false,
    deadUntil: 0, lastShotAt: 0,
    damageUntil: 0, speedUntil: 0,
    moving: false,
    voiceTalking: false,
  };
  room.players.set(id, player);
  ws._playerId = id;
  ws._room = room;

  if (room.mode === 'practice' && !hasPracticeBots(room)) {
    spawnPracticeBots(room, spawnPlayer);
  }

  send(player, {
    type: 'welcome',
    id,
    mode: room.mode,
    config: GAME_CONFIG,
    players: [...room.players.values()].map(publicInfo),
    powerups: room.powerups.map((p) => ({ id: p.id, active: p.active })),
  });
  broadcast(room, { type: 'playerJoined', player: publicInfo(player) }, id);
  spawnPlayer(room, player);
  console.log(`[${room.code}] ${player.name} (#${id}) joined – ${humanCount(room)} player(s)`);
}

function publicInfo(p) {
  return {
    id: p.id, name: p.name, color: p.color,
    pos: [p.pos.x, p.pos.y, p.pos.z], yaw: p.yaw, pitch: p.pitch,
    hp: p.hp, lives: p.lives, kills: p.kills, deaths: p.deaths,
    alive: p.alive, eliminated: p.eliminated,
    isBot: !!p.isBot,
    talking: !!p.voiceTalking,
  };
}

function handleVoiceTalking(room, player, msg) {
  player.voiceTalking = !!msg.talking;
  broadcast(room, { type: 'voiceTalking', id: player.id, talking: player.voiceTalking });
}

function fireShot(room, shooter, origin, dir) {
  const t = now();
  if (!shooter.alive) return false;
  if (t - shooter.lastShotAt < GAME_CONFIG.fireIntervalMs * 0.85) return false;
  shooter.lastShotAt = t;

  const [ox, oy, oz] = origin;
  const [dx, dy, dz] = dir;
  if (![ox, oy, oz, dx, dy, dz].every(Number.isFinite)) return false;

  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-6) return false;
  const nx = dx / len, ny = dy / len, nz = dz / len;

  const MAX_RANGE = 200;
  const wallDist = raycastWorld(ox, oy, oz, nx, ny, nz, MAX_RANGE);

  let hitPlayer = null;
  let hitDist = wallDist;
  let headshot = false;

  for (const target of room.players.values()) {
    if (target.id === shooter.id || !target.alive) continue;
    const cyl = {
      x: target.pos.x, z: target.pos.z,
      y: target.pos.y + PLAYER_HEIGHT / 2, h: PLAYER_HEIGHT, r: PLAYER_RADIUS,
    };
    const td = rayCylinderIntersect(ox, oy, oz, nx, ny, nz, cyl);
    if (td !== null && td < hitDist) {
      hitDist = td;
      hitPlayer = target;
      headshot = (oy + ny * td) > target.pos.y + PLAYER_HEIGHT - 0.35;
    }
  }

  const hitPoint = [ox + nx * hitDist, oy + ny * hitDist, oz + nz * hitDist];

  broadcast(room, {
    type: 'shot', id: shooter.id, origin: [ox, oy, oz], hit: hitPoint,
    surface: hitPlayer ? 'player' : (hitDist < MAX_RANGE ? 'world' : 'none'),
  }, shooter.id);

  if (!hitPlayer) return true;

  let dmg = GAME_CONFIG.damagePerHit;
  if (headshot) dmg *= GAME_CONFIG.headshotMultiplier;
  if (t < shooter.damageUntil) dmg *= GAME_CONFIG.damageBoostMultiplier;
  hitPlayer.hp = Math.max(0, hitPlayer.hp - dmg);

  if (!shooter.isBot) {
    send(shooter, { type: 'hitConfirm', targetId: hitPlayer.id, damage: dmg, headshot, kill: hitPlayer.hp <= 0 });
  }
  send(hitPlayer, { type: 'damaged', by: shooter.id, damage: dmg, hp: hitPlayer.hp, dir: [nx, nz] });

  if (hitPlayer.hp <= 0) {
    hitPlayer.alive = false;
    hitPlayer.deaths++;
    hitPlayer.lives--;
    shooter.kills++;
    const botPractice = hitPlayer.isBot && room.mode === 'practice';
    const eliminated = !botPractice && hitPlayer.lives <= 0;
    if (eliminated) hitPlayer.eliminated = true;
    else hitPlayer.deadUntil = t + GAME_CONFIG.respawnMs;
    broadcast(room, {
      type: 'death',
      id: hitPlayer.id, by: shooter.id, headshot,
      livesLeft: hitPlayer.lives, eliminated,
      killerKills: shooter.kills,
    });
  }
  return true;
}

function handleShoot(room, shooter, msg) {
  const [ox, oy, oz] = msg.origin || [];
  const [dx, dy, dz] = msg.dir || [];
  if (![ox, oy, oz, dx, dy, dz].every(Number.isFinite)) return;

  const ex = shooter.pos.x, ey = shooter.pos.y + 1.62, ez = shooter.pos.z;
  if ((ox - ex) ** 2 + (oy - ey) ** 2 + (oz - ez) ** 2 > 4) return;

  fireShot(room, shooter, [ox, oy, oz], [dx, dy, dz]);
}

function handleState(room, player, msg) {
  if (!player.alive || player.isBot) return;
  const [x, y, z] = msg.pos || [];
  if (![x, y, z].every(Number.isFinite)) return;
  const half = ARENA_SIZE / 2 - 0.5;
  player.pos.x = Math.max(-half, Math.min(half, x));
  player.pos.y = Math.max(0, Math.min(20, y));
  player.pos.z = Math.max(-half, Math.min(half, z));
  player.yaw = Number(msg.yaw) || 0;
  player.pitch = Number(msg.pitch) || 0;
  player.moving = !!msg.moving;
}

function applyPowerup(room, player, pu) {
  const t = now();
  switch (pu.type) {
    case 'health':
      player.hp = Math.min(GAME_CONFIG.maxHealth, player.hp + 40);
      send(player, { type: 'healed', hp: player.hp });
      break;
    case 'ammo':
      send(player, { type: 'ammoPickup', amount: 60 });
      break;
    case 'speed':
      player.speedUntil = t + GAME_CONFIG.powerupDurationMs;
      break;
    case 'damage':
      player.damageUntil = t + GAME_CONFIG.powerupDurationMs;
      break;
  }
  pu.active = false;
  pu.respawnAt = t + GAME_CONFIG.powerupRespawnMs;
  broadcast(room, { type: 'powerupTaken', id: pu.id, by: player.id, puType: pu.type });
}

function gameTick(room) {
  const t = now();

  if (room.mode === 'practice') {
    tickBots(room, t, fireShot);
    tickBotRespawns(room, t, spawnPlayer);
  }

  for (const p of room.players.values()) {
    if (p.isBot) continue;
    if (!p.alive && !p.eliminated && p.deadUntil && t >= p.deadUntil) {
      spawnPlayer(room, p);
    }
  }

  for (const pu of room.powerups) {
    if (!pu.active) {
      if (t >= pu.respawnAt) {
        pu.active = true;
        broadcast(room, { type: 'powerupSpawned', id: pu.id });
      }
      continue;
    }
    const py = pu.elevated || 0;
    for (const p of room.players.values()) {
      if (!p.alive) continue;
      const dx = p.pos.x - pu.x, dz = p.pos.z - pu.z, dy = p.pos.y - py;
      if (dx * dx + dz * dz < 1.5 && Math.abs(dy) < 2) {
        applyPowerup(room, p, pu);
        break;
      }
    }
  }

  if (humanCount(room) > 0 || (room.mode === 'practice' && hasPracticeBots(room))) {
    const players = [...room.players.values()].map((p) => ({
      id: p.id,
      p: [+p.pos.x.toFixed(2), +p.pos.y.toFixed(2), +p.pos.z.toFixed(2)],
      yaw: +p.yaw.toFixed(3), pitch: +p.pitch.toFixed(3),
      hp: p.hp, lives: p.lives, k: p.kills, d: p.deaths,
      alive: p.alive, elim: p.eliminated, mov: p.moving,
      spd: p.speedUntil > t, dmg: p.damageUntil > t,
      bot: !!p.isBot,
    }));
    broadcast(room, { type: 'snap', t, players });
  }
}

setInterval(() => {
  for (const room of rooms.values()) gameTick(room);
}, 1000 / SNAPSHOT_HZ);

wss.on('connection', (ws) => {
  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    const room = ws._room;
    if (msg.type === 'join' && !room) {
      const target = msg.mode === 'practice' ? practiceRoom : publicRoom;
      handleJoin(target, ws, msg.name);
      return;
    }
    if (!room) return;
    const player = room.players.get(ws._playerId);
    if (!player || player.isBot) return;
    switch (msg.type) {
      case 'state': handleState(room, player, msg); break;
      case 'shoot': handleShoot(room, player, msg); break;
      case 'rejoin':
        if (player.eliminated) {
          player.eliminated = false;
          player.lives = GAME_CONFIG.lives;
          spawnPlayer(room, player);
        }
        break;
      case 'voiceChunk':
        relayVoiceChunk(room, player, msg);
        break;
      case 'voiceTalking':
        handleVoiceTalking(room, player, msg);
        break;
    }
  });

  ws.on('close', () => {
    const room = ws._room;
    if (!room) return;
    const player = room.players.get(ws._playerId);
    if (!player) return;
    room.players.delete(player.id);
    broadcast(room, { type: 'playerLeft', id: player.id });
    if (room.mode === 'practice' && humanCount(room) === 0) {
      removePracticeBots(room, broadcast);
    }
    console.log(`[${room.code}] ${player.name} (#${player.id}) left – ${humanCount(room)} player(s)`);
  });
});

httpServer.listen(PORT, () => {
  console.log(`Arena FPS server running at http://localhost:${PORT}`);
});
