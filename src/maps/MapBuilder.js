import * as THREE from 'three';

// Helper used by each map to place geometry while automatically collecting
// collision boxes, hiding spots, spawn points and colored surface samples
// (used by the camouflage system to know what color blends where).
export class MapBuilder {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    scene.add(this.root);
    this.colliders = [];
    this.surfaces = [];    // { pos: Vector3, color: THREE.Color, r }
    this.hideSpots = [];   // { pos: Vector3 }
    this.spawns = [];      // Vector3
    this.decor = [];       // { mesh, spin, bobs } animated props
    this._matCache = new Map();
  }

  mat(hex, opts = {}) {
    const key = hex + JSON.stringify(opts);
    if (this._matCache.has(key)) return this._matCache.get(key);
    const m = new THREE.MeshStandardMaterial({
      color: new THREE.Color(hex),
      roughness: opts.rough ?? 0.8,
      metalness: opts.metal ?? 0.1,
      emissive: new THREE.Color(opts.emissive ?? 0x000000),
      emissiveIntensity: opts.emissiveI ?? 0,
      transparent: opts.transparent ?? false,
      opacity: opts.opacity ?? 1,
    });
    this._matCache.set(key, m);
    return m;
  }

  // Adds a box; registers collider + surface color + optional hide spot.
  box(x, y, z, w, h, d, hex, opts = {}) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.mat(hex, opts));
    mesh.position.set(x, y, z);
    if (opts.rotY) mesh.rotation.y = opts.rotY;
    mesh.castShadow = opts.cast ?? true;
    mesh.receiveShadow = opts.receive ?? true;
    this.root.add(mesh);
    if (!opts.noCollide) {
      const box3 = new THREE.Box3().setFromObject(mesh);
      this.colliders.push(box3);
    }
    if (!opts.noSurface) this.surfaces.push({ pos: new THREE.Vector3(x, y, z), color: new THREE.Color(hex), r: Math.max(w, d) * 0.7 + 2 });
    if (opts.hide) this.hideSpots.push({ pos: new THREE.Vector3(x, y, z) });
    return mesh;
  }

  cylinder(x, y, z, rTop, rBot, h, hex, opts = {}) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, opts.seg ?? 16), this.mat(hex, opts));
    mesh.position.set(x, y, z);
    mesh.castShadow = opts.cast ?? true;
    mesh.receiveShadow = opts.receive ?? true;
    this.root.add(mesh);
    if (!opts.noCollide) {
      const box3 = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(x, y, z), new THREE.Vector3(rBot*2, h, rBot*2));
      this.colliders.push(box3);
    }
    if (!opts.noSurface) this.surfaces.push({ pos: new THREE.Vector3(x, y, z), color: new THREE.Color(hex), r: rBot + 2 });
    return mesh;
  }

  sphere(x, y, z, r, hex, opts = {}) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, opts.seg ?? 14, opts.seg ?? 12), this.mat(hex, opts));
    mesh.position.set(x, y, z);
    mesh.castShadow = opts.cast ?? true;
    mesh.receiveShadow = opts.receive ?? false;
    this.root.add(mesh);
    if (!opts.noSurface) this.surfaces.push({ pos: new THREE.Vector3(x, y, z), color: new THREE.Color(hex), r: r + 1.5 });
    return mesh;
  }

  ground(size, hex, opts = {}) {
    const geo = new THREE.PlaneGeometry(size, size, 1, 1);
    const mesh = new THREE.Mesh(geo, this.mat(hex, { rough: 0.95, ...opts }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.receiveShadow = true;
    this.root.add(mesh);
    this.surfaces.push({ pos: new THREE.Vector3(0, 0, 0), color: new THREE.Color(hex), r: size });
    return mesh;
  }

  light(x, y, z, hex, intensity = 2, dist = 18) {
    const l = new THREE.PointLight(new THREE.Color(hex), intensity, dist, 2);
    l.position.set(x, y, z);
    this.root.add(l);
    return l;
  }

  // A glowing neon/decor emitter that also acts as a surface color sample.
  glowBox(x, y, z, w, h, d, hex, intensity = 1.4) {
    const m = this.box(x, y, z, w, h, d, hex, { emissive: hex, emissiveI: intensity, rough: 0.3, metal: 0.4, noCollide: true });
    return m;
  }

  spawn(x, z) { this.spawns.push(new THREE.Vector3(x, 0, z)); }
  hide(x, z, y = 0) { this.hideSpots.push({ pos: new THREE.Vector3(x, y, z) }); }

  animateProp(mesh, { spin = 0, bob = 0, bobSpeed = 1 } = {}) {
    this.decor.push({ mesh, spin, bob, bobSpeed, baseY: mesh.position.y, t: Math.random()*6 });
  }

  update(dt) {
    for (const d of this.decor) {
      d.t += dt;
      if (d.spin) d.mesh.rotation.y += d.spin * dt;
      if (d.bob) d.mesh.position.y = d.baseY + Math.sin(d.t * d.bobSpeed) * d.bob;
    }
  }

  dispose() {
    this.scene.remove(this.root);
    this.root.traverse((o) => {
      o.geometry?.dispose?.();
      if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
      else o.material?.dispose?.();
    });
  }
}
