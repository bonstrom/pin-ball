# Issue 03: Table toys (spinners, saucers, moving targets)

Wave 1. Needs: 01. Parallel with: 02, 04, 05, 06, 07. Blocks: 08, 10.
Design and rules: `plans/pinball-upgrade.md`. Seams: Phase Summary of `01-foundation.md`.

Three new element types. This issue builds the mechanics and proves them on **Cider's table
only**. Placing toys on the other tables is issue 08.

Status: Not started   <!-- Not started | In progress | Complete -->

**Spinner**
- [ ] `src/table.ts`: `SpinnerSpec { x, y, angle, width }`; a sensor across a lane. Fill
      `Layout.spinners`.
- [ ] New `src/toys.ts` (a `Feature`): when a ball crosses a spinner, it spins for a number of
      turns proportional to the ball's speed (cap 12); each half-turn scores
      `POINTS.spinner = 20` and emits `spinner`. The ball is not slowed.
- [ ] `src/render/toys.ts`: draw the spinner as a flat plate that visibly flips while spinning.

**Saucer**
- [ ] `SaucerSpec { x, y, r, kick: {x, y} }`; a sensor hole. A ball slower than 14 px/frame that
      enters is captured: held at the centre (static), scores `POINTS.saucer = 300`, emits
      `saucer`, and after 900 ms is kicked out with `kick`. A faster ball rolls over it.
- [ ] Expose `world.capture(ball, at, holdMs, release)` as a reusable helper: issue 10's balloon
      uses the same hold-and-release. A captured ball is skipped by the door pull and gets its
      ball saver extended by the hold time.
- [ ] Draw the saucer as a dimple with a rim that glows while it holds a ball.

**Moving target**
- [ ] `MoverSpec { path: Point[], periodMs, w, h }`; a kinematic body sliding back and forth
      along `path`. Hit: `POINTS.mover = 400`, emits `mover`, flashes, and is immune for 300 ms.
      It must never push a ball through a wall: move it with `Body.setPosition` plus
      `setVelocity` each substep and keep its path 30 px clear of walls (checked by test).
- [ ] Draw it with the level's pony symbol on it.

**Shared**
- [ ] Record hits in per-level counters other issues read: `world.shots.spinner[id]`,
      `world.shots.saucer[id]`, `world.shots.mover[id]`.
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
