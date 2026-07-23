import { Engine } from './core/Engine.js';
import { Input } from './core/Input.js';
import { AudioManager } from './core/AudioManager.js';
import { NetworkManager } from './core/NetworkManager.js';
import { Progression } from './data/Progression.js';
import { HUD } from './ui/HUD.js';
import { Menu } from './ui/Menu.js';
import { Game } from './game/Game.js';

// Entry point: boots the engine, wires the menus, HUD and match lifecycle.
class App {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.uiRoot = document.getElementById('ui-root');
    // The HUD gets its own root so clearing the menu container never wipes it.
    this.hudRoot = document.createElement('div');
    this.hudRoot.id = 'hud-root';
    document.body.appendChild(this.hudRoot);
    this.engine = new Engine(this.canvas);
    this.input = new Input(this.canvas);
    this.audio = new AudioManager();
    this.net = new NetworkManager();
    this.prog = new Progression();
    this.hud = new HUD(this.hudRoot, this.audio);

    // apply saved audio pref
    const s = this.prog.data.settings;
    this.audio.setEnabled(s.music || s.sfx);

    this.menu = new Menu(this.uiRoot, this.prog, this.audio, {
      onStart: (settings) => this.startMatch(settings),
      onResume: () => this.resume(),
      onQuitToMenu: () => this.quitToMenu(),
    });

    this.game = null;
    this.inMatch = false;
    this.paused = false;

    this._bindGlobalKeys();
    this._showTouchIfMobile();
    this._boot();
  }

  async _boot() {
    const fill = document.getElementById('load-fill');
    const text = document.getElementById('load-text');
    const steps = ['Rendering-Engine…', 'Physik-System…', 'KI-Bots…', 'Maps laden…', 'Chamäleon kalibrieren…', 'Bereit!'];
    for (let i = 0; i < steps.length; i++) {
      text.textContent = steps[i];
      fill.style.width = ((i+1)/steps.length*100) + '%';
      await new Promise((r) => setTimeout(r, 180 + Math.random()*160));
    }
    document.getElementById('loading').style.display = 'none';
    this.menu.showMain();
  }

  _showTouchIfMobile() {
    if (/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)) {
      this._isMobile = true;
    }
  }

  _bindGlobalKeys() {
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (!this.inMatch) return;
      if (k === 'escape' || k === 'p') {
        e.preventDefault();
        this.paused ? this.resume() : this.pause();
        return;
      }
      if (this.paused) return;
      // route ability hotkeys 1-5 to the HUD/game
      if (['1','2','3','4','5'].includes(k)) this.hud.handleKey(k);
    });

    // clicking a captured canvas resumes audio (browser autoplay policy)
    this.canvas.addEventListener('pointerdown', () => this.audio.resume(), { once: false });

    // auto-pause only when an *acquired* pointer lock is lost mid-match (e.g. the
    // user pressed Esc or alt-tabbed). A failed/denied initial lock must not pause.
    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === this.canvas;
      if (locked) this._wasLocked = true;
      else if (this._wasLocked && this.inMatch && !this.paused && !this._isMobile) {
        this._wasLocked = false;
        this.pause();
      }
    });
  }

  startMatch(settings) {
    this.menu.clear();
    if (this.game) this.game.stop();
    this.paused = false;
    this.inMatch = true;
    this.engine.paused = false;
    this.input.setEnabled(true);
    if (this._isMobile) document.getElementById('touch-controls').classList.remove('hidden');
    this.audio.resume();

    this.game = new Game({
      engine: this.engine, input: this.input, audio: this.audio,
      progression: this.prog, hud: this.hud,
      onGameOver: (r) => this.onGameOver(r),
    });
    this.game.start(settings);

    if (!this._isMobile) { try { this.canvas.requestPointerLock?.(); } catch {} }
  }

  pause() {
    if (!this.inMatch || this.paused) return;
    this.paused = true;
    this.engine.paused = true;
    this.input.setEnabled(false);
    document.exitPointerLock?.();
    this.menu.showPause();
  }

  resume() {
    if (!this.inMatch) return;
    this.paused = false;
    this.menu.hidePause();
    this.engine.paused = false;
    this.input.setEnabled(true);
    if (!this._isMobile) { try { this.canvas.requestPointerLock?.(); } catch {} }
  }

  quitToMenu() {
    this.inMatch = false;
    this.paused = false;
    this.input.setEnabled(false);
    document.getElementById('touch-controls').classList.add('hidden');
    if (this.game) { this.game.stop(); this.game = null; }
    this.engine.clearScene();
    this.hud.hide();
    this.menu.showMain();
  }

  onGameOver(result) {
    this.inMatch = false;
    this.input.setEnabled(false);
    document.getElementById('touch-controls').classList.add('hidden');
    document.exitPointerLock?.();
    // keep the final scene rendered behind the results panel
    setTimeout(() => this.menu.showResults(result), 900);
  }
}

window.addEventListener('DOMContentLoaded', () => { window.__app = new App(); });
