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

export const DEFAULT_PALETTE = PALETTES.neon;
