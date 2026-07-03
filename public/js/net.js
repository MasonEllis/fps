// Thin WebSocket wrapper: connects, joins the public lobby, dispatches
// typed server messages to registered handlers, sends client updates.

export class NetClient {
  constructor() {
    this.ws = null;
    this.handlers = new Map();
    this.myId = null;
    this.connected = false;
    this._pending = [];
    this._handlersReady = false;
  }

  on(type, fn) { this.handlers.set(type, fn); }

  flushHandlers() {
    this._handlersReady = true;
    for (const msg of this._pending) {
      const fn = this.handlers.get(msg.type);
      if (fn) fn(msg);
    }
    this._pending = [];
  }

  _dispatch(msg) {
    if (!this._handlersReady && msg.type !== 'welcome') {
      this._pending.push(msg);
      return;
    }
    const fn = this.handlers.get(msg.type);
    if (fn) fn(msg);
  }

  connect(name, mode = 'public') {
    return new Promise((resolve, reject) => {
      const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      let path = location.pathname;
      if (!path.endsWith('/')) path = path.slice(0, path.lastIndexOf('/') + 1) || '/';
      this._pending = [];
      this._handlersReady = false;
      if (this.ws) {
        this.ws.onclose = null;
        this.ws.close();
        this.ws = null;
      }
      this.ws = new WebSocket(`${proto}//${location.host}${path}`);

      this.ws.onopen = () => {
        this.connected = true;
        this.send({ type: 'join', name, mode });
      };
      this.ws.onerror = () => reject(new Error('Could not connect to server'));
      this.ws.onclose = () => {
        this.connected = false;
        const fn = this.handlers.get('disconnect');
        if (fn) fn();
      };
      this.ws.onmessage = (ev) => {
        let msg;
        try { msg = JSON.parse(ev.data); } catch { return; }
        if (msg.type === 'welcome') {
          this.myId = msg.id;
          resolve(msg);
        }
        this._dispatch(msg);
      };
    });
  }

  close() {
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
    }
    this.connected = false;
    this.myId = null;
  }

  send(msg) {
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(msg));
  }

  sendState(pos, yaw, pitch, moving, crouching = false) {
    this.send({
      type: 'state',
      pos: [+pos.x.toFixed(3), +pos.y.toFixed(3), +pos.z.toFixed(3)],
      yaw: +yaw.toFixed(4), pitch: +pitch.toFixed(4),
      moving,
      crouching: !!crouching,
    });
  }

  sendShoot(origin, dir) {
    this.send({
      type: 'shoot',
      origin: [origin.x, origin.y, origin.z],
      dir: [dir.x, dir.y, dir.z],
    });
  }

  sendWeaponSwitch(slot) {
    this.send({ type: 'weaponSwitch', slot });
  }

  sendReload() {
    this.send({ type: 'reload' });
  }

  sendEmote(emoteId) {
    this.send({ type: 'emote', emote: emoteId });
  }
}
