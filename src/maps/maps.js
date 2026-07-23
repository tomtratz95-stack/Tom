import * as THREE from 'three';
import { MapBuilder } from './MapBuilder.js';

// Each map is a factory returning a populated MapBuilder plus ambience settings.
// Maps are large, colourful and packed with hiding spots & camo surfaces.

export const MAPS = {
  city: {
    id: 'city', name: 'Futuristische Stadt', icon: '🌆',
    desc: 'Neonbeleuchtete Wolkenkratzer, Fahrzeuge und Baustellen.',
    ambience: { sky: 0x241a52, fog: 0x2e2262, sunColor: 0xffd9a0, sunIntensity: 2.0, hemiSky: 0xff9ee0, hemiGround: 0x3a2a5a, exposure: 1.25 },
    build: buildCity,
  },
  factory: {
    id: 'factory', name: 'Roboter-Fabrik', icon: '🏭',
    desc: 'Maschinen, Förderbänder und kalte Metallwände.',
    ambience: { sky: 0x0d1420, fog: 0x121a28, sunColor: 0xcfe4ff, sunIntensity: 1.7, hemiSky: 0x9fc0ff, hemiGround: 0x1a2230, exposure: 1.0 },
    build: buildFactory,
  },
  jungle: {
    id: 'jungle', name: 'Dschungel-Labor', icon: '🌿',
    desc: 'Dichte Pflanzen, Forschungsstation und Wasserbecken.',
    ambience: { sky: 0x0c2416, fog: 0x14361f, sunColor: 0xfff2c0, sunIntensity: 2.0, hemiSky: 0xa8ffbf, hemiGround: 0x123018, exposure: 1.1 },
    build: buildJungle,
  },
};

function ringSpawns(mb, count, radius) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    mb.spawn(Math.cos(a) * radius, Math.sin(a) * radius);
  }
}

// ---------------- FUTURISTIC CITY ----------------
function buildCity(scene) {
  const mb = new MapBuilder(scene);
  mb.ground(240, 0x2b2f45, { metal: 0.2, rough: 0.85 });
  // road grid
  for (let i = -80; i <= 80; i += 40) {
    mb.box(i, 0.02, 0, 8, 0.04, 200, 0x1a1c2b, { noCollide: true, cast: false });
    mb.box(0, 0.02, i, 200, 0.04, 8, 0x1a1c2b, { noCollide: true, cast: false });
  }

  const buildingColors = [0x3a4a7a, 0x5a3a6a, 0x2a5a6a, 0x6a4a3a, 0x40406a];
  const neon = [0x35f0c8, 0xff5ec7, 0xffd23f, 0x5aa9ff, 0xff5b6e];
  let ni = 0;
  for (let gx = -2; gx <= 2; gx++) {
    for (let gz = -2; gz <= 2; gz++) {
      if (gx === 0 && gz === 0) continue;
      const x = gx * 34 + (Math.random()-0.5)*4;
      const z = gz * 34 + (Math.random()-0.5)*4;
      const h = 12 + Math.random() * 34;
      const w = 12 + Math.random() * 8;
      const col = buildingColors[(gx+gz+10) % buildingColors.length];
      mb.box(x, h/2, z, w, h, w, col, { metal: 0.4, rough: 0.5 });
      // neon trim
      const nc = neon[ni++ % neon.length];
      mb.glowBox(x, h*0.7, z + w/2 + 0.1, w*0.8, 0.6, 0.2, nc, 1.8);
      mb.glowBox(x + w/2 + 0.1, h*0.4, z, 0.2, 0.6, w*0.8, nc, 1.4);
      mb.light(x, h + 2, z, nc, 1.2, 30);
      // rooftop hide spot
      mb.hide(x, z, h);
    }
  }

  // vehicles (hover cars) — good ground-level hiding spots
  const carCols = [0xff5b6e, 0x35f0c8, 0xffd23f, 0x5aa9ff, 0xffffff];
  for (let i = 0; i < 14; i++) {
    const x = (Math.random()-0.5)*150, z = (Math.random()-0.5)*150;
    const c = carCols[i % carCols.length];
    const body = mb.box(x, 1.1, z, 4.2, 1.1, 2, c, { metal: 0.6, rough: 0.3, hide: true, rotY: Math.random()*Math.PI });
    mb.box(x, 1.9, z, 2.4, 0.9, 1.8, 0x223, { metal: 0.2, rough: 0.2, transparent: true, opacity: 0.55, noSurface: true, rotY: body.rotation.y });
    mb.animateProp(body, { bob: 0.12, bobSpeed: 1.5 });
  }

  // construction site crates & barriers
  for (let i = 0; i < 24; i++) {
    const x = (Math.random()-0.5)*160, z = (Math.random()-0.5)*160;
    const s = 1.5 + Math.random()*1.5;
    mb.box(x, s/2, z, s, s, s, i%3? 0xd6a24a : 0x8a93a6, { metal: 0.3, rough: 0.7, hide: true });
  }
  // barrier strips
  for (let i = 0; i < 10; i++) {
    const x = (Math.random()-0.5)*150, z = (Math.random()-0.5)*150;
    mb.box(x, 0.6, z, 5, 1.2, 0.5, 0xffb020, { emissive: 0xffb020, emissiveI: 0.3, hide: true, rotY: Math.random()*Math.PI });
  }

  ringSpawns(mb, 16, 10);
  mb.fx = { weather: 'rain', particleColor: 0x9fd6ff };
  return mb;
}

