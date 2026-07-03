// Shared between the Node server and the browser client.
// All obstacle coordinates are centers; sizes are full extents.

export const ARENA_SIZE = 84;          // playable square, walls at +/- ARENA_SIZE/2
export const WALL_HEIGHT = 6;
export const PLAYER_RADIUS = 0.45;
export const PLAYER_HEIGHT = 1.8;
export const PLAYER_EYE = 1.62;
export const PLAYER_CROUCH_HEIGHT = 1.15;
export const PLAYER_CROUCH_EYE = 0.92;
export const CROUCH_SPEED_MULT = 0.55;

export function playerEyeHeight(crouching) {
  return crouching ? PLAYER_CROUCH_EYE : PLAYER_EYE;
}

export function playerBodyHeight(crouching) {
  return crouching ? PLAYER_CROUCH_HEIGHT : PLAYER_HEIGHT;
}

export const OBSTACLES = [
  // --- central raised platform with four ramps ---
  { type: 'box', kind: 'platform', x: 0, y: 1.0, z: 0, w: 12, h: 2, d: 12 },
  { type: 'ramp', kind: 'ramp', x: 0, y: 0, z: 9.5, w: 6, h: 2, d: 7, dir: 'north' },
  { type: 'ramp', kind: 'ramp', x: 0, y: 0, z: -9.5, w: 6, h: 2, d: 7, dir: 'south' },
  { type: 'ramp', kind: 'ramp', x: 9.5, y: 0, z: 0, w: 7, h: 2, d: 6, dir: 'east' },
  { type: 'ramp', kind: 'ramp', x: -9.5, y: 0, z: 0, w: 7, h: 2, d: 6, dir: 'west' },

  // --- corner pillar clusters ---
  { type: 'cylinder', kind: 'pillar', x: 24, y: 3, z: 24, r: 1.6, h: 6 },
  { type: 'cylinder', kind: 'pillar', x: -24, y: 3, z: 24, r: 1.6, h: 6 },
  { type: 'cylinder', kind: 'pillar', x: 24, y: 3, z: -24, r: 1.6, h: 6 },
  { type: 'cylinder', kind: 'pillar', x: -24, y: 3, z: -24, r: 1.6, h: 6 },

  // --- crate stacks ---
  { type: 'box', kind: 'crate', x: 14, y: 1, z: 18, w: 2, h: 2, d: 2 },
  { type: 'box', kind: 'crate', x: 16.2, y: 1, z: 18, w: 2, h: 2, d: 2 },
  { type: 'box', kind: 'crate', x: 15, y: 3, z: 18, w: 2, h: 2, d: 2 },
  { type: 'box', kind: 'crate', x: -14, y: 1, z: -18, w: 2, h: 2, d: 2 },
  { type: 'box', kind: 'crate', x: -16.2, y: 1, z: -18, w: 2, h: 2, d: 2 },
  { type: 'box', kind: 'crate', x: -15, y: 3, z: -18, w: 2, h: 2, d: 2 },
  { type: 'box', kind: 'crate', x: -18, y: 1, z: 14, w: 2, h: 2, d: 2 },
  { type: 'box', kind: 'crate', x: 18, y: 1, z: -14, w: 2, h: 2, d: 2 },
  { type: 'box', kind: 'crate', x: 30, y: 1, z: 2, w: 2, h: 2, d: 2 },
  { type: 'box', kind: 'crate', x: -30, y: 1, z: -2, w: 2, h: 2, d: 2 },
  { type: 'box', kind: 'crate', x: 2, y: 1, z: 30, w: 2, h: 2, d: 2 },
  { type: 'box', kind: 'crate', x: -2, y: 1, z: -30, w: 2, h: 2, d: 2 },

  // --- long cover walls ---
  { type: 'box', kind: 'wall', x: 0, y: 1.25, z: 22, w: 14, h: 2.5, d: 1.2 },
  { type: 'box', kind: 'wall', x: 0, y: 1.25, z: -22, w: 14, h: 2.5, d: 1.2 },
  { type: 'box', kind: 'wall', x: 22, y: 1.25, z: 0, w: 1.2, h: 2.5, d: 14 },
  { type: 'box', kind: 'wall', x: -22, y: 1.25, z: 0, w: 1.2, h: 2.5, d: 14 },

  // --- mid-lane blockers ---
  { type: 'box', kind: 'barrier', x: 12, y: 0.8, z: -8, w: 5, h: 1.6, d: 1.4 },
  { type: 'box', kind: 'barrier', x: -12, y: 0.8, z: 8, w: 5, h: 1.6, d: 1.4 },
  { type: 'box', kind: 'barrier', x: 8, y: 0.8, z: 12, w: 1.4, h: 1.6, d: 5 },
  { type: 'box', kind: 'barrier', x: -8, y: 0.8, z: -12, w: 1.4, h: 1.6, d: 5 },

  // --- corner bunkers ---
  { type: 'box', kind: 'bunker', x: 32, y: 1.5, z: 32, w: 8, h: 3, d: 1.5 },
  { type: 'box', kind: 'bunker', x: 32, y: 1.5, z: 32, w: 1.5, h: 3, d: 8 },
  { type: 'box', kind: 'bunker', x: -32, y: 1.5, z: -32, w: 8, h: 3, d: 1.5 },
  { type: 'box', kind: 'bunker', x: -32, y: 1.5, z: -32, w: 1.5, h: 3, d: 8 },
  { type: 'box', kind: 'bunker', x: -32, y: 1.5, z: 32, w: 8, h: 3, d: 1.5 },
  { type: 'box', kind: 'bunker', x: 32, y: 1.5, z: -32, w: 8, h: 3, d: 1.5 },
];

