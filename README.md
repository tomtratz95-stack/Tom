# RhythmForge

A rhythm-based auto-runner in the spirit of *Geometry Dash* — built to be
**fairer, more moddable and more accessible** than the original. TypeScript +
Vite, HTML5 Canvas 2D, Web Audio API. No heavy engine.

> **Status:** built milestone by milestone. **M1–M4 complete** — deterministic
> game loop, all five modes (cube/ship/ball/UFO/wave), portals/pads/orbs,
> moving platforms, Web-Audio music sync with a procedural chiptune, a Practice
> mode with checkpoints, an in-browser **level editor** with a waveform timeline
> and BPM auto-beatmapping, plus **ghost replays**, a **death heatmap** and
> **adaptive practice**. M5 (accessibility & sharing polish) follows.

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests (physics, collision, parser)
npm run build      # type-check + production build into dist/
```

## Controls

| Action | Input |
| --- | --- |
| Jump / hold / flap | **Space**, **↑**, **W**, click, tap, or gamepad **A** |
| Toggle hitbox overlay | **H** |
| Toggle death heatmap | **J** |
| Mute music | **M** |
| Place checkpoint (Practice) | **Z** |
| Remove last checkpoint (Practice) | **X** |
| Back to menu | **Esc** |

The goal: auto-run to the end of the level without touching a **spike** or the
side of a **block**. Landing on top of a block is safe.

### Modes & objects

The single input does different things per mode, switched by **portals**:

- **Cube** — tap to jump. **Ship** — hold to thrust. **Ball** — tap to flip
  gravity. **UFO** — tap to flap. **Wave** — hold to climb at 45°, release to
  dive.
- **Portals** change mode, flip gravity, or change speed. **Pads** launch you
  automatically on contact; **orbs** launch you when you tap while touching
  them. **Moving platforms** carry you along a path.

**Practice mode** (toggle in the menu) lets you drop checkpoints so you can
rehearse hard sections; death respawns at the last checkpoint. With
**adaptive practice**, checkpoints are also dropped automatically just before
the spots where you've historically died the most.

### Ghosts, heatmap & progress

- **Ghost replays** — your best run per level is recorded (one byte per physics
  tick; deterministic, so it replays exactly) and runs alongside you as a
  translucent ghost.
- **Death heatmap** — every death location is aggregated per level; press **J**
  to overlay the danger zones (brighter = deadlier).
- **Progress** (best %, completion, attempts) is saved to `localStorage`.

## Why it feels fair

The controls are tuned so mistakes feel like *your* mistakes, not the game's:

- **Smaller hitbox than the sprite** — near-misses don't kill you.
- **Coyote time** — you can still jump for a few frames after leaving a ledge.
- **Input buffering** — a jump pressed just before landing still fires.
- **240 Hz fixed-timestep physics**, decoupled from rendering and fully
  deterministic (same inputs → same run, which powers replays later).

## Architecture

```
src/
  engine/   loop (fixed timestep), input (keyboard/gamepad/touch), math, pool
  game/     level format + parser, constants, sim state, deterministic step,
            collision, world (play session)
  ui/       camera, renderer, hud, overlay, palettes
  data/     levels/*.json  (levels are pure data — no hard-coded levels)
tests/      physics, collision and parser unit tests + a beatability oracle
```

The simulation (`src/game/simulation.ts`) is a **pure function** of
`(state, colliders, input, dt)`. Rendering only ever reads from it.

## Level editor

Open it from the menu (**✎ Level Editor**). It edits the same JSON format the
game plays.

- **Place** tool: pick an object type (and its params — block size, portal
  kind/mode, pad/orb colour) and click on the grid. Everything snaps to cells.
- **Select** tool: click to select, **Shift+click** to multi-select, drag an
  empty area for a **marquee**, drag a selection to move it. Arrow keys nudge.
- **Undo/Redo** (Ctrl+Z / Ctrl+Shift+Z), **Copy/Paste** (Ctrl+C / Ctrl+V),
  **Delete**, **Select All** (Ctrl+A).
- **Waveform timeline** (bottom): the whole track with beat gridlines and a
  viewport box. Click/drag to scrub through the song. Object positions show as
  ticks so you can line them up with the music.
- **Music**: set the BPM, **Detect** it from the loaded audio (onset
  autocorrelation), and **Snap→Beat** to lock selected obstacles onto beats.
- **Test** plays your level instantly; **Save** stores it in the browser
  (it then appears in the menu); **Export** downloads the JSON.

## Level format (v1)

Levels are plain JSON. Coordinates are in **grid cells**; world **X** runs
right (the auto-run direction), world **Y** runs **up**, and the ground plane
is `Y = 0`. An object's `(x, y)` is the center-X / base-Y of its cell.

```jsonc
{
  "version": 1,
  "name": "First Steps",
  "bpm": 128,
  "audio": "synth:chiptune-a",   // built-in synth id, or an audio URL
  "speed": 1,                     // base speed multiplier
  "startMode": "cube",
  "finishX": 62,                  // optional; auto-derived if omitted
  "objects": [
    { "type": "block", "x": 22, "y": 0, "w": 1, "h": 1 },
    { "type": "spike", "x": 11, "y": 0 }
  ]
}
```

Object types: `block`, `spike`, `platform`, `portal` (`mode`/`gravity`/`speed`),
`pad`, `orb`. The parser validates every field and rejects malformed levels
with a clear error. Portals/pads/orbs and the non-cube modes become active in
M2.

## License

MIT.
