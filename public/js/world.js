import * as THREE from 'three';
import { ARENA_SIZE, WALL_HEIGHT, OBSTACLES, POWERUP_SPOTS } from '../shared/map.js';
import { WEAPON_WALL_POINTS, WEAPON_STYLE } from '../shared/weapons.js';

const WALL_YAW = { north: Math.PI, south: 0, east: Math.PI / 2, west: -Math.PI / 2 };

// ---------- procedural canvas textures ----------

function makeCanvas(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function floorTexture() {
  return makeCanvas(512, (ctx, s) => {
    ctx.fillStyle = '#3a4048';
    ctx.fillRect(0, 0, s, s);
    // large plates
    const n = 4, cell = s / n;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const shade = 52 + Math.floor(Math.random() * 14);
        ctx.fillStyle = `rgb(${shade},${shade + 5},${shade + 11})`;
        ctx.fillRect(i * cell + 2, j * cell + 2, cell - 4, cell - 4);
      }
    }
    // scratches / noise
    ctx.globalAlpha = 0.12;
    for (let i = 0; i < 500; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? '#000' : '#889';
      ctx.fillRect(Math.random() * s, Math.random() * s, Math.random() * 3, Math.random() * 3);
    }
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = '#1d2126';
    ctx.lineWidth = 3;
    for (let i = 0; i <= n; i++) {
      ctx.beginPath(); ctx.moveTo(i * cell, 0); ctx.lineTo(i * cell, s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i * cell); ctx.lineTo(s, i * cell); ctx.stroke();
    }
  });
}

function wallTexture() {
  return makeCanvas(512, (ctx, s) => {
    ctx.fillStyle = '#4a5058';
    ctx.fillRect(0, 0, s, s);
    // horizontal panels
    const rows = 5;
    for (let r = 0; r < rows; r++) {
      const shade = 66 + Math.floor(Math.random() * 12);
      ctx.fillStyle = `rgb(${shade},${shade + 4},${shade + 10})`;
      ctx.fillRect(0, r * (s / rows) + 3, s, s / rows - 6);
    }
    ctx.globalAlpha = 0.1;
    for (let i = 0; i < 400; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? '#000' : '#aab';
      ctx.fillRect(Math.random() * s, Math.random() * s, Math.random() * 4, Math.random() * 2);
    }
    // hazard stripe at the bottom
    ctx.globalAlpha = 0.85;
    const stripeH = s * 0.09;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, s - stripeH, s, stripeH);
    ctx.clip();
    for (let x = -s; x < s * 2; x += 40) {
      ctx.fillStyle = '#e6b400';
      ctx.beginPath();
      ctx.moveTo(x, s); ctx.lineTo(x + 20, s); ctx.lineTo(x + 20 + stripeH, s - stripeH);
      ctx.lineTo(x + stripeH, s - stripeH);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  });
}

function crateTexture() {
  return makeCanvas(256, (ctx, s) => {
    ctx.fillStyle = '#7a5c34';
    ctx.fillRect(0, 0, s, s);
    ctx.globalAlpha = 0.25;
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? '#5c421f' : '#96733f';
      ctx.fillRect(0, Math.random() * s, s, 2 + Math.random() * 4);
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#4a3418';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, s - 14, s - 14);
    ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(s, s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(s, 0); ctx.lineTo(0, s); ctx.stroke();
  });
}

function concreteTexture(base = '#5a6068') {
  return makeCanvas(256, (ctx, s) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    ctx.globalAlpha = 0.08;
    for (let i = 0; i < 800; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? '#000' : '#fff';
      ctx.fillRect(Math.random() * s, Math.random() * s, 2, 2);
    }
    ctx.globalAlpha = 0.15;
    ctx.strokeStyle = '#2a2e34';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      let x = Math.random() * s, y = 0;
      ctx.moveTo(x, y);
      while (y < s) { y += 20 + Math.random() * 30; x += (Math.random() - 0.5) * 30; ctx.lineTo(x, y); }
      ctx.stroke();
    }
  });
}

// ---------- world construction ----------