// ---------------- ROBOT FACTORY ----------------
function buildFactory(scene) {
  const mb = new MapBuilder(scene);
  mb.ground(200, 0x2f3540, { metal: 0.6, rough: 0.5 });
  // grid floor lines
  for (let i = -80; i <= 80; i += 16) {
    mb.box(i, 0.03, 0, 0.2, 0.05, 180, 0x151a22, { noCollide: true, cast: false });
    mb.box(0, 0.03, i, 180, 0.05, 0.2, 0x151a22, { noCollide: true, cast: false });
  }

  // Outer metal walls
  const wallH = 18;
  for (const [x, z, w, d] of [[0,-70,180,3],[0,70,180,3],[-70,0,3,140],[70,0,3,140]]) {
    mb.box(x, wallH/2, z, w, wallH, d, 0x3a4250, { metal: 0.7, rough: 0.4 });
  }

  // Machines — big blocky units with glowing cores
  const machineCol = [0x4a5260, 0x556070, 0x3f4856];
  for (let i = 0; i < 16; i++) {
    const x = (Math.random()-0.5)*120, z = (Math.random()-0.5)*110;
    const w = 4 + Math.random()*4, h = 4 + Math.random()*5, d = 4 + Math.random()*4;
    mb.box(x, h/2, z, w, h, d, machineCol[i%3], { metal: 0.8, rough: 0.35, hide: true });
    const core = mb.glowBox(x, h*0.6, z + d/2 + 0.06, w*0.4, 1, 0.2, i%2?0xff8020:0x35f0c8, 2);
    mb.light(x, h*0.6, z + d/2 + 1, i%2?0xff8020:0x35f0c8, 1, 14);
    // rotating gear on top
    const gear = mb.cylinder(x, h + 0.4, z, 1.4, 1.4, 0.4, 0x2a3038, { metal: 0.9, rough: 0.4, seg: 8, noCollide: true, noSurface: true });
    mb.animateProp(gear, { spin: 0.8 * (i%2?1:-1) });
  }

  // Conveyor belts — long low platforms with moving-look striping
  for (let i = 0; i < 6; i++) {
    const x = (Math.random()-0.5)*90, z = (Math.random()-0.5)*90;
    const len = 12 + Math.random()*10;
    const rotY = Math.random()<0.5 ? 0 : Math.PI/2;
    mb.box(x, 1, z, rotY? 3: len, 0.8, rotY? len: 3, 0x22262e, { metal: 0.7, rough: 0.5, hide: true, rotY });
    mb.box(x, 1.5, z, rotY? 2.6: len*0.9, 0.2, rotY? len*0.9: 2.6, 0x3a3f48, { metal: 0.4, noSurface:true, rotY });
    // crates on belt
    for (let k = 0; k < 3; k++) {
      const off = (k-1) * (len/3.5);
      const cx = rotY? x : x + off;
      const cz = rotY? z + off : z;
      mb.box(cx, 2, cz, 1.3, 1.3, 1.3, 0xc9973f, { rough: 0.7, hide: true });
    }
  }

  // Storage racks / metal walls to hide behind
  for (let i = 0; i < 10; i++) {
    const x = (Math.random()-0.5)*120, z = (Math.random()-0.5)*100;
    mb.box(x, 3, z, 6, 6, 1, 0x50596a, { metal: 0.7, rough: 0.4, hide: true, rotY: Math.random()*Math.PI });
  }

  // hazard barrels
  for (let i = 0; i < 18; i++) {
    const x = (Math.random()-0.5)*120, z = (Math.random()-0.5)*100;
    mb.cylinder(x, 1, z, 0.7, 0.7, 2, i%2?0xff7020:0xffd23f, { metal: 0.5, rough: 0.4, hide: true });
  }

  // overhead lights
  for (let i = -50; i <= 50; i += 25)
    for (let j = -50; j <= 50; j += 25)
      mb.light(i, 15, j, 0xcfe4ff, 0.8, 40);

  ringSpawns(mb, 16, 9);
  mb.fx = { weather: 'sparks', particleColor: 0xffcc66 };
  return mb;
}

