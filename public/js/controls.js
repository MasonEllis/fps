import * as THREE from 'three';
import {
  ARENA_SIZE, OBSTACLES, PLAYER_RADIUS, PLAYER_HEIGHT, PLAYER_EYE,
  PLAYER_CROUCH_EYE, PLAYER_CROUCH_HEIGHT, CROUCH_SPEED_MULT, rampHeightAt,
} from '../shared/map.js';

const GRAVITY = 24;
const JUMP_SPEED = 8.2;
const STEP_UP = 0.55; // max ledge height that can be walked onto

export class FirstPersonControls {
  constructor(camera, domElement, config) {
    this.camera = camera;
    this.dom = domElement;
    this.config = config;

    this.pos = new THREE.Vector3(0, 0, 30); // feet position
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.onGround = true;
    this.enabled = false;
    this.sprinting = false;
    this.speedBoostUntil = 0;

    this.keys = new Set();
    this.moving = false;
    this.aiming = false;
    this.adsSpeedMult = 1;
    this.adsSensMult = 1;
    this.crouchBlend = 0;
    this._ctrlHeld = false;

    this._onMouseMove = (e) => {
      if (!this.enabled || document.pointerLockElement !== this.dom) return;
      const sens = 0.0022 * this.adsSensMult;
      this.yaw -= e.movementX * sens;
      this.pitch -= e.movementY * sens;
      this.pitch = Math.max(-Math.PI / 2 + 0.01, Math.min(Math.PI / 2 - 0.01, this.pitch));
    };
    this._onKeyDown = (e) => {
      if (e.code === 'Tab') e.preventDefault();
      if (e.code === 'ControlLeft' || e.code === 'ControlRight') {
        this._ctrlHeld = true;
        return;
      }
      this.keys.add(e.code);
    };
    this._onKeyUp = (e) => {
      if (e.code === 'ControlLeft' || e.code === 'ControlRight') {
        this._ctrlHeld = false;
        return;
      }
      this.keys.delete(e.code);
    };
    this._onBlur = () => {
      this._ctrlHeld = false;
      this.keys.delete('ControlLeft');
      this.keys.delete('ControlRight');
    };

    document.addEventListener('mousemove', this._onMouseMove);
    document.addEventListener('keydown', this._onKeyDown);
    document.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
  }

  dispose() {
    document.removeEventListener('mousemove', this._onMouseMove);
    document.removeEventListener('keydown', this._onKeyDown);
    document.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
    this.enabled = false;
    this.keys.clear();
  }

  lock() { this.dom.requestPointerLock(); }
  get isLocked() { return document.pointerLockElement === this.dom; }
  get crouching() { return this.crouchBlend > 0.5; }
  get eyeHeight() {
    return THREE.MathUtils.lerp(PLAYER_EYE, PLAYER_CROUCH_EYE, this.crouchBlend);
  }
  get bodyHeight() {
    return THREE.MathUtils.lerp(PLAYER_HEIGHT, PLAYER_CROUCH_HEIGHT, this.crouchBlend);
  }

  setSpawn(x, y, z, yaw) {
    this.pos.set(x, y, z);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.pitch = 0;
    this.crouchBlend = 0;
    this._ctrlHeld = false;
    this.onGround = true;
    this.keys.delete('ControlLeft');
    this.keys.delete('ControlRight');
  }

  // Ground height under the player, taking obstacles they can stand on into account.
  groundHeight(px, pz, py) {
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

  resolveCollisions() {
    const p = this.pos;
    const half = ARENA_SIZE / 2 - PLAYER_RADIUS - 0.5;
    p.x = Math.max(-half, Math.min(half, p.x));
    p.z = Math.max(-half, Math.min(half, p.z));

    for (const o of OBSTACLES) {
      if (o.type === 'ramp') continue; // walkable
      if (o.type === 'cylinder') {
        const dx = p.x - o.x, dz = p.z - o.z;
        const distSq = dx * dx + dz * dz;
        const minDist = o.r + PLAYER_RADIUS;
        if (distSq < minDist * minDist && p.y < o.y + o.h / 2) {
          const dist = Math.sqrt(distSq) || 0.001;
          p.x = o.x + (dx / dist) * minDist;
          p.z = o.z + (dz / dist) * minDist;
        }
        continue;
      }
      // box
      const top = o.y + o.h / 2;
      const bottom = o.y - o.h / 2;
      if (p.y + STEP_UP >= top) continue;        // can step / stand on it
      const bodyH = this.crouchBlend > 0.05 ? PLAYER_CROUCH_HEIGHT : PLAYER_HEIGHT;
      if (p.y + bodyH <= bottom) continue;
      const hw = o.w / 2 + PLAYER_RADIUS, hd = o.d / 2 + PLAYER_RADIUS;
      const ox = p.x - o.x, oz = p.z - o.z;
      if (Math.abs(ox) < hw && Math.abs(oz) < hd) {
        const penX = hw - Math.abs(ox);
        const penZ = hd - Math.abs(oz);
        if (penX < penZ) p.x = o.x + Math.sign(ox || 0.001) * hw;
        else p.z = o.z + Math.sign(oz || 0.001) * hd;
      }
    }
  }

  update(dt) {
    if (!this.enabled) return;

    const forward = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
    const strafe = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    const targetCrouch = this._ctrlHeld && this.onGround ? 1 : 0;
    this.crouchBlend += (targetCrouch - this.crouchBlend) * Math.min(1, dt * 14);

    this.sprinting = !this.aiming && this.crouchBlend < 0.2
      && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'));

    let speed = this.config.moveSpeed * this.adsSpeedMult;
    speed *= THREE.MathUtils.lerp(1, CROUCH_SPEED_MULT, this.crouchBlend);
    if (this.sprinting && forward > 0) speed *= this.config.sprintMultiplier;
    if (Date.now() < this.speedBoostUntil) speed *= this.config.speedBoostMultiplier;

    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    let mx = (-sin * forward + cos * strafe);
    let mz = (-cos * forward - sin * strafe);
    const mlen = Math.hypot(mx, mz);
    if (mlen > 0) { mx /= mlen; mz /= mlen; }
    this.moving = mlen > 0;

    // horizontal velocity with slight acceleration smoothing
    const accel = this.onGround ? 14 : 4;
    this.vel.x += (mx * speed - this.vel.x) * Math.min(1, accel * dt);
    this.vel.z += (mz * speed - this.vel.z) * Math.min(1, accel * dt);

    // gravity + jump
    this.vel.y -= GRAVITY * dt;
    if (this.keys.has('Space') && this.onGround) {
      this.vel.y = JUMP_SPEED;
      this.onGround = false;
    }

    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this.resolveCollisions();

    this.pos.y += this.vel.y * dt;
    const ground = this.groundHeight(this.pos.x, this.pos.z, this.pos.y + 0.1);
    if (this.pos.y <= ground) {
      this.pos.y = ground;
      this.vel.y = 0;
      this.onGround = true;
    } else if (this.pos.y - ground > 0.05) {
      this.onGround = false;
    }

    // camera
    this.camera.position.set(this.pos.x, this.pos.y + this.eyeHeight, this.pos.z);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
    this.camera.rotation.z = 0; // clear any roll left over from menu lookAt
  }
}