export const POWERUP_STYLE = {
  health: { color: 0x00e676, emissive: 0x00c853, label: '+' },
  ammo: { color: 0xffc107, emissive: 0xff8f00, label: 'A' },
  speed: { color: 0x40c4ff, emissive: 0x0091ea, label: 'S' },
  damage: { color: 0xff1744, emissive: 0xd50000, label: 'D' },
};

export function buildWorld(scene) {
  const half = ARENA_SIZE / 2;

  // fog + sky
  scene.fog = new THREE.FogExp2(0x10151d, 0.009);
  scene.background = new THREE.Color(0x10151d);

  // lighting
  const hemi = new THREE.HemisphereLight(0xbdd0e8, 0x6a625a, 1.5);
  scene.add(hemi);
  scene.add(new THREE.AmbientLight(0x5a6472, 0.9));
  const sun = new THREE.DirectionalLight(0xfff2e0, 2.0);
  sun.position.set(30, 55, 20);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -55;
  sun.shadow.camera.right = 55;
  sun.shadow.camera.top = 55;
  sun.shadow.camera.bottom = -55;
  sun.shadow.camera.far = 150;
  sun.shadow.bias = -0.0004;
  scene.add(sun);

  // accent point lights at corners
  const accents = [
    [24, 6.5, 24, 0xff6d3a], [-24, 6.5, -24, 0xff6d3a],
    [-24, 6.5, 24, 0x2ec7ff], [24, 6.5, -24, 0x2ec7ff],
  ];
  for (const [x, y, z, color] of accents) {
    const pl = new THREE.PointLight(color, 40, 30, 1.8);
    pl.position.set(x, y, z);
    scene.add(pl);
  }

  // floor
  const floorTex = floorTexture();
  floorTex.repeat.set(ARENA_SIZE / 8, ARENA_SIZE / 8);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(ARENA_SIZE, ARENA_SIZE),
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.85, metalness: 0.15 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // perimeter walls
  const wallTex = wallTexture();
  wallTex.repeat.set(ARENA_SIZE / 10, 1);
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.8, metalness: 0.2 });
  const wallGeoH = new THREE.BoxGeometry(ARENA_SIZE + 2, WALL_HEIGHT, 1);
  const wallGeoV = new THREE.BoxGeometry(1, WALL_HEIGHT, ARENA_SIZE + 2);
  const wallDefs = [
    [wallGeoH, 0, -half], [wallGeoH, 0, half],
    [wallGeoV, -half, 0], [wallGeoV, half, 0],
  ];
  for (const [geo, x, z] of wallDefs) {
    const m = new THREE.Mesh(geo, wallMat);
    m.position.set(x, WALL_HEIGHT / 2, z);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  }

  // wall edge glow strips
  const stripMat = new THREE.MeshBasicMaterial({ color: 0x1de9ff });
  const stripGeoH = new THREE.BoxGeometry(ARENA_SIZE + 2, 0.12, 0.12);
  const stripGeoV = new THREE.BoxGeometry(0.12, 0.12, ARENA_SIZE + 2);
  for (const [geo, x, z] of [
    [stripGeoH, 0, -half + 0.55], [stripGeoH, 0, half - 0.55],
    [stripGeoV, -half + 0.55, 0], [stripGeoV, half - 0.55, 0],
  ]) {
    const m = new THREE.Mesh(geo, stripMat);
    m.position.set(x, WALL_HEIGHT - 0.3, z);
    scene.add(m);
  }

  // weapon bay markers on outer wall centers (color matches pad weapons)
  const weaponBayMarkers = [
    { x: 0, z: half - 0.48, w: 5.5, d: 0.2, color: WEAPON_STYLE.ar.color, emissive: WEAPON_STYLE.ar.emissive },
    { x: 0, z: -half + 0.48, w: 5.5, d: 0.2, color: WEAPON_STYLE.sniper.color, emissive: WEAPON_STYLE.sniper.emissive },
    { x: half - 0.48, z: 0, w: 0.2, d: 5.5, color: WEAPON_STYLE.shotgun.color, emissive: WEAPON_STYLE.shotgun.emissive },
    { x: -half + 0.48, z: 0, w: 0.2, d: 5.5, color: WEAPON_STYLE.smg.color, emissive: WEAPON_STYLE.smg.emissive },
  ];
  for (const bay of weaponBayMarkers) {
    const marker = new THREE.Mesh(
      new THREE.BoxGeometry(bay.w, 4.8, bay.d),
      new THREE.MeshStandardMaterial({
        color: bay.color, emissive: bay.emissive, emissiveIntensity: 1.1,
        roughness: 0.35, metalness: 0.4,
      })
    );
    marker.position.set(bay.x, 2.6, bay.z);
    scene.add(marker);
    const bayLight = new THREE.PointLight(bay.color, 30, 22, 1.5);
    bayLight.position.set(bay.x, 3.5, bay.z);
    scene.add(bayLight);
  }

  // obstacle materials by kind
  const crateMat = new THREE.MeshStandardMaterial({ map: crateTexture(), roughness: 0.9 });
  const concMat = new THREE.MeshStandardMaterial({ map: concreteTexture(), roughness: 0.85, metalness: 0.1 });
  const darkConcMat = new THREE.MeshStandardMaterial({ map: concreteTexture('#454b54'), roughness: 0.85, metalness: 0.1 });
  const pillarMat = new THREE.MeshStandardMaterial({ map: concreteTexture('#525a66'), roughness: 0.7, metalness: 0.3 });

  for (const o of OBSTACLES) {
    let mesh;
    if (o.type === 'cylinder') {
      mesh = new THREE.Mesh(new THREE.CylinderGeometry(o.r, o.r * 1.08, o.h, 20), pillarMat);
      mesh.position.set(o.x, o.y, o.z);
    } else if (o.type === 'ramp') {
      mesh = buildRamp(o, darkConcMat);
    } else {
      const mat = o.kind === 'crate' ? crateMat : (o.kind === 'platform' ? darkConcMat : concMat);
      mesh = new THREE.Mesh(new THREE.BoxGeometry(o.w, o.h, o.d), mat);
      mesh.position.set(o.x, o.y, o.z);
    }
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  }

  // platform edge glow
  const platGlow = new THREE.Mesh(
    new THREE.BoxGeometry(12.3, 0.1, 12.3),
    new THREE.MeshBasicMaterial({ color: 0xff7043 })
  );
  platGlow.position.set(0, 2.01, 0);
  scene.add(platGlow);
  const platTop = new THREE.Mesh(
    new THREE.BoxGeometry(11.9, 0.12, 11.9),
    darkConcMat
  );
  platTop.position.set(0, 2.08, 0);
  platTop.receiveShadow = true;
  scene.add(platTop);

  // scattered ground grime decals
  const grimeMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18, depthWrite: false });
  for (let i = 0; i < 22; i++) {
    const g = new THREE.Mesh(new THREE.CircleGeometry(1 + Math.random() * 2.4, 12), grimeMat);
    g.rotation.x = -Math.PI / 2;
    g.position.set((Math.random() - 0.5) * (ARENA_SIZE - 10), 0.01, (Math.random() - 0.5) * (ARENA_SIZE - 10));
    scene.add(g);
  }
}