// ---------------- JUNGLE LAB ----------------
function buildJungle(scene) {
  const mb = new MapBuilder(scene);
  mb.ground(220, 0x2d5a2a, { rough: 0.95 });
  // dirt paths
  for (let i = 0; i < 6; i++) {
    mb.box((Math.random()-0.5)*120, 0.03, (Math.random()-0.5)*120, 6, 0.05, 40, 0x6b5636, { noCollide:true, cast:false, rotY: Math.random()*Math.PI });
  }

  // Water pools (reflective-ish, non-collide, low)
  for (let i = 0; i < 4; i++) {
    const x = (Math.random()-0.5)*140, z = (Math.random()-0.5)*140;
    mb.cylinder(x, 0.05, z, 8+Math.random()*4, 8+Math.random()*4, 0.1, 0x2aa9c9, { metal:0.2, rough:0.15, emissive:0x0a4a5a, emissiveI:0.2, noCollide:true, seg: 20 });
  }

  // Trees — trunk + layered canopy (great green camo + hiding)
  for (let i = 0; i < 40; i++) {
    const x = (Math.random()-0.5)*180, z = (Math.random()-0.5)*180;
    if (Math.hypot(x,z) < 8) continue;
    const h = 5 + Math.random()*7;
    mb.cylinder(x, h/2, z, 0.5, 0.8, h, 0x5a4028, { rough: 0.9, hide: true });
    const greens = [0x2f8f3a, 0x3fbf5a, 0x267a30, 0x4fd06a];
    for (let k = 0; k < 3; k++) {
      const cy = h - 1 + k*1.4;
      mb.sphere(x + (Math.random()-0.5), cy, z + (Math.random()-0.5), 2.6 - k*0.4, greens[(i+k)%greens.length], { rough: 0.9, noCollide: true });
    }
  }

  // Bushes — dense low green hiding spots
  for (let i = 0; i < 45; i++) {
    const x = (Math.random()-0.5)*190, z = (Math.random()-0.5)*190;
    const c = [0x2f8f3a, 0x3fbf5a, 0x358a45][i%3];
    mb.sphere(x, 0.9, z, 1.3 + Math.random()*0.8, c, { rough: 0.95, hide: true });
  }

  // giant leaves / ferns
  for (let i = 0; i < 20; i++) {
    const x = (Math.random()-0.5)*170, z = (Math.random()-0.5)*170;
    const leaf = mb.box(x, 1.5, z, 0.3, 3, 1.6, 0x39a94a, { rough: 0.9, noCollide: true, hide: true, rotY: Math.random()*Math.PI });
    leaf.rotation.z = 0.4;
  }

  // Research station — clean sci-fi structures amid the green
  for (let i = 0; i < 5; i++) {
    const x = (Math.random()-0.5)*100, z = (Math.random()-0.5)*100;
    mb.box(x, 3, z, 7, 6, 7, 0xdfe6ee, { metal: 0.4, rough: 0.3, hide: true });
    mb.glowBox(x, 5, z + 3.6, 3, 1.2, 0.2, 0x35f0c8, 1.6);
    mb.light(x, 6, z, 0xaaffcc, 1, 20);
    // dome
    mb.sphere(x, 6.2, z, 2.2, 0x9fe6ff, { metal: 0.3, rough: 0.1, transparent: true, opacity: 0.5, noCollide: true, noSurface: true });
  }
  // glowing sample tubes
  for (let i = 0; i < 12; i++) {
    const x = (Math.random()-0.5)*120, z = (Math.random()-0.5)*120;
    const c = [0x35f0c8, 0xff5ec7, 0xffd23f][i%3];
    const t = mb.cylinder(x, 1.5, z, 0.5, 0.5, 3, c, { emissive: c, emissiveI: 1.2, transparent:true, opacity:0.7, rough:0.2 });
    mb.light(x, 2, z, c, 0.6, 8);
  }

  ringSpawns(mb, 16, 10);
  mb.fx = { weather: 'pollen', particleColor: 0xcfffb0 };
  return mb;
}
