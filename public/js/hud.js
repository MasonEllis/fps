// DOM-based HUD: health, lives, ammo, boosts, kill feed, scoreboard,
// hit markers, damage vignette, death & elimination screens.

const $ = (id) => document.getElementById(id);

export class HUD {
  constructor(config) {
    this.config = config;
    this.el = {
      hud: $('hud'), menu: $('menu'), menuStatus: $('menuStatus'),
      healthFill: $('healthFill'), healthNum: $('healthNum'),
      livesRow: $('livesRow'),
      crosshair: $('crosshair'), scopeOverlay: $('scopeOverlay'),
      weaponName: $('weaponName'), weaponSlot: $('weaponSlot'),
      ammoMag: $('ammoMag'), ammoReserve: $('ammoReserve'), reloadHint: $('reloadHint'),
      boosts: $('boosts'), killfeed: $('killfeed'),
      hitmarker: $('hitmarker'), damageVignette: $('damageVignette'),
      scoreboard: $('scoreboard'), scoreRows: $('scoreRows'),
      deathScreen: $('deathScreen'), deathKiller: $('deathKiller'), respawnCountdown: $('respawnCountdown'),
      elimScreen: $('elimScreen'), elimStats: $('elimStats'),
      topBanner: $('topBanner'),
      voiceStatus: $('voiceStatus'),
      lobbyPanel: $('lobbyPanel'),
      lobbyList: $('lobbyList'),
      lobbyCount: $('lobbyCount'),
      leaveBtn: $('leaveBtn'),
    };
    this._vignetteTimer = null;
    this._bannerTimer = null;
    this._emoteTimer = null;
  }

  showGame() {
    this.el.menu.classList.add('hidden');
    this.el.hud.classList.remove('hidden');
    this.el.leaveBtn?.classList.remove('hidden');
  }

  showMenu() {
    this.el.menu.classList.remove('hidden');
    this.el.hud.classList.add('hidden');
    this.el.leaveBtn?.classList.add('hidden');
    this.hideDeath();
    this.hideElimination();
    this.setScoreboardVisible(false);
    this.el.lobbyPanel?.classList.add('hidden');
    this.el.voiceStatus?.classList.add('hidden');
    this.el.topBanner.textContent = '';
    this.el.topBanner.classList.remove('emote-toast');
  }

  setMenuStatus(text) { this.el.menuStatus.textContent = text; }

  setHealth(hp) {
    const pct = Math.max(0, Math.min(100, hp));
    this.el.healthFill.style.width = pct + '%';
    this.el.healthNum.textContent = Math.round(pct);
    this.el.healthFill.className = pct <= 25 ? 'low' : pct <= 55 ? 'mid' : '';
  }

  setLives(lives) {
    const total = this.config.lives;
    let html = '';
    for (let i = 0; i < total; i++) {
      html += `<div class="life-pip${i < lives ? '' : ' lost'}"></div>`;
    }
    this.el.livesRow.innerHTML = html;
  }

  setWeapon(name, slot, primaryWeapon) {
    if (this.el.weaponName) this.el.weaponName.textContent = name;
    if (this.el.weaponSlot) {
      const hint = slot === 'sidearm'
        ? 'SIDEARM'
        : (primaryWeapon ? 'PRIMARY' : 'NO PRIMARY');
      this.el.weaponSlot.textContent = hint;
    }
  }

  setAmmo(mag, reserve) {
    this.el.ammoMag.textContent = mag;
    this.el.ammoReserve.textContent = reserve;
  }

  setAds(aiming, scoped) {
    const ch = this.el.crosshair;
    const scope = this.el.scopeOverlay;
    if (scope) scope.classList.toggle('hidden', !aiming || !scoped);
    if (!ch) return;
    ch.classList.toggle('hidden', aiming && scoped);
    ch.classList.toggle('ads', aiming && !scoped);
  }

  setReloading(on) {
    this.el.reloadHint.classList.toggle('hidden', !on);
  }

  setBoosts({ damage, speed }) {
    let html = '';
    if (damage) html += '<span class="boost-chip damage">2x DAMAGE</span>';
    if (speed) html += '<span class="boost-chip speed">SPEED BOOST</span>';
    this.el.boosts.innerHTML = html;
  }

  hitmarker(headshot) {
    const hm = this.el.hitmarker;
    hm.classList.remove('show', 'headshot');
    void hm.offsetWidth; // restart animation
    hm.classList.add('show');
    if (headshot) hm.classList.add('headshot');
  }

  damageFlash() {
    const v = this.el.damageVignette;
    v.style.transition = 'none';
    v.style.opacity = '1';
    clearTimeout(this._vignetteTimer);
    this._vignetteTimer = setTimeout(() => {
      v.style.transition = 'opacity 0.5s';
      v.style.opacity = '0';
    }, 80);
  }

  killFeed(killerName, killerColor, victimName, victimColor, headshot) {
    const entry = document.createElement('div');
    entry.className = 'kf-entry';
    entry.innerHTML =
      `<span class="k" style="color:#${killerColor.toString(16).padStart(6, '0')}">${esc(killerName)}</span>` +
      `<span class="skull">${headshot ? '☠ HS' : '☠'}</span>` +
      `<span class="k" style="color:#${victimColor.toString(16).padStart(6, '0')}">${esc(victimName)}</span>`;
    this.el.killfeed.appendChild(entry);
    setTimeout(() => entry.remove(), 5000);
    while (this.el.killfeed.children.length > 6) this.el.killfeed.firstChild.remove();
  }

  banner(text, ms = 2500) {
    this.el.topBanner.textContent = text;
    this.el.topBanner.classList.remove('emote-toast');
    clearTimeout(this._bannerTimer);
    this._bannerTimer = setTimeout(() => { this.el.topBanner.textContent = ''; }, ms);
  }