function buildRamp(o, mat) {
  // Wedge built from a custom BufferGeometry, rising toward the platform.
  const hw = o.w / 2, hd = o.d / 2, h = o.h;
  // Local frame: ramp rises along -v (toward platform); build for 'north' then rotate.
  const geo = new THREE.BufferGeometry();
  const verts = new Float32Array([
    // top slope (two triangles): low edge at +v (z=+hd), high edge at -v
    -hw, 0, hd, hw, 0, hd, hw, h, -hd,
    -hw, 0, hd, hw, h, -hd, -hw, h, -hd,
    // left side
    -hw, 0, hd, -hw, h, -hd, -hw, 0, -hd,
    // right side
    hw, 0, hd, hw, 0, -hd, hw, h, -hd,
    // back (high) face
    -hw, 0, -hd, -hw, h, -hd, hw, h, -hd,
    -hw, 0, -hd, hw, h, -hd, hw, 0, -hd,
  ]);
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  const rot = { north: 0, west: Math.PI / 2, south: Math.PI, east: -Math.PI / 2 }[o.dir] || 0;
  mesh.rotation.y = rot;
  mesh.position.set(o.x, o.y, o.z);
  return mesh;
}

// ---------- powerup visuals ----------

export function buildPowerups(scene) {
  const items = new Map();
  for (const spot of POWERUP_SPOTS) {
    const style = POWERUP_STYLE[spot.type];
    const group = new THREE.Group();

    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.42),
      new THREE.MeshStandardMaterial({
        color: style.color, emissive: style.emissive, emissiveIntensity: 0.9,
        roughness: 0.25, metalness: 0.4,
      })
    );
    core.castShadow = true;
    group.add(core);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.05, 10, 32),
      new THREE.MeshBasicMaterial({ color: style.color })
    );
    ring.rotation.x = Math.PI / 2;
    group.add(ring);

    const light = new THREE.PointLight(style.color, 8, 8, 2);
    light.position.y = 0.2;
    group.add(light);

    // base pad
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.8, 0.9, 0.08, 24),
      new THREE.MeshStandardMaterial({ color: 0x21262e, emissive: style.emissive, emissiveIntensity: 0.25, roughness: 0.6 })
    );
    pad.position.y = -1.1; // sits just above the ground under the floating item
    group.add(pad);

    const baseY = (spot.elevated || 0) + 1.15;
    group.position.set(spot.x, baseY, spot.z);
    scene.add(group);
    items.set(spot.id, { group, core, ring, baseY, active: true, type: spot.type });
  }
  return items;
}

