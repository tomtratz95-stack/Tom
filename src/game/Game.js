import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { MAPS } from '../maps/maps.js';
import { Physics } from './Physics.js';
import { Camouflage } from './Camouflage.js';
import { ParticleSystem } from './Particles.js';
import { Player } from './Player.js';
import { Bot } from './Bot.js';
import { AbilityManager } from './Abilities.js';
import { skinById, SKINS } from '../data/skins.js';

const BOT_NAMES = ['Neo','Vex','Zed','Kilo','Luna','Bolt','Rex','Nyx','Pixel','Echo','Juno','Milo','Sable','Onyx','Wren','Fyn','Cleo','Ash','Ivo','Nova','Kai','Rio','Zara','Bit'];

// Orchestrates a full match: map, player, bots, roles, phases, tagging & results.
export class Game {
  constructor({ engine, input, audio, progression, hud, onGameOver }) {
    this.engine = engine;
    this.input = input;
    this.audio = audio;
    this.prog = progression;
    this.hud = hud;
    this.onGameOver = onGameOver;
    this._unsub = null;
  }

  start(settings) {
    this.settings = settings;
    this.mode = settings.mode;
    this.phase = 'hiding';
    this.timeLeft = settings.hideTime;
    this.roundTime = settings.roundTime;
    this.roundElapsed = 0;
    this.ended = false;
    this.playerTags = 0;
    this.playerFoundAt = null;

    // ---- world ----
    const mapDef = MAPS[settings.mapId] || MAPS.city;
    this.mapDef = mapDef;
    this.engine.clearScene();
    this.engine.setAmbience(mapDef.ambience);
    this.mb = mapDef.build(this.engine.scene);
    this.physics = new Physics(this.mb.colliders, 0, 110);
    this.camo = new Camouflage(this.mb.surfaces);
    this.particles = new ParticleSystem(this.engine.scene);
    if (this.mb.fx) this.particles.setWeather(this.mb.fx.weather, this.mb.fx.particleColor);

    // ---- player ----
    const brush = { mixRate: 0.16 };
    const bDef = this.prog.unlockedBrushes().find((b) => b.id === settings.brushId);
    if (bDef) brush.mixRate = bDef.mixRate;
    this.player = new Player({
      engine: this.engine, input: this.input, physics: this.physics,
      camo: this.camo, particles: this.particles, audio: this.audio,
      skinId: settings.skinId, brush,
    });
    this.player.setInvertY(this.prog.data.settings.invertY);
    this.player.isPlayer = true;

    // ---- bots ----
    this.bots = [];
    const diff = CONFIG.difficulties[settings.difficulty] || CONFIG.difficulties.normal;
    this.diff = diff;
    const usedNames = new Set();
    const pickName = () => { let n; do { n = BOT_NAMES[Math.floor(Math.random()*BOT_NAMES.length)]; } while (usedNames.has(n) && usedNames.size < BOT_NAMES.length); usedNames.add(n); return n; };
    const skinPool = SKINS.map((s) => s.id);
    for (let i = 0; i < settings.bots; i++) {
      const bot = new Bot({
        engine: this.engine, physics: this.physics, camo: this.camo, particles: this.particles,
        skinId: skinPool[i % skinPool.length], name: pickName(), diff, hideSpots: this.mb.hideSpots,
      });
      this.bots.push(bot);
    }

    // ---- spawns ----
    const entities = [this.player, ...this.bots];
    const spawns = this.mb.spawns.slice();
    this._shuffle(spawns);
    entities.forEach((e, i) => {
      const sp = spawns[i % spawns.length] || new THREE.Vector3((Math.random()-0.5)*20, 0, (Math.random()-0.5)*20);
      e.spawnAt(sp.clone().setY(0));
    });

    // ---- roles ----
    this.entities = entities;
    this._assignRoles(settings);

    // ---- abilities (only if enabled in lobby) ----
    this.abilities = new AbilityManager(settings.abilities);
    this._activeMarks = new Set();
    this._boostTimer = 0;

    // ---- HUD ----
    this.hud.show();
    this.hud.bindAbilities(this.abilities, (id) => this._useAbility(id));

    this.audio.startMusic();
    this.engine.paused = false;

    // register update loop
    if (this._unsub) this._unsub();
    this._unsub = this.engine.onUpdate((dt) => this._update(dt));

    this.hud.banner('Versteckt euch!', 'Die Sucher werden in Kürze losgelassen…', 2.2);
  }