// Camera forward is (-sin(yaw), -cos(yaw)); each yaw faces the arena center.
export const SPAWN_POINTS = [
  { x: 29, y: 0, z: 29, yaw: Math.PI / 2 },
  { x: -29, y: 0, z: 29, yaw: -Math.PI / 2 },
  { x: 29, y: 0, z: -29, yaw: Math.PI / 2 },
  { x: -29, y: 0, z: -29, yaw: -Math.PI / 2 },
  { x: 0, y: 0, z: 36, yaw: 0 },
  { x: 0, y: 0, z: -36, yaw: Math.PI },
  { x: 36, y: 0, z: 0, yaw: Math.PI / 2 },
  { x: -36, y: 0, z: 0, yaw: -Math.PI / 2 },
];

export const POWERUP_SPOTS = [
  { id: 0, type: 'health', x: 0, y: 0, z: 0, elevated: 2 },      // on the platform
  { id: 1, type: 'damage', x: 26, y: 0, z: -26, elevated: 0 },
  { id: 2, type: 'speed', x: -26, y: 0, z: 26, elevated: 0 },
  { id: 3, type: 'ammo', x: 18, y: 0, z: 18, elevated: 0 },
  { id: 4, type: 'ammo', x: -18, y: 0, z: -18, elevated: 0 },
  { id: 5, type: 'health', x: -30, y: 0, z: 6, elevated: 0 },
  { id: 6, type: 'health', x: 30, y: 0, z: -6, elevated: 0 },
  { id: 7, type: 'speed', x: 6, y: 0, z: -30, elevated: 0 },
];

export const GAME_CONFIG = {
  maxHealth: 100,
  lives: 5,
  respawnMs: 3000,
  powerupRespawnMs: 15000,
  powerupDurationMs: 9000,
  moveSpeed: 7.5,
  sprintMultiplier: 1.45,
  speedBoostMultiplier: 1.5,
  damageBoostMultiplier: 2,
};

// ---------- geometry helpers (shared collision / raycast logic) ----------

// Returns the ground height of a ramp at (x, z), or null when outside its footprint.
export function rampHeightAt(o, x, z) {
  const hw = o.w / 2, hd = o.d / 2;
  if (x < o.x - hw || x > o.x + hw || z < o.z - hd || z > o.z + hd) return null;
  // Each ramp rises toward the central platform at the origin.
  let t;
  switch (o.dir) {
    case 'north': t = (o.z + hd - z) / o.d; break;  // sits at +z, rises toward -z
    case 'south': t = (z - (o.z - hd)) / o.d; break; // sits at -z, rises toward +z
    case 'east': t = (o.x + hw - x) / o.w; break;    // sits at +x, rises toward -x
    case 'west': t = (x - (o.x - hw)) / o.w; break;  // sits at -x, rises toward +x
    default: t = 0;
  }
  return Math.max(0, Math.min(1, t)) * o.h;
}