export function animatePowerups(items, time) {
  for (const item of items.values()) {
    if (!item.active) continue;
    item.group.position.y = item.baseY + Math.sin(time * 2 + item.group.position.x) * 0.15;
    item.core.rotation.y = time * 1.8;
    item.ring.rotation.z = time * 1.2;
  }
}

export function setPowerupActive(items, id, active) {
  const item = items.get(id);
  if (!item) return;
  item.active = active;
  item.group.visible = active;
}

// ---------- weapon wall pad visuals ----------

function weaponSignTexture(title, subtitle, accentHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(8, 12, 18, 0.82)';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 240);
  ctx.font = 'bold 44px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = accentHex;
  ctx.fillText(title, 256, 90);
  ctx.font = '600 30px "Segoe UI", sans-serif';
  ctx.fillStyle = '#e8edf3';
  ctx.fillText(subtitle, 256, 145);
  ctx.font = 'bold 26px "Segoe UI", sans-serif';
  ctx.fillStyle = '#8fd694';
  ctx.fillText('WALK ONTO PAD TO EQUIP', 256, 205);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildWeaponSilhouette(weaponId, color, emissive) {
  const gun = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color, emissive, emissiveIntensity: 0.6, roughness: 0.35, metalness: 0.65,
  });
  const s = 1.8;
  if (weaponId === 'ar') {
    gun.add(new THREE.Mesh(new THREE.BoxGeometry(0.09 * s, 0.16 * s, 0.65 * s), mat));
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.026 * s, 0.026 * s, 0.38 * s, 10), mat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.05 * s, -0.5 * s);
    gun.add(barrel);
  } else if (weaponId === 'sniper') {
    gun.add(new THREE.Mesh(new THREE.BoxGeometry(0.08 * s, 0.14 * s, 0.95 * s), mat));
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022 * s, 0.028 * s, 0.6 * s, 10), mat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.04 * s, -0.68 * s);
    gun.add(barrel);
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.035 * s, 0.035 * s, 0.24 * s, 10), mat);
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.14 * s, -0.2 * s);
    gun.add(scope);
  } else if (weaponId === 'shotgun') {
    gun.add(new THREE.Mesh(new THREE.BoxGeometry(0.1 * s, 0.15 * s, 0.55 * s), mat));
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.038 * s, 0.042 * s, 0.45 * s, 10), mat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.05 * s, -0.45 * s);
    gun.add(barrel);
  } else {
    gun.add(new THREE.Mesh(new THREE.BoxGeometry(0.08 * s, 0.14 * s, 0.48 * s), mat));
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.02 * s, 0.02 * s, 0.24 * s, 8), mat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.04 * s, -0.34 * s);
    gun.add(barrel);
  }
  gun.rotation.x = -0.25;
  return gun;
}

