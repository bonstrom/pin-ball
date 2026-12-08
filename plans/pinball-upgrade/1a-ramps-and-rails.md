# Issue 1a: Ramps and rails (the second layer)

| | |
| --- | --- |
| Wave | 1 |
| Start when | 0a and 0b are merged |
| Runs beside | 1b, 1c, 1d, 1e, 1f |
| Unblocks | 2a |

Design and rules: `plans/pinball-upgrade.md`. Seams: Phase Summary of `0a-foundation.md`.

A strong flipper shot into a ramp mouth lifts the ball onto a raised rail that carries it over
the lower table and drops it at the rail's end. This issue builds the mechanic and proves it on
**Buttercup's table only**. Placing ramps on the other tables is issue 2a.

Status: Complete   <!-- Not started | In progress | Complete -->

**Seams to use (built by issue 0a; do not open up the shared files another way)**
- Register with one line in `src/features/index.ts` and one in `src/render/index.ts`; new events are one line each in `GameEvent`, sounds in `SOUNDS`, points in `POINTS`, dev settings in `src/dev.ts`.
- `RampSpec` and `Layout.ramps` are already defined in `src/table.ts`. If the type lacks something, add an optional field and record it.
- Build bodies with `world.addBody` (removed on a level change). A ball on the rail has `ball.layer = 'upper'` and the mask `RAIL | SENSOR_UPPER`; the exit sensor is in `SENSOR_UPPER`.
- Matter's gravity is global: cancel it and push along the path in `onSubstep`.
- A completed ramp is `world.score('ramp')`, `world.shot('ramp', id)` and `world.emit('ramp')`.
- The ramp mouth is static: draw it in the `backdrop` hook. Rails and upper-layer balls go in `overBall`, the balls with `kit.drawBall` (the core does not draw upper-layer balls).
- Drawing goes in hooks and uses `frame.kit` (text, glow, card, popup, burst) and colours from `frame.theme`; a colour literal that must not change in dark mode gets `// mode-independent`.

- [x] `src/table.ts`: use `RampSpec` from issue 0a: `entry` (a mouth segment and the direction the ball
      must travel through it), `minSpeed` to get up, `path` (polyline of the rail centre line),
      `exit` (point and velocity the ball leaves with), optional `id`. Fill `Layout.ramps`.
- [x] New `src/ramps.ts` (a `Feature`): build per ramp an entry sensor, two rail walls along
      `path` in category `RAIL`, and an exit sensor. A lower-layer ball never collides with
      `RAIL`.
- [x] Entry rule: a ball crossing the entry sensor in the right direction at `minSpeed` or more
      switches to the upper layer: its mask becomes `RAIL | SENSOR_UPPER` (no table, bumpers, targets,
      flippers, bullets, door). Slower, or the wrong way: nothing happens and it rolls back.
- [x] On the rail: gravity is replaced by a gentle push along the path so the ball always
      reaches the exit; if a ball stalls for 2 s it is moved to the exit (no stuck balls).
- [x] Exit rule: at the exit sensor the ball returns to the lower layer with the exit velocity.
      Do not drop it onto a body: `layouts.test.ts` checks every exit point is clear.
- [x] Events and score: `GameEvent` `rampEnter` and `ramp` (completed). Add `POINTS.ramp = 500`
      to `src/config.ts`, awarded on completion. Record completion in a per-level counter other
      issues can read (`world.shot('ramp', id)`, read back as `world.shots.ramp[id]`).
- [x] The door pull and the final star ignore an upper-layer ball. The magic sparkle never
      enters a ramp. The ball saver and drain logic are unaffected.
- [x] `src/render/ramps.ts`: draw the ramp mouth and its lit arrow under the ball; draw the
      rails over the lower table with a soft drop shadow so they read as raised; draw an
      upper-layer ball above the rails, slightly larger with a longer shadow. Pastel, themed by
      the level palette.
- [x] `src/layouts.ts`: add one ramp to `BUTTERCUP` that starts above the left flipper's natural
      shot line, arcs over the bumpers and feeds the right inlane. Keep the layout rules at the
      top of the file (flipper area, plunger orbit and the region under the door stay clear).
- [x] `src/sound.ts`: sounds for `rampEnter` (rising glide) and `ramp` (short fanfare).
- [x] Dev setting `?ramp=1`: serves the ball at the ramp mouth with enough speed (via the dev
      table from issue 0a).
