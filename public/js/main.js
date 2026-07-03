import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PLAYER_EYE, raycastWorld } from '../shared/map.js';
import { getWeaponDef, spreadDirection, HIP_FOV } from '../shared/weapons.js';
import { getEmoteDef, EMOTE_COOLDOWN_MS } from '../shared/emotes.js';
import { buildWorld, buildPowerups, buildWeaponPads, animatePowerups, animateWeaponPads, setPowerupActive } from './world.js';
import {
  createAvatar, updateAvatar, setAvatarWeapon, flashMuzzle,
  makeEmoteSprite, setEmoteSpriteIcon, playAvatarEmote,
} from './avatar.js';
import { FirstPersonControls } from './controls.js';
import { createWeaponViewmodels, updateViewmodel, triggerViewmodelShot, EffectsPool } from './weapons.js';
import { NetClient } from './net.js';
import { HUD } from './hud.js';
import * as sfx from './audio.js';
import { VoiceChat } from './voice.js';

// ---------- renderer / scene ----------

// "?low" enables a reduced-graphics mode (no shadows/AA) for weak GPUs.
const LOW_FX = new URLSearchParams(location.search).has('low');

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !LOW_FX });
renderer.setPixelRatio(LOW_FX ? 1 : Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = !LOW_FX;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.25;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(78, window.innerWidth / window.innerHeight, 0.08, 300);
scene.add(camera);

// Environment map so metallic/rough materials get realistic reflections.
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.35;

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

buildWorld(scene);
const powerupItems = buildPowerups(scene);
const weaponPads = buildWeaponPads(scene);
const effects = new EffectsPool(scene);
const viewmodels = createWeaponViewmodels(camera);

// ---------- game state ----------

const net = new NetClient();
const voice = new VoiceChat();
let hud = null;
let controls = null;
let config = null;
let weapons = null;
let joined = false;
let inGameSession = false;

const remotes = new Map(); // id -> { info, avatar, target }
const roster = new Map();  // id -> latest public info (all players incl. me)

const me = {
  hp: 100, lives: 5, kills: 0, deaths: 0,
  alive: true, eliminated: false,
  activeSlot: 'sidearm',
  primaryWeapon: null,
  equippedWeapon: 'pistol',
  ammo: { pistol: { mag: 12, reserve: 48 } },
  reloading: false, reloadEndsAt: 0,
  lastShotAt: 0, mouseDown: false, aiming: false,
  spd: false, dmg: false,
  emoteId: null, emoteUntil: 0,
};

const EMOTE_KEYS = {
  Digit1: 'thumbs_up',
  Digit2: 'salute',
  Digit3: 'wave',
};

let localEmoteSprite = null;
let lastEmoteAt = 0;

const DEFAULT_FOV = HIP_FOV;

function activeWeaponId() {
  if (me.activeSlot === 'primary' && me.primaryWeapon) return me.primaryWeapon;
  return 'pistol';
}

function activeWeapon() {
  return getWeaponDef(activeWeaponId());
}

function currentAmmo() {
  return me.ammo[activeWeaponId()] || { mag: 0, reserve: 0 };
}

function syncWeaponHud() {
  const w = activeWeapon();
  const ammo = currentAmmo();
  hud.setWeapon(w.label, me.activeSlot, me.primaryWeapon);
  hud.setAmmo(ammo.mag, ammo.reserve);
  viewmodels.setActive(me.equippedWeapon);
  updateAdsState();
}

function updateAdsState() {
  if (!controls || !hud) return;
  const w = activeWeapon();
  controls.aiming = me.aiming && me.alive;
  controls.adsSpeedMult = controls.aiming ? (w.adsSpeedMult ?? 1) : 1;
  controls.adsSensMult = controls.aiming ? (w.adsSensMult ?? 1) : 1;
  hud.setAds(controls.aiming, !!(w.scoped && controls.aiming));
}

function updateAdsFov(dt) {
  const w = activeWeapon();
  const vm = viewmodels.activeModel;
  const blend = vm?.adsBlend ?? (me.aiming ? 1 : 0);
  const target = DEFAULT_FOV + ((w.adsFov ?? DEFAULT_FOV) - DEFAULT_FOV) * blend;
  camera.fov += (target - camera.fov) * Math.min(1, dt * 22);
  camera.updateProjectionMatrix();
}

function switchWeaponSlot(slot) {
  if (slot === 'primary' && !me.primaryWeapon) return;
  if (me.activeSlot === slot) return;
  me.activeSlot = slot;
  me.equippedWeapon = activeWeaponId();
  me.reloading = false;
  hud.setReloading(false);
  syncWeaponHud();
  net.sendWeaponSwitch(slot);
}

// ---------- remote player management ----------

function addRemote(info) {
  if (Number(info.id) === Number(net.myId) || remotes.has(info.id)) return;
  const avatar = createAvatar(info.name, info.color);
  avatar.root.position.set(info.pos[0], info.pos[1], info.pos[2]);
  avatar.root.visible = info.alive;
  scene.add(avatar.root);
  const equipped = info.eq || 'pistol';
  remotes.set(info.id, {
    info,
    avatar,
    target: {
      pos: new THREE.Vector3(info.pos[0], info.pos[1], info.pos[2]),
      yaw: info.yaw || 0, pitch: info.pitch || 0,
      hp: info.hp, moving: false, crouching: false, spd: false, dmg: false,
      emote: null, emoteUntil: 0, equipped,
    },
  });
  setAvatarWeapon(avatar, equipped);
}

function removeRemote(id) {
  const r = remotes.get(id);
  if (!r) return;
  scene.remove(r.avatar.root);
  remotes.delete(id);
}

function nameOf(id) {
  const p = roster.get(id);
  return p ? p.name : '???';
}
function colorOf(id) {
  const p = roster.get(id);
  return p ? p.color : 0xffffff;
}

function refreshLobby() {
  if (hud) hud.updateLobby([...roster.values()], net.myId);
}

function setTalking(id, talking) {
  const p = roster.get(id);
  if (p) p.talking = !!talking;
  voice.onTalkingChange(id, !!talking);
  refreshLobby();
}

function handleEmotePlay(id, emoteId, until) {
  const def = getEmoteDef(emoteId);
  if (!def) return;

  if (Number(id) === Number(net.myId)) {
    me.emoteId = emoteId;
    me.emoteUntil = until;
    hud.showEmote(def.label, def.icon);
    if (!localEmoteSprite) {
      localEmoteSprite = makeEmoteSprite(def.icon);
      scene.add(localEmoteSprite);
    } else {
      setEmoteSpriteIcon(localEmoteSprite, def.icon);
    }
    localEmoteSprite.visible = true;
    return;
  }

  const r = remotes.get(id);
  if (!r) return;
  r.target.emote = emoteId;
  r.target.emoteUntil = until;
  r.target.equipped = r.avatar.equipped;
  playAvatarEmote(r.avatar, emoteId, until);
}

function triggerEmote(emoteId) {
  if (!joined || !me.alive || !controls?.isLocked) return;
  if (!getEmoteDef(emoteId)) return;
  const t = Date.now();
  if (t < lastEmoteAt + EMOTE_COOLDOWN_MS) return;
  if (me.emoteUntil > t - 400) return;
  lastEmoteAt = t;
  net.sendEmote(emoteId);
}

// ---------- shooting ----------

const _dir = new THREE.Vector3();
const _origin = new THREE.Vector3();
const _hit = new THREE.Vector3();

function tryShoot() {
  const t = Date.now();
  const weapon = activeWeapon();
  const ammo = currentAmmo();
  if (!me.alive || me.reloading) return;
  if (t - me.lastShotAt < weapon.fireIntervalMs) return;
  if (ammo.mag <= 0) {
    sfx.playEmptyClick();
    me.lastShotAt = t + 100;
    startReload();
    return;
  }
  me.lastShotAt = t;
  ammo.mag--;
  hud.setAmmo(ammo.mag, ammo.reserve);

  camera.getWorldDirection(_dir);
  _origin.copy(camera.position);
  net.sendShoot(_origin, _dir);

  const spread = me.aiming ? weapon.spread * (weapon.adsSpreadMult ?? 0.5) : weapon.spread;
  const bdx = _dir.x, bdy = _dir.y, bdz = _dir.z;
  let bestDist = weapon.range;
  for (let p = 0; p < (weapon.pellets || 1); p++) {
    const [nx, ny, nz] = spreadDirection(bdx, bdy, bdz, spread);
    const dist = raycastWorld(_origin.x, _origin.y, _origin.z, nx, ny, nz, weapon.range);
    if (dist < bestDist) bestDist = dist;
  }
  _hit.copy(_origin).addScaledVector(_dir, bestDist);
  const tracerFrom = _origin.clone().addScaledVector(_dir, 1.2);
  tracerFrom.y -= 0.12;
  effects.spawnTracer(tracerFrom, _hit.clone());
  if (bestDist < weapon.range) effects.spawnSparks(_hit.clone(), 0xffc107, weapon.pellets > 1 ? 12 : 8);

  triggerViewmodelShot(viewmodels.activeModel);
  sfx.playGunshot(0, weapon.id);

  if (ammo.mag === 0) startReload();
}

function startReload() {
  const weapon = activeWeapon();
  const ammo = currentAmmo();
  if (me.reloading || ammo.mag >= weapon.magSize || ammo.reserve <= 0) return;
  net.sendReload();
}

function onReloadStart(endsAt) {
  me.reloading = true;
  me.reloadEndsAt = endsAt;
  hud.setReloading(true);
  sfx.playReload();
}

function onReloadDone(wId, mag, reserve) {
  if (!me.ammo[wId]) me.ammo[wId] = { mag: 0, reserve: 0 };
  me.ammo[wId].mag = mag;
  me.ammo[wId].reserve = reserve;
  me.reloading = false;
  hud.setReloading(false);
  if (wId === activeWeaponId()) hud.setAmmo(mag, reserve);
}

// ---------- network handlers ----------

function setupVoiceHandlers() {
  net.on('voiceChunk', (msg) => voice.handleChunk(msg.from, msg.chunk, msg.rate));
}

function setupNetHandlers() {
  net.on('playerJoined', (msg) => {
    roster.set(msg.player.id, { ...msg.player, talking: !!msg.player.talking });
    addRemote(msg.player);
    refreshLobby();
    hud.banner(`${msg.player.name} joined the lobby`, 2000);
  });

  net.on('playerLeft', (msg) => {
    hud.banner(`${nameOf(msg.id)} left`, 2000);
    roster.delete(msg.id);
    removeRemote(msg.id);
    voice.onPlayerLeft(msg.id);
    refreshLobby();
  });

  net.on('snap', (msg) => {
    for (const s of msg.players) {
      const info = roster.get(s.id);
      if (info) {
        info.kills = s.k; info.deaths = s.d;
        info.lives = s.lives; info.eliminated = s.elim;
        info.hp = s.hp; info.alive = s.alive;
      }
      if (Number(s.id) === Number(net.myId)) {
        me.hp = s.hp; me.lives = s.lives;
        me.kills = s.k; me.deaths = s.d;
        me.spd = s.spd; me.dmg = s.dmg;
        if (controls) controls.speedBoostUntil = s.spd ? Date.now() + 500 : 0;
        if (hud) {
          hud.setHealth(me.hp);
          hud.setLives(me.lives);
          hud.setBoosts({ damage: s.dmg, speed: s.spd });
        }
        continue;
      }
      const r = remotes.get(s.id);
      if (!r) continue;
      r.target.pos.set(s.p[0], s.p[1], s.p[2]);
      r.target.yaw = s.yaw;
      r.target.pitch = s.pitch;
      r.target.hp = s.hp;
      r.target.moving = s.mov;
      r.target.crouching = !!s.cch;
      r.target.spd = s.spd;
      r.target.dmg = s.dmg;
      r.target.equipped = s.eq || 'ar';
      r.target.emote = r.target.emoteUntil > Date.now() ? r.target.emote : null;
      setAvatarWeapon(r.avatar, s.eq || 'ar');
      r.avatar.root.visible = s.alive;
    }
    if (!document.getElementById('scoreboard').classList.contains('hidden')) {
      hud.updateScoreboard([...roster.values()], net.myId);
    }
  });

  net.on('shot', (msg) => {
    const from = new THREE.Vector3(...msg.origin);
    const to = new THREE.Vector3(...msg.hit);
    effects.spawnTracer(from, to);
    if (msg.surface !== 'none') {
      effects.spawnSparks(to, msg.surface === 'player' ? 0xff1744 : 0xffc107, 8);
    }
    const dist = camera.position.distanceTo(from);
    sfx.playGunshot(dist, msg.weapon || 'ar');
    const r = remotes.get(msg.id);
    if (r) flashMuzzle(r.avatar);
  });

  net.on('hitConfirm', (msg) => {
    hud.hitmarker(msg.headshot);
    sfx.playHitmarker(msg.headshot);
  });

  net.on('emote', (msg) => {
    handleEmotePlay(msg.id, msg.emote, msg.until);
  });

  net.on('damaged', (msg) => {
    me.hp = msg.hp;
    hud.setHealth(me.hp);
    hud.damageFlash();
    sfx.playHurt();
  });

  net.on('death', (msg) => {
    const killerName = nameOf(msg.by);
    hud.killFeed(killerName, colorOf(msg.by), nameOf(msg.id), colorOf(msg.id), msg.headshot);

    if (Number(msg.id) === Number(net.myId)) {
      me.alive = false;
      me.aiming = false;
      me.emoteId = null;
      me.emoteUntil = 0;
      if (localEmoteSprite) localEmoteSprite.visible = false;
      updateAdsState();
      me.lives = msg.livesLeft;
      hud.setLives(me.lives);
      controls.enabled = false;
      sfx.playDeath();
      if (msg.eliminated) {
        me.eliminated = true;
        hud.showElimination(me.kills, me.deaths);
        document.exitPointerLock();
      } else {
        hud.showDeath(killerName, config.respawnMs);
      }
    } else if (Number(msg.by) === Number(net.myId)) {
      sfx.playKill();
      hud.banner(`You eliminated ${nameOf(msg.id)}${msg.headshot ? ' — HEADSHOT' : ''}`, 2000);
    }
    const r = remotes.get(msg.id);
    if (r) {
      r.avatar.root.visible = false;
      r.target.emote = null;
      r.target.emoteUntil = 0;
      r.avatar.emoteBubble.visible = false;
    }
  });

  net.on('respawn', (msg) => {
    if (Number(msg.id) === Number(net.myId)) {
      me.alive = true;
      me.eliminated = false;
      me.hp = msg.hp;
      me.activeSlot = 'sidearm';
      me.primaryWeapon = null;
      me.equippedWeapon = 'pistol';
      me.ammo = { pistol: { mag: msg.mag, reserve: msg.reserve } };
      me.reloading = false;
      hud.hideDeath();
      hud.setHealth(me.hp);
      syncWeaponHud();
      hud.setReloading(false);
      controls.setSpawn(msg.pos[0], msg.pos[1], msg.pos[2], msg.yaw);
      controls.enabled = true;
      sfx.playRespawn();
    } else {
      const r = remotes.get(msg.id);
      if (r) {
        r.target.pos.set(msg.pos[0], msg.pos[1], msg.pos[2]);
        r.avatar.root.position.copy(r.target.pos);
        r.avatar.root.visible = true;
      }
    }
  });

  net.on('powerupTaken', (msg) => {
    setPowerupActive(powerupItems, msg.id, false);
    if (Number(msg.by) === Number(net.myId)) {
      sfx.playPickup(msg.puType);
      const label = { health: '+40 HP', ammo: '+60 AMMO', speed: 'SPEED BOOST', damage: '2x DAMAGE' }[msg.puType];
      hud.banner(label, 1500);
    }
  });

  net.on('powerupSpawned', (msg) => setPowerupActive(powerupItems, msg.id, true));

  net.on('healed', (msg) => {
    me.hp = msg.hp;
    hud.setHealth(me.hp);
  });

  net.on('ammoPickup', (msg) => {
    const wId = msg.weapon || activeWeaponId();
    if (!me.ammo[wId]) me.ammo[wId] = { mag: 0, reserve: 0 };
    me.ammo[wId].reserve = msg.reserve;
    if (wId === activeWeaponId()) hud.setAmmo(me.ammo[wId].mag, me.ammo[wId].reserve);
  });

  net.on('weaponPickup', (msg) => {
    me.primaryWeapon = msg.weapon;
    me.activeSlot = 'primary';
    me.equippedWeapon = msg.weapon;
    me.ammo[msg.weapon] = { mag: msg.mag, reserve: msg.reserve };
    me.reloading = false;
    hud.setReloading(false);
    syncWeaponHud();
    sfx.playPickup('weapon');
    hud.banner(msg.label, 1800);
  });

  net.on('weaponEquipped', (msg) => {
    me.activeSlot = msg.slot;
    me.equippedWeapon = msg.weapon;
    syncWeaponHud();
  });

  net.on('ammoSync', (msg) => {
    if (!me.ammo[msg.weapon]) me.ammo[msg.weapon] = { mag: 0, reserve: 0 };
    me.ammo[msg.weapon].mag = msg.mag;
    me.ammo[msg.weapon].reserve = msg.reserve;
    if (msg.weapon === activeWeaponId()) hud.setAmmo(msg.mag, msg.reserve);
  });

  net.on('reloadStart', (msg) => onReloadStart(msg.endsAt));
  net.on('reloadDone', (msg) => onReloadDone(msg.weapon, msg.mag, msg.reserve));
  net.on('autoReload', () => startReload());

  net.on('disconnect', () => {
    if (!inGameSession) return;
    console.warn('[fps] disconnected from server');
    teardownSession({ banner: 'DISCONNECTED FROM SERVER' });
  });

  net.on('voiceTalking', (msg) => setTalking(msg.id, msg.talking));
}

let gameMode = 'public';

function enterGame(spawn) {
  if (!controls) return;
  if (spawn?.pos) {
    controls.setSpawn(spawn.pos[0], spawn.pos[1], spawn.pos[2], spawn.yaw ?? 0);
  }
  joined = true;
  inGameSession = true;
  controls.enabled = true;
  controls.update(0);
}

function resetLocalPlayer() {
  me.hp = 100;
  me.lives = 5;
  me.kills = 0;
  me.deaths = 0;
  me.alive = true;
  me.eliminated = false;
  me.activeSlot = 'sidearm';
  me.primaryWeapon = null;
  me.equippedWeapon = 'pistol';
  me.ammo = { pistol: { mag: 12, reserve: 48 } };
  me.reloading = false;
  me.reloadEndsAt = 0;
  me.lastShotAt = 0;
  me.mouseDown = false;
  me.aiming = false;
  me.spd = false;
  me.dmg = false;
  me.emoteId = null;
  me.emoteUntil = 0;
}

function teardownSession({ banner = null } = {}) {
  if (!inGameSession) return;
  inGameSession = false;
  joined = false;

  document.exitPointerLock();
  me.mouseDown = false;
  me.aiming = false;

  if (voice.transmitting && net.connected) {
    net.send({ type: 'voiceTalking', talking: false });
    voice.setTransmitting(false);
  }
  voice.destroy();
  voiceHudState = 'ready';

  for (const id of [...remotes.keys()]) removeRemote(id);
  remotes.clear();
  roster.clear();

  if (localEmoteSprite) {
    scene.remove(localEmoteSprite);
    localEmoteSprite = null;
  }

  if (controls) {
    controls.dispose();
    controls = null;
  }

  resetLocalPlayer();

  if (hud) {
    if (banner) hud.banner(banner, 60000);
    hud.showMenu();
  } else {
    document.getElementById('menu')?.classList.remove('hidden');
    document.getElementById('hud')?.classList.add('hidden');
    document.getElementById('leaveBtn')?.classList.add('hidden');
  }

  joinBtn.disabled = false;
  practiceBtn.disabled = false;
}

function leaveToMenu() {
  if (!inGameSession) return;
  teardownSession();
  net.close();
}

// ---------- join flow ----------

const nameInput = document.getElementById('nameInput');
const joinBtn = document.getElementById('joinBtn');
const practiceBtn = document.getElementById('practiceBtn');
const micSelect = document.getElementById('micSelect');
const micSetupBtn = document.getElementById('micSetupBtn');
const micInfo = document.getElementById('micInfo');
let voiceHudState = 'ready';

nameInput.value = localStorage.getItem('fps-name') || '';
nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') joinBtn.click(); });

micSelect.addEventListener('change', () => {
  if (micSelect.value) localStorage.setItem('fps-mic', micSelect.value);
});

async function refreshMicList() {
  micSetupBtn.disabled = true;
  micInfo.textContent = 'Requesting microphone access…';
  try {
    const inputs = await VoiceChat.listMics();
    micSelect.innerHTML = '';
    const sorted = [...inputs].sort((a, b) => {
      const ab = VoiceChat.isBadMic(a) ? 1 : 0;
      const bb = VoiceChat.isBadMic(b) ? 1 : 0;
      return ab - bb || (a.label || '').localeCompare(b.label || '');
    });

    for (const d of sorted) {
      const opt = document.createElement('option');
      opt.value = d.deviceId;
      const bad = VoiceChat.isBadMic(d);
      opt.textContent = `${bad ? '⚠ ' : ''}${d.label || `Microphone ${d.deviceId.slice(0, 8)}`}`;
      if (bad) opt.dataset.bad = '1';
      micSelect.appendChild(opt);
    }

    const saved = localStorage.getItem('fps-mic');
    const hasSaved = saved && [...micSelect.options].some((o) => o.value === saved);
    if (hasSaved) {
      micSelect.value = saved;
    } else {
      const firstGood = [...micSelect.options].find((o) => !o.dataset.bad);
      if (firstGood) micSelect.value = firstGood.value;
    }
    if (micSelect.value) {
      localStorage.setItem('fps-mic', micSelect.value);
      localStorage.setItem('fps-mic-ready', '1');
    }

    const badCount = sorted.filter((d) => VoiceChat.isBadMic(d)).length;
    micInfo.textContent = badCount
      ? `${sorted.length} mic(s). Avoid ⚠ entries — Windows "Communications" mics cancel game audio and can silence your voice.`
      : `${sorted.length} mic(s) ready. Voice chat is optional — join anytime.`;
    document.getElementById('menuStatus').textContent = '';
  } catch {
    micInfo.textContent = 'Mic access denied. You can still play — set up mic later for voice chat.';
  }
  micSetupBtn.disabled = false;
}

micSetupBtn.addEventListener('click', () => refreshMicList());

async function initMicPreferences() {
  const saved = localStorage.getItem('fps-mic');
  if (!saved) return;
  await refreshMicList();
}

initMicPreferences();

function refreshVoiceHud() {
  if (!joined || !hud) return;
  hud.setVoiceStatus(voiceHudState, voice.getHudInfo());
}

async function startGame(mode) {
  if (inGameSession) return;

  const name = nameInput.value.trim() || 'Player' + Math.floor(Math.random() * 999);
  localStorage.setItem('fps-name', name);
  joinBtn.disabled = true;
  practiceBtn.disabled = true;
  document.getElementById('menuStatus').textContent = 'Connecting…';

  try {
    sfx.initAudio();
    const welcome = await net.connect(name, mode);
    gameMode = welcome.mode || mode;
    config = welcome.config;
    weapons = welcome.weapons;
    hud = new HUD(config);
    if (controls) controls.dispose();
    controls = new FirstPersonControls(camera, canvas, config);
    enterGame(welcome.spawn);
    net.flushHandlers();

    voice.setup(net);
    voice.setEnabled(gameMode !== 'practice');
    setupVoiceHandlers();
    const preferredMic = micSelect.value || localStorage.getItem('fps-mic') || null;
    const voiceOk = preferredMic ? await voice.acquireMic(preferredMic) : false;
    if (voiceOk && micSelect.value) localStorage.setItem('fps-mic', micSelect.value);

    for (const p of welcome.players) {
      roster.set(p.id, { ...p, talking: !!p.talking });
      if (Number(p.id) === Number(net.myId)) continue;
      addRemote(p);
    }
    for (const pu of welcome.powerups) {
      setPowerupActive(powerupItems, pu.id, pu.active);
    }

    me.lives = config.lives;
    syncWeaponHud();
    hud.setLives(me.lives);
    hud.setHealth(config.maxHealth);
    hud.showGame();
    hud.showLobby();
    refreshLobby();
    if (voiceOk || voice.micDenied) {
      document.getElementById('voiceStatus').classList.remove('hidden');
    }
    if (gameMode === 'practice') {
      hud.banner('PRACTICE — bots only, no other players', 3500);
    } else if (voiceOk) {
      hud.banner('Press V to talk — mic level shows top-left', 5000);
      if (voice.micWarning) hud.banner(voice.micWarning, 8000);
      voiceHudState = 'ready';
      hud.setVoiceStatus('ready', voice.getHudInfo());
    } else {
      voiceHudState = 'denied';
      hud.setVoiceStatus('denied', voice.getHudInfo());
    }
    controls.lock();
  } catch (err) {
    net.close();
    if (inGameSession) teardownSession();
    else {
      joinBtn.disabled = false;
      practiceBtn.disabled = false;
    }
    document.getElementById('menuStatus').textContent = err.message || 'Connection failed';
  }
}

joinBtn.addEventListener('click', () => startGame('public'));
practiceBtn.addEventListener('click', () => startGame('practice'));
document.getElementById('leaveBtn').addEventListener('click', () => leaveToMenu());

document.getElementById('rejoinBtn').addEventListener('click', () => {
  net.send({ type: 'rejoin' });
  me.eliminated = false;
  hud.hideElimination();
  controls.lock();
});

// ---------- input ----------

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

canvas.addEventListener('mousedown', (e) => {
  if (!joined) return;
  if (!controls.isLocked) { controls.lock(); return; }
  if (e.button === 0) {
    me.mouseDown = true;
    if (activeWeapon().automatic === false) tryShoot();
  }
  if (e.button === 2 && me.alive) {
    me.aiming = true;
    updateAdsState();
  }
});
document.addEventListener('mouseup', (e) => {
  if (e.button === 0) me.mouseDown = false;
  if (e.button === 2) {
    me.aiming = false;
    updateAdsState();
  }
});

document.addEventListener('pointerlockchange', () => {
  if (joined && controls && !controls.isLocked && me.aiming) {
    me.aiming = false;
    updateAdsState();
  }
});

document.addEventListener('wheel', (e) => {
  if (!joined || !controls?.isLocked || !me.alive) return;
  e.preventDefault();
  if (e.deltaY > 0) switchWeaponSlot('sidearm');
  else if (e.deltaY < 0 && me.primaryWeapon) switchWeaponSlot('primary');
}, { passive: false });

document.addEventListener('keydown', (e) => {
  if (!joined) return;
  if (e.code === 'Escape') {
    leaveToMenu();
    return;
  }
  if (e.code === 'KeyR') startReload();
  if (e.code === 'KeyV' && !e.repeat) {
    if (!voice.ready) {
      hud.banner('Microphone not available', 2000);
      return;
    }
    const on = !voice.transmitting;
    net.send({ type: 'voiceTalking', talking: on });
    voice.setTransmitting(on);
    setTalking(net.myId, on);
    voiceHudState = on ? 'talking' : 'ready';
    refreshVoiceHud();

  }
  if (e.code === 'Tab') {
    hud.setScoreboardVisible(true);
    hud.updateScoreboard([...roster.values()], net.myId);
  }
  const emoteId = EMOTE_KEYS[e.code];
  if (emoteId && !e.repeat) triggerEmote(emoteId);
});
document.addEventListener('keyup', (e) => {
  if (!joined) return;
  if (e.code === 'Tab') hud.setScoreboardVisible(false);
});

// ---------- main loop ----------

const clock = new THREE.Clock();
let stateTimer = 0;
let footstepTimer = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  const time = clock.elapsedTime;

  animatePowerups(powerupItems, time);
  animateWeaponPads(weaponPads, time);
  effects.update(dt);

  if (joined && controls) {
    controls.update(dt);
    updateAdsFov(dt);
    updateViewmodel(viewmodels.activeModel, dt, controls.moving, controls.sprinting, me.reloading, me.aiming, controls.crouchBlend);

    if (me.mouseDown && controls.isLocked && activeWeapon().automatic !== false) tryShoot();

    // footsteps
    if (controls.moving && controls.onGround && me.alive) {
      footstepTimer -= dt;
      if (footstepTimer <= 0) {
        sfx.playFootstep();
        footstepTimer = controls.sprinting ? 0.28 : 0.38;
      }
    } else {
      footstepTimer = 0.1;
    }

    voice.tick();
    refreshVoiceHud();

    // network state @ 20Hz
    stateTimer -= dt;
    if (stateTimer <= 0 && me.alive && controls.enabled) {
      net.sendState(controls.pos, controls.yaw, controls.pitch, controls.moving, controls.crouching);
      stateTimer = 0.05;
    }

    if (localEmoteSprite?.visible && controls) {
      if (me.emoteUntil > Date.now()) {
        localEmoteSprite.position.set(controls.pos.x, controls.pos.y + 2.2, controls.pos.z);
        localEmoteSprite.position.y += Math.sin(time * 6) * 0.04;
      } else {
        localEmoteSprite.visible = false;
        me.emoteId = null;
      }
    }

    // remote avatars
    for (const r of remotes.values()) {
      if (r.avatar.root.visible) updateAvatar(r.avatar, dt, r.target, time);
    }


  } else {
    // idle menu camera slowly orbiting the arena
    const t = time * 0.08;
    camera.position.set(Math.sin(t) * 34, 14, Math.cos(t) * 34);
    camera.lookAt(0, 2, 0);
  }

  renderer.render(scene, camera);
}
setupNetHandlers();
animate();
