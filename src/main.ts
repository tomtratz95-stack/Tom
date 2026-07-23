/**
 * Bootstrap & screen router. Wires the fixed-timestep loop to the renderer,
 * input, audio, particles and the current session — a play session (World) or
 * the level editor. Game rules live in game/, drawing in ui/, sound in
 * engine/audio, editing in editor/.
 */

import { GameLoop } from './engine/loop';
import { InputManager } from './engine/input';
import { AudioEngine } from './engine/audio';
import { ParticleSystem } from './engine/particles';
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
  slugify,
} from './game/storage';
import { suggestCheckpoints, type Heatmap } from './game/adaptive';
import { loadSettings, saveSettings, type Settings } from './game/settings';
import { decodeLevel, levelFromHash } from './game/share';
import { Renderer, type RenderOptions } from './ui/renderer';
import { drawHud } from './ui/hud';
import { Overlay } from './ui/overlay';
import { getPalette, PALETTES } from './ui/palette';
import { Calibration } from './ui/calibration';
import { EditorController } from './editor/editorController';

type Screen = 'menu' | 'playing' | 'won' | 'editor';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const renderer = new Renderer(canvas);
const input = new InputManager();
input.attach(canvas);
const audio = new AudioEngine();
const particles = new ParticleSystem();
const overlay = new Overlay();
const calibration = new Calibration(audio);

const settings: Settings = loadSettings();
const renderOptions: RenderOptions = { showHitboxes: settings.showHitboxes, palette: getPalette(settings.paletteId) };

let screen: Screen = 'menu';
let world: World | null = null;
let practice = false;
let testingFromEditor = false;
let showHeatmap = false;
let currentHeat: Heatmap = {};

// Game-feel timers (seconds).
let shakeTime = 0;
let flashTime = 0;
let trailAccum = 0;

function applySettings(): void {
  renderer.palette = getPalette(settings.paletteId);
  renderOptions.palette = renderer.palette;
  renderOptions.showHitboxes = settings.showHitboxes;
  audio.setVolume(settings.volume);
  audio.setMuted(settings.muted);
  audio.latencyOffset = settings.latencyOffset;
  saveSettings(settings);
}
applySettings();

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
  particles.clear();
  shakeTime = 0;
  flashTime = 0;

  world = new World(
    level,
    input,
    {
      onJump: () => world && particles.puff(world.state.player.x, world.state.player.y - 0.4, renderer.palette.player),
      onLand: () => world && particles.puff(world.state.player.x, world.state.player.y - 0.4, renderer.palette.groundEdge, 1),
      onWin: () => {
        audio.stop();
        if (world) {
          saveReplayIfBetter(id, world.getReplay());
          updateProgress(id, { completed: true, bestPercent: 100, attempts: world.attempts });
        }
        screen = 'won';
        showWin();
      },
      onDeath: (state) => {
        recordDeath(id, state.player.x);
        currentHeat = getHeatmap(id);
        if (world) updateProgress(id, { attempts: world.attempts, bestPercent: world.progress * 100 });
        particles.burst(state.player.x, state.player.y, renderer.palette.spike);
        if (!settings.reduceMotion) {
          shakeTime = 0.3;
          flashTime = 0.2;
        }
      },
      onRespawn: (fromTime) => {
        if (audio.isPlaying || fromTime === 0) audio.play(fromTime);
      },
    },
    { ghostReplay },
  );
  world.setPractice(practice);
  if (practice) world.setSuggestedCheckpoints(suggestCheckpoints(currentHeat));
  loop.timeScale = practice ? settings.slowFactor : 1;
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
  loop.timeScale = 1;
  overlay.hide();
  void editorController.open(level);
}

