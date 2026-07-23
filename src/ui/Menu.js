import { CONFIG, GAME_MODES } from '../config.js';
import { MAPS } from '../maps/maps.js';
import { SKINS, BRUSHES, PALETTE, RARITY_ORDER } from '../data/skins.js';

// All out-of-match screens: main menu, mode select, custom lobby, character
// selection, online/multiplayer stub, profile, settings, pause & results.
export class Menu {
  constructor(root, prog, audio, hooks) {
    this.root = root;
    this.prog = prog;
    this.audio = audio;
    this.hooks = hooks; // { onStart, onResume, onQuitToMenu }

    // Working match settings (persist across screens within a session).
    this.settings = {
      mode: 'classic',
      mapId: 'city',
      seekers: 1,
      roundTime: CONFIG.match.roundTime,
      hideTime: CONFIG.match.hideTime,
      bots: 7,
      difficulty: 'normal',
      abilities: { scan: true, thermal: true, mark: true, sprint: true, ping: true },
      skinId: prog.data.selectedSkin,
      brushId: prog.data.selectedBrush,
    };
  }

  clear() { this.root.innerHTML = ''; }
  _panel(inner, cls = 'menu-card') { return `<div class="menu-scroll"><div class="panel ${cls}">${inner}</div></div>`; }
  _mount(html) { this.clear(); const d = document.createElement('div'); d.className = 'overlay'; d.innerHTML = html; this.root.appendChild(d); this._screen = d; }
  _click(sel, fn) { this._screen.querySelectorAll(sel).forEach((e) => e.addEventListener('click', (ev) => { this.audio.click(); fn(e, ev); })); }

  // ---------------- MAIN MENU ----------------
  showMain() {
    const p = this.prog.data;
    this._mount(this._panel(`
      <h1 class="game-title">MECHA<span>CHAMELEON</span></h1>
      <p class="subtitle">3D Tarn- &amp; Versteckspiel</p>
      <div class="profile-row mt" style="justify-content:center">
        <div class="level-badge">${p.level}</div>
        <div style="flex:1;max-width:280px">
          <div style="display:flex;justify-content:space-between"><b>${p.name}</b><span class="small">Lvl ${p.level}</span></div>
          <div class="xp-bar"><div class="xp-fill" style="width:${this.prog.xpProgress()*100}%"></div></div>
          <div class="small" style="margin-top:4px">${p.xp} / ${this.prog.xpToNext()} XP</div>
        </div>
      </div>
      <div class="menu-list">
        <button class="btn primary big" data-act="play">▶  Spielen</button>
        <div class="btn-row">
          <button class="btn" data-act="online">🌐 Online / Lobby</button>
          <button class="btn" data-act="character">🦎 Chamäleon</button>
        </div>
        <div class="btn-row">
          <button class="btn" data-act="profile">📊 Profil</button>
          <button class="btn" data-act="settings">⚙ Einstellungen</button>
          <button class="btn" data-act="how">❔ Anleitung</button>
        </div>
      </div>
      <p class="small center mt">v${CONFIG.version} · Steuerung: WASD · Maus · Leertaste · Q/F färben</p>
    `));
    this._click('[data-act="play"]', () => this.showModes());
    this._click('[data-act="online"]', () => this.showOnline());
    this._click('[data-act="character"]', () => this.showCharacter());
    this._click('[data-act="profile"]', () => this.showProfile());
    this._click('[data-act="settings"]', () => this.showSettings());
    this._click('[data-act="how"]', () => this.showHowTo());
  }

