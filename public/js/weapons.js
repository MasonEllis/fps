import * as THREE from 'three';

const GUN_MAT = () => new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.4, metalness: 0.75 });
const ACCENT = (hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.5, metalness: 0.4 });
const SIGHT_MAT = () => new THREE.MeshStandardMaterial({
  color: 0x3a424c, emissive: 0x151820, emissiveIntensity: 0.35, roughness: 0.3, metalness: 0.85,
});

function addIronSights(group, { rearZ, frontZ, y, rearSpread = 0.016 }) {
  const mat = SIGHT_MAT();
  const rearL = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.03, 0.028), mat);
  rearL.position.set(-rearSpread, y, rearZ);
  group.add(rearL);
  const rearR = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.03, 0.028), mat);
  rearR.position.set(rearSpread, y, rearZ);
  group.add(rearR);
  const front = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.048, 0.014), mat);
  front.position.set(0, y + 0.01, frontZ);
  group.add(front);
  return { rearL, rearR, front };
}

function addFlash(group, z = -0.72, size = 0.08) {
  const flash = new THREE.Mesh(
    new THREE.ConeGeometry(size, size * 3.2, 8),
    new THREE.MeshBasicMaterial({ color: 0xffe082, transparent: true, opacity: 0.95 })
  );
  flash.rotation.x = -Math.PI / 2;
  flash.position.set(0, 0.045, z);
  flash.visible = false;
  group.add(flash);
  const flashLight = new THREE.PointLight(0xffb74d, 0, 4, 2);
  flashLight.position.set(0, 0.05, z + 0.02);
  group.add(flashLight);
  return { flash, flashLight };
}

function createPistol() {
  const group = new THREE.Group();
  const gunMat = GUN_MAT();
  const slide = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.1, 0.28), gunMat);
  slide.position.set(0, 0.02, -0.12);
  group.add(slide);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.14, 8), gunMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.04, -0.3);
  group.add(barrel);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.08), gunMat);
  grip.position.set(0, -0.12, 0.06);
  grip.rotation.x = -0.2;
  group.add(grip);
  addIronSights(group, { rearZ: 0.02, frontZ: -0.2, y: 0.06, rearSpread: 0.012 });
  const { flash, flashLight } = addFlash(group, -0.38, 0.05);
  group.position.set(0.24, -0.32, -0.48);
  return {
    group, flash, flashLight, recoilScale: 0.35,
    adsPos: new THREE.Vector3(0, -0.15, -0.38),
    adsScale: 1.06,
    adsRot: { x: -0.11 },
    adsOcclude: [barrel],
  };
}

function createAR() {
  const group = new THREE.Group();
  const gunMat = GUN_MAT();
  const accentMat = ACCENT(0xff5722);
  // Receiver shifted forward — centered 0.65 body was edge-on during ADS and stock clipped behind camera.
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.16, 0.42), gunMat);
  body.position.set(0, 0.02, -0.14);
  group.add(body);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.34, 10), gunMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.05, -0.44);
  group.add(barrel);
  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.11), gunMat);
  mag.position.set(0, -0.17, -0.04);
  mag.rotation.x = 0.15;
  group.add(mag);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.16, 0.09), gunMat);
  grip.position.set(0, -0.14, 0.12);
  grip.rotation.x = -0.3;
  group.add(grip);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.12, 0.22), gunMat);
  stock.position.set(0, -0.01, 0.3);
  group.add(stock);
  const sight = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.1), accentMat);
  sight.position.set(0, 0.11, -0.18);
  group.add(sight);
  addIronSights(group, { rearZ: -0.02, frontZ: -0.28, y: 0.1 });
  const { flash, flashLight } = addFlash(group, -0.62, 0.08);
  group.position.set(0.32, -0.28, -0.58);
  return {
    group, flash, flashLight, recoilScale: 0.55,
    adsPos: new THREE.Vector3(0, -0.15, -0.46),
    adsScale: 1.06,
    adsRot: { x: -0.11 },
    adsOcclude: [barrel],
  };
}

function createSniper() {
  const group = new THREE.Group();
  const gunMat = GUN_MAT();
  const accentMat = ACCENT(0x7e57c2);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.9), gunMat);
  group.add(body);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.55, 10), gunMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.04, -0.62);
  group.add(barrel);
  const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.22, 10), accentMat);
  scope.rotation.x = Math.PI / 2;
  scope.position.set(0, 0.12, -0.15);
  group.add(scope);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.14, 0.28), gunMat);
  stock.position.set(0, -0.02, 0.48);
  group.add(stock);
  const { flash, flashLight } = addFlash(group, -0.9, 0.1);
  group.position.set(0.3, -0.24, -0.6);
  return {
    group, flash, flashLight, recoilScale: 0.9,
    hideWhenScoped: true,
  };
}

