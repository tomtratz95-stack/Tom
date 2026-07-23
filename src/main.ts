/**
 * Bootstrap & screen router. Wires the fixed-timestep loop to the renderer,
 * input, audio and the current session — either a play session (World) or the
 * level editor. Game rules live in game/, drawing in ui/, sound in
 * engine/audio, editing in editor/.
 */

import { GameLoop } from './engine/loop';
import { InputManager } from './engine/input';
import { AudioEngine } from './engine/audio';
import { World } from './game/world';
import { parseLevel, type LevelData } from './game/level';
import { BUILTIN_LEVELS } from './data/levels';
import {
  listCustomLevels,
  getReplay,
  saveReplayIfBetter,
  recordDeath,
  getHeatmap,
  updateProgress,
} from './game/storage';
import { suggestCheckpoints, type Heatmap } from './game/adaptive';
import { Renderer, type RenderOptions } from './ui/renderer';
import { drawHud } from './ui/hud';
import { Overlay } from './ui/overlay';
import { DEFAULT_PALETTE } from './ui/palette';
import { EditorController } from './editor/editorController';

type Screen = 'menu' | 'playing' | 'won' | 'editor';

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
let testingFromEditor = false;
let showHeatmap = false;
let currentHeat: Heatmap = {};

const editorController = new EditorController(renderer, {
  onTest: (level) => {
    testingFromEditor = true;
    editorController.close();
    void startLevel(level, 'editor-preview');
  },
  onExit: () => {
    editorController.close();
    showMenu();
  },
});

async function startLevel(level: LevelData, id = 'preview'): Promise<void> {
  currentHeat = getHeatmap(id);
  const ghostReplay = getReplay(id);

  world = new World(
    level,
    input,
    {
      onWin: (state) => {
        audio.stop();
        if (world) {
          saveReplayIfBetter(id, world.getReplay());
          updateProgress(id, { completed: true, bestPercent: 100, attempts: world.attempts });
        }
        void state;
        screen = 'won';
        showWin();
      },
      onDeath: (state) => {
        recordDeath(id, state.player.x);
        currentHeat = getHeatmap(id);
        if (world) updateProgress(id, { attempts: world.attempts, bestPercent: world.progress * 100 });
      },
      onRespawn: (fromTime) => {
        if (audio.isPlaying || fromTime === 0) audio.play(fromTime);
      },
    },
    { ghostReplay },
  );
  world.setPractice(practice);
  if (practice) world.setSuggestedCheckpoints(suggestCheckpoints(currentHeat));
  screen = 'playing';
  overlay.hide();

  try {
    await audio.ensureContext();
    await audio.loadTrack(level.audio, level.bpm);
    audio.play(0);
  } catch {
    /* audio optional */
  }
}

function openEditor(level?: LevelData): void {
  screen = 'editor';
  overlay.hide();
  void editorController.open(level);
}

function showMenu(): void {
  screen = 'menu';
  testingFromEditor = false;
  audio.stop();
  const custom = listCustomLevels();
  overlay.show({
    title: 'RhythmForge',
    subtitle: 'Choose a level',
    buttons: [
      ...BUILTIN_LEVELS.map((l) => ({
        label: `▶  ${l.data.name}`,
        onClick: () => void startLevel(l.data, l.id),
      })),
      ...custom.map((l) => ({
        label: `▶  ${l.name}  (custom)`,
        secondary: true,
        onClick: () => void startLevel(l.data, l.id),
      })),
      {
        label: `Practice Mode: ${practice ? 'ON' : 'OFF'}`,
        secondary: true,
        onClick: () => {
          practice = !practice;
          showMenu();
        },
      },
      {
        label: '✎  Level Editor',
        secondary: true,
        onClick: () =>
          openEditor(parseLevel({ version: 1, name: 'My Level', bpm: 128, speed: 1, startMode: 'cube', objects: [] })),
      },
    ],
    hint: 'Jump: Space / click / tap. H = hitboxes, M = mute, Esc = menu. In Practice: Z checkpoint, X remove.',
  });
}

function showWin(): void {
  const lvl = world?.level;
  overlay.show({
    title: 'Level Complete!',
    subtitle: `${lvl?.name ?? ''} — ${world?.attempts ?? 1} attempt(s)`,
    buttons: [
      { label: '↻  Play Again', onClick: () => lvl && void startLevel(lvl) },
      testingFromEditor
        ? { label: '✎  Back to Editor', onClick: () => openEditor(), secondary: true }
        : { label: 'Menu', onClick: showMenu, secondary: true },
    ],
  });
}

// --- loop ----------------------------------------------------------------

const loop = new GameLoop({
  update(dt) {
    if (screen === 'playing' && world) world.update(dt);
  },
  render(alpha) {
    if (screen === 'editor') {
      editorController.render(renderOptions);
      return;
    }
    const ctx = renderer.context;
    renderer.clearBackground();

    if (world && (screen === 'playing' || screen === 'won')) {
      const pos = world.interpolated(alpha);
      renderer.camera.follow(pos.x);
      renderer.drawGrid();
      renderer.drawGround();
      renderer.drawObjects(world.level, renderOptions, world.state.time);
      if (showHeatmap) renderer.drawHeatmap(currentHeat);
      if (world.practice) renderer.drawCheckpoints(world.checkpointXs());
      if (world.ghost && !world.ghost.done) {
        const g = world.ghost.interpolated(alpha);
        renderer.drawGhost(g.x, g.y, g.rotation, world.ghost.player.mode);
      }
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

// --- input routing -------------------------------------------------------

window.addEventListener('resize', () => renderer.resize());

canvas.addEventListener('pointerdown', (e) => {
  if (screen === 'editor') editorController.onPointerDown(e.offsetX, e.offsetY, { shiftKey: e.shiftKey });
});
canvas.addEventListener('pointermove', (e) => {
  if (screen === 'editor') editorController.onPointerMove(e.offsetX, e.offsetY);
});
window.addEventListener('pointerup', () => {
  if (screen === 'editor') editorController.onPointerUp();
});
canvas.addEventListener('wheel', (e) => {
  if (screen === 'editor') {
    e.preventDefault();
    editorController.onWheel(e.deltaY + e.deltaX);
  }
}, { passive: false });

window.addEventListener('keydown', (e) => {
  if (screen === 'editor') {
    // Let text inputs in the toolbar behave normally.
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.code === 'Escape') {
      editorController.close();
      showMenu();
      return;
    }
    editorController.onKey(e.code, { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey });
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
    return;
  }
  switch (e.code) {
    case 'KeyH':
      renderOptions.showHitboxes = !renderOptions.showHitboxes;
      break;
    case 'KeyM':
      audio.setMuted(!audio.muted);
      break;
    case 'KeyJ':
      showHeatmap = !showHeatmap;
      break;
    case 'Escape':
      if (screen === 'playing') {
        if (testingFromEditor) openEditor();
        else showMenu();
      }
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
