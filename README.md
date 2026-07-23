# RhythmForge

A rhythm-based auto-runner in the spirit of *Geometry Dash* — built to be
**fairer, more moddable and more accessible** than the original. TypeScript +
Vite, HTML5 Canvas 2D, Web Audio API. No heavy engine.

> **Status: feature-complete (M1–M5).** Deterministic game loop, all five modes
> (cube/ship/ball/UFO/wave), portals/pads/orbs, moving platforms, Web-Audio
> music sync with a procedural chiptune, a Practice mode with checkpoints, an
> in-browser **level editor** with a waveform timeline and BPM auto-beatmapping,
> **ghost replays**, a **death heatmap**, **adaptive practice**, full
> **accessibility** options, level **sharing** via code/URL, and particle/trail
> polish.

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

The **⚙ Settings** menu (and the in-game keys) toggle the accessibility and
audio options below; everything is saved to your browser.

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

### Accessibility

- **Colorblind & high-contrast palettes** (hazards use blue/orange, not
  red-vs-green).
- **Reduce Motion** — turns off screen shake and death flashes.
- **Hitbox overlay** (**H**) shows the real, fair collision boxes.
- **Practice slow-motion** — run Practice at 75 / 50 / 25 % speed to learn a
  section, with no effect on physics fairness (the timestep is unchanged).
- **Audio-latency calibration** — a tap-to-beat test estimates your output
  latency and shifts song sync to match what you hear.

### Sharing

Any level (built-in or one you made in the editor) can be shared: **🔗 Share**
in the editor produces a URL with the whole level encoded in the hash. Opening
that URL launches straight into the level; **⬇ Import Level** in the menu takes
a pasted code or URL. Levels are validated on import, so a corrupt code fails
cleanly.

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
  engine/   loop (fixed timestep), input (keyboard/gamepad/touch), audio
            (clock + procedural chiptune), particles (pooled), math, pool
  game/     level format + parser, constants, sim state, deterministic step,
            collision, world (play session), replay, adaptive, storage,
            settings, share
  editor/   editor core (history, grid, beatmap) + canvas/DOM controller
  ui/       camera, renderer, hud, overlay, palettes, calibration
  data/     levels/*.json  (levels are pure data — no hard-coded levels)
tests/      physics, collision, parser, modes, editor, replay & share tests
            + a deterministic beatability oracle
```

The simulation (`src/game/simulation.ts`) is a **pure function** of
`(state, colliders, input, dt)` — deterministic, decoupled from rendering, and
the foundation for both the tests and ghost replays. Particles and transient
hitboxes are **object-pooled** to keep steady-state play allocation-free.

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

### Object types

| Type | Fields | Meaning |
| --- | --- | --- |
| `block` | `w`, `h` (default 1) | Solid. Safe to land on top; lethal on the side/underside. |
| `spike` | `dir` 0–3 (visual) | Lethal on contact. Hitbox is smaller than the drawn triangle. |
| `platform` | `w`, `h`, `path` `[[x,y],…]`, `period` | Solid that ping-pongs along `path` over `period` seconds and carries its rider. |
| `portal` | `kind` + `value` | `mode`→`cube/ship/ball/ufo/wave`, `gravity`→`normal/flipped`, `speed`→number. Fires once. |
| `pad` | `power` `yellow/pink/blue/red` | Auto-launch on contact (`blue` also flips gravity). |
| `orb` | `power` `yellow/pink/blue/red/green` | Launch when you tap while touching it (`blue` flips gravity). |

Top-level fields: `version` (1), `name`, `bpm`, `audio`, `speed`, `startMode`,
optional `author`, `beatOffset` and `finishX`. The parser validates every field
and rejects malformed levels with a clear `LevelParseError`.

## Testing

`npm test` runs the [Vitest](https://vitest.dev) suite (71 tests): jump-arc and
terminal-velocity physics, all collision cases, every mode and trigger, moving
platforms, the level parser (valid + invalid), editor operations, undo/redo,
BPM detection, replay determinism, adaptive-checkpoint clustering and share
round-trips. A deterministic auto-player also proves the bundled level is
beatable, guarding against physics regressions.

## License

MIT.