function createShotgun() {
  const group = new THREE.Group();
  const gunMat = GUN_MAT();
  const accentMat = ACCENT(0xffc107);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.15, 0.55), gunMat);
  group.add(body);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 0.42, 10), gunMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.05, -0.42);
  group.add(barrel);
  const pump = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.2), accentMat);
  pump.position.set(0, -0.06, -0.1);
  group.add(pump);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.25), gunMat);
  stock.position.set(0, -0.02, 0.35);
  group.add(stock);
  addIronSights(group, { rearZ: 0.08, frontZ: -0.3, y: 0.09, rearSpread: 0.018 });
  const { flash, flashLight } = addFlash(group, -0.65, 0.12);
  group.position.set(0.32, -0.28, -0.54);
  return {
    group, flash, flashLight, recoilScale: 0.75,
    adsPos: new THREE.Vector3(0, -0.14, -0.41),
    adsScale: 1.06,
    adsRot: { x: -0.09 },
    adsOcclude: [barrel],
  };
}

function createSMG() {
  const group = new THREE.Group();
  const gunMat = GUN_MAT();
  const accentMat = ACCENT(0x26c6da);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.48), gunMat);
  group.add(body);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.22, 8), gunMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.04, -0.32);
  group.add(barrel);
  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.1), accentMat);
  mag.position.set(0, -0.15, 0.04);
  mag.rotation.x = 0.1;
  group.add(mag);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.08), gunMat);
  grip.position.set(0, -0.12, 0.16);
  grip.rotation.x = -0.25;
  group.add(grip);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.14), gunMat);
  stock.position.set(0, -0.02, 0.28);
  group.add(stock);
  addIronSights(group, { rearZ: 0.06, frontZ: -0.22, y: 0.09 });
  const { flash, flashLight } = addFlash(group, -0.45, 0.06);
  group.position.set(0.28, -0.30, -0.50);
  return {
    group, flash, flashLight, recoilScale: 0.4,
    adsPos: new THREE.Vector3(0, -0.14, -0.4),
    adsScale: 1.06,
    adsRot: { x: -0.1 },
    adsOcclude: [barrel],
  };
}

const BUILDERS = {
  pistol: createPistol,
  ar: createAR,
  sniper: createSniper,
  shotgun: createShotgun,
  smg: createSMG,
};

export function createWeaponViewmodels(camera) {
  const models = {};
  for (const [id, build] of Object.entries(BUILDERS)) {
    const vm = build();
    camera.add(vm.group);
    vm.group.visible = id === 'pistol';
    models[id] = {
      ...vm,
      basePos: vm.group.position.clone(),
      baseScale: 1,
      recoil: 0, bobTime: 0, reloadAnim: 0, adsBlend: 0,
    };
  }
  return {
    models,
    active: 'pistol',
    setActive(id) {
      if (!models[id]) return;
      const prev = models[this.active];
      if (prev) {
        prev.group.visible = false;
        prev.group.scale.setScalar(1);
        if (prev.adsOcclude) {
          for (const part of prev.adsOcclude) part.visible = true;
        }
      }
      this.active = id;
      const next = models[id];
      next.group.visible = true;
      next.group.scale.setScalar(1);
      next.group.rotation.set(0, 0, 0);
      next.adsBlend = 0;
    },
    get activeModel() { return models[this.active]; },
  };
}

