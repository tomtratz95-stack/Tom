import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { Chameleon } from './Chameleon.js';

// AI chameleon. Acts as a hider (find spot → camouflage → hold, flee if
// spotted) or a seeker (patrol → detect via vision cone + LOS → chase → tag).
// Difficulty scales speed, vision and reaction time.
export class Bot {
  constructor({ engine, physics, camo, particles, skinId, name, diff, hideSpots }) {
    this.engine = engine;
    this.physics = physics;
    this.camo = camo;
    this.particles = particles;
    this.diff = diff;
    this.hideSpots = hideSpots;
    this.name = name;

    this.chameleon = new Chameleon(skinId);
    this.mesh = this.chameleon.group;
    engine.scene.add(this.mesh);

    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.facing = Math.random() * Math.PI * 2;
    this.grounded = false;
    this.role = 'hider';
    this.alive = true;
    this.blend = 0;

    this.state = 'wander';
    this.target = new THREE.Vector3();
    this.stateTimer = 0;
    this.reaction = 0;
    this.lastSeen = null;
    this._repathTimer = 0;

    // Add a floating nameplate so players can tell bots apart.
    this._makeLabel(name);
  }

  _makeLabel(text) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 64;
    const ctx = c.getContext('2d');
    ctx.font = 'bold 34px Segoe UI, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(0,0,256,64);
    ctx.fillStyle = '#eaf0ff';
    ctx.fillText(text, 128, 34);
    const tex = new THREE.CanvasTexture(c);
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    spr.scale.set(2.4, 0.6, 1);
    spr.position.set(0, 3.4, 0);
    this.label = spr;
    this.mesh.add(spr);
  }

  spawnAt(v) { this.pos.copy(v); this.mesh.position.copy(v); }

  setRole(role) {
    this.role = role;
    if (role === 'seeker') {
      this.state = 'patrol';
      this.chameleon.resetCamo(0.5);
      this.reaction = 0;
      this.particles.burst(this.pos.clone().setY(1), '#ff5b6e', 24, 7, 0.7, 0.3);
    } else {
      this.state = 'seekspot';
    }
  }

  setLabelVisible(v) { if (this.label) this.label.visible = v; }

  _pickHideSpot() {
    // Prefer a spot whose surroundings the bot can match, biased to distance.
    let best = null, bestScore = -Infinity;
    const sample = [];
    for (let i = 0; i < 10; i++) {
      const s = this.hideSpots[Math.floor(Math.random() * this.hideSpots.length)];
      if (s) sample.push(s);
    }
    for (const s of sample) {
      const d = this.pos.distanceTo(s.pos);
      const dom = this.camo.dominantColorAt(s.pos);
      // vividness of local color helps hiding; nearer is safer to reach
      const score = -d * 0.05 + Math.random() * 3;
      if (score > bestScore) { bestScore = score; best = s; }
    }
    return best;
  }

  _steerTo(target, speed, dt) {
    const dir = _v.copy(target).sub(this.pos); dir.y = 0;
    const dist = dir.length();
    if (dist > 0.1) {
      dir.normalize();
      // light obstacle avoidance: if blocked ahead, add a perpendicular nudge
      const ahead = _v2.copy(this.pos).addScaledVector(dir, 1.5);
      if (this._blocked(ahead)) {
        dir.x += -dir.z * 0.8; dir.z += dir.x * 0.8; dir.normalize();
      }
      this.vel.x = THREE.MathUtils.damp(this.vel.x, dir.x * speed, 6, dt);
      this.vel.z = THREE.MathUtils.damp(this.vel.z, dir.z * speed, 6, dt);
      this.facing = Math.atan2(dir.x, dir.z);
    } else {
      this.vel.x *= 0.8; this.vel.z *= 0.8;
    }
    return dist;
  }

  _blocked(p) {
    for (const b of this.physics.colliders) {
      if (p.x > b.min.x-0.6 && p.x < b.max.x+0.6 && p.z > b.min.z-0.6 && p.z < b.max.z+0.6 && b.max.y > 0.5) return true;
    }
    return false;
  }

  _randomPoint() {
    return new THREE.Vector3((Math.random()-0.5)*140, 0, (Math.random()-0.5)*140);
  }

  // Can this bot (as a seeker) see the given target position?
  canSee(targetPos, targetBlend, targetMoving) {
    const toT = _v.copy(targetPos).sub(this.pos); toT.y = 0;
    const dist = toT.length();
    const visRange = CONFIG.bots.seekVisionRange * this.diff.botVision;
    // detection distance shrinks with target's blend
    const effRange = visRange * (targetMoving ? 1 : (1 - targetBlend * 0.75));
    if (dist > effRange) return false;
    // vision cone
    const fwd = _v2.set(Math.sin(this.facing), 0, Math.cos(this.facing));
    if (dist > 3) {
      const dot = fwd.dot(toT.normalize());
      if (dot < CONFIG.bots.seekVisionAngle) return false;
    }
    // line of sight
    return this.physics.hasLineOfSight(_v3.copy(this.pos).setY(1.2), _v4.copy(targetPos).setY(1.2));
  }

  update(dt, ctx) {
    this.stateTimer -= dt;
    this._repathTimer -= dt;

    if (this.role === 'hider') this._updateHider(dt, ctx);
    else this._updateSeeker(dt, ctx);

    const r = this.physics.step(this.pos, this.vel, CONFIG.player.radius, CONFIG.player.height, dt);
    this.grounded = r.grounded;
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.y = THREE.MathUtils.damp(this.mesh.rotation.y, this.facing, 8, dt);

    const moveSpeed = Math.hypot(this.vel.x, this.vel.z) / CONFIG.player.walkSpeed;
    this.chameleon.update(dt, moveSpeed);

    // keep label facing camera handled by Sprite automatically
    if (this.label) this.label.position.y = 3.2;
  }

  _updateHider(dt, ctx) {
    const speed = CONFIG.bots.wanderSpeed * this.diff.botSpeed;

    // continuously camouflage toward local surroundings
    const dom = this.camo.dominantColorAt(this.pos);
    this.chameleon.setCamoTarget(dom, 0.12);
    this.blend = this.camo.blendScore(this.pos, this.chameleon.currentColor);

    // flee if a seeker is close with line of sight
    let threat = null, threatDist = Infinity;
    for (const s of ctx.seekers) {
      const d = this.pos.distanceTo(s.pos);
      if (d < 18 && this.physics.hasLineOfSight(_v3.copy(this.pos).setY(1.2), _v4.copy(s.pos).setY(1.2))) {
        if (d < threatDist) { threat = s; threatDist = d; }
      }
    }

    if (threat && threatDist < 13) {
      this.state = 'flee';
      // run away from threat toward a far hide spot
      const away = _v.copy(this.pos).sub(threat.pos).setY(0).normalize().multiplyScalar(20);
      this.target.copy(this.pos).add(away);
      this._steerTo(this.target, speed * 1.3, dt);
      return;
    }

    switch (this.state) {
      case 'seekspot': {
        if (!this._spot) this._spot = this._pickHideSpot();
        if (this._spot) {
          const d = this._steerTo(this._spot.pos, speed, dt);
          if (d < 2.5 || this._repathTimer <= 0 && Math.random()<0.3) {
            this.state = 'hold'; this.stateTimer = 4 + Math.random()*6;
          }
          if (this._repathTimer <= 0) { this._repathTimer = 2; if (Math.random()<0.2) this._spot = this._pickHideSpot(); }
        } else { this.state = 'wander'; }
        break;
      }
      case 'hold': {
        // stand still & blend; occasionally relocate to avoid being predictable
        this.vel.x *= 0.7; this.vel.z *= 0.7;
        if (this.stateTimer <= 0) {
          if (Math.random() < 0.5) { this._spot = this._pickHideSpot(); this.state = 'seekspot'; }
          else this.stateTimer = 3 + Math.random()*4;
        }
        break;
      }
      case 'flee':
        this.state = 'seekspot'; this._spot = this._pickHideSpot();
        break;
      default:
        if (this.stateTimer <= 0) { this.target.copy(this._randomPoint()); this.stateTimer = 3+Math.random()*3; }
        this._steerTo(this.target, speed, dt);
    }
  }

  _updateSeeker(dt, ctx) {
    const speed = CONFIG.bots.wanderSpeed * this.diff.botSpeed * 1.15;

    // scan for visible hiders
    let prey = null, preyDist = Infinity;
    for (const h of ctx.hiders) {
      if (!h.alive) continue;
      const moving = h.moving ?? (Math.hypot(h.vel?.x||0, h.vel?.z||0) > 1);
      const blend = h._effectiveBlend ?? h.blend ?? 0;
      if (this.canSee(h.pos, blend, moving)) {
        const d = this.pos.distanceTo(h.pos);
        if (d < preyDist) { prey = h; preyDist = d; }
      }
    }

    if (prey) {
      // reaction delay before locking on
      this.reaction += dt;
      if (this.reaction >= CONFIG.bots.reactionBase * this.diff.botReaction) {
        this.lastSeen = prey.pos.clone();
        this._chaseTarget = prey;
        this.state = 'chase';
        this.chameleon.lookAt(prey.pos.clone().setY(1));
      }
    } else {
      this.reaction = Math.max(0, this.reaction - dt * 0.5);
      this.chameleon.clearLook();
    }

    switch (this.state) {
      case 'chase': {
        const t = this._chaseTarget;
        if (t && t.alive) {
          const d = this._steerTo(t.pos, speed * 1.25, dt);
          this.lastSeen = t.pos.clone();
          if (!this.canSee(t.pos, t._effectiveBlend ?? t.blend ?? 0, true) && this.pos.distanceTo(t.pos) > 6) {
            this.state = 'investigate'; this.stateTimer = 4;
          }
        } else { this.state = 'patrol'; }
        break;
      }
      case 'investigate': {
        if (this.lastSeen) this._steerTo(this.lastSeen, speed, dt);
        if (this.stateTimer <= 0 || (this.lastSeen && this.pos.distanceTo(this.lastSeen) < 2)) this.state = 'patrol';
        break;
      }
      default: { // patrol between hide spots
        if (!this._patrolTarget || this.pos.distanceTo(this._patrolTarget) < 3 || this.stateTimer <= 0) {
          const s = this.hideSpots[Math.floor(Math.random()*this.hideSpots.length)];
          this._patrolTarget = s ? s.pos.clone() : this._randomPoint();
          this.stateTimer = 5 + Math.random()*4;
        }
        this._steerTo(this._patrolTarget, speed, dt);
      }
    }
  }

  dispose() {
    this.engine.scene.remove(this.mesh);
    this.chameleon.dispose();
    if (this.label) { this.label.material.map.dispose(); this.label.material.dispose(); }
  }
}

const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _v4 = new THREE.Vector3();