export function buildWeaponPads(scene) {
  const items = new Map();
  for (const spot of WEAPON_WALL_POINTS) {
    const style = WEAPON_STYLE[spot.weapon];
    const accent = '#' + style.color.toString(16).padStart(6, '0');
    const group = new THREE.Group();
    group.rotation.y = WALL_YAW[spot.wall] || 0;

    // ground target ring
    const floorRing = new THREE.Mesh(
      new THREE.RingGeometry(2.0, 2.65, 48),
      new THREE.MeshBasicMaterial({ color: style.color, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
    );
    floorRing.rotation.x = -Math.PI / 2;
    floorRing.position.y = 0.03;
    group.add(floorRing);

    const floorFill = new THREE.Mesh(
      new THREE.CircleGeometry(2.0, 48),
      new THREE.MeshStandardMaterial({
        color: 0x141820, emissive: style.emissive, emissiveIntensity: 0.45,
        transparent: true, opacity: 0.7, roughness: 0.5,
      })
    );
    floorFill.rotation.x = -Math.PI / 2;
    floorFill.position.y = 0.02;
    group.add(floorFill);

    // pedestal
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.75, 1.1, 16),
      new THREE.MeshStandardMaterial({ color: 0x252b34, emissive: style.emissive, emissiveIntensity: 0.2, roughness: 0.55 })
    );
    pedestal.position.y = 0.55;
    pedestal.castShadow = true;
    group.add(pedestal);

    // weapon display
    const weaponMesh = buildWeaponSilhouette(spot.weapon, style.color, style.emissive);
    weaponMesh.position.set(0, 1.55, 0.35);
    group.add(weaponMesh);

    // vertical beacon beam
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.55, 7.5, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: style.color, transparent: true, opacity: 0.22,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      })
    );
    beam.position.y = 4.2;
    group.add(beam);

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(1.1, 0.07, 10, 40),
      new THREE.MeshBasicMaterial({ color: style.color, transparent: true, opacity: 0.85 })
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.12;
    group.add(halo);

    const sign = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: weaponSignTexture(style.short, style.label, accent),
        transparent: true, depthTest: false,
      })
    );
    sign.scale.set(5.5, 2.75, 1);
    sign.position.set(0, 4.6, 0.8);
    group.add(sign);

    const light = new THREE.PointLight(style.color, 45, 18, 1.6);
    light.position.set(0, 2.5, 0.6);
    group.add(light);

    group.position.set(spot.x, 0, spot.z);
    scene.add(group);
    items.set(spot.id, {
      group, weaponMesh, beam, halo, sign, light, floorRing,
      weapon: spot.weapon, label: style.label,
    });
  }
  return items;
}

export function animateWeaponPads(items, time) {
  for (const item of items.values()) {
    const pulse = 0.5 + Math.sin(time * 3) * 0.5;
    item.weaponMesh.position.y = 1.55 + Math.sin(time * 2.2) * 0.12;
    item.weaponMesh.rotation.y = Math.sin(time * 1.1) * 0.15;
    item.beam.material.opacity = 0.14 + pulse * 0.18;
    item.beam.rotation.y = time * 0.4;
    item.halo.rotation.z = time * 1.4;
    item.halo.scale.setScalar(1 + pulse * 0.08);
    item.sign.position.y = 4.6 + Math.sin(time * 1.8) * 0.1;
    item.light.intensity = 35 + pulse * 25;
    item.floorRing.material.opacity = 0.4 + pulse * 0.35;
  }
}