  _assignRoles(settings) {
    // everyone hider first
    this.entities.forEach((e) => e.setRole('hider'));
    // choose N initial seekers
    let seekerCount = Math.max(1, settings.seekers);
    if (this.mode === 'infection') seekerCount = 1;
    const pool = [...this.entities];
    this._shuffle(pool);
    // For team mode, keep the player a hider unless specifically seeker-heavy
    const chosen = pool.slice(0, Math.min(seekerCount, pool.length - 1));
    chosen.forEach((e) => e.setRole('seeker'));
    this.playerStartRole = this.player.role;
  }

  _shuffle(a) { for (let i = a.length-1; i>0; i--) { const j = Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } }

  // ---------------- main loop ----------------
  _update(dt) {
    if (this.ended) return;
    this.mb.update(dt);
    this.particles.update(dt);

    // phase timing
    if (this.phase === 'hiding') {
      this.timeLeft -= dt;
      if (Math.ceil(this.timeLeft) !== this._lastCount && this.timeLeft <= 5 && this.timeLeft > 0) {
        this._lastCount = Math.ceil(this.timeLeft); this.audio.countdown();
      }
      if (this.timeLeft <= 0) {
        this.phase = 'seeking';
        this.timeLeft = this.roundTime;
        this.hud.banner('Los geht\'s!', 'Die Jagd beginnt!', 1.8);
        this.audio.found();
      }
    } else if (this.phase === 'seeking') {
      this.timeLeft -= dt;
      this.roundElapsed += dt;
      if (this.timeLeft <= 0) return this._endMatch('timeout');
    }

    const seekersFree = this.phase === 'seeking';

    // update player (frozen if seeker during hide phase)
    const playerCanAct = this.player.alive && !(this.player.role === 'seeker' && !seekersFree);
    this._boostTimer = Math.max(0, this._boostTimer - dt);
    this.player.setBoosted(this._boostTimer > 0);
    this.player.update(dt, playerCanAct);

    // ability durations
    this.abilities.update(dt);
    this._applyAbilityEffects(dt);

    // update bots
    const hiders = this.entities.filter((e) => e.role === 'hider' && e.alive);
    const seekers = this.entities.filter((e) => e.role === 'seeker' && e.alive);
    for (const bot of this.bots) {
      if (!bot.alive) continue;
      const canAct = !(bot.role === 'seeker' && !seekersFree);
      if (canAct) bot.update(dt, { hiders, seekers });
      else bot.chameleon.update(dt, 0);
    }

    // tagging (only when seekers are free)
    if (seekersFree) this._resolveTags(seekers, hiders);

    // win check
    this._checkWin();

    // HUD
    this.hud.update(this._state());

    this.input.endFrame();
  }

  _resolveTags(seekers, hiders) {
    for (const s of seekers) {
      const sForward = this._forwardOf(s);
      for (const h of hiders) {
        if (!h.alive || h.role !== 'hider') continue;
        const d = s.pos.distanceTo(h.pos);
        if (d > CONFIG.match.tagRange) continue;
        // seeker must roughly face the target
        const to = _v.copy(h.pos).sub(s.pos).setY(0).normalize();
        if (sForward.dot(to) < CONFIG.match.tagAngle && d > 1.3) continue;
        this._tag(s, h);
      }
    }
  }

  _forwardOf(e) {
    if (e.isPlayer) {
      // player faces where the camera looks (yaw)
      return _v2.set(Math.sin(e.yaw), 0, Math.cos(e.yaw)).normalize();
    }
    return _v2.set(Math.sin(e.facing), 0, Math.cos(e.facing)).normalize();
  }

  _tag(seeker, hider) {
    this.particles.burst(hider.pos.clone().setY(1), '#ff5b6e', 30, 8, 0.8, 0.35, 4);
    this.audio.tagged();

    const name = hider.isPlayer ? 'Du' : hider.name;
    if (seeker.isPlayer) { this.playerTags++; this.audio.found(); this.hud.toast(`${name} gefunden! +Punkte`); }

    if (this.mode === 'team') {
      // team: found hiders are eliminated
      hider.alive = false;
      hider.mesh.visible = false;
      if (hider.isPlayer) this._playerCaught();
      else this.hud.toast(`${hider.name} wurde erwischt!`);
    } else {
      // classic & infection: converts to seeker
      hider.setRole('seeker');
      if (hider.isPlayer) this._playerCaught();
      else this.hud.toast(`${hider.name} wurde zum Sucher!`);
    }
  }