// Axis-aligned expansion test: does a vertical capsule at (px, pz) with foot
// height py overlap this box obstacle horizontally AND vertically?
export function boxOverlaps(o, px, py, pz, radius, height) {
  const hw = o.w / 2 + radius, hd = o.d / 2 + radius;
  if (px < o.x - hw || px > o.x + hw || pz < o.z - hd || pz > o.z + hd) return false;
  const top = o.y + o.h / 2, bottom = o.y - o.h / 2;
  return py < top && py + height > bottom;
}

// Ray vs AABB (slab method). Returns distance t or null.
export function rayBoxIntersect(ox, oy, oz, dx, dy, dz, box) {
  const minX = box.x - box.w / 2, maxX = box.x + box.w / 2;
  const minY = box.y - box.h / 2, maxY = box.y + box.h / 2;
  const minZ = box.z - box.d / 2, maxZ = box.z + box.d / 2;
  let tmin = -Infinity, tmax = Infinity;
  const p = [ox, oy, oz], d = [dx, dy, dz];
  const min = [minX, minY, minZ], max = [maxX, maxY, maxZ];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) {
      if (p[i] < min[i] || p[i] > max[i]) return null;
    } else {
      let t1 = (min[i] - p[i]) / d[i];
      let t2 = (max[i] - p[i]) / d[i];
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return null;
    }
  }
  return tmax < 0 ? null : Math.max(tmin, 0);
}

// Ray vs infinite-ish vertical cylinder, clipped by height. Returns t or null.
export function rayCylinderIntersect(ox, oy, oz, dx, dy, dz, cyl) {
  const cx = cyl.x, cz = cyl.z;
  const rx = ox - cx, rz = oz - cz;
  const a = dx * dx + dz * dz;
  if (a < 1e-9) return null;
  const b = 2 * (rx * dx + rz * dz);
  const c = rx * rx + rz * rz - cyl.r * cyl.r;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  if (t < 0) return null;
  const y = oy + dy * t;
  const bottom = cyl.y - cyl.h / 2, top = cyl.y + cyl.h / 2;
  if (y < bottom || y > top) return null;
  return t;
}

// Ray vs ramp wedge: clip the ray to the ramp's bounding box, then march
// samples checking whether the ray dips below the sloped top surface.
export function rayRampIntersect(ox, oy, oz, dx, dy, dz, o) {
  const bb = { x: o.x, y: o.y + o.h / 2, z: o.z, w: o.w, h: o.h, d: o.d };
  const tEnter = rayBoxIntersect(ox, oy, oz, dx, dy, dz, bb);
  if (tEnter === null) return null;
  // find exit t along each axis to bound the sample range
  const span = Math.hypot(o.w, o.h, o.d);
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    const t = tEnter + (span / steps) * i;
    const px = ox + dx * t, py = oy + dy * t, pz = oz + dz * t;
    const h = rampHeightAt(o, px, pz);
    if (h === null) {
      if (i > 0) return null; // exited the footprint without dipping under
      continue;
    }
    if (py <= h + o.y) return t;
  }
  return null;
}

// Distance along ray at which it first hits world geometry (walls, boxes,
// pillars, ramp wedges). Used to check line-of-sight for shots.
export function raycastWorld(ox, oy, oz, dx, dy, dz, maxDist) {
  let best = maxDist;
  const half = ARENA_SIZE / 2;
  // perimeter walls as 4 boxes
  const walls = [
    { x: 0, y: WALL_HEIGHT / 2, z: -half, w: ARENA_SIZE, h: WALL_HEIGHT, d: 1 },
    { x: 0, y: WALL_HEIGHT / 2, z: half, w: ARENA_SIZE, h: WALL_HEIGHT, d: 1 },
    { x: -half, y: WALL_HEIGHT / 2, z: 0, w: 1, h: WALL_HEIGHT, d: ARENA_SIZE },
    { x: half, y: WALL_HEIGHT / 2, z: 0, w: 1, h: WALL_HEIGHT, d: ARENA_SIZE },
  ];
  for (const w of walls) {
    const t = rayBoxIntersect(ox, oy, oz, dx, dy, dz, w);
    if (t !== null && t < best) best = t;
  }
  // floor
  if (dy < -1e-9) {
    const t = -oy / dy;
    if (t > 0 && t < best) best = t;
  }
  for (const o of OBSTACLES) {
    let t = null;
    if (o.type === 'cylinder') {
      t = rayCylinderIntersect(ox, oy, oz, dx, dy, dz, o);
    } else if (o.type === 'ramp') {
      t = rayRampIntersect(ox, oy, oz, dx, dy, dz, o);
    } else {
      t = rayBoxIntersect(ox, oy, oz, dx, dy, dz, o);
    }
    if (t !== null && t < best) best = t;
  }
  return best;
}

