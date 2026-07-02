// Lobby voice chat: mic audio relayed through the game server via WebSocket.

import { setMasterVolume, getPlaybackBus } from './audio.js';

const BUFFER_SIZE = 2048;
const GAME_VOL_NORMAL = 0.5;
const GAME_VOL_VOICE = 0.04;
const PLAYBACK_LEAD = 0.05;
const MAX_QUEUE_LAG = 0.45;
const PLAYBACK_GAIN = 0.9;

const RAW_MIC = {
  channelCount: 1,
  echoCancellation: false,
  noiseSuppression: false,
  autoGainControl: true,
  googEchoCancellation: false,
  googNoiseSuppression: false,
  googAutoGainControl: true,
  googHighpassFilter: false,
};

function floatTo16(float32) {
  const out = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

function int16ToFloat(int16) {
  const out = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) out[i] = int16[i] / 32768;
  return out;
}

function toB64(int16) {
  const bytes = new Uint8Array(int16.buffer);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function fromB64(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Int16Array(bytes.buffer);
}

function isCommunicationsDevice(device) {
  const id = device.deviceId || '';
  const label = (device.label || '').toLowerCase();
  return id === 'communications'
    || label.startsWith('communications -')
    || label.includes('communications -');
}

function shortMicName(label) {
  if (!label) return 'Microphone';
  return label.replace(/^communications\s*-\s*/i, '').trim() || label;
}

async function listMicDevices() {
  let devices = await navigator.mediaDevices.enumerateDevices();
  let inputs = devices.filter((d) => d.kind === 'audioinput');
  if (inputs.some((d) => d.label)) return inputs;

  const tmp = await navigator.mediaDevices.getUserMedia({ audio: true });
  tmp.getTracks().forEach((t) => t.stop());
  devices = await navigator.mediaDevices.enumerateDevices();
  return devices.filter((d) => d.kind === 'audioinput');
}

function pickMicDevice(inputs) {
  if (!inputs.length) return null;

  const hardware = inputs.filter((d) => !isCommunicationsDevice(d) && d.deviceId !== 'default');
  if (hardware.length) return hardware[0];

  const notComms = inputs.find((d) => d.deviceId !== 'communications');
  return notComms || inputs[0];
}

function processingActive(settings) {
  return !!(settings.echoCancellation || settings.noiseSuppression);
}

async function openRawMicStream(preferredDeviceId = null) {
  const inputs = await listMicDevices();
  const picked = pickMicDevice(inputs);
  const attempts = [];

  if (preferredDeviceId) {
    attempts.push({ audio: { ...RAW_MIC, deviceId: { exact: preferredDeviceId } } });
    attempts.push({ audio: { ...RAW_MIC, deviceId: { ideal: preferredDeviceId } } });
  }
  if (picked?.deviceId && picked.deviceId !== preferredDeviceId) {
    attempts.push({ audio: { ...RAW_MIC, deviceId: { exact: picked.deviceId } } });
    attempts.push({ audio: { ...RAW_MIC, deviceId: { ideal: picked.deviceId } } });
  }
  attempts.push({ audio: { ...RAW_MIC } });

  let lastError = null;
  for (const constraints of attempts) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      const track = stream.getAudioTracks()[0];
      if (!track) {
        stream.getTracks().forEach((t) => t.stop());
        continue;
      }

      try { await track.applyConstraints(RAW_MIC); } catch { /* keep stream */ }

      const settings = track.getSettings();
      const device = { deviceId: settings.deviceId || '', label: track.label || '' };
      const userPickedThis = preferredDeviceId && settings.deviceId === preferredDeviceId;

      if (isCommunicationsDevice(device) && !userPickedThis) {
        stream.getTracks().forEach((t) => t.stop());
        continue;
      }

      if (processingActive(settings) && !userPickedThis && constraints !== attempts[attempts.length - 1]) {
        stream.getTracks().forEach((t) => t.stop());
        continue;
      }

      return { stream, track, settings, picked };
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError || new Error('microphone unavailable');
}

export class VoiceChat {
  constructor() {
    this.net = null;
    this.localStream = null;
    this.captureCtx = null;
    this.captureNode = null;
    this.captureSource = null;
    this.captureMode = null;
    this._trackReader = null;
    this._trackAbort = false;
    this._captureRate = 48000;
    this.micLabel = '';
    this.micWarning = '';
    this.micLevel = 0;
    this.micSettings = {};
    this.speakers = new Map();
    this.ready = false;
    this.micDenied = false;
    this.transmitting = false;
    this.enabled = true;
    this._pcmBatch = new Float32Array(BUFFER_SIZE);
    this._pcmBatchLen = 0;
  }

  static async listMics() {
    return listMicDevices();
  }

  static isBadMic(device) {
    return isCommunicationsDevice(device);
  }

  getHudInfo() {
    return {
      label: shortMicName(this.micLabel),
      level: this.micLevel,
      echoCancellation: !!this.micSettings.echoCancellation,
      noiseSuppression: !!this.micSettings.noiseSuppression,
      captureMode: this.captureMode,
    };
  }

  async acquireMic(preferredDeviceId = null) {
    try {
      const { stream, track, settings } = await openRawMicStream(preferredDeviceId);
      this.localStream = stream;
      this.micLabel = track.label || 'Microphone';
      this.micSettings = { ...settings };
      this._captureRate = settings.sampleRate || 48000;
      this.micWarning = '';

      if (isCommunicationsDevice({ deviceId: settings.deviceId || '', label: this.micLabel })) {
        this.micWarning = 'Using Windows Communications mic — pick a different mic on the join screen if voice is silent';
      } else if (processingActive(settings)) {
        this.micWarning = 'Browser left echo/noise processing ON — voice may be cancelled by game sounds';
      }

      if (await this._startTrackCapture(track)) {
        this.captureMode = 'track';
      } else {
        this.captureCtx = new AudioContext({ latencyHint: 'interactive' });
        await this._resume(this.captureCtx);
        await this._startGraphCapture();
      }

      this.ready = true;
      return true;
    } catch {
      this.micDenied = true;
      return false;
    }
  }

  setup(net) {
    this.net = net;
  }

  setEnabled(on) {
    this.enabled = on;
  }

  handleChunk(fromId, chunk, rate) {
    if (!this.ready || !this.enabled || !chunk) return;
    if (Number(fromId) === Number(this.net?.myId)) return;
    this._playChunk(fromId, chunk, rate || 48000);
  }

  onTalkingChange(peerId, talking) {
    if (!talking) this.resetSpeaker(peerId);
  }

  resetSpeaker(peerId) {
    const sp = this.speakers.get(peerId);
    if (sp) sp.nextTime = 0;
  }

  onPlayerLeft(peerId) {
    const sp = this.speakers.get(peerId);
    if (!sp) return;
    sp.gain.disconnect();
    this.speakers.delete(peerId);
  }

  setTransmitting(on) {
    if (!this.ready) return;
    this.transmitting = on;
    this._pcmBatchLen = 0;
    setMasterVolume(on ? GAME_VOL_VOICE : GAME_VOL_NORMAL);
    this._resume(this.captureCtx);
    getPlaybackBus();
  }

  toggleTransmitting() {
    if (!this.ready) return false;
    this.setTransmitting(!this.transmitting);
    return this.transmitting;
  }

  tick() {
    if (!this.ready) return;
    this._resume(this.captureCtx);
    getPlaybackBus();
  }

  destroy() {
    setMasterVolume(GAME_VOL_NORMAL);
    this._teardownCapture();
    for (const id of [...this.speakers.keys()]) this.onPlayerLeft(id);
    if (this.localStream) {
      for (const track of this.localStream.getTracks()) track.stop();
      this.localStream = null;
    }
    if (this.captureCtx) {
      this.captureCtx.close();
      this.captureCtx = null;
    }
    this.ready = false;
  }

  async _startTrackCapture(track) {
    if (typeof MediaStreamTrackProcessor === 'undefined') return false;

    try {
      const processor = new MediaStreamTrackProcessor({ track });
      this._trackReader = processor.readable.getReader();
      this._trackAbort = false;
      this._trackReadLoop();
      return true;
    } catch {
      this._trackReader = null;
      return false;
    }
  }

  async _trackReadLoop() {
    const reader = this._trackReader;
    if (!reader) return;

    try {
      while (!this._trackAbort) {
        const { value: frame, done } = await reader.read();
        if (done || this._trackAbort) break;
        if (!frame) continue;

        const samples = new Float32Array(frame.numberOfFrames);
        await frame.copyTo(samples, { planeIndex: 0 });
        if (frame.sampleRate) this._captureRate = frame.sampleRate;
        frame.close();
        this._onCaptureSamples(samples);
      }
    } catch {
      // Reader cancelled during teardown.
    }
  }

  async _startGraphCapture() {
    this.captureSource = this.captureCtx.createMediaStreamSource(this.localStream);
    this._captureRate = this.captureCtx.sampleRate;

    try {
      const workletUrl = new URL('./voice-capture-worklet.js', import.meta.url);
      await this.captureCtx.audioWorklet.addModule(workletUrl);
      const node = new AudioWorkletNode(this.captureCtx, 'voice-capture-processor', {
        channelCount: 1,
        numberOfInputs: 1,
        numberOfOutputs: 1,
      });
      node.port.onmessage = (ev) => this._onCaptureSamples(ev.data);
      const sink = this.captureCtx.createMediaStreamDestination();
      this.captureSource.connect(node);
      node.connect(sink);
      this.captureNode = node;
      this.captureMode = 'worklet';
      return;
    } catch {
      // Fall back below for browsers without AudioWorklet support.
    }

    const processor = this.captureCtx.createScriptProcessor(BUFFER_SIZE, 1, 1);
    processor.onaudioprocess = (ev) => {
      this._onCaptureSamples(ev.inputBuffer.getChannelData(0).slice());
    };
    const sink = this.captureCtx.createMediaStreamDestination();
    this.captureSource.connect(processor);
    processor.connect(sink);
    this.captureNode = processor;
    this.captureMode = 'script';
  }

  _teardownCapture() {
    this._trackAbort = true;
    if (this._trackReader) {
      this._trackReader.cancel().catch(() => {});
      this._trackReader = null;
    }
    if (this.captureNode) {
      if (this.captureNode.port) this.captureNode.port.onmessage = null;
      if (this.captureNode.onaudioprocess) this.captureNode.onaudioprocess = null;
      this.captureNode.disconnect();
      this.captureNode = null;
    }
    if (this.captureSource) {
      this.captureSource.disconnect();
      this.captureSource = null;
    }
    this.captureMode = null;
    this._pcmBatchLen = 0;
    this.micLevel = 0;
  }

  _onCaptureSamples(samples) {
    let peak = 0;
    for (let i = 0; i < samples.length; i++) {
      const amp = Math.abs(samples[i]);
      if (amp > peak) peak = amp;
    }
    this.micLevel = Math.max(this.micLevel * 0.82, peak);

    if (!this.transmitting || !this.enabled || !this.net?.connected) return;

    let offset = 0;
    while (offset < samples.length) {
      const take = Math.min(BUFFER_SIZE - this._pcmBatchLen, samples.length - offset);
      this._pcmBatch.set(samples.subarray(offset, offset + take), this._pcmBatchLen);
      this._pcmBatchLen += take;
      offset += take;

      if (this._pcmBatchLen < BUFFER_SIZE) continue;

      const pcm = floatTo16(this._pcmBatch);
      this.net.send({
        type: 'voiceChunk',
        chunk: toB64(pcm),
        rate: Math.round(this._captureRate),
      });
      this._pcmBatchLen = 0;
    }
  }

  async _playChunk(fromId, chunk, rate) {
    const { ctx, bus } = getPlaybackBus();
    await this._resume(ctx);

    let sp = this.speakers.get(fromId);
    if (!sp) {
      const gain = ctx.createGain();
      gain.gain.value = PLAYBACK_GAIN;
      gain.connect(bus);
      sp = { gain, nextTime: 0 };
      this.speakers.set(fromId, sp);
    }

    const floats = int16ToFloat(fromB64(chunk));
    const playRate = rate || ctx.sampleRate;
    const buf = ctx.createBuffer(1, floats.length, playRate);
    buf.copyToChannel(floats, 0);

    const now = ctx.currentTime;
    const lag = sp.nextTime - now;
    if (!sp.nextTime || lag < 0) {
      sp.nextTime = now + PLAYBACK_LEAD;
    } else if (lag > MAX_QUEUE_LAG) {
      sp.nextTime = now + PLAYBACK_LEAD;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(sp.gain);
    src.start(sp.nextTime);
    sp.nextTime += buf.duration;
  }

  async _resume(ctx) {
    if (ctx && ctx.state === 'suspended') await ctx.resume();
  }
}