import { CONFIG } from '../config.js';

// Tracks seeker ability cooldowns & active durations. Purely state; the Game
// wires the actual effects (thermal vision, radar ping, marks, speed boost).
export class AbilityManager {
  constructor(enabledMap = null) {
    this.abilities = {};
    for (const [id, def] of Object.entries(CONFIG.abilities)) {
      if (enabledMap && enabledMap[id] === false) continue;
      this.abilities[id] = { ...def, id, cd: 0, active: 0 };
    }
  }

  list() { return Object.values(this.abilities); }

  ready(id) { const a = this.abilities[id]; return a && a.cd <= 0 && a.active <= 0; }

  // Attempt to trigger; returns true if it fired.
  trigger(id) {
    const a = this.abilities[id];
    if (!a || !this.ready(id)) return false;
    a.cd = a.cooldown;
    a.active = a.duration;
    return true;
  }

  isActive(id) { const a = this.abilities[id]; return a && a.active > 0; }

  update(dt) {
    for (const a of Object.values(this.abilities)) {
      if (a.active > 0) { a.active = Math.max(0, a.active - dt); }
      else if (a.cd > 0) { a.cd = Math.max(0, a.cd - dt); }
    }
  }
}