export const STEP_UP = 0.55;

/** Walkable ground height under (px, pz), matching client movement logic. */
export function groundHeightAt(px, pz, py, bodyHeight = PLAYER_HEIGHT) {
  let ground = 0;
  for (const o of OBSTACLES) {
    if (o.type === 'ramp') {
      const h = rampHeightAt(o, px, pz);
      if (h !== null && h > ground && h <= py + STEP_UP) ground = h;
    } else if (o.type === 'box') {
      const hw = o.w / 2, hd = o.d / 2;
      if (px >= o.x - hw - PLAYER_RADIUS * 0.4 && px <= o.x + hw + PLAYER_RADIUS * 0.4 &&
          pz >= o.z - hd - PLAYER_RADIUS * 0.4 && pz <= o.z + hd + PLAYER_RADIUS * 0.4) {
        const top = o.y + o.h / 2;
        if (top > ground && top <= py + STEP_UP) ground = top;
      }
    }
  }
  return ground;
}

export function clampToArena(x, z) {
  const half = ARENA_SIZE / 2 - PLAYER_RADIUS - 0.5;
  return {
    x: Math.max(-half, Math.min(half, x)),
    z: Math.max(-half, Math.min(half, z)),
  };
}

/** Push a feet position out of walls, pillars, and crates. */
export function resolveHorizontalCollisions(px, py, pz, bodyHeight = PLAYER_HEIGHT) {
  const clamped = clampToArena(px, pz);
  let x = clamped.x, z = clamped.z;

  for (const o of OBSTACLES) {
    if (o.type === 'ramp') continue;
    if (o.type === 'cylinder') {
      const dx = x - o.x, dz = z - o.z;
      const distSq = dx * dx + dz * dz;
      const minDist = o.r + PLAYER_RADIUS;
      if (distSq < minDist * minDist && py < o.y + o.h / 2) {
        const dist = Math.sqrt(distSq) || 0.001;
        x = o.x + (dx / dist) * minDist;
        z = o.z + (dz / dist) * minDist;
      }
      continue;
    }
    const top = o.y + o.h / 2;
    const bottom = o.y - o.h / 2;
    if (py + STEP_UP >= top) continue;
    if (py + bodyHeight <= bottom) continue;
    const hw = o.w / 2 + PLAYER_RADIUS, hd = o.d / 2 + PLAYER_RADIUS;
    const ox = x - o.x, oz = z - o.z;
    if (Math.abs(ox) < hw && Math.abs(oz) < hd) {
      const penX = hw - Math.abs(ox);
      const penZ = hd - Math.abs(oz);
      if (penX < penZ) x = o.x + Math.sign(ox || 0.001) * hw;
      else z = o.z + Math.sign(oz || 0.001) * hd;
    }
  }
  return { x, z };
}

/** Apply horizontal delta with obstacle sliding and ground snap. Returns distance moved. */
export function moveWithCollision(pos, mx, mz, bodyHeight = PLAYER_HEIGHT) {
  const startX = pos.x, startZ = pos.z;
  let x = pos.x + mx, z = pos.z + mz;
  let resolved = resolveHorizontalCollisions(x, pos.y, z, bodyHeight);
  x = resolved.x;
  z = resolved.z;

  const moved = Math.hypot(x - startX, z - startZ);
  if (moved < 0.02 && (Math.abs(mx) > 0.001 || Math.abs(mz) > 0.001)) {
    resolved = resolveHorizontalCollisions(startX + mx, pos.y, startZ, bodyHeight);
    const slideX = resolved.x, slideZ = startZ;
    if (Math.hypot(slideX - startX, slideZ - startZ) > moved) {
      x = slideX;
      z = slideZ;
    } else {
      resolved = resolveHorizontalCollisions(startX, pos.y, startZ + mz, bodyHeight);
      x = startX;
      z = resolved.z;
    }
  }

  pos.x = x;
  pos.z = z;
  pos.y = groundHeightAt(pos.x, pos.z, pos.y, bodyHeight);
  return Math.hypot(pos.x - startX, pos.z - startZ);
}
