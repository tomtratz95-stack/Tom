import * as THREE from 'three';
import { CONFIG } from '../config.js';

// The Engine owns the renderer, scene, camera and the main animation loop.
// Game systems register update callbacks via onUpdate().
export class Engine {
  constructor(canvas) {
    this.canvas = canvas;
    this.clock = new THREE.Clock();
    this.updaters = new Set();
    this.paused = false;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, CONFIG.render.maxPixelRatio));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = CONFIG.render.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(
      CONFIG.render.fov,
      window.innerWidth / window.innerHeight,
      0.1,
      1000
    );
    this.camera.position.set(0, 8, 14);

    this._setupLights();

    window.addEventListener('resize', () => this._onResize());
    this._animate = this._animate.bind(this);
    requestAnimationFrame(this._animate);

    // Detect low-power devices and drop quality automatically.
    this.mobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
    if (this.mobile) {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
    }
  }

  _setupLights() {
    this.hemi = new THREE.HemisphereLight(0xbcd4ff, 0x2a2740, 0.9);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xffffff, 2.1);
    this.sun.position.set(40, 70, 30);
    this.sun.castShadow = CONFIG.render.shadows;
    this.sun.shadow.mapSize.set(this.mobile ? 1024 : 2048, this.mobile ? 1024 : 2048);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 300;
    const s = 90;
    this.sun.shadow.camera.left = -s;
    this.sun.shadow.camera.right = s;
    this.sun.shadow.camera.top = s;
    this.sun.shadow.camera.bottom = -s;
    this.sun.shadow.bias = -0.0004;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);
  }

  // Configure sky/fog/light mood for a given map ambience.
  setAmbience({ sky = 0x0b1330, fog = 0x0b1330, sunColor = 0xffffff, sunIntensity = 2.1, hemiSky = 0xbcd4ff, hemiGround = 0x2a2740, exposure = 1.05 }) {
    this.scene.background = new THREE.Color(sky);
    this.scene.fog = new THREE.Fog(fog, CONFIG.render.fogNear, CONFIG.render.fogFar);
    this.sun.color.set(sunColor);
    this.sun.intensity = sunIntensity;
    this.hemi.color.set(hemiSky);
    this.hemi.groundColor.set(hemiGround);
    this.renderer.toneMappingExposure = exposure;
  }

  onUpdate(fn) { this.updaters.add(fn); return () => this.updaters.delete(fn); }
  clearUpdaters() { this.updaters.clear(); }

  // Remove every child from the scene except lights (used on map switch).
  clearScene() {
    const keep = new Set([this.hemi, this.sun, this.sun.target]);
    for (let i = this.scene.children.length - 1; i >= 0; i--) {
      const c = this.scene.children[i];
      if (!keep.has(c)) {
        this.scene.remove(c);
        c.traverse?.((o) => {
          o.geometry?.dispose?.();
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose?.());
          else o.material?.dispose?.();
        });
      }
    }
  }

  _onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  _animate() {
    requestAnimationFrame(this._animate);
    let dt = this.clock.getDelta();
    dt = Math.min(dt, 0.05); // clamp to avoid physics explosions on tab switch
    if (!this.paused) {
      for (const fn of this.updaters) fn(dt, this.clock.elapsedTime);
    }
    this.renderer.render(this.scene, this.camera);
  }
}
