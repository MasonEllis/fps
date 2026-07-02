import * as THREE from 'three';
import { EMOTE_DURATION_MS, getEmoteDef } from '../shared/emotes.js';

// Builds a low-poly soldier out of primitives: torso with chest plate,
// helmet with glowing visor, articulated arms holding a rifle, legs that
// swing while moving. Tinted with the player's assigned color.

// Hand targets in torso space: +X right, +Y up, +Z forward (visor direction).
const EMOTE_TARGETS = {
  thumbs_up: {
    right: new THREE.Vector3(0.82, 0.64, 0.14),
    left: new THREE.Vector3(-0.48, 0.2, -0.06),
    headTilt: -0.03,
    prop: 'thumb',
  },
  salute: {
    right: new THREE.Vector3(0.14, 1.0, 0.36),
    left: new THREE.Vector3(-0.46, 0.22, 0.02),
    headTilt: 0.05,
    torsoTilt: 0.03,
    prop: 'salute',
  },
  wave: {
    right: new THREE.Vector3(0.76, 0.84, 0.3),
    left: new THREE.Vector3(-0.48, 0.2, -0.06),
    prop: 'wave',
    sway: true,
  },
};

const _aimDir = new THREE.Vector3();
const _armDown = new THREE.Vector3(0, -1, 0);
const _aimQuat = new THREE.Quaternion();

export function makeEmoteSprite(icon) {
  const canvas = document.createElement('canvas');
  canvas.width = 128; canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.font = '72px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(icon, 64, 70);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sprite.scale.set(0.55, 0.55, 1);
  sprite.userData.icon = icon;
  return sprite;
}

export function setEmoteSpriteIcon(sprite, icon) {
  if (!sprite || sprite.userData.icon === icon) return;
  const canvas = document.createElement('canvas');
  canvas.width = 128; canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.font = '72px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(icon, 64, 70);
  sprite.material.map.dispose();
  sprite.material.map = new THREE.CanvasTexture(canvas);
  sprite.material.map.colorSpace = THREE.SRGBColorSpace;
  sprite.material.needsUpdate = true;
  sprite.userData.icon = icon;
}

function makeNameSprite(name, color) {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.font = 'bold 52px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.9)';
  ctx.shadowBlur = 10;
  ctx.fillStyle = '#' + color.toString(16).padStart(6, '0');
  ctx.fillText(name, 256, 48);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sprite.scale.set(2.6, 0.65, 1);
  return sprite;
}

