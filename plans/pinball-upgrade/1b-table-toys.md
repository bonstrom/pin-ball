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

Status: Complete   <!-- Not started | In progress | Complete -->

**Seams to use (built by issue 0a; do not open up the shared files another way)**
- Register with one line in `src/features/index.ts` and one in `src/render/index.ts`; new events are one line each in `GameEvent`, sounds in `SOUNDS`, points in `POINTS`, dev settings in `src/dev.ts`.
- `SpinnerSpec`, `SaucerSpec`, `MoverSpec` (each with an `id`) and their `Layout` fields are already defined in `src/table.ts`.
- Report hits with `world.shot`: `shot('spinner', id)` on every half-turn, `shot('spinnerStart', id)` once when a spin starts (combos use this one), `shot('saucer', id)`, `shot('mover', id)`. Score with `world.score`.
- A held ball has `ball.state = 'captured'`. Do not use a static body to mean captured: the core treats `parked` balls as hidden and `captured` ones as visible.
- Move the moving target in `onSubstep`. Build bodies with `world.addBody`.
- The saucer dimple is static: draw it in the `backdrop` hook; the glow and the spinner in `underBall`.
- Drawing goes in hooks and uses `frame.kit` (text, glow, card, popup, burst) and colours from `frame.theme`; a colour literal that must not change in dark mode gets `// mode-independent`.

**Spinner**
- [x] `src/table.ts`: `SpinnerSpec { id, x, y, angle, width }`; a sensor across a lane. Fill
      `Layout.spinners`.
- [x] New `src/toys.ts` (a `Feature`): when a ball crosses a spinner, it spins for a number of
      turns proportional to the ball's speed (cap 12); each half-turn scores
      `POINTS.spinner = 20` and emits `spinner`. The ball is not slowed.
- [x] `src/render/toys.ts`: draw the spinner as a flat plate that visibly flips while spinning.

**Saucer**
- [x] `SaucerSpec { id, x, y, r, kick: {x, y} }`; a sensor hole. A ball slower than 14 px/frame that
      enters is captured: held at the centre (`state: 'captured'`), scores `POINTS.saucer = 300`, emits
      `saucer`, and after 900 ms is kicked out with `kick`. A faster ball rolls over it.
- [x] New `src/capture.ts` exporting `capture(world, ball, at, holdMs, release)` as a reusable
      helper (a function, not a new method in `src/world.ts`): issue 3b's balloon
      uses the same hold-and-release. A captured ball is skipped by the door pull and gets its
      ball saver extended by the hold time.
- [x] Draw the saucer as a dimple with a rim that glows while it holds a ball.

**Moving target**
- [x] `MoverSpec { id, path: Point[], periodMs, w, h }`; a kinematic body sliding back and forth
      along `path`. Hit: `POINTS.mover = 400`, emits `mover`, flashes, and is immune for 300 ms.
      It must never push a ball through a wall: move it with `Body.setPosition` plus
      `setVelocity` each substep and keep its path 30 px clear of walls (checked by test).
- [x] Draw it with the level's pony symbol on it.

**Shared**
- [x] Record hits with `world.shot` as listed under the seams, so other issues read
      `world.shots.spinner[id]`, `world.shots.saucer[id]`, `world.shots.mover[id]`.
- [x] `src/config.ts`: the three point values above. `src/sound.ts`: `spinner` (soft tick),
      `saucer` (drop then pop), `mover` (chime).
- [x] `src/layouts.ts`: on `CIDER` add one spinner in the right-hand lane to the top rollovers,
      one saucer in the upper left, one moving target across the middle. Keep the layout rules.
- [x] Tests in new `src/toys.test.ts`: spinner turns and points scale with speed and are
      capped; slow ball is captured and released with the kick velocity after 900 ms, fast ball
      is not; saucer with the bullet: bullet passes, no capture; mover scores once per 300 ms;
      a ball resting in the mover's path is pushed, never tunnelled (200 frames, ball stays
      inside the table).
- [x] Extend `src/layouts.test.ts`: saucer kick lands the ball in open table (not in a drain
      lane) on every layout that has one; movers keep 30 px from walls.
- [x] Extend `src/render.test.ts` to draw Cider with a held ball and a spinning spinner.

