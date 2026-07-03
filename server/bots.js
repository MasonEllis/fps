import {
  GAME_CONFIG, PLAYER_HEIGHT, PLAYER_EYE, SPAWN_POINTS,
  raycastWorld, moveWithCollision, resolveHorizontalCollisions,
} from '../shared/map.js';
import { spreadDirection, getWeaponDef } from '../shared/weapons.js';

const BOT_NAMES = ['Spectre', 'Viper', 'Ghost', 'Wraith', 'Rogue', 'Phantom'];
const BOT_COLORS = [0x78909c, 0x8d6e63, 0x7e57c2, 0x546e7a, 0x6d4c41, 0x455a64];
const BOT_PRIMARY_WEAPONS = ['ar', 'sniper', 'shotgun', 'smg'];
export const PRACTICE_BOT_COUNT = 4;

const BOT_SPEED = 4.2;
const PRACTICE_GRACE_MS = 8000;
const STAGGER_ENGAGE_MS = 2200;
const MAX_PURSUERS = 2;

export function spawnPracticeBots(room, spawnPlayer, human) {
  const used = new Set();
  for (let i = 0; i < PRACTICE_BOT_COUNT; i++) {
    const id = room.nextId++;
    const bot = {
      ws: null, id, isBot: true,
      name: BOT_NAMES[i % BOT_NAMES.length],
      color: BOT_COLORS[i % BOT_COLORS.length],
      pos: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0,
      hp: GAME_CONFIG.maxHealth,
      lives: GAME_CONFIG.lives,
      kills: 0, deaths: 0,
      alive: false, eliminated: false,
      deadUntil: 0, lastShotAt: 0,
      damageUntil: 0, speedUntil: 0,
      moving: false,
      wanderAngle: Math.random() * Math.PI * 2,
      nextTurnAt: 0,
      engageAfter: 0,
      activeSlot: 'primary',
      primaryWeapon: BOT_PRIMARY_WEAPONS[i % BOT_PRIMARY_WEAPONS.length],
    };
    room.players.set(id, bot);
    const sp = human ? pickBotSpawn(room, human, used) : null;
    spawnPlayer(room, bot, sp);
  }
}

export function onPracticeHumanJoined(room, t) {
  room.practiceHumanJoinedAt = t;
  let i = 0;
  for (const bot of room.players.values()) {
    if (!bot.isBot) continue;
    bot.engageAfter = t + PRACTICE_GRACE_MS + i * STAGGER_ENGAGE_MS;
    bot.lastShotAt = t;
    bot.wanderAngle = Math.random() * Math.PI * 2;
    bot.nextTurnAt = t + 400 + Math.random() * 1200;
    i++;
  }
}

export function removePracticeBots(room, broadcast) {
  for (const [id, p] of room.players) {
    if (!p.isBot) continue;
    room.players.delete(id);
    broadcast(room, { type: 'playerLeft', id });
  }
  room.practiceHumanJoinedAt = 0;
}

export function hasPracticeBots(room) {
  return [...room.players.values()].some((p) => p.isBot);
}

function pickBotSpawn(room, human, used) {
  let best = null, bestScore = -1;
  for (const sp of SPAWN_POINTS) {
    const key = `${sp.x},${sp.z}`;
    if (used.has(key)) continue;
    const dx = sp.x - human.pos.x, dz = sp.z - human.pos.z;
    let score = dx * dx + dz * dz;
    for (const p of room.players.values()) {
      if (!p.isBot || !p.alive) continue;
      const bdx = p.pos.x - sp.x, bdz = p.pos.z - sp.z;
      score += (bdx * bdx + bdz * bdz) * 0.35;
    }
    if (score > bestScore) { bestScore = score; best = sp; }
  }
  if (!best) best = SPAWN_POINTS[used.size % SPAWN_POINTS.length];
  used.add(`${best.x},${best.z}`);
  return best;
}

function findHuman(room) {
  for (const p of room.players.values()) {
    if (!p.isBot && p.alive) return p;
  }
  return null;
}

function botDistances(room, target) {
  const list = [];
  for (const bot of room.players.values()) {
    if (!bot.isBot || !bot.alive) continue;
    const dx = target.pos.x - bot.pos.x, dz = target.pos.z - bot.pos.z;
    list.push({ bot, dist: Math.hypot(dx, dz) });
  }
  list.sort((a, b) => a.dist - b.dist);
  return list;
}

function botShootRange(weaponId) {
  switch (weaponId) {
    case 'sniper': return 36;
    case 'shotgun': return 14;
    case 'smg': return 18;
    default: return 24;
  }
}

function botShootInterval(weaponId) {
  const w = getWeaponDef(weaponId);
  return Math.max(w.fireIntervalMs * 3.2, 600);
}

function botAimSpread(weaponId, dist, shootRange) {
  const w = getWeaponDef(weaponId);
  const base = (w.spread || 0) + 0.07;
  return base + (dist / shootRange) * 0.05;
}

function botApproach(weaponId, dist) {
  switch (weaponId) {
    case 'sniper':
      if (dist > 30) return 0.55;
      if (dist < 22) return -0.35;
      return 0.05;
    case 'shotgun':
      if (dist > 12) return 0.75;
      if (dist < 7) return -0.25;
      return 0.1;
    case 'smg':
      if (dist > 16) return 0.7;
      if (dist < 9) return -0.25;
      return 0.2;
    default:
      if (dist > 18) return 0.65;
      if (dist < 10) return -0.3;
      return 0.15;
  }
}

