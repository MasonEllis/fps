import * as THREE from 'three';

// First-person viewmodel rifle attached to the camera, plus tracer and
// impact-spark effect pooling shared by local and remote shots.

export function createViewmodel(camera) {
  const gunMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.4, metalness: 0.75 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xff5722, roughness: 0.5, metalness: 0.4 });

  const group = new THREE.Group();

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.16, 0.65), gunMat);
  group.add(body);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.34, 10), gunMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.045, -0.46);
  group.add(barrel);

  const sight = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.1), accentMat);
  sight.position.set(0, 0.11, -0.1);
  group.add(sight);

  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.11), gunMat);
  mag.position.set(0, -0.17, 0.02);
  mag.rotation.x = 0.15;
  group.add(mag);

  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.16, 0.09), gunMat);
  grip.position.set(0, -0.14, 0.22);
  grip.rotation.x = -0.3;
  group.add(grip);

  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.12, 0.22), gunMat);
  stock.position.set(0, -0.02, 0.4);
  group.add(stock);

  const flash = new THREE.Mesh(
    new THREE.ConeGeometry(0.08, 0.26, 8),
    new THREE.MeshBasicMaterial({ color: 0xffe082, transparent: true, opacity: 0.95 })
  );
  flash.rotation.x = -Math.PI / 2;
  flash.position.set(0, 0.045, -0.72);
  flash.visible = false;
  group.add(flash);

  const flashLight = new THREE.PointLight(0xffb74d, 0, 4, 2);
  flashLight.position.set(0, 0.05, -0.7);
  group.add(flashLight);

  group.position.set(0.28, -0.26, -0.55);
  camera.add(group);

  return {
    group, flash, flashLight,
    basePos: group.position.clone(),
    recoil: 0, bobTime: 0, reloadAnim: 0,
  };
}

export function updateViewmodel(vm, dt, moving, sprinting, reloading) {
  // recoil recovery
  vm.recoil = Math.max(0, vm.recoil - dt * 6);

  // weapon bob
  if (moving) vm.bobTime += dt * (sprinting ? 11 : 7.5);
  const bobX = Math.sin(vm.bobTime) * 0.012 * (moving ? 1 : 0);
  const bobY = Math.abs(Math.cos(vm.bobTime)) * 0.014 * (moving ? 1 : 0);

  // reload dip
  const targetReload = reloading ? 1 : 0;
  vm.reloadAnim += (targetReload - vm.reloadAnim) * Math.min(1, dt * 8);

  vm.group.position.x = vm.basePos.x + bobX;
  vm.group.position.y = vm.basePos.y + bobY - vm.reloadAnim * 0.22;
  vm.group.position.z = vm.basePos.z + vm.recoil * 0.09;
  vm.group.rotation.x = vm.recoil * 0.14 - vm.reloadAnim * 0.7;
  vm.group.rotation.z = vm.reloadAnim * 0.4;
}

export function triggerViewmodelShot(vm) {
  vm.recoil = Math.min(1.4, vm.recoil + 0.55);
  vm.flash.visible = true;
  vm.flash.rotation.z = Math.random() * Math.PI * 2;
  vm.flash.scale.setScalar(0.8 + Math.random() * 0.5);
  vm.flashLight.intensity = 12;
  setTimeout(() => {
    vm.flash.visible = false;
    vm.flashLight.intensity = 0;
  }, 50);
}

// ---------- tracers + impact sparks ----------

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
    geo.rotateX(Math.PI / 2); // align along +z... we'll orient with lookAt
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
