// Optional dev helper: joins PRACTICE mode as a fake client (not used in public lobby).
// Run with: node server/testbot.js
import WebSocket from 'ws';

const ws = new WebSocket('ws://localhost:3000');
let pos = { x: 0, y: 0, z: 0 };
let angle = 0;

ws.on('open', () => {
  ws.send(JSON.stringify({ type: 'join', name: 'DevBot', mode: 'practice' }));
  console.log('dev bot joined practice mode');
});

ws.on('message', (raw) => {
  const msg = JSON.parse(raw);
  if (msg.type === 'welcome') {
    setInterval(() => {
      angle += 0.02;
      pos.x = Math.cos(angle) * 10;
      pos.z = Math.sin(angle) * 10;
      ws.send(JSON.stringify({
        type: 'state', pos: [pos.x, 0, pos.z],
        yaw: -angle, pitch: 0, moving: true,
      }));
    }, 50);
  }
});

setTimeout(() => { ws.close(); process.exit(0); }, 60000);
