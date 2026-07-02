# ARENA // FPS

A multiplayer browser FPS written entirely in JavaScript. Node.js + WebSockets on the server, Three.js on the client, procedural Web Audio sound effects — no build step and no binary assets.

## Run it

```bash
npm install
npm start
```

Open http://localhost:3000 in as many browser windows (or machines on your LAN) as you like. Everyone lands in the single public lobby.

## Features

- **Multiplayer public lobby** — server-authoritative hits, kills, powerups, and respawns over WebSockets (20 Hz snapshots). Public lobby is humans only — no NPCs.
- **Practice mode** — solo training against server-side bots (Spectre, Viper, etc.) in a separate room
- **Health, lives, elimination** — 100 HP, 5 lives; run out and you must redeploy
- **Powerups** — health packs, ammo crates, speed boost, 2x damage, on respawn timers
- **Obstacles** — central platform with ramps, crates, pillars, cover walls, corner bunkers; full collision and line-of-sight blocking for shots
- **Semi-modern graphics** — Three.js with dynamic shadows, ACES tone mapping, fog, procedural canvas textures, glowing accents, humanoid soldier avatars with walk animation, name tags, and health bars
- **Sound effects** — gunshots (distance-attenuated for remote players), hitmarkers, reloads, footsteps, pickups, deaths, kill jingles — all synthesized with the Web Audio API
- **HUD** — health bar, life pips, ammo counter, kill feed, hit markers, damage vignette, scoreboard (hold TAB)

## Controls

| Key | Action |
| --- | ------ |
| W A S D | Move |
| Shift | Sprint |
| Space | Jump |
| Mouse | Aim / hold to fire |
| R | Reload |
| Tab | Scoreboard |

## Architecture

```
server/index.js   — express static host + ws game server (rooms, hit validation, powerups)
shared/map.js     — map layout + collision/raycast math shared by server and client
public/js/        — Three.js client (world, avatars, controls, weapons, HUD, net, audio)
```

Rooms are keyed by code internally with a single `PUBLIC` room active — private lobbies can be added on top of the same structure later.