  // ---------------- MODE SELECT ----------------
  showModes() {
    const cards = Object.values(GAME_MODES).map((m) => `
      <div class="mode-card ${this.settings.mode===m.id?'selected':''}" data-mode="${m.id}">
        <div class="mode-icon">${m.id==='classic'?'🎯':m.id==='team'?'⚔️':'☣️'}</div>
        <h3>${m.name}</h3><p>${m.desc}</p>
      </div>`).join('');
    this._mount(this._panel(`
      <h2 class="game-title" style="font-size:34px">Spielmodus</h2>
      <div class="mode-grid">${cards}</div>
      <div class="btn-row mt">
        <button class="btn ghost" data-act="back">← Zurück</button>
        <button class="btn primary" data-act="next">Weiter → Lobby</button>
      </div>
    `));
    this._click('[data-mode]', (e) => { this.settings.mode = e.dataset.mode; this.audio.select(); this.showModes(); });
    this._click('[data-act="back"]', () => this.showMain());
    this._click('[data-act="next"]', () => this.showLobby());
  }

  // ---------------- CUSTOM LOBBY ----------------
  showLobby() {
    const s = this.settings;
    const mapCards = Object.values(MAPS).map((m) => `
      <div class="pick-card ${s.mapId===m.id?'selected':''}" data-map="${m.id}" style="text-align:center">
        <div style="font-size:34px">${m.icon}</div>
        <b>${m.name}</b><p class="small">${m.desc}</p>
      </div>`).join('');
    const diffBtns = Object.entries(CONFIG.difficulties).map(([k,v]) =>
      `<button data-diff="${k}" class="${s.difficulty===k?'active':''}">${v.label}</button>`).join('');
    const abilityToggles = Object.entries(CONFIG.abilities).map(([id,a]) => `
      <div class="toggle-row">
        <span>${a.icon} ${a.name}</span>
        <div class="switch ${s.abilities[id]?'on':''}" data-ability="${id}"></div>
      </div>`).join('');

    this._mount(this._panel(`
      <h2 class="game-title" style="font-size:32px">Lobby · ${GAME_MODES[s.mode].name}</h2>
      <p class="small center">Stelle deine eigenen Regeln ein</p>
      <div style="margin-top:16px"><label class="small">Map wählen</label>
        <div class="mode-grid" style="margin-top:10px">${mapCards}</div>
      </div>
      <div class="settings-grid">
        <div class="field"><label>Sucher am Start: <span class="val" id="v-seekers">${s.seekers}</span></label>
          <input type="range" id="r-seekers" min="1" max="4" value="${s.seekers}"></div>
        <div class="field"><label>Bots: <span class="val" id="v-bots">${s.bots}</span></label>
          <input type="range" id="r-bots" min="0" max="15" value="${s.bots}"></div>
        <div class="field"><label>Rundendauer: <span class="val" id="v-round">${s.roundTime}s</span></label>
          <input type="range" id="r-round" min="60" max="360" step="15" value="${s.roundTime}"></div>
        <div class="field"><label>Versteck-Zeit: <span class="val" id="v-hide">${s.hideTime}s</span></label>
          <input type="range" id="r-hide" min="5" max="60" step="5" value="${s.hideTime}"></div>
        <div class="field" style="grid-column:1/-1"><label>Schwierigkeit</label><div class="seg">${diffBtns}</div></div>
      </div>
      <div style="margin-top:18px"><label class="small">Fähigkeiten der Sucher</label>
        <div style="margin-top:10px">${abilityToggles}</div>
      </div>
      <div class="btn-row mt">
        <button class="btn ghost" data-act="back">← Modus</button>
        <button class="btn" data-act="char">🦎 Chamäleon</button>
        <button class="btn primary" data-act="start">▶ Match starten</button>
      </div>
    `));

    const bind = (id, key, fmt) => {
      const el = this._screen.querySelector('#r-'+id);
      el.addEventListener('input', () => { s[key] = +el.value; this._screen.querySelector('#v-'+id).textContent = fmt ? fmt(el.value) : el.value; });
    };
    bind('seekers','seekers'); bind('bots','bots');
    bind('round','roundTime', (v)=>v+'s'); bind('hide','hideTime',(v)=>v+'s');
    this._click('[data-map]', (e) => { s.mapId = e.dataset.map; this.audio.select(); this.showLobby(); });
    this._click('[data-diff]', (e) => { s.difficulty = e.dataset.diff; this.showLobby(); });
    this._screen.querySelectorAll('[data-ability]').forEach((el) => el.addEventListener('click', () => {
      const id = el.dataset.ability; s.abilities[id] = !s.abilities[id]; el.classList.toggle('on'); this.audio.click();
    }));
    this._click('[data-act="back"]', () => this.showModes());
    this._click('[data-act="char"]', () => this.showCharacter(true));
    this._click('[data-act="start"]', () => { this.audio.select(); this.hooks.onStart({ ...this.settings }); });
  }

