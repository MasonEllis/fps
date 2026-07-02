// Procedural sound effects via Web Audio — no audio assets required.

let ctx = null;
let master = null;
const MASTER_NORMAL = 0.5;

function ensureCtx() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = MASTER_NORMAL;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function initAudio() {
  ensureCtx();
}

export function setMasterVolume(value) {
  ensureCtx();
  master.gain.value = Math.max(0, Math.min(1, value));
}

export function getPlaybackBus() {
  const c = ensureCtx();
  return { ctx: c, bus: master };
}

function noiseBuffer(duration) {
  const c = ensureCtx();
  const len = Math.max(1, Math.floor(c.sampleRate * duration));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

function envGain(t0, attack, decay, peak = 1) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(peak, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + attack + decay);
  return g;
}

// volume falloff for positional sounds; dist in world units
function distGain(dist) {
  if (dist == null) return 1;
  return Math.max(0.03, Math.min(1, 12 / (dist + 4)));
}

const WEAPON_TONE = {
  pistol: { crack: 4200, thump: 130, decay: 0.12 },
  ar: { crack: 4500, thump: 140, decay: 0.12 },
  sniper: { crack: 2800, thump: 90, decay: 0.22 },
  shotgun: { crack: 2200, thump: 70, decay: 0.18 },
  smg: { crack: 5200, thump: 160, decay: 0.08 },
};

export function playGunshot(dist = null, weaponId = 'ar') {
  const c = ensureCtx();
  const t = c.currentTime;
  const vol = distGain(dist);
  const tone = WEAPON_TONE[weaponId] || WEAPON_TONE.ar;
  const crackHz = dist ? tone.crack * 0.4 : tone.crack;

  const noise = c.createBufferSource();
  noise.buffer = noiseBuffer(tone.decay + 0.06);
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(crackHz, t);
  lp.frequency.exponentialRampToValueAtTime(300, t + tone.decay);
  const ng = envGain(t, 0.002, tone.decay, 0.9 * vol);
  noise.connect(lp).connect(ng).connect(master);
  noise.start(t);

  const osc = c.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(tone.thump, t);
  osc.frequency.exponentialRampToValueAtTime(tone.thump * 0.35, t + tone.decay);
  const og = envGain(t, 0.001, tone.decay, 0.7 * vol);
  osc.connect(og).connect(master);
  osc.start(t);
  osc.stop(t + tone.decay + 0.08);
}

export function playHitmarker(headshot = false) {
  const c = ensureCtx();
  const t = c.currentTime;
  const osc = c.createOscillator();
  osc.type = 'square';
  osc.frequency.setValueAtTime(headshot ? 2200 : 1500, t);
  osc.frequency.exponentialRampToValueAtTime(headshot ? 1400 : 900, t + 0.06);
  const g = envGain(t, 0.001, 0.07, 0.25);
  osc.connect(g).connect(master);
  osc.start(t);
  osc.stop(t + 0.1);
}

export function playHurt() {
  const c = ensureCtx();
  const t = c.currentTime;
  const osc = c.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(220, t);
  osc.frequency.exponentialRampToValueAtTime(90, t + 0.18);
  const g = envGain(t, 0.005, 0.2, 0.4);
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 900;
  osc.connect(lp).connect(g).connect(master);
  osc.start(t);
  osc.stop(t + 0.25);
}

export function playDeath() {
  const c = ensureCtx();
  const t = c.currentTime;
  const osc = c.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(300, t);
  osc.frequency.exponentialRampToValueAtTime(50, t + 0.7);
  const g = envGain(t, 0.01, 0.75, 0.5);
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(1200, t);
  lp.frequency.exponentialRampToValueAtTime(120, t + 0.7);
  osc.connect(lp).connect(g).connect(master);
  osc.start(t);
  osc.stop(t + 0.85);
}

export function playKill() {
  const c = ensureCtx();
  const t = c.currentTime;
  [660, 880, 1320].forEach((f, i) => {
    const osc = c.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = f;
    const g = envGain(t + i * 0.07, 0.005, 0.12, 0.3);
    osc.connect(g).connect(master);
    osc.start(t + i * 0.07);
    osc.stop(t + i * 0.07 + 0.15);
  });
}

export function playPickup(type = 'health') {
  const c = ensureCtx();
  const t = c.currentTime;
  const seq = {
    health: [523, 659, 784],
    ammo: [392, 392, 523],
    speed: [659, 784, 1047],
    damage: [440, 554, 659, 880],
    weapon: [330, 440, 554, 659],
  }[type] || [523, 659];
  seq.forEach((f, i) => {
    const osc = c.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = f;
    const g = envGain(t + i * 0.06, 0.005, 0.1, 0.28);
    osc.connect(g).connect(master);
    osc.start(t + i * 0.06);
    osc.stop(t + i * 0.06 + 0.14);
  });
}

export function playReload() {
  const c = ensureCtx();
  const t = c.currentTime;
  // two mechanical clicks
  [0, 0.35].forEach((dt, i) => {
    const noise = c.createBufferSource();
    noise.buffer = noiseBuffer(0.04);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = i === 0 ? 2500 : 1800;
    bp.Q.value = 4;
    const g = envGain(t + dt, 0.001, 0.05, 0.35);
    noise.connect(bp).connect(g).connect(master);
    noise.start(t + dt);
  });
}

export function playEmptyClick() {
  const c = ensureCtx();
  const t = c.currentTime;
  const noise = c.createBufferSource();
  noise.buffer = noiseBuffer(0.03);
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 3000;
  bp.Q.value = 6;
  const g = envGain(t, 0.001, 0.03, 0.2);
  noise.connect(bp).connect(g).connect(master);
  noise.start(t);
}

export function playFootstep() {
  const c = ensureCtx();
  const t = c.currentTime;
  const noise = c.createBufferSource();
  noise.buffer = noiseBuffer(0.07);
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 400 + Math.random() * 200;
  const g = envGain(t, 0.002, 0.07, 0.12);
  noise.connect(lp).connect(g).connect(master);
  noise.start(t);
}

export function playRespawn() {
  const c = ensureCtx();
  const t = c.currentTime;
  [330, 440, 660].forEach((f, i) => {
    const osc = c.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = f;
    const g = envGain(t + i * 0.09, 0.01, 0.2, 0.25);
    osc.connect(g).connect(master);
    osc.start(t + i * 0.09);
    osc.stop(t + i * 0.09 + 0.3);
  });
}

export function playImpact(dist = null) {
  const c = ensureCtx();
  const t = c.currentTime;
  const vol = distGain(dist) * 0.5;
  const noise = c.createBufferSource();
  noise.buffer = noiseBuffer(0.05);
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 1200 + Math.random() * 800;
  bp.Q.value = 2;
  const g = envGain(t, 0.001, 0.06, vol);
  noise.connect(bp).connect(g).connect(master);
  noise.start(t);
}
