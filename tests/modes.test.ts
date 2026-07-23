import { describe, it, expect } from 'vitest';
import { FIXED_DT } from '../src/engine/loop';
import type { InputFrame } from '../src/engine/input';
import { NO_INPUT } from '../src/engine/input';
import { parseLevel } from '../src/game/level';
import { buildColliders } from '../src/game/collision';
import { createSimState } from '../src/game/state';
import { stepSim } from '../src/game/simulation';
import { ORB_IMPULSE, PAD_IMPULSE, UFO_FLAP, BASE_SPEED } from '../src/game/constants';
import { platformPos } from '../src/game/collision';

const HOLD: InputFrame = { hold: true, pressed: false };
const TAP: InputFrame = { hold: false, pressed: true };

function sim(objects: unknown[] = []) {
  const level = parseLevel({ version: 1, name: 't', objects, finishX: 1000 });
  return { level, colliders: buildColliders(level), state: createSimState(level) };
}

function stepN(s: ReturnType<typeof sim>, input: InputFrame, n: number): void {
  for (let i = 0; i < n; i++) stepSim(s.state, s.colliders, input, FIXED_DT);
}

describe('game modes', () => {
  it('ship rises when held and falls when released', () => {
    const s = sim();
    s.state.player.mode = 'ship';
    s.state.player.onGround = false;
    s.state.player.y = 5;
    s.state.player.speedMult = 0;
    stepN(s, HOLD, 30);
    const yUp = s.state.player.y;
    expect(yUp).toBeGreaterThan(5);
    stepN(s, NO_INPUT, 90);
    expect(s.state.player.y).toBeLessThan(yUp);
  });

  it('ufo flaps upward on a tap', () => {
    const s = sim();
    s.state.player.mode = 'ufo';
    s.state.player.onGround = false;
    s.state.player.y = 6;
    s.state.player.speedMult = 0;
    stepSim(s.state, s.colliders, TAP, FIXED_DT);
    expect(s.state.player.vy).toBeGreaterThan(0);
    expect(s.state.player.vy).toBeCloseTo(UFO_FLAP, 0);
  });

  it('ball flips gravity on a grounded tap', () => {
    const s = sim();
    s.state.player.mode = 'ball';
    expect(s.state.player.gravityDir).toBe(1);
    stepSim(s.state, s.colliders, TAP, FIXED_DT);
    expect(s.state.player.gravityDir).toBe(-1);
    expect(s.state.player.onGround).toBe(false);
  });

  it('wave glides diagonally with hold direction', () => {
    const s = sim();
    s.state.player.mode = 'wave';
    s.state.player.onGround = false;
    s.state.player.y = 5;
    s.state.player.speedMult = 1;
    stepSim(s.state, s.colliders, HOLD, FIXED_DT);
    expect(s.state.player.vy).toBeCloseTo(BASE_SPEED, 5);
    stepSim(s.state, s.colliders, NO_INPUT, FIXED_DT);
    expect(s.state.player.vy).toBeCloseTo(-BASE_SPEED, 5);
  });
});

describe('portals', () => {
  it('mode portal switches the active mode', () => {
    const s = sim([{ type: 'portal', x: 5, y: 0, kind: 'mode', value: 'ship' }]);
    s.state.player.x = 5;
    s.state.player.speedMult = 0;
    stepSim(s.state, s.colliders, NO_INPUT, FIXED_DT);
    expect(s.state.player.mode).toBe('ship');
  });

  it('gravity portal flips gravity direction', () => {
    const s = sim([{ type: 'portal', x: 5, y: 0, kind: 'gravity', value: 'flipped' }]);
    s.state.player.x = 5;
    s.state.player.speedMult = 0;
    stepSim(s.state, s.colliders, NO_INPUT, FIXED_DT);
    expect(s.state.player.gravityDir).toBe(-1);
  });

  it('speed portal changes the speed multiplier', () => {
    const s = sim([{ type: 'portal', x: 5, y: 0, kind: 'speed', value: 1.6 }]);
    s.state.player.x = 5;
    s.state.player.speedMult = 0;
    stepSim(s.state, s.colliders, NO_INPUT, FIXED_DT);
    expect(s.state.player.speedMult).toBeCloseTo(1.6, 5);
  });
});

describe('pads and orbs', () => {
  it('a pad fires automatically on contact', () => {
    const s = sim([{ type: 'pad', x: 5, y: 0, power: 'yellow' }]);
    s.state.player.x = 5;
    s.state.player.speedMult = 0;
    stepSim(s.state, s.colliders, NO_INPUT, FIXED_DT);
    expect(s.state.player.vy).toBeCloseTo(PAD_IMPULSE.yellow, 5);
    expect(s.state.usedTriggers.size).toBe(1);
  });

  it('a pad only fires once', () => {
    const s = sim([{ type: 'pad', x: 5, y: 0, power: 'yellow' }]);
    s.state.player.x = 5;
    s.state.player.speedMult = 0;
    stepSim(s.state, s.colliders, NO_INPUT, FIXED_DT);
    stepSim(s.state, s.colliders, NO_INPUT, FIXED_DT);
    // Second tick must not re-set the velocity to the full impulse.
    expect(s.state.player.vy).toBeLessThan(PAD_IMPULSE.yellow);
  });

  it('a platform ping-pongs along its path', () => {
    const meta = { path: [[10, 2] as [number, number], [10, 6] as [number, number]], period: 2, w: 3, h: 1 };
    expect(platformPos(meta, 0).y).toBeCloseTo(2, 5); // start
    expect(platformPos(meta, 1).y).toBeCloseTo(4, 5); // halfway through the forward pass
    expect(platformPos(meta, 2).y).toBeCloseTo(6, 5); // forward pass complete
    expect(platformPos(meta, 4).y).toBeCloseTo(2, 5); // full ping-pong (2*period)
  });

  it('a moving platform carries the rider vertically', () => {
    const s = sim([{ type: 'platform', x: 10, y: 2, w: 4, h: 1, path: [[10, 2], [10, 6]], period: 3 }]);
    // Drop the player onto the platform top (world y = 2 + 1 = 3).
    s.state.player.x = 10;
    s.state.player.y = 5;
    s.state.player.onGround = false;
    s.state.player.speedMult = 0;
    for (let i = 0; i < 400; i++) {
      stepSim(s.state, s.colliders, NO_INPUT, FIXED_DT);
      if (s.state.player.onGround) break;
    }
    expect(s.state.player.alive).toBe(true);
    expect(s.state.player.onGround).toBe(true);
    const yLanded = s.state.player.y;
    // Ride the rising platform for a while; the player should be lifted.
    for (let i = 0; i < 200; i++) stepSim(s.state, s.colliders, NO_INPUT, FIXED_DT);
    expect(s.state.player.alive).toBe(true);
    expect(s.state.player.y).toBeGreaterThan(yLanded);
  });

  it('an orb only fires when tapped', () => {
    const s = sim([{ type: 'orb', x: 5, y: 0, power: 'yellow' }]);
    s.state.player.x = 5;
    s.state.player.y = 0.5;
    s.state.player.onGround = false;
    s.state.player.speedMult = 0;
    // No tap: no boost.
    stepSim(s.state, s.colliders, NO_INPUT, FIXED_DT);
    expect(s.state.player.vy).toBeLessThan(1);
    // Tap: full boost.
    stepSim(s.state, s.colliders, TAP, FIXED_DT);
    expect(s.state.player.vy).toBeCloseTo(ORB_IMPULSE.yellow, 0);
  });
});
