import * as THREE from 'three';

// Lightweight physics: gravity + capsule-vs-AABB collision resolution against
// the map's static box colliders. Good enough for an arcade hide & seek game
// and cheap enough for mobile.
export class Physics {
  constructor(colliders, groundY = 0, bounds = 120) {
    this.colliders = colliders; // array of THREE.Box3
    this.groundY = groundY;
    this.bounds = bounds;
  }

  // Move an entity with position (Vector3), velocity (Vector3), radius, height.
  // Returns { grounded }.
  step(pos, vel, radius, height, dt) {
    // gravity
    vel.y -= 26 * dt;

    // horizontal move with collision (resolve per-axis)
    pos.x += vel.x * dt;
    this._resolveAxis(pos, radius, height, 'x', vel);
    pos.z += vel.z * dt;
    this._resolveAxis(pos, radius, height, 'z', vel);

    // vertical
    pos.y += vel.y * dt;
    let grounded = false;

    // ground plane
    if (pos.y <= this.groundY) { pos.y = this.groundY; vel.y = 0; grounded = true; }

    // landing on top of colliders
    for (const box of this.colliders) {
      if (pos.x + radius > box.min.x && pos.x - radius < box.max.x &&
          pos.z + radius > box.min.z && pos.z - radius < box.max.z) {
        const top = box.max.y;
        const feet = pos.y;
        if (feet <= top + 0.1 && feet >= box.min.y - 0.05 && vel.y <= 0.01) {
          // Only stand on top if we were above it
          if (this._feetWereAbove ?? true) {
            if (feet < top && feet > top - Math.max(0.6, -vel.y * dt + 0.3)) {
              pos.y = top; vel.y = 0; grounded = true;
            }
          }
        }
      }
    }
    this._feetWereAbove = true;

    // world bounds
    const b = this.bounds;
    pos.x = THREE.MathUtils.clamp(pos.x, -b, b);
    pos.z = THREE.MathUtils.clamp(pos.z, -b, b);

    return { grounded };
  }

  _resolveAxis(pos, radius, height, axis, vel) {
    for (const box of this.colliders) {
      // treat collider as solid only for the body's vertical span
      const feetY = pos.y;
      const headY = pos.y + height;
      if (headY < box.min.y || feetY > box.max.y - 0.05) continue;

      // expand box by radius (cylinder approx)
      const minX = box.min.x - radius, maxX = box.max.x + radius;
      const minZ = box.min.z - radius, maxZ = box.max.z + radius;
      if (pos.x > minX && pos.x < maxX && pos.z > minZ && pos.z < maxZ) {
        // Are we standing on top? then no horizontal push
        if (feetY >= box.max.y - 0.15) continue;
        if (axis === 'x') {
          const push = (pos.x - box.getCenter(_v).x) > 0 ? maxX : minX;
          pos.x = push; vel.x = 0;
        } else {
          const push = (pos.z - box.getCenter(_v).z) > 0 ? maxZ : minZ;
          pos.z = push; vel.z = 0;
        }
      }
    }
  }

  // Line-of-sight test between two points, blocked by colliders.
  hasLineOfSight(from, to) {
    _ray.set(from, _dir.copy(to).sub(from).normalize());
    const dist = from.distanceTo(to);
    for (const box of this.colliders) {
      const hit = _ray.ray.intersectBox(box, _hit);
      if (hit && from.distanceTo(hit) < dist - 0.5) return false;
    }
    return true;
  }
}

const _v = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _hit = new THREE.Vector3();
const _ray = new THREE.Raycaster();