  _playerCaught() {
    this.playerFoundAt = this.roundElapsed;
    if (this.mode === 'team') {
      this.player.alive = false;
      this.hud.banner('Erwischt!', 'Du wurdest gefunden.', 2);
    } else {
      this.hud.banner('Erwischt!', 'Du bist jetzt ein Sucher!', 2);
      this.hud.setRole('seeker');
    }
  }

  _checkWin() {
    const hidersLeft = this.entities.filter((e) => e.role === 'hider' && e.alive);
    if (this.mode === 'team') {
      if (hidersLeft.length === 0) return this._endMatch('seekers');
    } else {
      // classic / infection: everyone becomes seeker -> seekers win
      if (hidersLeft.length === 0) return this._endMatch('seekers');
      if (hidersLeft.length === 1 && this.mode === 'classic' && this.entities.length > 2) {
        // last survivor wins
        return this._endMatch('survivor', hidersLeft[0]);
      }
    }
  }

  // ---------------- abilities ----------------
  _useAbility(id) {
    if (this.player.role !== 'seeker') return;
    if (this.phase !== 'seeking') { this.hud.toast('Fähigkeiten erst nach der Versteck-Phase!'); return; }
    if (!this.abilities.trigger(id)) return;
    this.audio.ability();
    const p = this.player.pos.clone();
    switch (id) {
      case 'scan': {
        this.particles.ring(p, '#35f0c8', 16, 1);
        // reveal hiders within range briefly
        for (const h of this.entities) if (h.role==='hider' && h.alive) {
          if (p.distanceTo(h.pos) < CONFIG.camo.scanRange * 3) { h.chameleon.setMarked(true); this._activeMarks.add(h); h._markT = 2.5; }
        }
        break;
      }
      case 'ping': {
        this.particles.ring(p, '#ffd23f', 22, 1.2);
        this.audio.ping();
        this._pingT = 2.5; // minimap shows all hiders
        break;
      }
      case 'sprint': {
        this._boostTimer = CONFIG.abilities.sprint.duration;
        break;
      }
      case 'mark': {
        // mark the hider the player is aiming at (nearest in front)
        const fwd = this._forwardOf(this.player);
        let best=null, bestDot=CONFIG.match.tagAngle;
        for (const h of this.entities) if (h.role==='hider' && h.alive) {
          const to=_v.copy(h.pos).sub(this.player.pos).setY(0);
          const d=to.length(); if (d>40) continue; to.normalize();
          const dot=fwd.dot(to);
          if (dot>bestDot) { bestDot=dot; best=h; }
        }
        if (best) { best.chameleon.setMarked(true); this._activeMarks.add(best); best._markT = CONFIG.abilities.mark.duration; this.hud.toast('Ziel markiert!'); }
        else this.hud.toast('Kein Ziel im Visier');
        break;
      }
      case 'thermal': {
        this._thermalT = CONFIG.abilities.thermal.duration;
        this.hud.setThermal(true);
        break;
      }
    }
  }

  _applyAbilityEffects(dt) {
    // marks fade
    for (const h of Array.from(this._activeMarks)) {
      h._markT -= dt;
      if (h._markT <= 0 && !this._thermalActive()) { h.chameleon.setMarked(false); this._activeMarks.delete(h); }
    }
    // thermal
    if (this._thermalT > 0) {
      this._thermalT -= dt;
      for (const h of this.entities) if (h.role==='hider' && h.alive) h.chameleon.setThermal(true);
      if (this._thermalT <= 0) {
        for (const h of this.entities) if (h.role==='hider') h.chameleon.setThermal(false);
        this.hud.setThermal(false);
      }
    }
    if (this._pingT > 0) this._pingT -= dt;
  }
  _thermalActive() { return this._thermalT > 0; }