function showMenu(): void {
  screen = 'menu';
  testingFromEditor = false;
  loop.timeScale = 1;
  audio.stop();
  const custom = listCustomLevels();
  overlay.show({
    title: 'RhythmForge',
    subtitle: 'Choose a level',
    buttons: [
      ...BUILTIN_LEVELS.map((l) => ({ label: `▶  ${l.data.name}`, onClick: () => void startLevel(l.data, l.id) })),
      ...custom.map((l) => ({ label: `▶  ${l.name}  (custom)`, secondary: true, onClick: () => void startLevel(l.data, l.id) })),
      { label: `Practice Mode: ${practice ? 'ON' : 'OFF'}`, secondary: true, onClick: () => { practice = !practice; showMenu(); } },
      { label: '✎  Level Editor', secondary: true, onClick: () => openEditor(parseLevel({ version: 1, name: 'My Level', bpm: 128, speed: 1, startMode: 'cube', objects: [] })) },
      { label: '⬇  Import Level', secondary: true, onClick: importLevel },
      { label: '⚙  Settings', secondary: true, onClick: showSettings },
    ],
    hint: 'Jump: Space / click / tap. H hitboxes, J heatmap, M mute, Esc menu. Practice: Z checkpoint, X remove.',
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

function showSettings(): void {
  const paletteIds = Object.keys(PALETTES);
  const cyclePalette = () => {
    const i = paletteIds.indexOf(settings.paletteId);
    settings.paletteId = paletteIds[(i + 1) % paletteIds.length];
    applySettings();
    showSettings();
  };
  const cycleSlow = () => {
    const opts = [1, 0.75, 0.5, 0.25];
    const i = opts.indexOf(settings.slowFactor);
    settings.slowFactor = opts[(i + 1) % opts.length];
    applySettings();
    showSettings();
  };
  overlay.show({
    title: 'Settings',
    buttons: [
      { label: `Palette: ${getPalette(settings.paletteId).name}`, onClick: cyclePalette },
      { label: `Reduce Motion (shake/flash): ${settings.reduceMotion ? 'ON' : 'OFF'}`, secondary: true, onClick: () => { settings.reduceMotion = !settings.reduceMotion; applySettings(); showSettings(); } },
      { label: `Show Hitboxes: ${settings.showHitboxes ? 'ON' : 'OFF'}`, secondary: true, onClick: () => { settings.showHitboxes = !settings.showHitboxes; applySettings(); showSettings(); } },
      { label: `Practice Slow-Mo: ${Math.round(settings.slowFactor * 100)}%`, secondary: true, onClick: cycleSlow },
      { label: `Mute: ${settings.muted ? 'ON' : 'OFF'}`, secondary: true, onClick: () => { settings.muted = !settings.muted; applySettings(); showSettings(); } },
      { label: `🎧  Calibrate Audio (${Math.round(settings.latencyOffset * 1000)} ms)`, secondary: true, onClick: () => {
        void calibration.start((offset) => { settings.latencyOffset = offset; applySettings(); showSettings(); });
      } },
      { label: '← Back', secondary: true, onClick: showMenu },
    ],
    hint: 'Accessibility options are saved to your browser.',
  });
}

function importLevel(): void {
  const text = prompt('Paste a level share code or URL:');
  if (!text) return;
  try {
    const m = /[#&]lvl=([^&]+)/.exec(text);
    const level = decodeLevel(m ? m[1] : text);
    void startLevel(level, slugify(level.name) + '-shared');
  } catch (e) {
    alert('Invalid level code: ' + (e as Error).message);
    showMenu();
  }
}

// --- loop ----------------------------------------------------------------

const loop = new GameLoop({
  update(dt) {
    if (screen === 'playing' && world) {
      world.update(dt);
      // Player trail.
      trailAccum += dt;
      if (trailAccum >= 0.02 && world.state.player.alive) {
        particles.trail(world.state.player.x - 0.35, world.state.player.y, renderer.palette.player);
        trailAccum = 0;
      }
    }
    particles.update(dt);
    if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);
    if (flashTime > 0) flashTime = Math.max(0, flashTime - dt);
  },
  render(alpha) {
    const cam = renderer.camera;
    // Screen shake.
    if (shakeTime > 0 && !settings.reduceMotion) {
      const m = (shakeTime / 0.3) * 12;
      cam.shakeX = (Math.random() - 0.5) * 2 * m;
      cam.shakeY = (Math.random() - 0.5) * 2 * m;
    } else {
      cam.shakeX = 0;
      cam.shakeY = 0;
    }

    if (screen === 'editor') {
      editorController.render(renderOptions);
      return;
    }
    const ctx = renderer.context;
    renderer.clearBackground();

    if (world && (screen === 'playing' || screen === 'won')) {
      const pos = world.interpolated(alpha);
      cam.follow(pos.x);
      renderer.drawGrid();
      renderer.drawGround();
      renderer.drawObjects(world.level, renderOptions, world.state.time);
      if (showHeatmap) renderer.drawHeatmap(currentHeat);
      if (world.practice) renderer.drawCheckpoints(world.checkpointXs());
      particles.draw(ctx, (x) => cam.worldToScreenX(x), (y) => cam.worldToScreenY(y), cam.cell);
      if (world.ghost && !world.ghost.done) {
        const g = world.ghost.interpolated(alpha);
        renderer.drawGhost(g.x, g.y, g.rotation, world.ghost.player.mode);
      }
      renderer.drawPlayer(pos.x, pos.y, pos.rotation, world.state.player, renderOptions);
      drawHud(ctx, cam.width, renderOptions.palette, {
        name: `${world.level.name}${world.practice ? '  ·  Practice' : ''}`,
        attempts: world.attempts,
        progress: world.progress,
      });
      renderer.drawFlash(flashTime / 0.2 * 0.8);
    } else {
      cam.follow(6);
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
      settings.showHitboxes = renderOptions.showHitboxes = !renderOptions.showHitboxes;
      saveSettings(settings);
      break;
    case 'KeyM':
      settings.muted = !settings.muted;
      audio.setMuted(settings.muted);
      saveSettings(settings);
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

// A shared level in the URL hash launches straight into play.
const shared = levelFromHash(location.hash);
if (shared) {
  showMenu();
  void startLevel(shared, 'shared');
} else {
  showMenu();
}
loop.start();