export function createAvatar(name, colorHex) {
  const color = new THREE.Color(colorHex);
  const darker = color.clone().multiplyScalar(0.55);

  const suitMat = new THREE.MeshStandardMaterial({ color: 0x2c313a, roughness: 0.75, metalness: 0.25 });
  const armorMat = new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.45 });
  const trimMat = new THREE.MeshStandardMaterial({ color: darker, roughness: 0.6, metalness: 0.35 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0x1c2027, roughness: 0.9 });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x111418, emissive: 0x36f0ff, emissiveIntensity: 1.4, roughness: 0.2, metalness: 0.6,
  });
  const gunMat = new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.45, metalness: 0.7 });

  const root = new THREE.Group();

  // --- torso ---
  const torso = new THREE.Group();
  torso.position.y = 1.02;
  root.add(torso);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.62, 0.32), suitMat);
  chest.position.y = 0.31;
  torso.add(chest);

  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.1), armorMat);
  plate.position.set(0, 0.36, 0.18);
  torso.add(plate);

  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.42, 0.16), trimMat);
  backpack.position.set(0, 0.32, -0.22);
  torso.add(backpack);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.3), trimMat);
  belt.position.y = -0.02;
  torso.add(belt);

  // --- head (attached to its own pivot so it can pitch) ---
  const headPivot = new THREE.Group();
  headPivot.position.y = 0.72;
  torso.add(headPivot);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), skinMat);
  head.position.y = 0.16;
  headPivot.add(head);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), armorMat);
  helmet.position.y = 0.24;
  helmet.scale.set(1, 0.92, 1.05);
  headPivot.add(helmet);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.05), visorMat);
  visor.position.set(0, 0.18, 0.16);
  headPivot.add(visor);

  // --- arms ---
  const armGeo = new THREE.BoxGeometry(0.14, 0.52, 0.14);
  armGeo.translate(0, -0.24, 0); // pivot at shoulder

  const shoulderGeo = new THREE.SphereGeometry(0.11, 10, 8);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.36, 0.56, 0);
  leftArm.add(new THREE.Mesh(shoulderGeo, armorMat));
  leftArm.add(new THREE.Mesh(armGeo, suitMat));
  torso.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.36, 0.56, 0);
  rightArm.add(new THREE.Mesh(shoulderGeo, armorMat));
  rightArm.add(new THREE.Mesh(armGeo, suitMat));
  torso.add(rightArm);

  // pose arms forward holding the gun
  leftArm.rotation.x = -1.15;
  leftArm.rotation.z = 0.5;
  rightArm.rotation.x = -1.25;
  rightArm.rotation.z = -0.15;

  const handPropRoot = new THREE.Group();
  handPropRoot.position.set(0, -0.46, 0);
  rightArm.add(handPropRoot);

  const thumbProp = new THREE.Group();
  thumbProp.visible = false;
  const thumbFist = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), suitMat);
  const thumbStick = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.06), armorMat);
  thumbStick.position.set(0.07, 0.12, 0);
  thumbProp.add(thumbFist, thumbStick);
  handPropRoot.add(thumbProp);

  const saluteHand = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.04, 0.1), skinMat);
  saluteHand.position.set(0, 0.02, 0.04);
  saluteHand.rotation.x = -0.55;
  saluteHand.visible = false;
  handPropRoot.add(saluteHand);

  const waveHand = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.12), skinMat);
  waveHand.position.set(0, 0.02, 0);
  waveHand.rotation.x = -0.15;
  waveHand.visible = false;
  handPropRoot.add(waveHand);

  // --- weapons held in front ---
  const guns = {};
  function makeGun(name, bodySize, barrelLen, barrelR, offset) {
    const gun = new THREE.Group();
    const gunBody = new THREE.Mesh(new THREE.BoxGeometry(...bodySize), gunMat);
    gun.add(gunBody);
    const gunBarrel = new THREE.Mesh(new THREE.CylinderGeometry(barrelR, barrelR, barrelLen, 8), gunMat);
    gunBarrel.rotation.x = Math.PI / 2;
    gunBarrel.position.set(0, 0.03, barrelLen * 0.5 + 0.2);
    gun.add(gunBarrel);
    const muzzleFlash = new THREE.Mesh(
      new THREE.ConeGeometry(barrelR * 3, barrelR * 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffd54f, transparent: true, opacity: 0.95 })
    );
    muzzleFlash.rotation.x = Math.PI / 2;
    muzzleFlash.position.set(0, 0.03, barrelLen + 0.25);
    muzzleFlash.visible = false;
    gun.add(muzzleFlash);
    gun.position.set(offset[0], offset[1], offset[2]);
    gun.rotation.x = 0.06;
    gun.visible = false;
    torso.add(gun);
    guns[name] = { gun, muzzleFlash };
  }
  makeGun('pistol', [0.06, 0.1, 0.22], 0.12, 0.018, [0.1, 0.28, 0.38]);
  makeGun('ar', [0.09, 0.14, 0.75], 0.3, 0.028, [0.14, 0.32, 0.42]);
  makeGun('sniper', [0.08, 0.12, 0.95], 0.5, 0.022, [0.16, 0.3, 0.48]);
  makeGun('shotgun', [0.1, 0.14, 0.6], 0.35, 0.038, [0.15, 0.31, 0.44]);
  makeGun('smg', [0.08, 0.12, 0.5], 0.2, 0.02, [0.12, 0.3, 0.4]);
  guns.pistol.gun.visible = true;

  // --- legs ---
  const legGeo = new THREE.BoxGeometry(0.17, 0.62, 0.17);
  legGeo.translate(0, -0.31, 0); // pivot at hip
  const bootGeo = new THREE.BoxGeometry(0.19, 0.12, 0.26);
  bootGeo.translate(0, -0.56, 0.04);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.15, 1.0, 0);
  leftLeg.add(new THREE.Mesh(legGeo, suitMat));
  leftLeg.add(new THREE.Mesh(bootGeo, trimMat));
  root.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.15, 1.0, 0);
  rightLeg.add(new THREE.Mesh(legGeo, suitMat));
  rightLeg.add(new THREE.Mesh(bootGeo, trimMat));
  root.add(rightLeg);

  // --- name tag + health bar ---
  const tag = makeNameSprite(name, colorHex);
  tag.position.y = 2.35;
  root.add(tag);

  const emoteBubble = makeEmoteSprite('👍');
  emoteBubble.position.y = 2.62;
  emoteBubble.visible = false;
  root.add(emoteBubble);

  const hpBg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x000000, opacity: 0.55, transparent: true, depthTest: false }));
  hpBg.scale.set(1.0, 0.09, 1);
  hpBg.position.y = 2.12;
  root.add(hpBg);
  const hpBar = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x00e676, depthTest: false }));
  hpBar.scale.set(0.96, 0.06, 1);
  hpBar.position.y = 2.12;
  root.add(hpBar);

  // powerup aura shown while a boost is active
  const aura = new THREE.Mesh(
    new THREE.TorusGeometry(0.55, 0.04, 8, 28),
    new THREE.MeshBasicMaterial({ color: 0xff1744, transparent: true, opacity: 0.85 })
  );
  aura.rotation.x = Math.PI / 2;
  aura.position.y = 0.25;
  aura.visible = false;
  root.add(aura);

  root.traverse((obj) => {
    if (obj.isMesh) { obj.castShadow = true; }
  });

  const baseTorsoY = torso.position.y;

  return {
    root, torso, headPivot, leftLeg, rightLeg, leftArm, rightArm,
    baseTorsoY, crouchDisplay: 0,
    guns, equipped: 'pistol', muzzleFlash: guns.pistol.muzzleFlash,
    hpBar, hpBg, tag, aura, emoteBubble,
    handPropRoot,
    propMeshes: { thumb: thumbProp, salute: saluteHand, wave: waveHand },
    defaultLeftQ: leftArm.quaternion.clone(),
    defaultRightQ: rightArm.quaternion.clone(),
    leftShoulder: leftArm.position.clone(),
    rightShoulder: rightArm.position.clone(),
    emoteId: null, emoteUntil: 0,
    walkPhase: Math.random() * 10,
  };
}