- [x] Tests in new `src/ramps.test.ts`: fast ball goes up, rides, exits at the exit point and
      scores `ramp` once; slow ball rolls back and scores nothing; ball on the rail passes over
      a bumper without scoring it; a bullet fired through the ramp mouth stays on the lower
      layer; wrong-direction entry is ignored.
- [x] Extend `src/layouts.test.ts`: every ramp's entry is reachable from a flipper (a ball
      launched from the flipper tip at full speed along the best angle enters it within the
      test's angle sweep) and every exit point is clear of bodies.
- [x] Extend `src/render.test.ts` to draw a table with a ball on the rail.

### Verification Plan
- `npx vitest run src/ramps.test.ts src/layouts.test.ts src/render.test.ts`: all pass.
- `npm test && npm run build`: green.
- `AUTOPLAY=1 MINUTES=3 npx vitest run src/autoplay.test.ts --silent=false`: Buttercup still
  reports drains/min within ±20 % of the value on `main` (the ramp did not create a drain trap);
  record both numbers.

### Phase Summary
Done on `issue/1a-ramps-and-rails`, cut from `main` at `a3cb277`.

**Verification results (2026-12-08)**
- `npx vitest run src/ramps.test.ts src/layouts.test.ts src/render.test.ts`: 3 files, 90 passed.
- `npm test`: 228 passed, 3 skipped. `npm run build`: no type errors, build succeeds.
- `npm run perf:check`: 2 passed, `BUDGET` not raised. Level 1 draws 726 calls, 20 gradients and 17
  shadow blurs (budget 703 / 20 / 16, inside the 25 % slack). Other levels gained 4 calls each
  (the `save` / `restore` around the two per-frame hooks). Buttercup now has the most bodies
  (78) and steps in 0.108 ms. Timing taken while other agents ran.
- Autoplay, the plan's command (`MINUTES=3`). On `main` (the ramp feature switched off, same
  code otherwise), Buttercup: drains/min **2.3**, ppm 1867. On this branch: drains/min **1.7**,
  ppm 4567, ramps/min 0.3. That is -26 %: fewer drains, not more, so outside ±20 % on the safe
  side. These numbers are mostly noise. Each is 5 to 7 drains. Loop (a) of the bot sets
  `game.doorOpen = true`, so every ball served after a drain is born able to pass the door
  (`createBall`). The bot then goes through the door and plays the next level for the rest of
  the run. This harness quirk is on `main` too (see open points).
- So the drain check was also run on a harness that stays on Buttercup: the same bot,
  `levelScore` held at 0 every frame and `doorOpen` left alone, 30 minutes for each of 3 seeds.
  | | drains/min (seeds 7 / 99 / 12345) | mean | ramps/min | ppm |
  | --- | --- | --- | --- | --- |
  | `main` (feature off) | 1.93 / 2.17 / 2.20 | **2.10** | 0 | 6106 / 6335 / 6344 |
  | this branch | 2.77 / 2.23 / 2.43 | **2.48 (+18 %)** | 1.83 / 1.47 / 1.77 (mean 1.69) | 5905 / 6307 / 6096 |

  The ramp is made about **1.7 times a minute** in bot play. Every ball that went up came down
  (`rampEnter` count = `ramp` count), so no ball got stuck on a rail. Where the extra drains come
  from: about a quarter of the made ramps drain through the centre within 4 s. The exit feeds the
  right inlane as designed. The bot flips as soon as the ball's y passes 735, and a ball rolling
  down the inlane guide is already there while still at x ~490, far from the flipper. The flip
  is wasted, the 18-frame cooldown follows, and the ball rolls off the flipper. A slower exit
  velocity (-0.5, 1) was tried and drained more (2.53-2.70), so the exit stays at (-1, 3).
- Flipper shot sweeps (`layouts.test.ts`, 182 shots per table). Buttercup: 16 real flipper
  shots make the ramp. Door shots went from 35 (main) to 26: some door shots now go up the ramp
  or hit the mouth. Other tables are unchanged (24 / 19 / 11 / 12 / 9). From a raised flipper
  tip at 26 px/frame, the mouth is entered from the left tip at -72..-54° and -30..-20°, and
  from the right tip at -70..-62° and -40..-32°.