  // ---------------- state for HUD ----------------
  _state() {
    const seekers = this.entities.filter((e) => e.role === 'seeker').length;
    const hiders = this.entities.filter((e) => e.role === 'hider' && e.alive).length;
    const ents = this.entities.filter((e)=>e.alive).map((e) => ({
      x: e.pos.x, z: e.pos.z, role: e.role, isPlayer: !!e.isPlayer,
      marked: this._activeMarks.has(e), reveal: this._pingT > 0 || this._thermalT > 0,
    }));
    return {
      phase: this.phase,
      timeLeft: Math.max(0, this.timeLeft),
      role: this.player.role,
      alive: this.player.alive,
      blend: this.player._effectiveBlend ?? this.player.blend ?? 0,
      paintColor: '#' + this.player.paintColor.getHexString(),
      seekers, hiders,
      entities: ents,
      playerPos: this.player.pos, playerYaw: this.player.yaw,
      bounds: 110,
      boosted: this._boostTimer > 0,
    };
  }

  // ---------------- end ----------------
  _endMatch(reason, survivor = null) {
    if (this.ended) return;
    this.ended = true;
    this.audio.stopMusic();

    // Determine if the local player "won".
    let playerWon = false, headline = '', sub = '';
    const playerSurvivedAsHider = this.player.role === 'hider' && this.player.alive;

    if (this.mode === 'team') {
      if (reason === 'timeout') { playerWon = this.player.role === 'hider'; headline = playerWon ? 'Verstecker gewinnen!' : 'Zeit abgelaufen'; }
      else { playerWon = this.player.role === 'seeker'; headline = playerWon ? 'Sucher gewinnen!' : 'Sucher gewinnen'; }
      sub = playerWon ? 'Dein Team siegt!' : 'Dein Team verliert.';
    } else if (reason === 'survivor') {
      playerWon = survivor === this.player;
      headline = playerWon ? 'Du hast überlebt!' : `${survivor.isPlayer?'Du':survivor.name} gewinnt`;
      sub = playerWon ? 'Letztes Chamäleon im Versteck!' : 'Runde beendet';
    } else if (reason === 'timeout') {
      playerWon = playerSurvivedAsHider;
      headline = playerWon ? 'Überlebt!' : 'Zeit abgelaufen';
      sub = playerWon ? 'Du hast bis zum Schluss durchgehalten!' : 'Die Sucher hatten nicht genug Zeit.';
    } else { // seekers
      playerWon = this.player.role === 'seeker';
      headline = playerWon ? 'Alle gefunden!' : 'Gefangen!';
      sub = playerWon ? 'Die Sucher triumphieren!' : 'Alle wurden gefunden.';
    }

    // XP rewards
    let xp = 40;
    xp += this.playerTags * 25;
    if (playerSurvivedAsHider) xp += 60;
    if (playerWon) xp += 80;
    xp += Math.floor(this.roundElapsed);
    const survivalBonus = this.playerFoundAt ? Math.floor(this.playerFoundAt) : Math.floor(this.roundElapsed);
    xp += survivalBonus;

    const result = this.prog.addXP(xp);
    this.prog.recordMatch({
      won: playerWon,
      foundCount: this.playerTags,
      tags: this.playerTags,
      survived: playerSurvivedAsHider,
      time: this.roundElapsed,
    });

    // leaderboard
    const board = this.entities.map((e) => ({
      name: e.isPlayer ? this.prog.data.name + ' (Du)' : e.name,
      role: e.role, alive: e.alive, isPlayer: !!e.isPlayer,
    }));

    this.hud.hide();
    setTimeout(() => (playerWon ? this.audio.win() : this.audio.lose()), 200);

    this.onGameOver({
      won: playerWon, headline, sub,
      xp, levels: result.levels, newLevel: result.newLevel, leveledUp: result.leveledUp,
      tags: this.playerTags, survivedTime: this.roundElapsed,
      board, mode: this.mode,
    });
  }

  stop() {
    this.ended = true;
    if (this._unsub) { this._unsub(); this._unsub = null; }
    this.audio.stopMusic();
    this.hud.hide();
    this.hud.setThermal(false);
    if (this.particles) this.particles.dispose();
    if (this.mb) this.mb.dispose();
    for (const b of this.bots || []) b.dispose();
    if (this.player) this.engine.scene.remove(this.player.mesh);
  }
}

const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