export function playAvatarEmote(av, emoteId, until) {
  const def = getEmoteDef(emoteId);
  if (!def || !av) return;
  av.emoteId = emoteId;
  av.emoteUntil = until;
  setEmoteSpriteIcon(av.emoteBubble, def.icon);
  av.emoteBubble.visible = true;
}

function setHandProp(av, prop) {
  if (!av.propMeshes) return;
  av.propMeshes.thumb.visible = prop === 'thumb';
  av.propMeshes.salute.visible = prop === 'salute';
  av.propMeshes.wave.visible = prop === 'wave';
}

function blendArmToHand(arm, shoulder, hand, defaultQ, blend) {
  _aimDir.subVectors(hand, shoulder);
  if (_aimDir.lengthSq() < 1e-4) return;
  _aimDir.normalize();
  _aimQuat.setFromUnitVectors(_armDown, _aimDir);
  arm.quaternion.copy(defaultQ).slerp(_aimQuat, blend);
}

function applyEmotePose(av, emoteId, blend, time, pitch) {
  const pose = EMOTE_TARGETS[emoteId];
  if (!pose) return;

  const rightHand = pose.right.clone();
  if (pose.sway) rightHand.z += Math.sin(time * 10) * 0.09;

  blendArmToHand(av.rightArm, av.rightShoulder, rightHand, av.defaultRightQ, blend);
  blendArmToHand(av.leftArm, av.leftShoulder, pose.left, av.defaultLeftQ, blend);

  for (const g of Object.values(av.guns)) g.gun.visible = false;
  if (emoteId === 'thumbs_up' && blend > 0.45) {
    av.handPropRoot.rotation.set(Math.PI / 2, 0, 0);
  } else {
    av.handPropRoot.rotation.set(0, 0, 0);
  }
  setHandProp(av, blend > 0.45 ? pose.prop : null);

  const headBase = -pitch * 0.7;
  const torsoBase = -pitch * 0.15;
  av.headPivot.rotation.x = THREE.MathUtils.lerp(headBase, pose.headTilt ?? headBase, blend);
  av.torso.rotation.x = THREE.MathUtils.lerp(torsoBase, pose.torsoTilt ?? torsoBase, blend);
}

function applyDefaultArms(av, blend) {
  av.leftArm.quaternion.slerp(av.defaultLeftQ, blend);
  av.rightArm.quaternion.slerp(av.defaultRightQ, blend);
  if (av.handPropRoot) av.handPropRoot.rotation.set(0, 0, 0);
  setHandProp(av, null);
}

export function setAvatarWeapon(av, weaponId) {
  const id = weaponId || 'ar';
  if (av.equipped === id) return;
  for (const [k, g] of Object.entries(av.guns)) g.gun.visible = k === id;
  av.equipped = id;
  av.muzzleFlash = av.guns[id]?.muzzleFlash || av.muzzleFlash;
}

