import * as THREE from 'three';
import { CONFIG } from '../config.js';

// The camouflage system evaluates how well a hider blends into their
// surroundings. It samples the nearest colored surfaces from the map and
// compares them to the chameleon's current skin color.
export class Camouflage {
  constructor(surfaces) {
    this.surfaces = surfaces;
  }

  // Return the dominant surface color near a world position (weighted by
  // distance). Used both for the "scan" feature and for auto-blend hints.
  dominantColorAt(pos) {
    let r = 0, g = 0, b = 0, wsum = 0;
    for (const s of this.surfaces) {
      const d = pos.distanceTo(s.pos);
      const reach = s.r + CONFIG.camo.blendRadius;
      if (d > reach) continue;
      const w = 1 - d / reach;
      const w2 = w * w;
      r += s.color.r * w2; g += s.color.g * w2; b += s.color.b * w2; wsum += w2;
    }
    if (wsum === 0) return new THREE.Color(0.2, 0.22, 0.28);
    return new THREE.Color(r / wsum, g / wsum, b / wsum);
  }

  // 0..1 how well `color` matches the surroundings at `pos`.
  blendScore(pos, color) {
    const dom = this.dominantColorAt(pos);
    const dist = Math.sqrt(
      (color.r - dom.r) ** 2 +
      (color.g - dom.g) ** 2 +
      (color.b - dom.b) ** 2
    );
    // dist 0 -> perfect (1). scale so ~0.6 color-distance -> 0.
    return THREE.MathUtils.clamp(1 - dist / 0.62, 0, 1);
  }

  // Effective distance at which a hider becomes detectable given blend & motion.
  detectionDistance(blend, moving, standingStill) {
    const c = CONFIG.camo;
    let base = THREE.MathUtils.lerp(c.detectionBase, c.detectionMin, blend);
    if (moving) base *= c.movePenalty;
    if (standingStill && blend > 0.75) base *= 0.7; // extra bonus for holding still & well hidden
    return base;
  }
}
