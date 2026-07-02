import {
  GAME_CONFIG, PLAYER_HEIGHT, PLAYER_EYE,
  raycastWorld,
} from '../shared/map.js';

const BOT_NAMES = ['Spectre', 'Viper', 'Ghost', 'Wraith', 'Rogue', 'Phantom'];
const BOT_COLORS = [0x78909c, 0x8d6e63, 0x7e57c2, 0x546e7a, 0x6d4c41, 0x455a64];
export const PRACTICE_BOT_COUNT = 4;

const BOT_SPEED = 5.5;
const BOT_SHOOT_RANGE = 38;
const BOT_SHOOT_INTERVAL = 520;

export function spawnPracticeBots(room, spawnPlayer) {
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
    };
    room.players.set(id, bot);
    spawnPlayer(room, bot);
  }
}

export function removePracticeBots(room, broadcast) {
  for (const [id, p] of room.players) {
    if (!p.isBot) continue;
    room.players.delete(id);
    broadcast(room, { type: 'playerLeft', id });
  }
}

export function hasPracticeBots(room) {
  return [...room.players.values()].some((p) => p.isBot);
}

function nearestHuman(room, from) {
  let best = null, bestDist = Infinity;
  for (const p of room.players.values()) {
    if (p.isBot || !p.alive) continue;
    const dx = p.pos.x - from.pos.x, dz = p.pos.z - from.pos.z;
    const d = dx * dx + dz * dz;
    if (d < bestDist) { bestDist = d; best = p; }
  }
  return best;
}

function hasLineOfSight(ax, ay, az, bx, by, bz) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const len = Math.hypot(dx, dy, dz);
  if (len < 0.5) return true;
  const nx = dx / len, ny = dy / len, nz = dz / len;
  const wall = raycastWorld(ax, ay, az, nx, ny, nz, len - 0.3);
  return wall >= len - 0.5;
}

export function tickBots(room, t, fireShot) {
  for (const bot of room.players.values()) {
    if (!bot.isBot || !bot.alive) continue;

    const target = nearestHuman(room, bot);
    if (!target) {
      bot.moving = false;
      continue;
    }

    const tx = target.pos.x - bot.pos.x;
    const tz = target.pos.z - bot.pos.z;
    const dist = Math.hypot(tx, tz);
    bot.yaw = Math.atan2(-tx, -tz);
    bot.pitch = dist > 1
      ? Math.atan2((target.pos.y + PLAYER_EYE) - (bot.pos.y + PLAYER_EYE), dist)
      : 0;
    bot.pitch = Math.max(-0.4, Math.min(0.4, bot.pitch));

    // Strafe toward target when far; hold distance when close.
    if (t >= bot.nextTurnAt) {
      bot.wanderAngle = (Math.random() - 0.5) * 1.2;
      bot.nextTurnAt = t + 1200 + Math.random() * 1800;
    }
    const approach = dist > 14 ? 1 : dist < 8 ? -0.35 : 0;
    const sin = Math.sin(bot.yaw), cos = Math.cos(bot.yaw);
    const mx = (-sin * approach + cos * bot.wanderAngle) * BOT_SPEED * (1 / 20);
    const mz = (-cos * approach - sin * bot.wanderAngle) * BOT_SPEED * (1 / 20);
    bot.pos.x += mx;
    bot.pos.z += mz;
    bot.moving = Math.abs(mx) + Math.abs(mz) > 0.01;

    if (dist < BOT_SHOOT_RANGE && t - bot.lastShotAt >= BOT_SHOOT_INTERVAL) {
      const ox = bot.pos.x, oy = bot.pos.y + PLAYER_EYE, oz = bot.pos.z;
      const aimY = target.pos.y + PLAYER_HEIGHT * 0.55;
      if (hasLineOfSight(ox, oy, oz, target.pos.x, aimY, target.pos.z)) {
        const dx = target.pos.x - ox, dy = aimY - oy, dz = target.pos.z - oz;
        fireShot(room, bot, [ox, oy, oz], [dx, dy, dz]);
      }
    }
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