  showEmote(label, icon) {
    this.el.topBanner.textContent = `${icon}  ${label}`;
    this.el.topBanner.classList.add('emote-toast');
    clearTimeout(this._emoteTimer);
    this._emoteTimer = setTimeout(() => {
      this.el.topBanner.textContent = '';
      this.el.topBanner.classList.remove('emote-toast');
    }, 2400);
  }

  showDeath(killerName, respawnMs) {
    this.el.deathKiller.textContent = killerName;
    this.el.deathScreen.classList.remove('hidden');
    const started = Date.now();
    const tick = () => {
      const left = Math.max(0, respawnMs - (Date.now() - started));
      this.el.respawnCountdown.textContent = `Respawning in ${(left / 1000).toFixed(1)}…`;
      if (left > 0 && !this.el.deathScreen.classList.contains('hidden')) {
        requestAnimationFrame(tick);
      }
    };
    tick();
  }

  hideDeath() { this.el.deathScreen.classList.add('hidden'); }

  showElimination(kills, deaths) {
    this.el.deathScreen.classList.add('hidden');
    this.el.elimStats.textContent = `Kills: ${kills}  ·  Deaths: ${deaths}`;
    this.el.elimScreen.classList.remove('hidden');
  }

  hideElimination() { this.el.elimScreen.classList.add('hidden'); }

  setScoreboardVisible(on) {
    this.el.scoreboard.classList.toggle('hidden', !on);
  }

  showLobby() {
    this.el.lobbyPanel?.classList.remove('hidden');
  }

  updateLobby(players, myId) {
    const panel = this.el.lobbyPanel;
    const list = this.el.lobbyList;
    const count = this.el.lobbyCount;
    if (!panel || !list) return;

    const humans = players.filter((p) => !p.isBot);
    const bots = players.filter((p) => p.isBot);
    const sorted = [
      ...humans.sort((a, b) => (a.id === myId ? -1 : b.id === myId ? 1 : a.name.localeCompare(b.name))),
      ...bots.sort((a, b) => a.name.localeCompare(b.name)),
    ];

    if (count) count.textContent = String(humans.length);

    list.innerHTML = sorted.map((p) => {
      const color = '#' + p.color.toString(16).padStart(6, '0');
      const isMe = p.id === myId;
      const cls = [
        'lobby-row',
        isMe ? 'me' : '',
        p.isBot ? 'bot' : '',
        !p.alive && !p.isBot ? 'dead' : '',
        !p.isBot && p.talking ? 'voice-on' : '',
      ].filter(Boolean).join(' ');
      const suffix = isMe ? ' <span class="lobby-you">(you)</span>' : '';
      const botTag = p.isBot ? ' <span class="lobby-bot-tag">BOT</span>' : '';
      const voice = p.isBot ? '' : lobbyVoiceBadge(p.talking);
      return `<li class="${cls}">
        <span class="lobby-color" style="background:${color}"></span>
        <span class="lobby-name">${esc(p.name)}${suffix}${botTag}</span>
        ${voice}
      </li>`;
    }).join('');
  }

  setVoiceStatus(state, info = {}) {
    const el = this.el.voiceStatus;
    if (!el) return;
    el.className = 'voice-status';
    if (state === 'talking') el.classList.add('talking');
    else if (state === 'denied') el.classList.add('denied');
    else if (info.echoCancellation || info.noiseSuppression) el.classList.add('warn');
    else el.classList.add('ready');

    const parts = [];
    if (state === 'talking') parts.push('VOICE ON');
    else if (state === 'denied') parts.push('MIC BLOCKED');
    else parts.push('VOICE OFF');

    if (info.label) parts.push(info.label);
    if (info.echoCancellation) parts.push('echo cancel ON');
    if (info.noiseSuppression) parts.push('noise suppress ON');

    const bars = Math.min(12, Math.round((info.level || 0) * 50));
    const meter = bars > 0 ? '▮'.repeat(bars) : '▯';
    parts.push(`<span class="voice-meter" title="Mic level">${meter}</span>`);

    el.innerHTML = parts.join(' · ');
  }

  updateScoreboard(players, myId) {
    const sorted = [...players].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
    this.el.scoreRows.innerHTML = sorted.map((p) => {
      const color = '#' + p.color.toString(16).padStart(6, '0');
      const cls = [p.id === myId ? 'me' : '', p.eliminated ? 'sb-dead' : ''].join(' ');
      return `<tr class="${cls}">
        <td><span class="sb-color" style="background:${color}"></span></td>
        <td>${esc(p.name)}${p.eliminated ? ' (out)' : ''}</td>
        <td>${p.kills}</td><td>${p.deaths}</td><td>${p.lives}</td>
      </tr>`;
    }).join('');
  }
}

const MIC_SVG = '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path fill="currentColor" d="M12 14a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v5a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2z"/></svg>';
const MIC_MUTED_SVG = '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path fill="currentColor" d="M12 14a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v5a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2z"/><path fill="currentColor" d="M3.3 2.5 2 3.8l4.2 4.2H5a7 7 0 0 0 6 6.92V21h2v-3.08l3.1 3.1 1.3-1.3L3.3 2.5z"/></svg>';

function lobbyVoiceBadge(talking) {
  if (talking) {
    return `<span class="lobby-voice talking" title="Voice on" aria-label="Voice on">${MIC_SVG}<span class="lobby-voice-label">ON</span></span>`;
  }
  return `<span class="lobby-voice muted" title="Voice off" aria-label="Voice off">${MIC_MUTED_SVG}<span class="lobby-voice-label">OFF</span></span>`;
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}
