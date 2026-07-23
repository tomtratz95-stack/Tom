import { SKINS, BRUSHES, PALETTE } from './skins.js';

// Persistent player profile: XP, level, unlocks, stats & preferences.
// Stored in localStorage so progress survives reloads.
const KEY = 'mecha-chameleon-save-v1';

export class Progression {
  constructor() {
    this.data = this._load();
  }

  _default() {
    return {
      name: 'Spieler',
      xp: 0,
      level: 1,
      selectedSkin: 'scout',
      selectedBrush: 'standard',
      stats: { matches: 0, wins: 0, found: 0, tags: 0, survived: 0, playtime: 0 },
      settings: { music: true, sfx: true, quality: 'auto', invertY: false },
      unlockedExtra: [], // ids unlocked via crates before level
    };
  }

  _load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return this._default();
      return Object.assign(this._default(), JSON.parse(raw));
    } catch { return this._default(); }
  }

  save() {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch {}
  }

  // XP curve: each level needs a bit more than the last.
  xpForLevel(level) { return Math.floor(120 * Math.pow(level, 1.35)); }
  xpToNext() { return this.xpForLevel(this.data.level); }
  xpProgress() {
    const need = this.xpToNext();
    return Math.min(1, this.data.xp / need);
  }

  addXP(amount) {
    const before = this.data.level;
    this.data.xp += amount;
    const leveled = [];
    while (this.data.xp >= this.xpForLevel(this.data.level)) {
      this.data.xp -= this.xpForLevel(this.data.level);
      this.data.level++;
      leveled.push(this.data.level);
    }
    this.save();
    return { gained: amount, levels: leveled, newLevel: this.data.level, leveledUp: this.data.level > before };
  }

  isUnlocked(item) {
    if (this.data.unlockedExtra.includes(item.id)) return true;
    return this.data.level >= (item.unlockLevel || 1);
  }

  unlockedSkins() { return SKINS.filter((s) => this.isUnlocked(s)); }
  unlockedBrushes() { return BRUSHES.filter((b) => this.isUnlocked(b)); }
  unlockedPalette() { return PALETTE.filter((p) => this.isUnlocked(p)); }

  // Items that unlock exactly at the given level (for level-up notifications).
  unlocksAtLevel(level) {
    return [
      ...SKINS.filter((s) => s.unlockLevel === level).map((s) => ({ type: 'Skin', name: s.name, rarity: s.rarity })),
      ...BRUSHES.filter((b) => b.unlockLevel === level).map((b) => ({ type: 'Pinsel', name: b.name })),
      ...PALETTE.filter((p) => p.unlockLevel === level).map((p) => ({ type: 'Farbe', name: p.name })),
    ];
  }

  recordMatch({ won, foundCount, tags, survived, time }) {
    const s = this.data.stats;
    s.matches++;
    if (won) s.wins++;
    s.found += foundCount || 0;
    s.tags += tags || 0;
    if (survived) s.survived++;
    s.playtime += time || 0;
    this.save();
  }
}