  // ---------------- CHARACTER / SKIN ----------------
  showCharacter(fromLobby = false) {
    const owned = this.prog.unlockedSkins();
    const sorted = [...SKINS].sort((a,b)=>RARITY_ORDER[a.rarity]-RARITY_ORDER[b.rarity] || a.unlockLevel-b.unlockLevel);
    const skinCards = sorted.map((sk) => {
      const isOwned = this.prog.isUnlocked(sk);
      const sel = this.settings.skinId === sk.id;
      return `<div class="skin-card ${sel?'selected':''} ${isOwned?'':'locked'}" data-skin="${isOwned?sk.id:''}">
        ${isOwned?'':`<span class="lock-badge">🔒</span>`}
        <div class="skin-swatch" style="background:radial-gradient(circle at 35% 30%, ${sk.base}, ${sk.accent})"></div>
        <div class="skin-name">${sk.name}</div>
        <div class="skin-rarity r-${sk.rarity}">${sk.rarity}</div>
        ${isOwned?'':`<div class="small">Lvl ${sk.unlockLevel}</div>`}
      </div>`;
    }).join('');
    const brushOpts = BRUSHES.map((b) => {
      const ok = this.prog.isUnlocked(b);
      return `<button data-brush="${ok?b.id:''}" class="${this.settings.brushId===b.id?'active':''}" ${ok?'':'disabled style="opacity:.5"'}>${b.name}${ok?'':' 🔒'}</button>`;
    }).join('');
    const colors = PALETTE.map((c) => {
      const ok = this.prog.isUnlocked(c);
      return `<div title="${c.name}${ok?'':' (Lvl '+c.unlockLevel+')'}" style="width:34px;height:34px;border-radius:8px;background:${c.hex};opacity:${ok?1:.35};border:2px solid rgba(255,255,255,.2)"></div>`;
    }).join('');

    this._mount(this._panel(`
      <h2 class="game-title" style="font-size:32px">Dein Chamäleon</h2>
      <p class="small center">Wähle Skin, Pinsel & schalte Seltenes durch Level-Ups frei</p>
      <div class="skin-grid">${skinCards}</div>
      <div style="margin-top:18px"><label class="small">Pinsel</label><div class="seg" style="margin-top:8px">${brushOpts}</div></div>
      <div style="margin-top:18px"><label class="small">Freigeschaltete Farben</label><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">${colors}</div></div>
      <div class="btn-row mt">
        <button class="btn ghost" data-act="back">← Zurück</button>
        <button class="btn primary" data-act="save">✓ Übernehmen</button>
      </div>
    `, 'menu-card'));
    this._click('[data-skin]', (e) => { if (!e.dataset.skin) { this.audio.lose(); return; } this.settings.skinId = e.dataset.skin; this.prog.data.selectedSkin = e.dataset.skin; this.prog.save(); this.audio.select(); this.showCharacter(fromLobby); });
    this._click('[data-brush]', (e) => { if (!e.dataset.brush) return; this.settings.brushId = e.dataset.brush; this.prog.data.selectedBrush = e.dataset.brush; this.prog.save(); this.showCharacter(fromLobby); });
    this._click('[data-act="back"]', () => fromLobby ? this.showLobby() : this.showMain());
    this._click('[data-act="save"]', () => fromLobby ? this.showLobby() : this.showMain());
  }

