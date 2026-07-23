import { CONFIG } from '../config.js';

// In-match heads-up display: timer, role, counts, blend meter, ability bar,
// paint swatch, minimap, banners & toasts. Pure DOM over the WebGL canvas.
export class HUD {
  constructor(root, audio) {
    this.root = root;
    this.audio = audio;
    this.el = document.createElement('div');
    this.el.id = 'hud';
    this.el.className = 'hidden';
    this.el.innerHTML = `
      <div class="crosshair" id="hud-cross"></div>
      <div class="hud-top">
        <div class="role-tag role-hider" id="hud-role">Verstecker</div>
        <div class="hud-pill"><span id="hud-phase">Versteck-Phase</span> <span class="hud-timer" id="hud-timer">0:00</span></div>
      </div>
      <div class="counts">
        <div class="count-chip"><span style="color:var(--seeker)">●</span> Sucher: <span id="hud-seekers">1</span></div>
        <div class="count-chip"><span style="color:var(--hider)">●</span> Verstecker: <span id="hud-hiders">0</span></div>
      </div>
      <div class="minimap"><canvas id="hud-minimap" width="150" height="150"></canvas></div>

      <div class="blend-wrap" id="hud-blend-wrap">
        <div class="blend-label">Tarnung <span id="hud-blend-pct">0%</span></div>
        <div class="blend-bar"><div class="blend-fill" id="hud-blend"></div></div>
      </div>

      <div class="paint-hud" id="hud-paint">
        <div class="paint-swatch" id="hud-swatch"></div>
        <div class="paint-hint"><span class="kbd">Q</span> scannen · <span class="kbd">F</span> färben · Maus ziehen = umsehen</div>
      </div>

      <div class="ability-bar hidden" id="hud-abilities"></div>

      <div class="banner hidden" id="hud-banner"><h2></h2><p></p></div>
      <div class="toast-stack" id="hud-toasts"></div>
    `;
    root.appendChild(this.el);

    this.vignette = document.createElement('div'); this.vignette.className = 'vignette'; root.appendChild(this.vignette);
    this.thermalTint = document.createElement('div'); this.thermalTint.className = 'thermal-tint'; root.appendChild(this.thermalTint);

    this.$ = (id) => this.el.querySelector('#' + id);
    this.mini = this.$('hud-minimap').getContext('2d');
    this._bannerTimer = 0;
  }

  show() { this.el.classList.remove('hidden'); }
  hide() { this.el.classList.add('hidden'); this.vignette.classList.add('hidden'); }

  setRole(role) {
    const r = this.$('hud-role');
    if (role === 'seeker') { r.textContent = 'Sucher'; r.className = 'role-tag role-seeker'; this.$('hud-blend-wrap').classList.add('hidden'); this.$('hud-paint').classList.add('hidden'); this.$('hud-abilities').classList.remove('hidden'); }
    else { r.textContent = 'Verstecker'; r.className = 'role-tag role-hider'; }
  }

  bindAbilities(mgr, onUse) {
    this.abilityMgr = mgr;
    const bar = this.$('hud-abilities');
    bar.innerHTML = '';
    this._abilityEls = {};
    for (const a of mgr.list()) {
      const el = document.createElement('div');
      el.className = 'ability';
      el.innerHTML = `<span class="key">${a.key}</span><span class="ico">${a.icon}</span><span class="aname">${a.name}</span><div class="cd hidden"></div>`;
      el.addEventListener('click', () => onUse(a.id));
      bar.appendChild(el);
      this._abilityEls[a.id] = el;
    }
    this._onUse = onUse;
  }

  handleKey(key) {
    if (!this.abilityMgr) return;
    for (const a of this.abilityMgr.list()) if (a.key === key) this._onUse?.(a.id);
  }

