/**
 * Physics & feel tuning. All values are in grid units and seconds so they are
 * independent of screen resolution. Kept together and documented so the game
 * stays data-driven and predictable.
 */

/** Base horizontal auto-run speed (cells/second) at speed multiplier 1.0. */
export const BASE_SPEED = 10.4;

/** Downward gravity acceleration for grounded modes (cells/s^2). */
export const GRAVITY = 92;

/** Instantaneous upward velocity of a cube jump (cells/s). */
export const JUMP_VELOCITY = 21;

/** Terminal fall speed so long drops stay controllable (cells/s). */
export const MAX_FALL_SPEED = 34;

/** Player collision half-size. Deliberately SMALLER than the 1x1 sprite so
 *  near-misses feel fair rather than frustrating. */
export const PLAYER_HALF = 0.36;

/** Visual sprite half-size (what the player sees). */
export const SPRITE_HALF = 0.5;

/** Coyote time: jumps accepted this long AFTER leaving a ledge (seconds). */
export const COYOTE_TIME = 0.08;

/** Input buffer: a press this long BEFORE landing still triggers a jump (s). */
export const JUMP_BUFFER = 0.10;

/** Rotation speed of the cube while airborne (radians/second). */
export const CUBE_SPIN = Math.PI * 2 * 1.15;

/** Ground plane Y (world units). */
export const GROUND_Y = 0;

/** Ceiling for flipped-gravity/ship sections (world units). */
export const CEILING_Y = 12;