### Verification Plan
- `npx vitest run src/toys.test.ts src/layouts.test.ts src/render.test.ts`: all pass.
- `npm test && npm run build`: green.
- `AUTOPLAY=1 MINUTES=3 npx vitest run src/autoplay.test.ts --silent=false`: Cider completes
  the run with no stuck ball (points keep rising in the last minute) and drains/min within
  ±20 % of `main`; record the numbers.

### Verification result (2026-12-08, branch `issue/1b-table-toys`, start commit `a3cb277`)
Other agents were running on the machine, so no timing numbers were taken (see 0b's rules).
- `npx vitest run src/toys.test.ts src/layouts.test.ts src/render.test.ts`: 3 files, 87 tests passed
  (19 in the new `src/toys.test.ts`).
- `npm test`: 17 files passed, 2 skipped; 225 tests passed, 3 skipped (main at `a3cb277`: 193 passed,
  3 skipped). `npm run build`: passes. `npm run perf:check`: 2 passed, `BUDGET` unchanged.
- `AUTOPLAY=1 MINUTES=3 npx vitest run src/autoplay.test.ts --silent=false`, `main` (`a3cb277`)
  against this branch:

  | Level | ppm main / 1b | drains/min main / 1b | door entries main / 1b | avg s to door main / 1b |
  | --- | --- | --- | --- | --- |
  | L1 Buttercup | 1867 / 1147 | 2.3 / 1.3 | 11 / 12 | 15 / 14 |
  | L2 Cider | 5860 / 4300 | 1.3 / 1.3 | 12 / 11 | 14 / 16 |
  | L3 Confetti | 36180 / 13920 | 1.7 / 1.7 | 8 / 11 | 21 / 16 |
  | L4 Crystal | 28020 / 17940 | 1.7 / 2.3 | 9 / 9 | 18 / 18 |
  | L5 Gale | 23040 / 42460 | 2.3 / 1.7 | 3 / 3 | 54 / 56 |
  | L6 Nova | 56060 / 71760 | 1.7 / 1.3 | 4 / 8 | 34 / 18 |

  Even Buttercup changes, although it has no toys: the bot's door-shut run does not stay on its
  level. It sets `game.doorOpen = true` to keep the door "shut", but a ball served while that flag
  is on is built able to pass the door (`World.createBall`), so the bot drifts through the door into
  later levels, Cider and its toys included, and every run after that diverges (the bot's random
  numbers are shared across levels). The new `mins-on-level` column shows it: in this 3-minute run
  the "L2" bot spent only 0.5 min on Cider (L1: 0.4 min on Buttercup). These numbers say little
  about Cider; the Cider-only check below does. Not fixed here, because it would change every number
  in the report.
- Cider only (a scratch copy of the bot on level 2 with `levelScore` held at 0 so the door never
  opens, 10 minutes each, three seeds, `main` against this branch):

  | Seed | ppm main / 1b | drains/min main / 1b | spins/min | half-turns/min | saucer/min | mover hits/min | longest still, frames (main / 1b) |
  | --- | --- | --- | --- | --- | --- | --- | --- |
  | 7 | 17648 / 20552 | 2.1 / 2.2 | 1.3 | 21.1 | 1.5 | 5.2 | 3 / 55 |
  | 11 | 15552 / 23268 | 2.6 / 2.4 | 1.0 | 10.7 | 2.1 | 5.0 | 4 / 55 |
  | 23 | 14420 / 21660 | 2.0 / 2.0 | 1.2 | 12.5 | 1.3 | 4.5 | 4 / 55 |

  Drains/min average 2.2 on both (within ±20 %). The game keeps playing on Cider (points in the last
  minute: 17300 / 15660 / 27500), never leaves the level, and the ball is never still for more than
  55 frames, which is the saucer's 900 ms hold. Points per minute are about 35 % higher with the
  toys; issues 2b and 5a tune the targets.
- Screenshots (built game, headless Chromium, phone 390×844 at scale 3 and desktop 1280×900):
  Cider at rest, the moving target at both ends, the spinner mid-spin (two moments), a ball held in
  the saucer, and the moving target lit after a hit. Nothing overlaps the existing elements.

### Phase Summary
**Start commit:** `a3cb277`. Three toys built as one feature and proven on Cider (level 2) only.

**Files**
- `src/toys.ts` (feature `toys`, registered in `src/features/index.ts`): builds the toys of
  `LAYOUTS[world.game.level]` in `onBuildLevel` with `world.addBody`. Per-world state is kept in a
  `WeakMap<World, Toys>` and read with `toysOf(world)` (`spinners`, `saucers`, `movers`, each with
  its `spec` and `body`). Constants `SPINNER`, `SAUCER`, `MOVER`; helpers `halfTurnsFor(speed)`,
  `moverPosition(spec, timeMs)` (pure), `holding(world, saucer)`.
  - Spinner: a static sensor `width` × 6 labelled `spinner:<id>`. A crossing adds
    `halfTurnsFor(speed)` (round(1.2 × speed), at least 1) to the spin, capped at 24 half-turns
    (12 turns) of remaining spin. It slows at 30 half-turns/s² and stops exactly on the last one.
    `onStep` scores `POINTS.spinner` per half-turn as it passes, emits `spinner` and calls
    `shot('spinner', id, ball)`. `shot('spinnerStart', id, ball)` comes once, when a resting spinner
    is set going. A 150 ms cooldown per ball or bullet. The ball is not touched (sensor).
  - Saucer: a static sensor circle of radius `r − ballRadius` (it fires when the ball's centre is
    inside the hole) labelled `saucer:<id>`. A live lower-layer ball slower than 14 px/frame is
    captured (`capture`), scores `POINTS.saucer`, emits `saucer`, flashes the label for the hold and
    calls `shot('saucer', id, ball)`. After 900 ms it gets the `kick` velocity and that saucer does
    not catch it again for 700 ms. A bullet, a faster ball, and a ball arriving while the saucer
    holds another all roll over.
  - Moving target: a static chamfered rectangle `w` × `h` labelled `mover:<id>`, moved in
    `onSubstep` with `Body.setPosition(body, p, true)` (Matter 0.20's `updateVelocity`, which sets
    the velocity from the move, the same way as the flippers) to `moverPosition(spec, time + subMs)`:
    back and forth along `path` once per `periodMs` with a cosine ease, so it never jerks. A hit
    scores `POINTS.mover`, emits `mover`, flashes the label for 300 ms and calls
    `shot('mover', id, ball)`; the target then scores nothing for 300 ms.
  - All three ignore balls on the upper layer (issue 1a) and balls that are not `live`. Bullets
    spin the spinner and score the mover (source `'bullet'`, `ball` null).
- `src/capture.ts`: `capture(world, ball, at, holdMs, release)` returns `boolean` (false if the ball
  is not live). It sets `state = 'captured'`, extends a running ball saver by `holdMs`, and pins the
  ball to `at` every substep (it eases in over about 3 frames, velocity 0). When the hold is up the
  ball is put at `at`, made `live` with zero velocity, and `release(ball)` is called (set the
  velocity there). `at` is read every substep, so a caller may move it (3b's balloon). A hold whose
  ball left play (removed, or parked by the door, a win or game over) is dropped without a release.
  `holdCaptures(world)` runs the holds; **the `toys` feature calls it in its `onSubstep`**, so any
  world built with `FEATURES` drives every capture, whoever made it. Also `capturesOf(world)` and
  `clearCaptures(world)` (called on every table build).
- `src/render/toys.ts` (drawing `toysDrawing`, registered in `src/render/index.ts`):
  - `backdrop`: the saucer dimples, with three chevrons pointing along the kick, and a faint groove
    along each mover's path.
  - `underBall`: the spinner (axle, two posts, a plate that is edge-on at rest and shows its face,
    in alternating colours with a heart, as it turns); the saucer's pulsing glow and chasing rim
    lights while it holds a ball; the moving target (a candy tile with the level's pony symbol,
    glowing when hit).
  - A new saucer capture or mover hit gets a burst and a `+points` popup (found by watching
    `world.shots`). Colours come from `frame.theme` and the kit's `WHITE`; no new colour literals.

**Registration points used:** `FEATURES` (one entry), `DRAWINGS` (one entry), `GameEvent`
(`spinner`, `saucer`, `mover`), `POINTS` (`spinner: 20`, `saucer: 300`, `mover: 400`), the sound
table (`spinner` a soft tick, `saucer` a falling note then a pop, `mover` a three-note chime), the
autoplay `COLUMNS` (two entries, see below).

**Cider's layout (`src/layouts.ts`): only additions, no existing element moved**
- Spinner `lane` at (348, 132), angle 0, width 38: at the top of the right-hand lane, above its
  rollover (lane dividers at x 324 / 372, rollover at y 147.5).
- Saucer `tree` at (112, 172), r 17, kick (6.5, 2.5): upper left, left of and above the apple-tree
  bumpers. The kick sends the ball into the tree (it usually hits bumper 1, then bumper 0).
- Mover `middle` along (140, 372) – (415, 372), period 5200 ms, 46 × 24: across the middle, between
  the bumpers (lowest edge y 328) and the banks (highest y ≈ 433). The layouts test checks that it
  stays 30 px from every wall and solid element (it comes within 32 px of bumper 3 at its right end).

**Tests**
- New `src/toys.test.ts` (19 tests, real world on Cider):
  - Spinner: half-turns scale with speed and are capped at 24; 20 points × level multiplier per
    half-turn, one `spinnerStart`; the spin lasts many frames; the crossing does not change the
    ball's speed; `onShot` gets the ball (null for a sparkle, which also spins it).
  - Saucer: a slow ball is captured (`captured`, in `ballsDrawnByCore`, settled at the centre),
    released after 900 ms (within one frame) with the kick velocity, and does not fall back in
    within 1.5 s. A fast ball and a sparkle pass. The ball saver is extended by 900 ms.
  - Saucer with several balls: a second ball at an occupied saucer rolls over and is caught once the
    saucer is free; a drain beside a held ball costs no ball and the held ball plays on; with the
    only ball held, it is released and drains normally (no hang); a held ball is dropped when another
    ball leaves through the door, and the next table starts clean. `capture()` works on any ball.
  - Mover: path and period; 400 × multiplier once per 300 ms; a ball thrown at it scores while it
    moves; a ball resting in its path (gravity off) is pushed, is never more than 3 px into it over a
    full period, and stays inside the table.
- `src/layouts.test.ts`, per level (trivially true without toys): a saucer's kick keeps the ball in
  the open table above y 640 for 45 frames after the release; movers keep 30 px from walls and solid
  elements at 60 points along their period (checked to fail at 45 px).
- `src/render.test.ts`: Cider drawn with a ball in the saucer and a second ball's spin running.

**Departures from the issue text**
- `src/features.test.ts` "none are registered yet" (`expect(FEATURES).toEqual([])`) had to change,
  because registering `toys` is exactly what it forbade. It is now "the registered features build a
  world (no hit kind handled twice)". Every wave 1 issue that registers a feature hits this line:
  keep one version at merge.
- `capture()` returns a boolean and is driven by the `toys` feature (see above). The spinner, saucer
  and mover tuning constants live in `src/toys.ts` (`SPINNER`, `SAUCER`, `MOVER`); `src/config.ts`
  only got the three point values the issue lists.
- The saucer emits its one `saucer` event on the capture; its sound is the drop and the pop together
  (there is no separate event at the kick).
- The moving target is pill-shaped (chamfered), so a ball cannot rest on top of it.
- `src/autoplay.test.ts`: two columns, `toys/min(spin,saucer,mover)` and `mins-on-level`. A small
  feature added to the bot's door-shut world counts them only while it is on its own level (one
  changed line, `new World(0, [...FEATURES, toyCounter(level, toyCount)])`, plus a `toys` member in
  `Run`). The numbers in the old columns are not changed by this.

**Open points for later issues**
- Issue 2a: add `spinners`, `saucers`, `movers` to other layouts; the layouts tests check saucer
  kicks and mover clearance on every table automatically. A mover's path must keep 30 px from
  bumpers too (the test counts every solid body). The toys ignore `ball.layer === 'upper'`.
- Issue 3b (balloon): use `capture(world, ball, at, holdMs, release)`; move `at` to lift the ball and
  set the exit velocity in `release`. It needs the `toys` feature registered (it is, in `FEATURES`).
  Cider's falling apple should not clash with the saucer at (112, 172) under the tree.
- Issue 1c (multiball): captured balls count as balls on the table, so a drain beside a held ball
  only removes the drained one. A held ball is never drained, and is released after 900 ms whatever
  happens to the others.
- Issue 1d (combos): listen to `spinnerStart`, not `spinner` (that one comes once per half-turn).
- The autoplay bot's door-shut run leaks into later levels (see the verification result); 5a should
  fix this before tuning on its numbers (e.g. hold `levelScore` at 0 instead of forcing `doorOpen`).
- A spin still running when a ball drains keeps scoring its remaining half-turns (at most about
  1.3 s); points after game over are ignored by `addPoints`.