  // ---------------- ONLINE / LOBBY (local + matchmaking) ----------------
  showOnline() {
    const code = this._roomCode || (this._roomCode = this._genCode());
    this._mount(this._panel(`
      <h2 class="game-title" style="font-size:32px">Mehrspieler</h2>
      <p class="small center">Spiele lokal mit Freunden oder fülle das Match mit KI-Bots auf</p>
      <div class="settings-grid" style="margin-top:20px">
        <div class="pick-card" data-act="private">
          <h3>🔒 Privater Raum</h3>
          <p class="small">Erstelle eine Lobby und teile den Code mit Freunden.</p>
          <div class="mt"><span class="kbd" style="font-size:18px;letter-spacing:3px">${code}</span></div>
        </div>
        <div class="pick-card" data-act="public">
          <h3>🌐 Öffentliches Match</h3>
          <p class="small">Schnelles Matchmaking. Freie Plätze werden mit Bots gefüllt.</p>
        </div>
        <div class="pick-card" data-act="join">
          <h3>➕ Raum beitreten</h3>
          <p class="small">Gib einen Lobby-Code ein, um beizutreten.</p>
        </div>
        <div class="pick-card" data-act="local">
          <h3>🎮 Lokale Lobby</h3>
          <p class="small">Host-Lobby am selben Gerät/Netzwerk. Bots taktisch aktiv.</p>
        </div>
      </div>
      <div class="panel" style="margin-top:18px;background:rgba(255,255,255,.03)">
        <p class="small">ℹ️ Diese Version läuft komplett im Browser. Echte Online-Verbindungen benötigen einen
        Signalisierungs-Server (WebRTC/WebSocket) — die Netzwerk-Schnittstelle ist im Code vorbereitet
        (<span class="kbd">NetworkManager</span>). Bis dahin füllen intelligente KI-Bots die Lobby, damit
        du sofort spielen kannst.</p>
      </div>
      <div class="btn-row mt">
        <button class="btn ghost" data-act="back">← Zurück</button>
        <button class="btn primary" data-act="quickplay">⚡ Schnelles Spiel</button>
      </div>
    `));
    const go = () => this.showLobby();
    this._click('[data-act="private"]', go);
    this._click('[data-act="public"]', () => { this.settings.bots = Math.max(this.settings.bots, 9); go(); });
    this._click('[data-act="join"]', () => { const c = prompt('Lobby-Code eingeben:'); if (c) go(); });
    this._click('[data-act="local"]', go);
    this._click('[data-act="quickplay"]', () => this.hooks.onStart({ ...this.settings }));
    this._click('[data-act="back"]', () => this.showMain());
  }

  _genCode() { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s=''; for (let i=0;i<5;i++) s+=a[Math.floor(Math.random()*a.length)]; return s; }

  // ---------------- PROFILE / STATS ----------------
  showProfile() {
    const p = this.prog.data, st = p.stats;
    const winRate = st.matches ? Math.round(st.wins/st.matches*100) : 0;
    const nextUnlocks = [];
    for (let l = p.level+1; l <= p.level+3; l++) { const u = this.prog.unlocksAtLevel(l); if (u.length) nextUnlocks.push({ l, u }); }
    this._mount(this._panel(`
      <h2 class="game-title" style="font-size:32px">Profil</h2>
      <div class="profile-row mt">
        <div class="level-badge">${p.level}</div>
        <div style="flex:1">
          <input id="name-input" value="${p.name}" style="background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.15);color:var(--text);padding:8px 12px;border-radius:8px;font-size:16px;font-weight:700;width:200px" maxlength="14"/>
          <div class="xp-bar" style="margin-top:8px"><div class="xp-fill" style="width:${this.prog.xpProgress()*100}%"></div></div>
          <div class="small" style="margin-top:4px">${p.xp} / ${this.prog.xpToNext()} XP bis Level ${p.level+1}</div>
        </div>
      </div>
      <div class="settings-grid mt">
        ${this._stat('Matches', st.matches)}
        ${this._stat('Siege', st.wins)}
        ${this._stat('Siegquote', winRate + '%')}
        ${this._stat('Gefunden', st.found)}
        ${this._stat('Überlebt', st.survived)}
        ${this._stat('Spielzeit', Math.floor(st.playtime/60) + ' min')}
      </div>
      ${nextUnlocks.length ? `<div class="mt"><label class="small">Nächste Freischaltungen</label>
        ${nextUnlocks.map((n)=>`<div class="toggle-row"><span>Level ${n.l}</span><span class="small">${n.u.map((x)=>x.type+': '+x.name).join(' · ')}</span></div>`).join('')}</div>` : ''}
      <div class="btn-row mt">
        <button class="btn ghost" data-act="back">← Zurück</button>
        <button class="btn" data-act="reset">Fortschritt zurücksetzen</button>
      </div>
    `));
    const nameInput = this._screen.querySelector('#name-input');
    nameInput.addEventListener('change', () => { this.prog.data.name = nameInput.value.trim() || 'Spieler'; this.prog.save(); });
    this._click('[data-act="back"]', () => { this.prog.data.name = nameInput.value.trim() || 'Spieler'; this.prog.save(); this.showMain(); });
    this._click('[data-act="reset"]', () => { if (confirm('Wirklich allen Fortschritt löschen?')) { localStorage.removeItem('mecha-chameleon-save-v1'); location.reload(); } });
  }
  _stat(label, val) { return `<div class="field"><label>${label}</label><div style="font-size:26px;font-weight:900;color:var(--accent)">${val}</div></div>`; }