- Screenshots of the built game (phone 390×844 at scale 3, desktop 1280×900): the mouth with
  its arrows and the whole rail, a ball on the rail over the left bumper, a ball on the right
  leg over the bank, and the moment the ramp is made ("RAMP +500" and sparkles at the exit).
  The rail, the ball on it and the bumper under it line up with the physics (checked against
  the body positions).

**What exists now**
- `src/ramp-geometry.ts` (pure, unit-tested):
  - `measure(points)` returns a `Measured` (`points`, `cum`, `length`).
  - `smooth(controls, spacing = 14)`: Catmull-Rom through every control point. Layouts write a
    rail as a few control points.
  - `nearest(path, p, from?, to?)` returns a `Nearest` (`seg`, `t`, `point`, `s`, `dist`,
    `tangent`), searched within a window of segments.
  - `offsetSides(points, halfWidth(i))` returns the left and right lines.
  - `unit(v)`.
  - `entryRule(spec, position, velocity)` returns an `EntryResult`: `'up' | 'slow' | 'wrong' |
    'outside'`.
- `src/ramps.ts`: the `ramps` `Feature` (registered in `src/features/index.ts`).
  - Exports `RAIL` (tuning), `UPPER_MASK` (= `RAIL | SENSOR_UPPER`) and `Ramp`
    (`spec`, `path`, `rails`, `mouth` = [a, apex, b]).
  - `rampsOf(world)`: the current table's ramps. `rampOf(ball)`: the ramp a ball rides, or null.
  - `rampGeometry(spec)`: cached per spec. `serveAtRamp(world)`: the dev serve.
  - Per ramp, built in `onBuildLevel` with `world.addBody`:
    - a V of two lower-layer walls (`wall`) behind the mouth;
    - a sensor `ramp-entry:<id>` across the mouth (category TABLE);
    - two rail walls `rail:<id>` (category RAIL), each one compound body;
    - an exit sensor `ramp-exit:<id>` (category SENSOR_UPPER) at `exit.at`.
  - Hit kinds used: `ramp-entry`, `ramp-exit`. Per-ball ride state is in a `WeakMap<Ball, …>`.
- Going up: `ball.layer = 'upper'`, mask `UPPER_MASK`, event `rampEnter`.
- Coming down: `ball.layer = 'lower'`, the saved mask restored, then the ball is placed at
  `exit.at` with `exit.velocity`. Then `world.score('ramp')`, `world.shot('ramp', id, ball)`,
  `world.emit('ramp')` and `world.flash('ramp:<id>', 800)`. Counts are read back as
  `world.shots.ramp[id]`.
- `src/render/ramps.ts`: `rampsDrawing` (registered in `src/render/index.ts`).
  - backdrop: the mouth floor and its V walls.
  - underBall: three chasing chevrons in front of the mouth, all lit while `ramp:<id>` flashes.
  - overBall:
    - the rails, from a sprite drawn once per table and canvas transform (one `drawImage` per
      frame);
    - a glow along a ramp just made;
    - "RAMP +points" with a burst at the exit;
    - balls on a rail, `kit.drawBall` at scale 1.15 and lift 14, each with its own trail.

  Colours: `theme.hud` (floor), `theme.walls` (rails, mouth walls), `theme.accent` (arrows,
  mouth floor), `theme.magic` (lane, glow), `theme.outline` (ties). There are no colour literals.
- Shared files, one entry each:
  - `GameEvent` `rampEnter` and `ramp`, with sounds in `src/sound.ts` (a rising glide, a short
    fanfare);
  - `POINTS.ramp = 500`;
  - `DEV_SETTINGS.ramp` (`?ramp=1`, after `level`, so `?level=1&ramp=1` works);
  - the `FEATURES` and `DRAWINGS` entries;
  - the autoplay column `ramps/min`.
- `BUTTERCUP` in `src/layouts.ts` gained a `ramps` entry and nothing else moved.
  - Ramp `left-ramp`: the mouth is centred at (130, 500), 60 wide, facing (-0.4, -0.92), the
    left flipper's natural shot line. `minSpeed` is 14.
  - The rail goes from the mouth up over the left bumper, along y ≈ 210 under the top lanes, and
    down the right side (x ≈ 515).
  - It exits at (472, 628) with velocity (-1, 3), into the right inlane.
  - The V walls run (102, 512) - (109, 452) - (158, 488).
  - Under the rail, visible through its clear floor: the left bumper (on purpose), the right
    deflector, and the outer end of the right bank's outer target.