export function updateViewmodel(vm, dt, moving, sprinting, reloading, aiming = false, crouchBlend = 0) {
  vm.recoil = Math.max(0, vm.recoil - dt * 6);

  const targetAds = aiming ? 1 : 0;
  vm.adsBlend += (targetAds - vm.adsBlend) * Math.min(1, dt * 22);

  if (vm.hideWhenScoped) {
    vm.group.visible = !aiming;
    if (aiming) return;
  }

  const t = vm.adsBlend;
  const ease = t * t * (3 - 2 * t);
  const adsPos = vm.adsPos;
  const adsScale = vm.adsScale || 1.15;

  if (vm.adsOcclude?.length) {
    const hide = t > 0.15;
    for (const part of vm.adsOcclude) part.visible = !hide;
  }
  if (vm.flash && t > 0.15) {
    const flashing = vm.flashUntil && performance.now() < vm.flashUntil;
    if (!flashing) vm.flash.visible = false;
  }

  const bobScale = (1 - t) * (moving && !aiming ? 1 : 0);
  if (moving && !aiming) vm.bobTime += dt * (sprinting ? 11 : 7.5);
  const bobX = Math.sin(vm.bobTime) * 0.012 * bobScale;
  const bobY = Math.abs(Math.cos(vm.bobTime)) * 0.014 * bobScale;

  const targetReload = reloading ? 1 : 0;
  vm.reloadAnim += (targetReload - vm.reloadAnim) * Math.min(1, dt * 8);
  const rScale = vm.recoilScale || 0.55;

  const reloadDrop = vm.reloadAnim * 0.22;
  const recoilKick = vm.recoil * 0.09;
  const crouchDrop = crouchBlend * 0.14;

  if (adsPos) {
    vm.group.position.x = THREE.MathUtils.lerp(vm.basePos.x, adsPos.x, ease) + bobX;
    vm.group.position.y = THREE.MathUtils.lerp(vm.basePos.y, adsPos.y, ease) + bobY - reloadDrop - crouchDrop;
    vm.group.position.z = THREE.MathUtils.lerp(vm.basePos.z, adsPos.z, ease) + recoilKick;
    vm.group.scale.setScalar(THREE.MathUtils.lerp(1, adsScale, ease));
  } else {
    vm.group.position.x = vm.basePos.x + bobX;
    vm.group.position.y = vm.basePos.y + bobY - reloadDrop - crouchDrop;
    vm.group.position.z = vm.basePos.z + recoilKick;
    vm.group.scale.setScalar(1);
  }

  const adsPitch = (vm.adsRot?.x ?? 0) * ease;
  const adsYaw = (vm.adsRot?.y ?? 0) * ease;
  vm.group.rotation.x = vm.recoil * 0.14 * rScale - vm.reloadAnim * 0.7 + adsPitch;
  vm.group.rotation.y = adsYaw;
  vm.group.rotation.z = vm.reloadAnim * 0.4;
}

export function triggerViewmodelShot(vm) {
  const scale = vm.recoilScale || 0.55;
  vm.recoil = Math.min(1.4, vm.recoil + scale);
  vm.flashUntil = performance.now() + 55;
  vm.flash.visible = true;
  vm.flash.rotation.z = Math.random() * Math.PI * 2;
  vm.flash.scale.setScalar(0.8 + Math.random() * 0.5);
  vm.flashLight.intensity = 12;
  setTimeout(() => {
    if (!vm.flashUntil || performance.now() >= vm.flashUntil) {
      vm.flash.visible = false;
      vm.flashLight.intensity = 0;
    }
  }, 55);
}

export class EffectsPool {
  constructor(scene) {
    this.scene = scene;
    this.effects = [];
  }

  spawnTracer(from, to) {
    const dir = new THREE.Vector3().subVectors(to, from);
    const len = dir.length();
    if (len < 0.2) return;
    const geo = new THREE.CylinderGeometry(0.015, 0.015, len, 5, 1, true);
    geo.translate(0, len / 2, 0);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffd980, transparent: true, opacity: 0.85,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(from);
    mesh.lookAt(to);
    this.scene.add(mesh);
    this.effects.push({ mesh, life: 0.09, maxLife: 0.09, kind: 'tracer' });
  }

  spawnSparks(point, color = 0xffc107, count = 10) {
    const positions = new Float32Array(count * 3);
    const velocities = [];
    for (let i = 0; i < count; i++) {
      positions[i * 3] = point.x;
      positions[i * 3 + 1] = point.y;
      positions[i * 3 + 2] = point.z;
      velocities.push(new THREE.Vector3(
        (Math.random() - 0.5) * 6,
        Math.random() * 5,
        (Math.random() - 0.5) * 6
      ));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color, size: 0.08, transparent: true, opacity: 1,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const points = new THREE.Points(geo, mat);
    this.scene.add(points);
    this.effects.push({ mesh: points, life: 0.4, maxLife: 0.4, kind: 'sparks', velocities });
  }

  update(dt) {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      e.life -= dt;
      if (e.life <= 0) {
        this.scene.remove(e.mesh);
        e.mesh.geometry.dispose();
        e.mesh.material.dispose();
        this.effects.splice(i, 1);
        continue;
      }
      const frac = e.life / e.maxLife;
      e.mesh.material.opacity = frac;
      if (e.kind === 'sparks') {
        const pos = e.mesh.geometry.attributes.position;
        for (let j = 0; j < e.velocities.length; j++) {
          const v = e.velocities[j];
          v.y -= 12 * dt;
          pos.array[j * 3] += v.x * dt;
          pos.array[j * 3 + 1] += v.y * dt;
          pos.array[j * 3 + 2] += v.z * dt;
        }
        pos.needsUpdate = true;
      }
    }
  }
}