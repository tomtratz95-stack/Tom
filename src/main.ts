/**
 * Bootstrap & screen router. Wires the fixed-timestep loop to the renderer,
 * input and the current play session (World). Kept deliberately small — game
 * rules live in game/, drawing in ui/.
 */

import { GameLoop } from './engine/loop';
import { InputManager } from './engine/input';
import { World } from './game/world';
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

const overlay = new Overlay();
const renderOptions: RenderOptions = { showHitboxes: false, palette: DEFAULT_PALETTE };

let screen: Screen = 'menu';
let world: World | null = null;
const currentLevel = BUILTIN_LEVELS[0].data;

function startLevel(): void {
  world = new World(currentLevel, input, {
    onWin: () => {
      screen = 'won';
      showWin();
    },
  });
  screen = 'playing';
  overlay.hide();
}

function showMenu(): void {
  screen = 'menu';
  overlay.show({
    title: 'RhythmForge',
    subtitle: currentLevel.name,
    buttons: [{ label: '▶  Play', onClick: startLevel }],
    hint: 'Press Space / click / tap to jump. Reach the end without hitting a spike or wall. Press H to toggle hitboxes, Esc to return to the menu.',
  });
}

function showWin(): void {
  overlay.show({
    title: 'Level Complete!',
    subtitle: `${currentLevel.name} — ${world?.attempts ?? 1} attempt(s)`,
    buttons: [
      { label: '↻  Play Again', onClick: startLevel },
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
      renderer.drawObjects(world.level, renderOptions);
      renderer.drawPlayer(pos.x, pos.y, pos.rotation, world.state.player, renderOptions);
      drawHud(ctx, renderer.camera.width, renderOptions.palette, {
        name: world.level.name,
        attempts: world.attempts,
        progress: world.progress,
      });
    } else {
      // Menu backdrop.
      renderer.camera.follow(6);
      renderer.drawGrid();
      renderer.drawGround();
    }
  },
});

// --- events --------------------------------------------------------------

window.addEventListener('resize', () => renderer.resize());
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyH') {
    renderOptions.showHitboxes = !renderOptions.showHitboxes;
  } else if (e.code === 'Escape') {
    if (screen === 'playing') showMenu();
  }
});

showMenu();
loop.start();