**How the physics works (key decisions)**
- Entry: speed counts only along `entry.direction`, and the ball's centre must be within the
  mouth segment. A ball clipping the mouth's corner post bounces and does not go up.
- A weak shot (less than 14 along the shot line) enters the V, bounces off it and rolls back
  out below the mouth. The V is steep outside, so it is not a resting pocket (the dropped-ball
  test passes).
- On the rail the ball is guided, not left to bounce. Each substep:
  - gravity is cancelled with an opposite force;
  - the speed along the path eases to `RAIL.cruise` (10 px/frame, never below 5);
  - 30 % of the sideways offset is removed per frame.

  The rail walls are a backstop. The ride takes about 1.4 s (86-92 frames). Entries tried across
  the whole mouth, skewed ±0.4, at speeds 15 to 28 all went up and came down, and none moved
  backwards. The rail starts as wide as the mouth and narrows over 90 px (`RAIL.funnel`).
- Exit: through the exit sensor, or on reaching the path's end (a fallback). A ball that has not
  moved on for 2 s is moved to the exit, and that counts as made.
- `World.updateGate` adds GATE to every ball's mask once a frame. `onStep` (which runs after it)
  puts a riding ball's mask back to exactly `UPPER_MASK`.
- Door: if the door opened during the ride, the ball's DOOR bit is cleared when it comes down.
  Otherwise the saved mask is kept.
- Upper-layer balls touch nothing on the table: no table walls, bumpers, targets, rollovers,
  flippers, bullets, door, door sensor, final star or drain. The door pull already skips them
  (core).
- The ball saver and drains are unaffected. A ball on a rail counts as "another ball on the
  table", so a drain beside it only removes the drained ball (tested).
- Per ball: two balls on one rail (tested), a ball riding while another drains (tested), a level
  change while riding (tested).

**Departures from the issue text**
- `RampSpec.id` is required (decided in 0a). `RampSpec` gained no fields. The mouth's V walls
  are derived from `entry` (`RAIL.mouthDepth` 52), not written in the layout.
- The V of lower-layer walls behind the mouth is not in the issue. Without it, a weak shot would
  carry on under the rail instead of rolling back.
- The exit sensor has a path-end fallback. A stalled ball moved to the exit counts as a made
  ramp.
- `layouts.test.ts` has the reachability test as asked (a sweep from the flipper tip at full
  speed) plus a real flipper-shot sweep. The exit-clear test checks only bodies a lower-layer
  ball collides with.
- An existing test changed: `features.test.ts` "none are registered yet" (`FEATURES` is `[]`)
  had to go, because this issue registers a feature. It is now "every registered feature is a
  hook object, listed once". The other wave-1 issues will hit the same test.
- `src/autoplay.test.ts`:
  - loop (a) now calls `w.takeEvents()` every frame to count `ramp` events (events are for
    sound only, so nothing else changes);
  - `Run.ramps?` added;
  - one `COLUMNS` entry.
- A per-frame "RAMP +points" popup and a burst were added (not asked for).

**Open points for later issues**
- Autoplay harness, for 5a and 2a: loop (a) sets `game.doorOpen = true` to "keep the door
  shut", but `createBall` then makes every ball served after a drain door-passable. The bot
  soon leaves the level it is meant to measure, so ramps/min and drains/min per table are
  unreliable. Holding `levelScore` at 0 instead (as `scripts/perf.mjs` does) fixes it. Issue 2a
  needs this for "at least one ramp completion per table".
- The bot flips too early for a ball coming down an inlane. That costs drains after ramps
  (above) and will look the same for any ramp that feeds an inlane.
- 2a:
  - write rails as `smooth([...control points])`;
  - aim `entry.direction` along a flipper's natural shot (the layouts test prints which shots
    make each ramp);
  - keep `exit.at` clear (tested) and above an inlane;
  - rails may cross or pass over anything except the flippers, door and HUD;
  - the nearest-point search is windowed, so a rail may cross itself;
  - two crossing ramps work, because each ride follows only its own rail.
- 3a: missions read `world.shots.ramp[id]`, or `onShot(world, 'ramp', id, ball)`. 1d: combos can
  count `ramp` shots. 1c: a ball on a rail is live, so `multiballActive` logic needs nothing
  special.
- 4a: check the rail floor (`theme.hud` at 55 %) in dark mode. It should read as clear plastic
  over a dark table.
