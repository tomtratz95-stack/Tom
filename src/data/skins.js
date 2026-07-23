// Skins, brushes, colors & robot parts. Rarer items unlock at higher levels
// or via XP-purchased crates. Base color is the chameleon's default hue when
// not actively camouflaging.
export const SKINS = [
  { id: 'scout',    name: 'Scout',            rarity: 'common',    unlockLevel: 1,  base: '#3fe0a8', accent: '#2bb98a', emissive: '#0a3', glow: 0.2 },
  { id: 'ranger',   name: 'Ranger',           rarity: 'common',    unlockLevel: 1,  base: '#5aa9ff', accent: '#356fbf', emissive: '#036', glow: 0.2 },
  { id: 'ember',    name: 'Ember',            rarity: 'common',    unlockLevel: 2,  base: '#ff8a4c', accent: '#c9552a', emissive: '#611', glow: 0.25 },
  { id: 'violet',   name: 'Violet Dash',      rarity: 'rare',      unlockLevel: 4,  base: '#b06bff', accent: '#7a3fd0', emissive: '#409', glow: 0.35 },
  { id: 'aqua',     name: 'Aqua Circuit',     rarity: 'rare',      unlockLevel: 6,  base: '#2fe6e6', accent: '#1a9fb0', emissive: '#088', glow: 0.4 },
  { id: 'magma',    name: 'Magma Core',       rarity: 'rare',      unlockLevel: 8,  base: '#ff4d4d', accent: '#a01818', emissive: '#f30', glow: 0.5 },
  { id: 'tarn',     name: 'Tarn-Ninja',       rarity: 'epic',      unlockLevel: 11, base: '#2c3140', accent: '#141821', emissive: '#0ff', glow: 0.15 },
  { id: 'cyber',    name: 'Cyber-Chamäleon',  rarity: 'epic',      unlockLevel: 14, base: '#1b2a4a', accent: '#0ea5ff', emissive: '#0af', glow: 0.7 },
  { id: 'prism',    name: 'Prisma',           rarity: 'epic',      unlockLevel: 17, base: '#ff5ec7', accent: '#7af', emissive: '#f5c', glow: 0.6 },
  { id: 'gold',     name: 'Gold-Roboter',     rarity: 'legendary', unlockLevel: 20, base: '#ffd23f', accent: '#b8860b', emissive: '#fa0', glow: 0.8, metal: 1 },
  { id: 'plasma',   name: 'Plasma-Chamäleon', rarity: 'legendary', unlockLevel: 25, base: '#7cffb0', accent: '#00e5ff', emissive: '#0fc', glow: 1.0 },
];

export const BRUSHES = [
  { id: 'standard', name: 'Standard-Pinsel', unlockLevel: 1,  mixRate: 0.16 },
  { id: 'fast',     name: 'Turbo-Pinsel',    unlockLevel: 5,  mixRate: 0.28 },
  { id: 'precise',  name: 'Präzisions-Pinsel',unlockLevel: 9, mixRate: 0.12, precise: true },
  { id: 'nano',     name: 'Nano-Pinsel',     unlockLevel: 15, mixRate: 0.34, precise: true },
];

// Extra paint colors the player can quick-select (beyond scanned colors).
export const PALETTE = [
  { id: 'green',   name: 'Grün',    hex: '#3fbf5a', unlockLevel: 1 },
  { id: 'red',     name: 'Rot',     hex: '#d13b3b', unlockLevel: 1 },
  { id: 'grey',    name: 'Metall',  hex: '#8a93a6', unlockLevel: 1 },
  { id: 'brown',   name: 'Braun',   hex: '#7a5230', unlockLevel: 1 },
  { id: 'blue',    name: 'Blau',    hex: '#3b7fd1', unlockLevel: 3 },
  { id: 'sand',    name: 'Sand',    hex: '#cbb487', unlockLevel: 3 },
  { id: 'neon',    name: 'Neon',    hex: '#39ff9e', unlockLevel: 7 },
  { id: 'purple',  name: 'Lila',    hex: '#9b4dff', unlockLevel: 10 },
];

export const RARITY_ORDER = { common: 0, rare: 1, epic: 2, legendary: 3 };

export function skinById(id) { return SKINS.find((s) => s.id === id) || SKINS[0]; }