export function updateAvatar(av, dt, state, time) {
  // state: { pos, yaw, pitch, hp, moving, spd, dmg, emote, emoteUntil, equipped }
  const { root } = av;
  const now = Date.now();
  const emoteActive = state.emote && state.emoteUntil > now;
  if (emoteActive) {
    av.emoteId = state.emote;
    av.emoteUntil = state.emoteUntil;
  } else if (av.emoteUntil && av.emoteUntil <= now) {
    av.emoteId = null;
    av.emoteUntil = 0;
    av.emoteBubble.visible = false;
  }

  // smooth position/rotation toward network state
  const lerp = 1 - Math.pow(0.0001, dt); // frame-rate independent smoothing
  root.position.lerp(state.pos, lerp);

  // Camera forward is (-sin(yaw), -cos(yaw)); the model faces +z at rotation
  // 0, so offset by PI to make the avatar look where the player is aiming.
  const targetRotY = state.yaw + Math.PI;
  let dy = targetRotY - root.rotation.y;
  while (dy > Math.PI) dy -= Math.PI * 2;
  while (dy < -Math.PI) dy += Math.PI * 2;
  root.rotation.y += dy * lerp;

  if (emoteActive) {
    const elapsed = EMOTE_DURATION_MS - (state.emoteUntil - now);
    const raise = Math.min(1, elapsed / 220);
    const release = state.emoteUntil - now < 320 ? (state.emoteUntil - now) / 320 : 1;
    const blend = raise * release;
    applyEmotePose(av, state.emote, blend, time, state.pitch);
    const def = getEmoteDef(state.emote);
    if (def) {
      av.emoteBubble.visible = true;
      setEmoteSpriteIcon(av.emoteBubble, def.icon);
      av.emoteBubble.position.y = 2.62 + Math.sin(time * 6) * 0.04;
    }
  } else {
    av.headPivot.rotation.x = -state.pitch * 0.7;
    av.torso.rotation.x = -state.pitch * 0.15;
    const settle = 1 - Math.pow(0.001, dt);
    applyDefaultArms(av, settle);
    setAvatarWeapon(av, state.equipped || av.equipped);
    av.emoteBubble.visible = false;
  }

  const targetCrouch = state.crouching ? 1 : 0;
  av.crouchDisplay += (targetCrouch - av.crouchDisplay) * Math.min(1, dt * 14);
  const cb = av.crouchDisplay;
  av.torso.position.y = av.baseTorsoY - cb * 0.34;
  if (!emoteActive) {
    const knee = cb * 1.15;
    if (!state.moving) {
      av.leftLeg.rotation.x = knee;
      av.rightLeg.rotation.x = knee;
    }
  }

  // walk cycle
  if (state.moving && !emoteActive) {
    av.walkPhase += dt * 9;
    const s = Math.sin(av.walkPhase);
    av.leftLeg.rotation.x = s * 0.7;
    av.rightLeg.rotation.x = -s * 0.7;
    root.position.y = state.pos.y + Math.abs(Math.sin(av.walkPhase)) * 0.04;
  } else if (!emoteActive) {
    av.leftLeg.rotation.x *= 0.85;
    av.rightLeg.rotation.x *= 0.85;
  } else {
    av.leftLeg.rotation.x *= 0.9;
    av.rightLeg.rotation.x *= 0.9;
  }

  // health bar
  const frac = Math.max(0, state.hp / 100);
  av.hpBar.scale.x = 0.96 * frac;
  av.hpBar.position.x = -(0.96 * (1 - frac)) / 2;
  av.hpBar.material.color.setHex(frac > 0.55 ? 0x00e676 : frac > 0.25 ? 0xffa726 : 0xff1744);

  // boost aura
  if (state.dmg) {
    av.aura.visible = true;
    av.aura.material.color.setHex(0xff1744);
    av.aura.rotation.z = time * 3;
  } else if (state.spd) {
    av.aura.visible = true;
    av.aura.material.color.setHex(0x40c4ff);
    av.aura.rotation.z = time * 3;
  } else {
    av.aura.visible = false;
  }
}

export function flashMuzzle(av) {
  av.muzzleFlash.visible = true;
  av.muzzleFlash.rotation.z = Math.random() * Math.PI;
  setTimeout(() => { av.muzzleFlash.visible = false; }, 60);
}
