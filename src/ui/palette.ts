/** Color themes. M5 adds colorblind-friendly variants selectable at runtime. */

export interface Palette {
  id: string;
  name: string;
  bgTop: string;
  bgBottom: string;
  ground: string;
  groundEdge: string;
  grid: string;
  player: string;
  playerEdge: string;
  block: string;
  blockEdge: string;
  spike: string;
  spikeEdge: string;
  portalMode: string;
  portalGravity: string;
  portalSpeed: string;
  orb: string;
  pad: string;
  text: string;
  accent: string;
}

export const PALETTES: Record<string, Palette> = {
  neon: {
    id: 'neon',
    name: 'Neon',
    bgTop: '#12122a',
    bgBottom: '#05050f',
    ground: '#1b1b3a',
    groundEdge: '#5ef0ff',
    grid: 'rgba(120,140,255,0.08)',
    player: '#5ef0ff',
    playerEdge: '#ffffff',
    block: '#2a2a52',
    blockEdge: '#7c8cff',
    spike: '#ff5c8a',
    spikeEdge: '#ffd0e0',
    portalMode: '#b46bff',
    portalGravity: '#5effa0',
    portalSpeed: '#ffcf5e',
    orb: '#ffe14d',
    pad: '#ff8a3d',
    text: '#e8e8f0',
    accent: '#b46bff',
  },
};

// Colorblind-friendly: blue/orange are distinguishable across the common
// deficiency types; hazards use orange rather than red-vs-green.
PALETTES.cbFriendly = {
  id: 'cbFriendly',
  name: 'Colorblind',
  bgTop: '#0e1524',
  bgBottom: '#05080f',
  ground: '#132033',
  groundEdge: '#56b4e9',
  grid: 'rgba(120,160,200,0.09)',
  player: '#56b4e9',
  playerEdge: '#ffffff',
  block: '#1f3350',
  blockEdge: '#56b4e9',
  spike: '#e69f00',
  spikeEdge: '#fff2d6',
  portalMode: '#cc79a7',
  portalGravity: '#009e73',
  portalSpeed: '#f0e442',
  orb: '#f0e442',
  pad: '#e69f00',
  text: '#f0f0f4',
  accent: '#cc79a7',
};

// High-contrast: maximal separation for low-vision play.
PALETTES.highContrast = {
  id: 'highContrast',
  name: 'High Contrast',
  bgTop: '#000000',
  bgBottom: '#000000',
  ground: '#101010',
  groundEdge: '#ffffff',
  grid: 'rgba(255,255,255,0.10)',
  player: '#00ffff',
  playerEdge: '#ffffff',
  block: '#2b2b2b',
  blockEdge: '#ffffff',
  spike: '#ffe100',
  spikeEdge: '#ffffff',
  portalMode: '#ff66ff',
  portalGravity: '#66ff66',
  portalSpeed: '#ffaa00',
  orb: '#ffe100',
  pad: '#ff8800',
  text: '#ffffff',
  accent: '#00ffff',
};

export const DEFAULT_PALETTE = PALETTES.neon;

export function getPalette(id: string): Palette {
  return PALETTES[id] ?? DEFAULT_PALETTE;
}
