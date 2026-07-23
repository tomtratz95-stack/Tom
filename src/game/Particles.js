import * as THREE from 'three';

// GPU point-cloud particle systems: weather (rain/sparks/pollen) and one-shot
// bursts (scan rings, tag puffs, paint splashes).
export class ParticleSystem {
  constructor(scene) {
    this.scene = scene;
    this.bursts = [];
  }

  // Ambient weather covering the play area.
  setWeather(type, color) {
    this._clearWeather();
    if (!type || type === 'none') return;
    const count = type === 'rain' ? 1400 : type === 'sparks' ? 400 : 700;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i*3] = (Math.random()-0.5) * 220;
      pos[i*3+1] = Math.random() * 60;
      pos[i*3+2] = (Math.random()-0.5) * 220;
      vel[i] = type === 'rain' ? 26 + Math.random()*14 : 1 + Math.random()*2;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: new THREE.Color(color),
      size: type === 'rain' ? 0.14 : type === 'sparks' ? 0.25 : 0.3,
      transparent: true,
      opacity: type === 'rain' ? 0.5 : 0.85,
      depthWrite: false,
      blending: type === 'rain' ? THREE.NormalBlending : THREE.AdditiveBlending,
    });
    this.weather = new THREE.Points(geo, mat);
    this.weatherType = type;
    this.weatherVel = vel;
    this.scene.add(this.weather);
  }

  _clearWeather() {
    if (this.weather) {
      this.scene.remove(this.weather);
      this.weather.geometry.dispose();
      this.weather.material.dispose();
      this.weather = null;
    }
  }

  // Expanding ring of points — used for scans/pings.
  burst(pos, color, count = 40, speed = 8, life = 0.8, size = 0.35, gravity = 0) {
    const geo = new THREE.BufferGeometry();
    const p = new Float32Array(count * 3);
    const v = [];
    for (let i = 0; i < count; i++) {
      p[i*3] = pos.x; p[i*3+1] = pos.y; p[i*3+2] = pos.z;
      const a = Math.random() * Math.PI * 2;
      const el = (Math.random() - 0.2) * Math.PI;
      const sp = speed * (0.5 + Math.random());
      v.push(Math.cos(a)*Math.cos(el)*sp, Math.sin(el)*sp, Math.sin(a)*Math.cos(el)*sp);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const mat = new THREE.PointsMaterial({ color: new THREE.Color(color), size, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending });
    const pts = new THREE.Points(geo, mat);
    this.scene.add(pts);
    this.bursts.push({ pts, v, life, maxLife: life, gravity });
  }

  // Expanding translucent ring (scan pulse).
  ring(pos, color, maxR = 12, life = 0.9) {
    const geo = new THREE.RingGeometry(0.4, 0.6, 48);
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color), transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    const ring = new THREE.Mesh(geo, mat);
    ring.rotation.x = -Math.PI/2;
    ring.position.copy(pos).setY(0.3);
    this.scene.add(ring);
    this.bursts.push({ ring, life, maxLife: life, maxR });
  }

  update(dt) {
    // weather fall/drift
    if (this.weather) {
      const arr = this.weather.geometry.attributes.position.array;
      for (let i = 0; i < arr.length / 3; i++) {
        if (this.weatherType === 'rain') {
          arr[i*3+1] -= this.weatherVel[i] * dt;
          if (arr[i*3+1] < 0) { arr[i*3+1] = 60; arr[i*3] = (Math.random()-0.5)*220; arr[i*3+2] = (Math.random()-0.5)*220; }
        } else {
          arr[i*3+1] += Math.sin((this.weatherTime||0) + i) * dt * 0.5 + (this.weatherType==='sparks'? -dt*3 : dt*0.6);
          arr[i*3] += Math.sin((this.weatherTime||0)*0.5 + i)*dt*0.4;
          if (arr[i*3+1] < 0 || arr[i*3+1] > 60) { arr[i*3+1] = this.weatherType==='sparks'? 30 : Math.random()*60; }
        }
      }
      this.weatherTime = (this.weatherTime||0) + dt;
      this.weather.geometry.attributes.position.needsUpdate = true;
    }

    // bursts & rings
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.life -= dt;
      const t = 1 - b.life / b.maxLife;
      if (b.pts) {
        const arr = b.pts.geometry.attributes.position.array;
        for (let k = 0; k < b.v.length / 3; k++) {
          arr[k*3] += b.v[k*3]*dt;
          arr[k*3+1] += b.v[k*3+1]*dt;
          arr[k*3+2] += b.v[k*3+2]*dt;
          b.v[k*3+1] -= b.gravity * dt;
        }
        b.pts.geometry.attributes.position.needsUpdate = true;
        b.pts.material.opacity = Math.max(0, 1 - t);
      }
      if (b.ring) {
        const s = 1 + t * b.maxR;
        b.ring.scale.set(s, s, s);
        b.ring.material.opacity = Math.max(0, 0.8 * (1 - t));
      }
      if (b.life <= 0) {
        const obj = b.pts || b.ring;
        this.scene.remove(obj);
        obj.geometry.dispose(); obj.material.dispose();
        this.bursts.splice(i, 1);
      }
    }
  }

  dispose() {
    this._clearWeather();
    for (const b of this.bursts) { const o = b.pts||b.ring; this.scene.remove(o); o.geometry.dispose(); o.material.dispose(); }
    this.bursts = [];
  }
}