  update(s) {
    // timer
    const t = Math.max(0, s.timeLeft);
    const m = Math.floor(t / 60), sec = Math.floor(t % 60);
    this.$('hud-timer').textContent = `${m}:${sec.toString().padStart(2,'0')}`;
    this.$('hud-phase').textContent = s.phase === 'hiding' ? 'Versteck-Phase' : 'Jagd';
    this.$('hud-seekers').textContent = s.seekers;
    this.$('hud-hiders').textContent = s.hiders;

    // role sync
    const roleEl = this.$('hud-role');
    const wantSeeker = s.role === 'seeker';
    const isSeekerShown = roleEl.classList.contains('role-seeker');
    if (wantSeeker !== isSeekerShown) this.setRole(s.role);

    // blend / paint (hiders)
    if (s.role === 'hider') {
      const pct = Math.round(s.blend * 100);
      const f = this.$('hud-blend');
      f.style.width = pct + '%';
      const hue = 120 * s.blend; // red->green
      f.style.background = `hsl(${hue}, 80%, 55%)`;
      this.$('hud-blend-pct').textContent = pct + '%';
      this.$('hud-swatch').style.background = s.paintColor;
      this.vignette.classList.remove('hidden');
    } else {
      // ability cooldowns
      if (this.abilityMgr) {
        for (const a of this.abilityMgr.list()) {
          const el = this._abilityEls[a.id]; if (!el) continue;
          const cd = el.querySelector('.cd');
          el.classList.toggle('ready', a.cd <= 0 && a.active <= 0);
          el.classList.toggle('active', a.active > 0);
          if (a.cd > 0) { cd.classList.remove('hidden'); cd.textContent = Math.ceil(a.cd); }
          else cd.classList.add('hidden');
        }
      }
      this.vignette.classList.add('hidden');
    }

    // minimap
    this._drawMinimap(s);

    // banner timer
    if (this._bannerTimer > 0) {
      this._bannerTimer -= 1/60;
      if (this._bannerTimer <= 0) this.$('hud-banner').classList.add('hidden');
    }
  }

  _drawMinimap(s) {
    const ctx = this.mini;
    const W = 150, H = 150, R = s.bounds;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(10,16,32,0.6)';
    ctx.fillRect(0, 0, W, H);
    const toMap = (x, z) => [W/2 + (x / R) * (W/2 - 6), H/2 + (z / R) * (H/2 - 6)];

    // grid
    ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) { const p = i*W/4; ctx.beginPath(); ctx.moveTo(p,0); ctx.lineTo(p,H); ctx.moveTo(0,p); ctx.lineTo(W,p); ctx.stroke(); }

    for (const e of s.entities) {
      if (e.isPlayer) continue;
      // only show seekers, revealed hiders, or marked ones (fog of war)
      const show = e.role === 'seeker' || e.marked || e.reveal;
      if (!show && s.role === 'hider' && e.role === 'seeker') { /* always show seekers to hiders */ }
      if (!show) continue;
      const [mx, my] = toMap(e.x, e.z);
      ctx.beginPath();
      ctx.arc(mx, my, e.marked ? 4 : 3, 0, Math.PI*2);
      ctx.fillStyle = e.role === 'seeker' ? '#ff5b6e' : (e.marked ? '#ffd23f' : '#35f0c8');
      ctx.fill();
    }
    // player arrow
    const [px, py] = toMap(s.playerPos.x, s.playerPos.z);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-s.playerYaw);
    ctx.beginPath(); ctx.moveTo(0,-6); ctx.lineTo(4,5); ctx.lineTo(-4,5); ctx.closePath();
    ctx.fillStyle = s.role === 'seeker' ? '#ff5b6e' : '#ffffff';
    ctx.fill();
    ctx.restore();
  }

  banner(title, sub, dur = 2) {
    const b = this.$('hud-banner');
    b.querySelector('h2').textContent = title;
    b.querySelector('p').textContent = sub || '';
    b.querySelector('h2').style.color = title.includes('Erwischt') ? 'var(--seeker)' : 'var(--accent)';
    b.classList.remove('hidden');
    this._bannerTimer = dur;
  }

  toast(msg) {
    const stack = this.$('hud-toasts');
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = msg;
    stack.appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .4s'; setTimeout(() => t.remove(), 400); }, 2600);
    while (stack.children.length > 4) stack.firstChild.remove();
  }

  setThermal(on) { this.thermalTint.classList.toggle('on', on); }
}
