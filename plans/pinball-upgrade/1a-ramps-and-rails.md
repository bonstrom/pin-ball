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

Status: Not started   <!-- Not started | In progress | Complete -->

**Seams to use (built by issue 0a; do not open up the shared files another way)**
- Register with one line in `src/features/index.ts` and one in `src/render/index.ts`; new events are one line each in `GameEvent`, sounds in `SOUNDS`, points in `POINTS`, dev settings in `src/dev.ts`.
- `RampSpec` and `Layout.ramps` are already defined in `src/table.ts`. If the type lacks something, add an optional field and record it.
- Build bodies with `world.addBody` (removed on a level change). A ball on the rail has `ball.layer = 'upper'` and the mask `RAIL | SENSOR_UPPER`; the exit sensor is in `SENSOR_UPPER`.
- Matter's gravity is global: cancel it and push along the path in `onSubstep`.
- A completed ramp is `world.score('ramp')`, `world.shot('ramp', id)` and `world.emit('ramp')`.
- The ramp mouth is static: draw it in the `backdrop` hook. Rails and upper-layer balls go in `overBall`, the balls with `kit.drawBall` (the core does not draw upper-layer balls).
- Drawing goes in hooks and uses `frame.kit` (text, glow, card, popup, burst) and colours from `frame.theme`; a colour literal that must not change in dark mode gets `// mode-independent`.

- [ ] `src/table.ts`: use `RampSpec` from issue 0a: `entry` (a mouth segment and the direction the ball
      must travel through it), `minSpeed` to get up, `path` (polyline of the rail centre line),
      `exit` (point and velocity the ball leaves with), optional `id`. Fill `Layout.ramps`.
- [ ] New `src/ramps.ts` (a `Feature`): build per ramp an entry sensor, two rail walls along
      `path` in category `RAIL`, and an exit sensor. A lower-layer ball never collides with
      `RAIL`.
- [ ] Entry rule: a ball crossing the entry sensor in the right direction at `minSpeed` or more
      switches to the upper layer: its mask becomes `RAIL | SENSOR_UPPER` (no table, bumpers, targets,
      flippers, bullets, door). Slower, or the wrong way: nothing happens and it rolls back.
- [ ] On the rail: gravity is replaced by a gentle push along the path so the ball always
      reaches the exit; if a ball stalls for 2 s it is moved to the exit (no stuck balls).
- [ ] Exit rule: at the exit sensor the ball returns to the lower layer with the exit velocity.
      Do not drop it onto a body: `layouts.test.ts` checks every exit point is clear.
- [ ] Events and score: `GameEvent` `rampEnter` and `ramp` (completed). Add `POINTS.ramp = 500`
      to `src/config.ts`, awarded on completion. Record completion in a per-level counter other
      issues can read (`world.shot('ramp', id)`, read back as `world.shots.ramp[id]`).
- [ ] The door pull and the final star ignore an upper-layer ball. The magic sparkle never
      enters a ramp. The ball saver and drain logic are unaffected.
- [ ] `src/render/ramps.ts`: draw the ramp mouth and its lit arrow under the ball; draw the
      rails over the lower table with a soft drop shadow so they read as raised; draw an
      upper-layer ball above the rails, slightly larger with a longer shadow. Pastel, themed by
      the level palette.
- [ ] `src/layouts.ts`: add one ramp to `BUTTERCUP` that starts above the left flipper's natural
      shot line, arcs over the bumpers and feeds the right inlane. Keep the layout rules at the
      top of the file (flipper area, plunger orbit and the region under the door stay clear).
- [ ] `src/sound.ts`: sounds for `rampEnter` (rising glide) and `ramp` (short fanfare).
- [ ] Dev setting `?ramp=1`: serves the ball at the ramp mouth with enough speed (via the dev
      table from issue 0a).
- [ ] Tests in new `src/ramps.test.ts`: fast ball goes up, rides, exits at the exit point and
      scores `ramp` once; slow ball rolls back and scores nothing; ball on the rail passes over
      a bumper without scoring it; a bullet fired through the ramp mouth stays on the lower
      layer; wrong-direction entry is ignored.
- [ ] Extend `src/layouts.test.ts`: every ramp's entry is reachable from a flipper (a ball
      launched from the flipper tip at full speed along the best angle enters it within the
      test's angle sweep) and every exit point is clear of bodies.
- [ ] Extend `src/render.test.ts` to draw a table with a ball on the rail.

### Verification Plan
- `npx vitest run src/ramps.test.ts src/layouts.test.ts src/render.test.ts`: all pass.
- `npm test && npm run build`: green.
- `AUTOPLAY=1 MINUTES=3 npx vitest run src/autoplay.test.ts --silent=false`: Buttercup still
  reports drains/min within ±20 % of the value on `main` (the ramp did not create a drain trap);
  record both numbers.

### Phase Summary
_(write when phase completes)_