function hasLineOfSight(ax, ay, az, bx, by, bz) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const len = Math.hypot(dx, dy, dz);
  if (len < 0.5) return true;
  const nx = dx / len, ny = dy / len, nz = dz / len;
  const wall = raycastWorld(ax, ay, az, nx, ny, nz, len - 0.3);
  return wall >= len - 0.5;
}

function redirectFromWall(bot) {
  for (let i = 0; i < 8; i++) {
    const angle = bot.wanderAngle + i * (Math.PI / 4);
    const sin = Math.sin(angle), cos = Math.cos(angle);
    const probeX = bot.pos.x - sin * 2;
    const probeZ = bot.pos.z - cos * 2;
    const resolved = resolveHorizontalCollisions(probeX, bot.pos.y, probeZ);
    if (Math.hypot(resolved.x - bot.pos.x, resolved.z - bot.pos.z) > 1.2) {
      bot.wanderAngle = angle;
      return;
    }
  }
  bot.wanderAngle += Math.PI * (0.5 + Math.random() * 0.5);
}

function tickPatrol(bot, t, speedMult = 0.55) {
  if (t >= bot.nextTurnAt) {
    bot.wanderAngle += (Math.random() - 0.5) * 1.4;
    bot.nextTurnAt = t + 1800 + Math.random() * 2400;
  }
  bot.yaw = bot.wanderAngle;
  bot.pitch = 0;
  const sin = Math.sin(bot.wanderAngle), cos = Math.cos(bot.wanderAngle);
  const step = BOT_SPEED * speedMult * (1 / 20);
  const moved = moveWithCollision(bot.pos, -sin * step, -cos * step);
  if (moved < step * 0.25) redirectFromWall(bot);
  bot.moving = moved > 0.01;
}

function tickCombat(room, bot, target, t, fireShot) {
  const tx = target.pos.x - bot.pos.x;
  const tz = target.pos.z - bot.pos.z;
  const dist = Math.hypot(tx, tz);
  bot.yaw = Math.atan2(-tx, -tz);
  bot.pitch = dist > 1
    ? Math.atan2((target.pos.y + PLAYER_EYE) - (bot.pos.y + PLAYER_EYE), dist)
    : 0;
  bot.pitch = Math.max(-0.35, Math.min(0.35, bot.pitch));

  if (t >= bot.nextTurnAt) {
    bot.wanderAngle = (Math.random() - 0.5) * 0.9;
    bot.nextTurnAt = t + 1400 + Math.random() * 2000;
  }
  const weaponId = bot.primaryWeapon || 'ar';
  const shootRange = botShootRange(weaponId);
  const shootInterval = botShootInterval(weaponId);
  const approach = botApproach(weaponId, dist);
  const sin = Math.sin(bot.yaw), cos = Math.cos(bot.yaw);
  const mx = (-sin * approach + cos * bot.wanderAngle) * BOT_SPEED * (1 / 20);
  const mz = (-cos * approach - sin * bot.wanderAngle) * BOT_SPEED * (1 / 20);
  const moved = moveWithCollision(bot.pos, mx, mz);
  if (moved < Math.hypot(mx, mz) * 0.25) redirectFromWall(bot);
  bot.moving = moved > 0.01;

  if (dist > shootRange || t - bot.lastShotAt < shootInterval) return;

  const ox = bot.pos.x, oy = bot.pos.y + PLAYER_EYE, oz = bot.pos.z;
  const aimY = target.pos.y + PLAYER_HEIGHT * 0.5;
  if (!hasLineOfSight(ox, oy, oz, target.pos.x, aimY, target.pos.z)) return;

  const dx = target.pos.x - ox, dy = aimY - oy, dz = target.pos.z - oz;
  const spread = botAimSpread(weaponId, dist, shootRange);
  const [jx, jy, jz] = spreadDirection(dx, dy, dz, spread);
  fireShot(room, bot, [ox, oy, oz], [jx, jy, jz], weaponId);
}

export function tickBots(room, t, fireShot) {
  const human = findHuman(room);
  if (!human) {
    for (const bot of room.players.values()) {
      if (!bot.isBot || !bot.alive) continue;
      tickPatrol(bot, t);
    }
    return;
  }

  const graceEnds = (room.practiceHumanJoinedAt || 0) + PRACTICE_GRACE_MS;
  const inGrace = t < graceEnds;

  const pursuers = new Set();
  if (!inGrace) {
    const ranked = botDistances(room, human);
    for (let i = 0; i < Math.min(MAX_PURSUERS, ranked.length); i++) {
      const { bot } = ranked[i];
      if (t >= bot.engageAfter) pursuers.add(bot.id);
    }
  }

  for (const bot of room.players.values()) {
    if (!bot.isBot || !bot.alive) continue;

    if (inGrace || t < bot.engageAfter || !pursuers.has(bot.id)) {
      tickPatrol(bot, t, inGrace ? 0.45 : 0.5);
      continue;
    }

    tickCombat(room, bot, human, t, fireShot);
  }
}

// Respawn practice bots on their death timer (they never leave the room).
export function tickBotRespawns(room, t, spawnPlayer) {
  for (const bot of room.players.values()) {
    if (!bot.isBot || bot.alive) continue;
    if (bot.deadUntil && t >= bot.deadUntil) {
      spawnPlayer(room, bot);
    }
  }
}