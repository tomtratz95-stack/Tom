import { describe, it, expect } from 'vitest';
import { FIXED_DT } from '../src/engine/loop';
import type { InputFrame } from '../src/engine/input';
import { NO_INPUT } from '../src/engine/input';
import { parseLevel } from '../src/game/level';
import { buildColliders } from '../src/game/collision';
import { createSimState } from '../src/game/state';
import { stepSim } from '../src/game/simulation';
import {
  BASE_SPEED,
  GRAVITY,
  JUMP_VELOCITY,
  MAX_FALL_SPEED,
  PLAYER_HALF,
  COYOTE_TIME,
} from '../src/game/constants';
import { autoPlay } from './autoplayer';
import test01 from '../src/data/levels/test-01.json';

function emptyLevel(objects: unknown[] = []) {
  return parseLevel({ version: 1, name: 't', objects, finishX: 1000 });
}

function sim(objects: unknown[] = []) {
  const level = emptyLevel(objects);
  return { level, colliders: buildColliders(level), state: createSimState(level) };
}

const JUMP: InputFrame = { hold: false, pressed: true };

describe('cube physics', () => {
  it('starts grounded at the correct height', () => {
    const { state } = sim();
    expect(state.player.onGround).toBe(true);
    expect(state.player.y).toBeCloseTo(PLAYER_HALF, 5);
    expect(state.player.alive).toBe(true);
  });

  it('auto-runs to the right at the base speed', () => {
    const { colliders, state } = sim();
    stepSim(state, colliders, NO_INPUT, FIXED_DT);
    expect(state.player.x).toBeCloseTo(BASE_SPEED * FIXED_DT, 6);
  });

  it('a jump reaches the analytic apex height and lands again', () => {
    const { colliders, state } = sim();
    let maxY = state.player.y;
    let landedAgain = false;
    for (let i = 0; i < 200; i++) {
      const input = i === 0 ? JUMP : NO_INPUT;
      stepSim(state, colliders, input, FIXED_DT);
      maxY = Math.max(maxY, state.player.y);
      if (i > 5 && state.player.onGround) {
        landedAgain = true;
        break;
      }
    }
    const analyticApex = PLAYER_HALF + (JUMP_VELOCITY * JUMP_VELOCITY) / (2 * GRAVITY);
    expect(maxY).toBeCloseTo(analyticApex, 1);
    expect(landedAgain).toBe(true);
    expect(state.player.y).toBeCloseTo(PLAYER_HALF, 2);
  });

  it('clamps to terminal fall speed', () => {
    const { colliders, state } = sim();
    // Mid-air with an absurd downward velocity: it must clamp, not run away.
    state.player.y = 6;
    state.player.vy = -1000;
    state.player.onGround = false;
    state.player.speedMult = 0;
    stepSim(state, colliders, NO_INPUT, FIXED_DT);
    expect(state.player.vy).toBeCloseTo(-MAX_FALL_SPEED, 5);
    expect(state.player.vy).toBeGreaterThanOrEqual(-MAX_FALL_SPEED - 1e-9);
  });
});

describe('collision', () => {
  it('kills the player on a spike', () => {
    const { colliders, state } = sim([{ type: 'spike', x: 3, y: 0 }]);
    state.player.x = 3;
    state.player.speedMult = 0;
    const ev = stepSim(state, colliders, NO_INPUT, FIXED_DT);
    expect(ev.died).toBe(true);
    expect(state.player.alive).toBe(false);
  });

  it('kills the player running into a wall block', () => {
    const { colliders, state } = sim([{ type: 'block', x: 10, y: 0, w: 1, h: 1 }]);
    let died = false;
    for (let i = 0; i < 400; i++) {
      const ev = stepSim(state, colliders, NO_INPUT, FIXED_DT);
      if (ev.died) {
        died = true;
        break;
      }
    }
    expect(died).toBe(true);
    expect(state.player.x).toBeGreaterThan(9);
    expect(state.player.x).toBeLessThan(10);
  });

  it('lands on top of a raised platform', () => {
    const { colliders, state } = sim([{ type: 'block', x: 5, y: 0, w: 6, h: 2 }]);
    state.player.x = 5;
    state.player.y = 6;
    state.player.onGround = false;
    state.player.speedMult = 0;
    for (let i = 0; i < 300; i++) {
      stepSim(state, colliders, NO_INPUT, FIXED_DT);
      if (state.player.onGround) break;
    }
    expect(state.player.alive).toBe(true);
    expect(state.player.onGround).toBe(true);
    // Block top is at world y = 2, player rests half above it.
    expect(state.player.y).toBeCloseTo(2 + PLAYER_HALF, 2);
  });

  it('does not die when jumping cleanly over a spike', () => {
    const { colliders, state } = sim([{ type: 'spike', x: 4, y: 0 }]);
    let died = false;
    for (let i = 0; i < 200; i++) {
      // Jump once early enough to clear the spike.
      const input = i === 20 ? JUMP : NO_INPUT;
      const ev = stepSim(state, colliders, input, FIXED_DT);
      if (ev.died) died = true;
      if (state.player.x > 6) break;
    }
    expect(died).toBe(false);
  });
});

describe('fair controls', () => {
  it('grants coyote time after leaving a ledge', () => {
    const { colliders, state } = sim();
    // Simulate having just left the ground.
    state.player.onGround = false;
    state.player.coyote = COYOTE_TIME;
    const ev = stepSim(state, colliders, JUMP, FIXED_DT);
    expect(ev.jumped).toBe(true);
    expect(state.player.vy).toBeGreaterThan(0);
  });

  it('buffers a jump pressed just before landing', () => {
    const { colliders, state } = sim();
    // Airborne, about to land next tick, press now.
    state.player.onGround = false;
    state.player.y = PLAYER_HALF + 0.01;
    state.player.vy = -5;
    stepSim(state, colliders, JUMP, FIXED_DT); // lands this tick, buffer set
    // Next tick, grounded + buffered => auto jump.
    const ev = stepSim(state, colliders, NO_INPUT, FIXED_DT);
    expect(ev.jumped).toBe(true);
  });
});

describe('determinism & level completability', () => {
  it('produces identical state for identical inputs', () => {
    const build = () => sim([{ type: 'spike', x: 4, y: 0 }]);
    const a = build();
    const b = build();
    const script = (i: number): InputFrame => (i % 37 === 0 ? JUMP : NO_INPUT);
    for (let i = 0; i < 500; i++) {
      stepSim(a.state, a.colliders, script(i), FIXED_DT);
      stepSim(b.state, b.colliders, script(i), FIXED_DT);
    }
    expect(a.state.player.x).toBe(b.state.player.x);
    expect(a.state.player.y).toBe(b.state.player.y);
    expect(a.state.player.alive).toBe(b.state.player.alive);
  });

  it('the bundled test level is beatable with fair physics', () => {
    const level = parseLevel(test01);
    const result = autoPlay(level);
    expect(result.died).toBe(false);
    expect(result.won).toBe(true);
  });
});