  // ---------------- SETTINGS ----------------
  showSettings() {
    const s = this.prog.data.settings;
    this._mount(this._panel(`
      <h2 class="game-title" style="font-size:32px">Einstellungen</h2>
      <div class="mt">
        <div class="toggle-row"><span>🎵 Musik</span><div class="switch ${s.music?'on':''}" data-set="music"></div></div>
        <div class="toggle-row"><span>🔊 Soundeffekte</span><div class="switch ${s.sfx?'on':''}" data-set="sfx"></div></div>
        <div class="toggle-row"><span>🖱 Maus Y invertieren</span><div class="switch ${s.invertY?'on':''}" data-set="invertY"></div></div>
      </div>
      <div class="field mt"><label>Grafikqualität</label>
        <div class="seg">
          ${['auto','low','medium','high'].map((q)=>`<button data-q="${q}" class="${s.quality===q?'active':''}">${q}</button>`).join('')}
        </div>
      </div>
      <div class="btn-row mt"><button class="btn primary" data-act="back">✓ Fertig</button></div>
    `));
    this._screen.querySelectorAll('[data-set]').forEach((el) => el.addEventListener('click', () => {
      const k = el.dataset.set; s[k] = !s[k]; el.classList.toggle('on'); this.prog.save(); this.audio.click();
      if (k==='music'||k==='sfx') this.audio.setEnabled(s.music||s.sfx);
    }));
    this._click('[data-q]', (e) => { s.quality = e.dataset.q; this.prog.save(); this.showSettings(); });
    this._click('[data-act="back"]', () => this.showMain());
  }

  // ---------------- HOW TO PLAY ----------------
  showHowTo() {
    this._mount(this._panel(`
      <h2 class="game-title" style="font-size:32px">Anleitung</h2>
      <div class="controls-grid">
        <span class="kbd">W A S D</span><span>Bewegen</span>
        <span class="kbd">Maus</span><span>Umsehen (Third-Person)</span>
        <span class="kbd">Leertaste</span><span>Springen</span>
        <span class="kbd">Shift</span><span>Als Verstecker schneller (lauter!)</span>
        <span class="kbd">Q</span><span>Umgebung scannen (Farbe aufnehmen)</span>
        <span class="kbd">LMB / F</span><span>Außenhaut einfärben (tarnen)</span>
        <span class="kbd">1–5</span><span>Sucher-Fähigkeiten</span>
        <span class="kbd">Esc / P</span><span>Pause</span>
      </div>
      <div class="panel mt" style="background:rgba(255,255,255,.03)">
        <p class="small"><b>🦎 Verstecker:</b> Scanne Wände & Objekte, mische die passende Farbe und stell dich still an eine ähnlich gefärbte Oberfläche. Je höher die Tarnung, desto näher können Sucher kommen ohne dich zu sehen. Bewegung macht dich sichtbar!</p>
        <p class="small mt"><b>🔴 Sucher:</b> Nutze Scan, Wärmebild, Markieren, Boost & Radar-Ping (mit Cooldowns), um Verstecker aufzuspüren. Wer gefunden wird, wird selbst zum Sucher.</p>
      </div>
      <div class="btn-row mt"><button class="btn primary" data-act="back">✓ Verstanden</button></div>
    `));
    this._click('[data-act="back"]', () => this.showMain());
  }

