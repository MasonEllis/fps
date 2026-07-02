// Thin WebSocket wrapper: connects, joins the public lobby, dispatches
// typed server messages to registered handlers, sends client updates.

export class NetClient {
  constructor() {
    this.ws = null;
    this.handlers = new Map();
    this.myId = null;
    this.connected = false;
  }

  on(type, fn) { this.handlers.set(type, fn); }

  connect(name, mode = 'public') {
    return new Promise((resolve, reject) => {
      const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      let path = location.pathname;
      if (!path.endsWith('/')) path = path.slice(0, path.lastIndexOf('/') + 1) || '/';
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
        const fn = this.handlers.get(msg.type);
        if (fn) fn(msg);
      };
    });
  }

  send(msg) {
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(msg));
  }

  sendState(pos, yaw, pitch, moving) {
    this.send({
      type: 'state',
      pos: [+pos.x.toFixed(3), +pos.y.toFixed(3), +pos.z.toFixed(3)],
      yaw: +yaw.toFixed(4), pitch: +pitch.toFixed(4),
      moving,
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
}
