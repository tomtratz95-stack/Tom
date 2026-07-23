import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { Chameleon } from './Chameleon.js';

// The locally-controlled player. Owns its chameleon mesh, handles third-person
// camera, movement/physics, jumping and the camouflage brush.
export class Player {
  constructor({ engine, input, physics, camo, particles, audio, skinId, brush }) {
    this.engine = engine;
    this.input = input;
    this.physics = physics;
    this.camo = camo;
    this.particles = particles;
    this.audio = audio;
    this.brush = brush || { mixRate: 0.16 };

    this.chameleon = new Chameleon(skinId);
    this.mesh = this.chameleon.group;
    engine.scene.add(this.mesh);

    this.pos = new THREE.Vector3(0, 0, 0);
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0.3;
    this.facing = 0;
    this.grounded = false;

    this.role = 'hider'; // or 'seeker'
    this.alive = true;
    this.blend = 0;
    this.moving = false;

    // current paint color (starts at skin base)
    this.paintColor = new THREE.Color(this.chameleon.skin.base);
    this.selectedPaletteColor = null;

    this._camTarget = new THREE.Vector3();
    this._camPos = new THREE.Vector3();
  }

  setRole(role) {
    this.role = role;
    if (role === 'seeker') {
      this.chameleon.resetCamo(0.4);
      this.chameleon.skin.glowBoost = true;
    }
  }

  spawnAt(v) { this.pos.copy(v); this.vel.set(0,0,0); this.mesh.position.copy(v); }

  setPaintColor(hexOrColor) {
    this.paintColor.set(hexOrColor);
  }

  // Sample the environment & adopt its dominant color as the brush color.
  scanEnvironment() {
    const dom = this.camo.dominantColorAt(this.pos);
    this.paintColor.copy(dom);
    this.particles.ring(this.pos.clone().setY(0.4), '#35f0c8', 8, 0.8);
    this.audio.scan();
    return dom;
  }

  update(dt, canAct) {
    // ---- look ----
    const look = this.input.consumeLook();
    const sens = look.touch ? CONFIG.camera.touchSensitivity : CONFIG.camera.sensitivity;
    this.yaw -= look.dx * sens;
    this.pitch += look.dy * sens * (this._invertY ? -1 : 1);
    this.pitch = THREE.MathUtils.clamp(this.pitch, CONFIG.camera.pitchMin, CONFIG.camera.pitchMax);

    // ---- movement ----
    let speed = CONFIG.player.walkSpeed;
    if (this.role === 'hider') {
      speed = this.input.sprinting() ? CONFIG.player.walkSpeed : CONFIG.player.hiderStealthSpeed;
    } else {
      speed = this._boosted ? CONFIG.player.seekerSpeedBoost : (this.input.sprinting() ? CONFIG.player.sprintSpeed : CONFIG.player.walkSpeed);
    }

    let mv = canAct ? this.input.moveVector() : { x: 0, y: 0 };
    // camera-relative
    const sinY = Math.sin(this.yaw), cosY = Math.cos(this.yaw);
    const wx = mv.x * cosY + mv.y * sinY;
    const wz = -mv.x * sinY + mv.y * cosY;
    const wishX = wx * speed;
    const wishZ = wz * speed;

    const accel = CONFIG.player.acceleration;
    this.vel.x = THREE.MathUtils.damp(this.vel.x, wishX, accel * 0.15, dt);
    this.vel.z = THREE.MathUtils.damp(this.vel.z, wishZ, accel * 0.15, dt);

    this.moving = Math.hypot(mv.x, mv.y) > 0.1;

    // jump
    if (canAct && (this.input.wasPressed(' ') || this.input.actions.jump) && this.grounded) {
      this.vel.y = CONFIG.player.jumpForce;
      this.grounded = false;
      this.audio.jump();
    }

    const r = this.physics.step(this.pos, this.vel, CONFIG.player.radius, CONFIG.player.height, dt);
    this.grounded = r.grounded;
    this.mesh.position.copy(this.pos);

    // face movement direction
    if (this.moving) {
      this.facing = Math.atan2(this.vel.x, this.vel.z);
    }
    this.mesh.rotation.y = THREE.MathUtils.damp(this.mesh.rotation.y, this.facing, CONFIG.player.turnSmoothing, dt);

    // ---- painting / camo ----
    if (canAct && this.role === 'hider') {
      if (this.input.wasPressed('q')) this.scanEnvironment();
      if (this.input.actions.paint || this.input.isDown('f')) {
        this.chameleon.setCamoTarget(this.paintColor, this.brush.mixRate);
        if (Math.random() < 0.5) this.particles.burst(this.pos.clone().setY(1), '#'+this.paintColor.getHexString(), 4, 3, 0.4, 0.15, 4);
        this.audio.paint();
      }
      // compute blend
      const still = !this.moving && this.grounded;
      this.blend = this.camo.blendScore(this.pos, this.chameleon.currentColor);
      // extra blend when standing perfectly still
      this._effectiveBlend = Math.min(1, this.blend * (still ? 1.15 : 0.9));
    }

    const moveSpeed = Math.hypot(this.vel.x, this.vel.z) / CONFIG.player.walkSpeed;
    this.chameleon.update(dt, moveSpeed);

    this._updateCamera(dt);
  }

  _updateCamera(dt) {
    const cam = this.engine.camera;
    const cfg = CONFIG.camera;
    // desired camera position: behind & above based on yaw/pitch
    const dist = cfg.distance;
    const offX = Math.sin(this.yaw) * Math.cos(this.pitch) * dist;
    const offZ = Math.cos(this.yaw) * Math.cos(this.pitch) * dist;
    const offY = cfg.height + Math.sin(this.pitch) * dist;

    this._camTarget.copy(this.pos).add(new THREE.Vector3(0, 1.4, 0));
    const desired = new THREE.Vector3(this.pos.x - offX, this.pos.y + offY, this.pos.z - offZ);

    // simple camera collision: pull in if blocked
    const dirToCam = desired.clone().sub(this._camTarget);
    const len = dirToCam.length();
    dirToCam.normalize();
    let camDist = len;
    for (const box of this.physics.colliders) {
      const ray = new THREE.Ray(this._camTarget, dirToCam);
      const hit = ray.intersectBox(box, _tmp);
      if (hit) { const d = this._camTarget.distanceTo(hit); if (d < camDist) camDist = Math.max(cfg.minDistance, d - 0.5); }
    }
    const finalPos = this._camTarget.clone().add(dirToCam.multiplyScalar(camDist));

    cam.position.lerp(finalPos, 1 - Math.pow(0.001, dt));
    cam.lookAt(this._camTarget);
  }

  setBoosted(v) { this._boosted = v; }
  setInvertY(v) { this._invertY = v; }
}

const _tmp = new THREE.Vector3();
