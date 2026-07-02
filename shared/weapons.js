// Weapon definitions and wall pickup spots shared by server and client.

export const WEAPON_DEFS = {
  pistol: {
    id: 'pistol',
    label: 'PISTOL',
    slot: 'sidearm',
    fireIntervalMs: 280,
    damagePerHit: 18,
    headshotMultiplier: 2,
    magSize: 12,
    reserveAmmo: 48,
    reloadMs: 1200,
    range: 120,
    pellets: 1,
    spread: 0,
    adsFov: 62,
    adsSpreadMult: 0.45,
    adsSpeedMult: 0.65,
    adsSensMult: 0.7,
    scoped: false,
    automatic: false,
  },
  ar: {
    id: 'ar',
    label: 'ASSAULT RIFLE',
    slot: 'primary',
    fireIntervalMs: 140,
    damagePerHit: 22,
    headshotMultiplier: 2,
    magSize: 30,
    reserveAmmo: 90,
    reloadMs: 1400,
    range: 200,
    pellets: 1,
    spread: 0,
    adsFov: 58,
    adsSpreadMult: 0.15,
    adsSpeedMult: 0.55,
    adsSensMult: 0.6,
    scoped: false,
  },
  sniper: {
    id: 'sniper',
    label: 'SNIPER',
    slot: 'primary',
    fireIntervalMs: 1100,
    damagePerHit: 85,
    headshotMultiplier: 2.5,
    magSize: 5,
    reserveAmmo: 15,
    reloadMs: 2200,
    range: 300,
    pellets: 1,
    spread: 0,
    adsFov: 26,
    adsSpreadMult: 0,
    adsSpeedMult: 0.42,
    adsSensMult: 0.48,
    scoped: true,
  },
  shotgun: {
    id: 'shotgun',
    label: 'SHOTGUN',
    slot: 'primary',
    fireIntervalMs: 750,
    damagePerHit: 18,
    headshotMultiplier: 1.5,
    damageFalloff: { near: 10, far: 45, minRatio: 0.22 },
    magSize: 6,
    reserveAmmo: 18,
    reloadMs: 1800,
    range: 45,
    pellets: 8,
    spread: 0.085,
    adsFov: 60,
    adsSpreadMult: 0.35,
    adsSpeedMult: 0.6,
    adsSensMult: 0.65,
    scoped: false,
  },
  smg: {
    id: 'smg',
    label: 'SMG',
    slot: 'primary',
    fireIntervalMs: 75,
    damagePerHit: 14,
    headshotMultiplier: 1.8,
    magSize: 25,
    reserveAmmo: 75,
    reloadMs: 1300,
    range: 130,
    pellets: 1,
    spread: 0.025,
    adsFov: 58,
    adsSpreadMult: 0.2,
    adsSpeedMult: 0.58,
    adsSensMult: 0.62,
    scoped: false,
  },
};

export const HIP_FOV = 78;

// One primary at the center of each outer perimeter wall (inset so players can reach the pad).
export const WEAPON_PICKUP_RADIUS = 2.8;

export const WEAPON_WALL_POINTS = [
  { id: 0, weapon: 'ar', wall: 'north', x: 0, y: 0, z: 40.5 },
  { id: 1, weapon: 'sniper', wall: 'south', x: 0, y: 0, z: -40.5 },
  { id: 2, weapon: 'shotgun', wall: 'east', x: 40.5, y: 0, z: 0 },
  { id: 3, weapon: 'smg', wall: 'west', x: -40.5, y: 0, z: 0 },
];

export const WEAPON_STYLE = {
  pistol: { color: 0xb0bec5, emissive: 0x78909c, label: 'P', short: 'PISTOL' },
  ar: { color: 0xff5722, emissive: 0xe64a19, label: 'AR', short: 'ASSAULT RIFLE' },
  sniper: { color: 0x7e57c2, emissive: 0x5e35b1, label: 'SN', short: 'SNIPER' },
  shotgun: { color: 0xffc107, emissive: 0xff8f00, label: 'SG', short: 'SHOTGUN' },
  smg: { color: 0x26c6da, emissive: 0x00acc1, label: 'SMG', short: 'SUBMACHINE GUN' },
};

export function getWeaponDef(id) {
  return WEAPON_DEFS[id] || WEAPON_DEFS.pistol;
}

export function getActiveWeaponId(player) {
  if (player.activeSlot === 'primary' && player.primaryWeapon) return player.primaryWeapon;
  return 'pistol';
}

export function getActiveWeapon(player) {
  return getWeaponDef(getActiveWeaponId(player));
}

export function freshAmmo(weaponId) {
  const w = getWeaponDef(weaponId);
  return { mag: w.magSize, reserve: w.reserveAmmo };
}

export function initWeaponState(player) {
  player.activeSlot = 'sidearm';
  player.primaryWeapon = null;
  player.ammo = { pistol: freshAmmo('pistol') };
  player.reloading = false;
  player.reloadEndsAt = 0;
}

export function spreadDirection(dx, dy, dz, spread) {
  if (!spread) return [dx, dy, dz];
  const yaw = Math.atan2(-dx, -dz) + (Math.random() - 0.5) * spread * 2;
  const pitch = Math.asin(Math.max(-1, Math.min(1, dy))) + (Math.random() - 0.5) * spread;
  const cosP = Math.cos(pitch);
  return [-Math.sin(yaw) * cosP, Math.sin(pitch), -Math.cos(yaw) * cosP];
}

/** Per-pellet damage; optional falloff (e.g. shotgun) scales down at range. */
export function computeHitDamage(weapon, distance) {
  let dmg = weapon.damagePerHit;
  const falloff = weapon.damageFalloff;
  if (falloff && distance > falloff.near) {
    const span = Math.max(0.001, falloff.far - falloff.near);
    const t = Math.min(1, (distance - falloff.near) / span);
    const mult = 1 + t * (falloff.minRatio - 1);
    dmg *= mult;
  }
  return dmg;
}