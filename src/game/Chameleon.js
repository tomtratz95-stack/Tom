import * as THREE from 'three';
import { skinById } from '../data/skins.js';

// Builds a stylised mecha-chameleon character out of primitives and animates it.
// Independent turret eyes, a curled tail, four walking legs and glowing mech
// panels give it the "Fortnite × Splatoon × Sci-Fi" look.
export class Chameleon {
  constructor(skinId = 'scout') {
    this.group = new THREE.Group();
    this.skin = skinById(skinId);
    this.walkPhase = 0;
    this.thermal = false;
    this._blinkTimer = Math.random() * 3;

    this._buildMaterials();
    this._buildBody();

    // The color the skin currently displays (camouflage blends toward a target).
    this.currentColor = new THREE.Color(this.skin.base);
    this.targetColor = new THREE.Color(this.skin.base);
    this._applyColor(this.currentColor);
  }

  _buildMaterials() {
    this.bodyMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.skin.base),
      roughness: this.skin.metal ? 0.25 : 0.55,
      metalness: this.skin.metal ? 0.9 : 0.35,
      emissive: new THREE.Color(this.skin.emissive),
      emissiveIntensity: 0.15,
    });
    this.plateMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.skin.accent),
      roughness: 0.4, metalness: 0.75,
      emissive: new THREE.Color(this.skin.emissive),
      emissiveIntensity: 0.2 * this.skin.glow,
    });
    this.glowMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.skin.emissive),
      emissive: new THREE.Color(this.skin.emissive),
      emissiveIntensity: 1.6 * this.skin.glow,
      roughness: 0.3, metalness: 0.5,
    });
    this.eyeMat = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.2, metalness: 0.8 });
    this.pupilMat = new THREE.MeshStandardMaterial({ color: 0xffe14d, emissive: 0xffcc00, emissiveIntensity: 1.2, roughness: 0.3 });
  }

  _buildBody() {
    const g = this.group;

    // Torso — a rounded, slightly tapered body.
    const bodyGeo = new THREE.CapsuleGeometry(0.55, 0.9, 6, 14);
    this.body = new THREE.Mesh(bodyGeo, this.bodyMat);
    this.body.rotation.z = Math.PI / 2;
    this.body.position.set(0, 0.85, 0);
    this.body.castShadow = true;
    this.body.scale.set(1, 1, 0.82);
    g.add(this.body);

    // Dorsal crest — a row of glowing fins along the spine.
    for (let i = 0; i < 6; i++) {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.28 - i*0.02, 4), this.glowMat);
      fin.position.set(0.5 - i * 0.22, 1.35 - i*0.015, 0);
      fin.castShadow = true;
      g.add(fin);
    }

    // Back plates (mech panels).
    for (let i = 0; i < 3; i++) {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.62), this.plateMat);
      plate.position.set(0.28 - i * 0.34, 1.28, 0);
      plate.castShadow = true;
      g.add(plate);
    }

    // Head group (front of body).
    this.head = new THREE.Group();
    this.head.position.set(0.95, 1.02, 0);
    g.add(this.head);

    const headGeo = new THREE.SphereGeometry(0.42, 16, 14);
    const headMesh = new THREE.Mesh(headGeo, this.bodyMat);
    headMesh.scale.set(1.1, 0.95, 0.9);
    headMesh.castShadow = true;
    this.head.add(headMesh);

    // Casque (chameleon head crest).
    const casque = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.5, 5), this.plateMat);
    casque.position.set(-0.12, 0.32, 0);
    casque.rotation.z = -0.5;
    casque.castShadow = true;
    this.head.add(casque);

    // Snout.
    const snout = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.28, 4, 8), this.bodyMat);
    snout.rotation.z = Math.PI / 2;
    snout.position.set(0.42, -0.05, 0);
    snout.castShadow = true;
    this.head.add(snout);

    // Two independently-rotating turret eyes — the chameleon signature.
    this.eyes = [];
    for (const side of [-1, 1]) {
      const eyeTurret = new THREE.Group();
      eyeTurret.position.set(0.02, 0.12, side * 0.34);
      const cone = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 12), this.eyeMat);
      cone.scale.set(1, 1, 1.15);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), this.pupilMat);
      pupil.position.set(0.16, 0, 0);
      eyeTurret.add(cone); eyeTurret.add(pupil);
      // little ring plate around eye
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.04, 8, 16), this.plateMat);
      ring.position.set(0.05, 0, 0);
      ring.rotation.y = Math.PI/2;
      eyeTurret.add(ring);
      this.head.add(eyeTurret);
      this.eyes.push({ turret: eyeTurret, base: side, phase: Math.random()*6 });
    }

    // Antennae with glowing tips.
    for (const side of [-1, 1]) {
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.3), this.plateMat);
      ant.position.set(-0.05, 0.34, side * 0.14);
      ant.rotation.z = 0.4; ant.rotation.x = side * 0.3;
      this.head.add(ant);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), this.glowMat);
      tip.position.set(-0.16, 0.5, side * 0.24);
      this.head.add(tip);
    }

    // Legs — four, each a two-segment limb we animate with a walk cycle.
    this.legs = [];
    const legDefs = [
      { x: 0.55, z: 0.5 }, { x: 0.55, z: -0.5 },
      { x: -0.35, z: 0.5 }, { x: -0.35, z: -0.5 },
    ];
    legDefs.forEach((d, i) => {
      const hip = new THREE.Group();
      hip.position.set(d.x, 0.7, d.z);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.34, 4, 8), this.bodyMat);
      upper.position.set(0, -0.22, d.z > 0 ? 0.16 : -0.16);
      upper.rotation.x = d.z > 0 ? -0.5 : 0.5;
      upper.castShadow = true;
      hip.add(upper);
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), this.plateMat);
      foot.position.set(0, -0.52, d.z > 0 ? 0.34 : -0.34);
      foot.scale.set(1, 0.6, 1.1);
      foot.castShadow = true;
      hip.add(foot);
      g.add(hip);
      this.legs.push({ hip, phase: (i % 2 === 0 ? 0 : Math.PI), rest: hip.rotation.x, side: d.z });
    });

    // Curled prehensile tail — several tapering segments.
    this.tail = [];
    let parent = g;
    let px = -0.5, py = 1.0;
    for (let i = 0; i < 7; i++) {
      const seg = new THREE.Group();
      const t = i / 7;
      const r = 0.28 * (1 - t) + 0.05;
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), i % 2 ? this.plateMat : this.bodyMat);
      m.castShadow = true;
      seg.add(m);
      if (i === 0) { seg.position.set(px, py, 0); g.add(seg); }
      else { seg.position.set(-0.22, 0, 0); parent.add(seg); }
      // progressively curl the tail
      seg.rotation.z = i < 2 ? 0.15 : 0.45 + i * 0.05;
      this.tail.push(seg);
      parent = seg;
    }

    g.scale.setScalar(0.62);
  }

  _applyColor(c) {
    this.bodyMat.color.copy(c);
    // Accent stays a darkened variant of the body for cohesion.
    this.plateMat.color.copy(c).multiplyScalar(0.6);
  }

  // Camouflage: request the skin blend toward a target color at a given rate.
  setCamoTarget(hexOrColor, rate = 0.16) {
    this.targetColor.set(hexOrColor);
    this._mixRate = rate;
  }
  resetCamo(rate = 0.16) {
    this.targetColor.set(this.skin.base);
    this._mixRate = rate;
  }

  setThermal(on) {
    this.thermal = on;
    const e = on ? 1.4 : 0.15;
    this.bodyMat.emissive.set(on ? 0xff3300 : this.skin.emissive);
    this.bodyMat.emissiveIntensity = e;
  }

  // Highlight when "marked" by a seeker.
  setMarked(on) {
    this.marked = on;
    if (!this.thermal) {
      this.bodyMat.emissiveIntensity = on ? 0.9 : 0.15;
      this.bodyMat.emissive.set(on ? 0xffd23f : this.skin.emissive);
    }
  }

  // Called every frame. moveSpeed 0..1 scales the walk animation.
  update(dt, moveSpeed = 0) {
    // Color blend
    const rate = 1 - Math.pow(1 - (this._mixRate ?? 0.16), dt * 60);
    this.currentColor.lerp(this.targetColor, rate);
    if (!this.thermal && !this.marked) this._applyColor(this.currentColor);

    // Walk cycle
    this.walkPhase += dt * (4 + moveSpeed * 10);
    const amp = Math.min(1, moveSpeed) * 0.5;
    for (const leg of this.legs) {
      leg.hip.rotation.x = leg.rest + Math.sin(this.walkPhase + leg.phase) * amp;
    }
    // Body bob
    this.body.position.y = 0.85 + Math.abs(Math.sin(this.walkPhase)) * amp * 0.08;

    // Idle tail sway
    const sway = Math.sin(this.walkPhase * 0.4) * 0.08;
    this.tail.forEach((s, i) => { if (i > 1) s.rotation.y = sway * (i / 7); });

    // Eyes wander independently and occasionally focus.
    this._blinkTimer -= dt;
    for (const e of this.eyes) {
      e.phase += dt * (0.6 + Math.random() * 0.2);
      if (!this._focus) {
        e.turret.rotation.y = Math.sin(e.phase) * 0.6;
        e.turret.rotation.z = Math.cos(e.phase * 0.7) * 0.4;
      }
    }
  }

  // Point both eyes toward a world position (seeker focusing).
  lookAt(worldPos) {
    this._focus = true;
    const local = this.group.worldToLocal(worldPos.clone());
    for (const e of this.eyes) {
      const dir = local.clone().sub(new THREE.Vector3(0.95, 1.02, 0));
      e.turret.rotation.y = Math.atan2(dir.z, dir.x) * 0.5;
      e.turret.rotation.z = Math.atan2(dir.y, Math.hypot(dir.x, dir.z)) * 0.5;
    }
  }
  clearLook() { this._focus = false; }

  dispose() {
    this.group.traverse((o) => {
      o.geometry?.dispose?.();
      if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
      else o.material?.dispose?.();
    });
  }
}
