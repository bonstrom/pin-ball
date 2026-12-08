# Issue 1b: Table toys (spinners, saucers, moving targets)

| | |
| --- | --- |
| Wave | 1 |
| Start when | 0a and 0b are merged |
| Runs beside | 1a, 1c, 1d, 1e, 1f |
| Unblocks | 2a, 3b |

Design and rules: `plans/pinball-upgrade.md`. Seams: Phase Summary of `0a-foundation.md`.

Three new element types. This issue builds the mechanics and proves them on **Cider's table
only**. Placing toys on the other tables is issue 2a.

Status: Not started   <!-- Not started | In progress | Complete -->

**Seams to use (built by issue 0a; do not open up the shared files another way)**
- Register with one line in `src/features/index.ts` and one in `src/render/index.ts`; new events are one line each in `GameEvent`, sounds in `SOUNDS`, points in `POINTS`, dev settings in `src/dev.ts`.
- `SpinnerSpec`, `SaucerSpec`, `MoverSpec` (each with an `id`) and their `Layout` fields are already defined in `src/table.ts`.
- Report hits with `world.shot`: `shot('spinner', id)` on every half-turn, `shot('spinnerStart', id)` once when a spin starts (combos use this one), `shot('saucer', id)`, `shot('mover', id)`. Score with `world.score`.
- A held ball has `ball.state = 'captured'`. Do not use a static body to mean captured: the core treats `parked` balls as hidden and `captured` ones as visible.
- Move the moving target in `onSubstep`. Build bodies with `world.addBody`.
- The saucer dimple is static: draw it in the `backdrop` hook; the glow and the spinner in `underBall`.
- Drawing goes in hooks and uses `frame.kit` (text, glow, card, popup, burst) and colours from `frame.theme`; a colour literal that must not change in dark mode gets `// mode-independent`.

**Spinner**
- [ ] `src/table.ts`: `SpinnerSpec { id, x, y, angle, width }`; a sensor across a lane. Fill
      `Layout.spinners`.
- [ ] New `src/toys.ts` (a `Feature`): when a ball crosses a spinner, it spins for a number of
      turns proportional to the ball's speed (cap 12); each half-turn scores
      `POINTS.spinner = 20` and emits `spinner`. The ball is not slowed.
- [ ] `src/render/toys.ts`: draw the spinner as a flat plate that visibly flips while spinning.

**Saucer**
- [ ] `SaucerSpec { id, x, y, r, kick: {x, y} }`; a sensor hole. A ball slower than 14 px/frame that
      enters is captured: held at the centre (`state: 'captured'`), scores `POINTS.saucer = 300`, emits
      `saucer`, and after 900 ms is kicked out with `kick`. A faster ball rolls over it.
- [ ] New `src/capture.ts` exporting `capture(world, ball, at, holdMs, release)` as a reusable
      helper (a function, not a new method in `src/world.ts`): issue 3b's balloon
      uses the same hold-and-release. A captured ball is skipped by the door pull and gets its
      ball saver extended by the hold time.
- [ ] Draw the saucer as a dimple with a rim that glows while it holds a ball.

**Moving target**
- [ ] `MoverSpec { id, path: Point[], periodMs, w, h }`; a kinematic body sliding back and forth
      along `path`. Hit: `POINTS.mover = 400`, emits `mover`, flashes, and is immune for 300 ms.
      It must never push a ball through a wall: move it with `Body.setPosition` plus
      `setVelocity` each substep and keep its path 30 px clear of walls (checked by test).
- [ ] Draw it with the level's pony symbol on it.

**Shared**
- [ ] Record hits with `world.shot` as listed under the seams, so other issues read
      `world.shots.spinner[id]`, `world.shots.saucer[id]`, `world.shots.mover[id]`.
- [ ] `src/config.ts`: the three point values above. `src/sound.ts`: `spinner` (soft tick),
      `saucer` (drop then pop), `mover` (chime).
- [ ] `src/layouts.ts`: on `CIDER` add one spinner in the right-hand lane to the top rollovers,
      one saucer in the upper left, one moving target across the middle. Keep the layout rules.
- [ ] Tests in new `src/toys.test.ts`: spinner turns and points scale with speed and are
      capped; slow ball is captured and released with the kick velocity after 900 ms, fast ball
      is not; saucer with the bullet: bullet passes, no capture; mover scores once per 300 ms;
      a ball resting in the mover's path is pushed, never tunnelled (200 frames, ball stays
      inside the table).
- [ ] Extend `src/layouts.test.ts`: saucer kick lands the ball in open table (not in a drain
      lane) on every layout that has one; movers keep 30 px from walls.
- [ ] Extend `src/render.test.ts` to draw Cider with a held ball and a spinning spinner.

### Verification Plan
- `npx vitest run src/toys.test.ts src/layouts.test.ts src/render.test.ts`: all pass.
- `npm test && npm run build`: green.
- `AUTOPLAY=1 MINUTES=3 npx vitest run src/autoplay.test.ts --silent=false`: Cider completes
  the run with no stuck ball (points keep rising in the last minute) and drains/min within
  ±20 % of `main`; record the numbers.

### Phase Summary
_(write when phase completes)_
