/**
 * Bootstrap & screen router. Wires the fixed-timestep loop to the renderer,
 * input, audio and the current play session (World). Game rules live in game/,
 * drawing in ui/, sound in engine/audio.
 */

import { GameLoop } from './engine/loop';
import { InputManager } from './engine/input';
import { AudioEngine } from './engine/audio';
import { World } from './game/world';
import type { LevelData } from './game/level';
import { BUILTIN_LEVELS } from './data/levels';
import { Renderer, type RenderOptions } from './ui/renderer';
import { drawHud } from './ui/hud';
import { Overlay } from './ui/overlay';
import { DEFAULT_PALETTE } from './ui/palette';

type Screen = 'menu' | 'playing' | 'won';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const renderer = new Renderer(canvas);
const input = new InputManager();
input.attach(canvas);
const audio = new AudioEngine();

const overlay = new Overlay();
const renderOptions: RenderOptions = { showHitboxes: false, palette: DEFAULT_PALETTE };

let screen: Screen = 'menu';
let world: World | null = null;
let practice = false;

async function startLevel(level: LevelData): Promise<void> {
  world = new World(level, input, {
    onWin: () => {
      audio.stop();
      screen = 'won';
      showWin();
    },
    onRespawn: (fromTime) => {
      // Resync the music to the (re)spawn point.
      if (audio.isPlaying || fromTime === 0) audio.play(fromTime);
    },
  });
  world.setPractice(practice);
  screen = 'playing';
  overlay.hide();

  try {
    await audio.ensureContext();
    await audio.loadTrack(level.audio, level.bpm);
    audio.play(0);
  } catch {
    /* audio is optional; gameplay continues silently */
  }
}

function showMenu(): void {
  screen = 'menu';
  audio.stop();
  overlay.show({
    title: 'RhythmForge',
    subtitle: 'Choose a level',
    buttons: [
      ...BUILTIN_LEVELS.map((l) => ({
        label: `▶  ${l.data.name}`,
        onClick: () => void startLevel(l.data),
      })),
      {
        label: `Practice Mode: ${practice ? 'ON' : 'OFF'}`,
        secondary: true,
        onClick: () => {
          practice = !practice;
          showMenu();
        },
      },
    ],
    hint: 'Jump: Space / click / tap. H = hitboxes, M = mute, Esc = menu. In Practice: Z places a checkpoint, X removes the last one.',
  });
}

function showWin(): void {
  const lvl = world?.level;
  overlay.show({
    title: 'Level Complete!',
    subtitle: `${lvl?.name ?? ''} — ${world?.attempts ?? 1} attempt(s)`,
    buttons: [
      { label: '↻  Play Again', onClick: () => lvl && void startLevel(lvl) },
      { label: 'Menu', onClick: showMenu, secondary: true },
    ],
  });
}

// --- loop ----------------------------------------------------------------

const loop = new GameLoop({
  update(dt) {
    if (screen === 'playing' && world) world.update(dt);
  },
  render(alpha) {
    const ctx = renderer.context;
    renderer.clearBackground();

    if (world && (screen === 'playing' || screen === 'won')) {
      const pos = world.interpolated(alpha);
      renderer.camera.follow(pos.x);
      renderer.drawGrid();
      renderer.drawGround();
      renderer.drawObjects(world.level, renderOptions, world.state.time);
      if (world.practice) renderer.drawCheckpoints(world.checkpointXs());
      renderer.drawPlayer(pos.x, pos.y, pos.rotation, world.state.player, renderOptions);
      drawHud(ctx, renderer.camera.width, renderOptions.palette, {
        name: `${world.level.name}${world.practice ? '  ·  Practice' : ''}`,
        attempts: world.attempts,
        progress: world.progress,
      });
    } else {
      renderer.camera.follow(6);
      renderer.drawGrid();
      renderer.drawGround();
    }
  },
});

// --- events --------------------------------------------------------------

window.addEventListener('resize', () => renderer.resize());
window.addEventListener('keydown', (e) => {
  switch (e.code) {
    case 'KeyH':
      renderOptions.showHitboxes = !renderOptions.showHitboxes;
      break;
    case 'KeyM':
      audio.setMuted(!audio.muted);
      break;
    case 'Escape':
      if (screen === 'playing') showMenu();
      break;
    case 'KeyZ':
      if (screen === 'playing' && world?.practice) world.placeCheckpoint();
      break;
    case 'KeyX':
      if (screen === 'playing' && world?.practice) world.popCheckpoint();
      break;
  }
});

showMenu();
loop.start();