  // ---------------- PAUSE ----------------
  showPause() {
    const d = document.createElement('div');
    d.className = 'pause-menu';
    d.innerHTML = `<div class="panel" style="width:min(420px,90vw);text-align:center">
      <h2 class="game-title" style="font-size:34px">Pause</h2>
      <div class="menu-list">
        <button class="btn primary big" data-act="resume">▶ Weiter</button>
        <button class="btn" data-act="restart">↻ Neu starten</button>
        <button class="btn ghost" data-act="quit">⏻ Zum Hauptmenü</button>
      </div></div>`;
    this.root.appendChild(d);
    this._pauseEl = d;
    d.querySelector('[data-act="resume"]').addEventListener('click', () => { this.audio.click(); this.hidePause(); this.hooks.onResume(); });
    d.querySelector('[data-act="restart"]').addEventListener('click', () => { this.audio.click(); this.hidePause(); this.hooks.onStart({ ...this.settings }); });
    d.querySelector('[data-act="quit"]').addEventListener('click', () => { this.audio.click(); this.hidePause(); this.hooks.onQuitToMenu(); });
  }
  hidePause() { this._pauseEl?.remove(); this._pauseEl = null; }

  // ---------------- RESULTS ----------------
  showResults(r) {
    const rows = r.board.map((b, i) => `
      <div class="result-row">
        <span class="rk">${i+1}</span>
        <span style="flex:1">${b.name}</span>
        <span class="role-tag ${b.role==='seeker'?'role-seeker':'role-hider'}" style="font-size:11px;padding:3px 10px">${b.role==='seeker'?'Sucher':(b.alive?'Versteckt':'Erwischt')}</span>
      </div>`).join('');
    const levelMsg = r.leveledUp ? `<div class="reward-chip" style="margin-top:8px">⭐ Level ${r.newLevel} erreicht!</div>` : '';
    let unlockMsg = '';
    if (r.leveledUp) {
      const unlocks = r.levels.flatMap((l)=>this.prog.unlocksAtLevel(l));
      if (unlocks.length) unlockMsg = `<div class="mt small">Freigeschaltet: ${unlocks.map((u)=>`<b>${u.name}</b>`).join(', ')}</div>`;
    }
    this._mount(this._panel(`
      <h2 class="game-title" style="font-size:40px;color:${r.won?'var(--accent)':'var(--seeker)'}">${r.headline}</h2>
      <p class="subtitle">${r.sub}</p>
      <div class="center mt">
        <div class="reward-chip">✦ +${r.xp} XP</div>
        ${levelMsg}
        ${unlockMsg}
      </div>
      <div class="settings-grid mt" style="grid-template-columns:1fr 1fr">
        ${this._stat('Gefunden', r.tags)}
        ${this._stat('Überlebt', Math.floor(r.survivedTime)+'s')}
      </div>
      <div class="result-list">${rows}</div>
      <div class="btn-row mt">
        <button class="btn primary" data-act="again">↻ Nochmal</button>
        <button class="btn" data-act="lobby">⚙ Lobby</button>
        <button class="btn ghost" data-act="menu">⌂ Menü</button>
      </div>
    `));
    this._click('[data-act="again"]', () => this.hooks.onStart({ ...this.settings }));
    this._click('[data-act="lobby"]', () => this.showLobby());
    this._click('[data-act="menu"]', () => this.showMain());
  }
}
