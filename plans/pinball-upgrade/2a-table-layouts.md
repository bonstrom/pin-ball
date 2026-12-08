# Issue 2a: Six table layouts with ramps and toys

| | |
| --- | --- |
| Wave | 2 |
| Start when | 1a, 1b and 1d are merged (in practice: all of wave 1) |
| Runs beside | 2b |
| Unblocks | 3a, 3b |

Design and rules: `plans/pinball-upgrade.md`. Read the Phase Summaries of issues 0a, 1a, 1b and
the skill-shot table in issue 1d's summary first.

Redesign all six tables in `src/layouts.ts` so each has its own mix of ramps and toys and its
own character, with room left for the pony special that issue 3b adds. One agent does all six
tables, or elements end up on top of each other. Issue 2b runs beside it and also touches
`src/autoplay.test.ts` (one column each).

Status: Complete   <!-- Not started | In progress | Complete -->

- [x] Write the floor plan for each table as a comment block above its layout: the zones (x/y
      rectangles) used by bumpers, banks, lanes, each ramp mouth and rail, each toy, and one
      **reserved zone for the pony special** (see the list in the main plan). Copy the six
      floor plans into this issue's Phase Summary.
- [x] Buttercup (gentle): keep the ramp from issue 1a, easy to hit; one saucer; few elements.
      Leave open air across the middle for the butterflies.
- [x] Cider (orchard): keep the toys from issue 1b; add a ramp on the right that returns to the
      left inlane. Leave a clear fall line under the bumper "tree" for the apple.
- [x] Confetti (party): a spinner lane, two small moving targets, one ramp. Reserve a spot low
      on one side for the balloon and a clear column above it up to y ≈ 150.
- [x] Crystal (gems): two ramps that cross (one rail passes over the other), a saucer between
      the banks. Reserve a spot near the top centre-left for the prism.
- [x] Gale (speed): a long loop ramp around the funnel and two spinners; the funnel stays.
      Leave the mid-table open so wind has something to push.
- [x] Nova (finale): two ramps, a saucer, a spinner and a moving target. Reserve a circle of
      radius 70 in the upper middle for the star magnet, away from the final star at (300, 88).
- [x] Every table keeps the rules at the top of `src/layouts.ts` and adds: every ramp mouth is
      hittable from at least one flipper; no ramp exit or saucer kick feeds an outlane; rails
      do not hide the flippers, the door or the HUD; each table has at least one rollover
      usable as a skill-shot lane (fix any table issue 1d flagged).
- [x] Give every ramp, spinner, saucer and mover a stable `id` (`'left-ramp'`, `'top-saucer'`,
      ...) and list them per table in the Phase Summary: issue 3a's missions refer to them.
- [x] `src/layouts.test.ts`: the new rules above as tests over all six layouts, plus the
      existing playability checks (plunger launch reaches the playfield, door reachable, no
      resting pockets: a ball dropped on a grid of points always ends on a flipper, in the
      drain, in a saucer or on the plunger within 20 s).
- [x] `src/render.test.ts`: all six tables draw with a ball on each rail.

### Verification Plan
- `npx vitest run src/layouts.test.ts src/render.test.ts src/ramps.test.ts src/toys.test.ts`:
  all pass.
- `npm test && npm run build`: green.
- `AUTOPLAY=1 MINUTES=6 npx vitest run src/autoplay.test.ts --silent=false`: every table
  finishes, shows at least one ramp completion and one hit on each toy type it has (add these counts as
  columns of the bot's report; if the random bot never completes a ramp on a table in 6 minutes,
  the reachability test in `src/layouts.test.ts` is the proof for that table: record which), and no table has more than 1.5× the drains/min it had on
  `main`. Paste the printed table into the Phase Summary; issue 5a tunes from it.

### Phase Summary

Branch `issue/2a-table-layouts`. All six tables in `src/layouts.ts` are new; every rule from the
checklist is a test in `src/layouts.test.ts` (`level N (pony) layout rules (issue 2a)`).

**First commit: the autoplay bot (`fbe1c19`).** Before the layouts, the bot was fixed so its
numbers mean something per table: it holds `levelScore` at 0 every frame (points are summed for
ppm) instead of forcing the door, so every run stays on its table for the whole time
(`mins-on-level` was 0.4-0.9 on levels 1-5 on `main`, now 6.0 / 30.0), it no longer flips at a
ball in an inlane (only for 145 < x < 410), and `SEED` picks the seed. **The printed numbers
changed meaning with this commit**: they are per table, with the door shut; compare with the
"before" column below, not with older reports. No new bot column was added: the ramps/min and
toys/min columns already exist (from 1a/1b) and give the counts this issue asks for.

#### Public API
- `LAYOUTS` (unchanged shape). New exports from `src/layouts.ts`: `SPECIAL_ZONES`
  (`{ kind, rects: Zone[], circles: Circle[] }[]`, indexed like `LAYOUTS`) and the types `Zone`
  (`{x, y, w, h}`) and `Circle` (`{x, y, r}`). Issue 3b draws its specials there; the test
  `keeps its pony special's zone empty at table level` proves nothing a lower-layer ball can
  touch lies in them (walls, bumpers, targets, sensors, toys and mover sweeps; rails are on the
  upper layer and may pass over).
- `RAIL.crossingGap` in `src/ramps.ts` (ball radius + 15): where one ramp's rail crosses another's,
  the wall segments within that distance of the other centre line are left out of the physics, so
  a ball on either rail rides through (Crystal). The drawing is unchanged.

#### Special zones (table coordinates)
| Table | Kind | Zone |
| --- | --- | --- |
| Buttercup | butterflies | rect x 140-440, y 350-435 |
| Cider | apple | rect x 150-240, y 365-640 (the fall line under the tree) |
| Confetti | balloon | rect x 36-100, y 180-560 (column up to y 180, balloon low on the left) |
| Crystal | prism | rect x 120-250, y 120-200 |
| Gale | wind | rects x 130-205 and x 405-495, y 290-430 |
| Nova | magnet | circle (300, 290) r 70 (the star is at (300, 88)) |

#### Stable ids
| Table | Ramps | Spinners | Saucers | Movers |
| --- | --- | --- | --- | --- |
| Buttercup | `left-ramp` | - | `side-saucer` | - |
| Cider | `right-ramp` | `lane` | `tree` | `middle` |
| Confetti | `right-ramp` | `funnel` | - | `left-mover`, `right-mover` |
| Crystal | `left-ramp`, `right-ramp` | - | `gem-saucer` | - |
| Gale | `loop-ramp` | `funnel`, `orbit` | - | - |
| Nova | `left-ramp`, `right-ramp` | `lane` | `star-saucer` | `orbit-mover` |

Cider keeps 1b's ids (`lane`, `tree`, `middle`); the toys moved.

#### Skill-shot lanes (frames of plunger pull, 54 = full; from `skill-shot.test.ts`)
Every rollover is a skill lane (1d lights them in turn). Each table has two; the test now runs
on the real table (`FEATURES` included) and fails if a lane is unreachable or its widest band is
under 6 frames.

| Table | Lane 0 | Lane 1 |
| --- | --- | --- |
| Buttercup | orbit lane, 39-54 (16) | right funnel, 28-33 (6) |
| Cider | orbit lane, 39-54 (16) | right funnel, 28-34 (7) |
| Confetti | left funnel, 34-39 (6) | right funnel, 28-34 (7) |
| Crystal | orbit lane, 39-54 (16) | right funnel, 28-33 (6) |
| Gale | orbit lane, 39-54 (16) | funnel neck, 28-38 (11) |
| Nova | orbit lane, 39-54 (16) | right funnel, 28-33 (6) |

Pulls under about 27 frames do not leave the lane, so no table offers a lane there. No plunger
or 1d code changed.

#### Reachability (flipper shot sweep in `layouts.test.ts`, 182 shots per table)
| Table | Door | Ramps made |
| --- | --- | --- |
| Buttercup | 42 | `left-ramp` 15 |
| Cider | 11 | `right-ramp` 14 |
| Confetti | 24 | `right-ramp` 14 |
| Crystal | 21 | `left-ramp` 15, `right-ramp` 14 |
| Gale | 8 | `loop-ramp` 15 |
| Nova | 31 | `left-ramp` 15, `right-ramp` 14 |

#### Autoplay, before and after (30 minutes per table, mean of seeds 7, 99 and 12345)
"Before" is `main`'s layouts with the fixed bot; "after" is this branch.

| Table | drains/min | ppm | ramps/min | toys/min (spin / saucer / mover) |
| --- | --- | --- | --- | --- |
| Buttercup | 1.83 -> 1.67 | 6938 -> 6196 | 1.37 -> 0.80 | 0/0/0 -> 0/1.5/0 |
| Cider | 1.80 -> 1.90 | 29325 -> 29170 | 0 -> 0.63 | 1.3/1.1/4.8 -> 3.4/1.4/5.3 |
| Confetti | 1.60 -> 1.50 | 21234 -> 55176 | 0 -> 1.23 | 0/0/0 -> 1.2/0/11.7 |
| Crystal | 1.77 -> 1.90 | 35642 -> 64012 | 0 -> 1.40 | 0/0/0 -> 0/2.5/0 |
| Gale | 2.33 -> 1.57 | 29267 -> 82623 | 0 -> 0.63 | 0/0/0 -> 13.0/0/0 |
| Nova | 2.00 -> 1.90 | 55899 -> 104527 | 0 -> 2.13 | 0/0/0 -> 4.0/1.1/5.4 |

The worst drains/min change is Crystal at +7 % (limit 1.5x). Every table makes ramps and hits
every toy type it has.

`AUTOPLAY=1 MINUTES=6 npx vitest run src/autoplay.test.ts --silent=false` (seed 7):

```
L1 Buttercup        ppm=  5503 min-to-target=  0.9 drains/min=1.5 door-entries=26 avg-secs-to-door=13 drains-while-door-open/min=0.5 ramps/min=0.5 toys/min(spin,saucer,mover)=0.0/2.0/0.0 mins-on-level=6.0
L2 Cider            ppm= 26633 min-to-target=  0.5 drains/min=2.2 door-entries=16 avg-secs-to-door=19 drains-while-door-open/min=0.7 ramps/min=0.5 toys/min(spin,saucer,mover)=2.8/1.0/5.5 mins-on-level=6.0
L3 Confetti         ppm= 62070 min-to-target=  0.3 drains/min=1.3 door-entries=15 avg-secs-to-door=22 drains-while-door-open/min=1.0 ramps/min=1.7 toys/min(spin,saucer,mover)=1.3/0.0/13.3 mins-on-level=6.0
L4 Crystal          ppm= 71913 min-to-target=  0.4 drains/min=2.0 door-entries=11 avg-secs-to-door=27 drains-while-door-open/min=1.2 ramps/min=2.0 toys/min(spin,saucer,mover)=0.0/3.2/0.0 mins-on-level=6.0
L5 Gale             ppm= 80667 min-to-target=  0.6 drains/min=1.3 door-entries=20 avg-secs-to-door=18 drains-while-door-open/min=0.0 ramps/min=0.7 toys/min(spin,saucer,mover)=12.3/0.0/0.0 mins-on-level=6.0
L6 Nova             ppm= 80210 min-to-target=  0.7 drains/min=1.8 door-entries=17 avg-secs-to-door=21 drains-while-door-open/min=0.8 ramps/min=1.8 toys/min(spin,saucer,mover)=4.7/0.8/5.2 mins-on-level=6.0
```

#### Floor plans (copied from the comments in `src/layouts.ts`)

```
Buttercup: open and gentle. Three big flower bumpers, one saucer, one easy ramp and a wide-open
way up to the door, with open air across the middle for the butterflies.

Floor plan (x, y ranges):
- top lanes: orbit lane x 20-80 (rollover 0 at 42, 210), right funnel x 294-515, y 150-215
  (rollover 1 at 405, 210)
- the way to the door: x 90-290, y 30-230 open (no left funnel on this table)
- bumpers: left (165, 315) r 30, centre (280, 302) r 26, right (395, 315) r 30, y 276-345
- butterflies (reserved): x 140-440, y 350-435
- saucer `side-saucer` (462, 388) r 17, on the right under the rail, kicking left across the
  middle (-6, -1)
- `left-ramp`: mouth x 62-122, y 429-451 (the left flipper's cross shot); the rail climbs the
  left side, runs above the bumpers (y 226-280) and below the lanes, then down the right wall
  (x 494-538) into the right inlane
- right bank: three targets x 434-502, y 447-525, facing the left flipper
- popup slot x 117.5-437.5, y 440-590: nothing

Cider: an apple tree of bumpers on the upper left, the toys of issue 1b and a ramp on the right
that brings the ball back to the left inlane.

Floor plan:
- top lanes: orbit lane x 20-80 (rollover 0), right funnel x 294-515 (rollover 1 at 405, 210)
  with the spinner `lane` in its throat (405, 236)
- apple tree: bumpers (140, 255), (210, 215), (225, 288), r 26; saucer `tree` (112, 172)
- the apple's fall line (reserved): x 150-240, y 365-640, straight under the tree
- right bumper (400, 285) r 28
- mover `middle` along y 382, x 265-385
- `right-ramp`: mouth x 433-493, y 429-451 (the left flipper's shot up the right); the rail
  climbs the right side, crosses the table at y 320-360 under the tree and comes down the
  left wall (x 20-58) into the left inlane
- left bank: three targets x 54-122, y 447-525, facing the right flipper

Confetti: a party of small balloon bumpers, a spinner lane, two small moving targets and one
short ramp up to the top lanes; the balloon is tied low on the left with a clear column above.

Floor plan:
- top lanes: left funnel (rollover 0 at 200, 210) with the spinner `funnel` in its throat
  (200, 236), right funnel (rollover 1 at 405, 210)
- a bank of three across the middle, x 222-334, y 231-241, under the funnels' meeting point
- balloon (reserved): column x 36-100, y 180-560, balloon at about (66, 530); the left
  deflector moves down below it (y 575-645)
- bumpers: five small balloons r 20 in x 150-420, y 265-370
- movers `left-mover` x 150-250 and `right-mover` x 305-375, both at y 420
- `right-ramp`: mouth x 433-493, y 429-451; a short rail up the right side drops the ball into
  the right funnel (462, 140)

Crystal: gems everywhere. Two ramps whose rails cross over the top of the table, a saucer
between two small banks, three gem bumpers, and the prism's spot near the top centre-left.

Floor plan:
- top lanes: orbit lane x 20-80 (rollover 0), right funnel x 294-515 (rollover 1)
- prism (reserved): x 120-250, y 120-200
- `left-ramp`: left mouth; the rail climbs the left side and runs up across the table to drop
  the ball into the right funnel (462, 140)
- `right-ramp`: right mouth; the rail climbs the right side and runs across, under the other
  rail, to drop the ball into the orbit lane (54, 170)
- bumpers: (185, 315), (370, 315) r 25, (278, 285) r 20
- banks: left x 127-239 and right x 316-428, y 387-421; saucer `gem-saucer` (278, 405) between,
  kicking back up the middle (1.5, -6)

Gale: speed. A funnel of rails points straight at the door; its flared top also catches a
plunger ball. A long loop ramp runs right round the funnel, and two spinners turn in the wind.

Floor plan:
- funnel: rails (215, 420)-(253, 185) and (390, 420)-(348, 185), flared at the top from
  (140, 122) and (500, 140) into a neck x 272-328 at y 178; rollover 1 at (300, 196) just
  under the neck, spinner `funnel` at (300, 270)
- orbit lane x 20-80 (rollover 0) with the spinner `orbit` at (45, 255)
- wind (reserved): the open mid-table either side of the funnel, x 130-205 and 405-495,
  y 290-430
- `loop-ramp`: the left mouth; the rail climbs the left side, loops over the funnel's top
  (y 130-170), comes down the right wall (x 500-540) and into the right inlane
- bumpers: (165, 255) r 22, (425, 265) r 22
- right bank: three targets x 434-502, y 447-525

Nova: the finale, busy and demanding. Two short ramps up the sides to the top, a saucer, a
spinner and a moving target around the star magnet's circle; the final star appears under the
door, reached through the open upper left.

Floor plan:
- top lanes: orbit lane (rollover 0), right funnel (rollover 1) with the spinner `lane` in its
  throat (405, 236); the upper left (x 110-290) stays open up to the door and the star
- bank: three targets x 112-228, y 160-205, under the open upper left
- star magnet (reserved): circle at (300, 290), r 70
- `left-ramp`: left mouth; rail up the left side, dropping the ball into the orbit lane (54, 170)
- `right-ramp`: right mouth; rail up the right side into the right funnel (462, 140)
- saucer `star-saucer` (140, 320); mover `orbit-mover` along y 385, x 320-380
- bumpers: (190, 258) r 22, (445, 300) r 24
```

#### Departures
- Buttercup's ramp mouth moved (to the shared `LEFT_MOUTH`, (92, 440), facing up-left) so it
  sits beside the popup slot and the left flipper's cross shot reaches it; the rail now runs
  round the bumpers rather than over them. Buttercup's saucer is `side-saucer` on the right, not
  `top-saucer` (a saucer in the open upper left blocked the way to the door).
- Tests changed because the tables changed (each says why in a comment): the skill-shot sweep
  runs on the real table and asserts the bands; "only Cider has toys" became "every table builds
  the toys its layout lists"; the mover push test reads the mover's path; the Buttercup
  skill-shot world test pulls 45 frames (lane 0 is now the orbit lane); the no-input launch test
  counts a drain as the end of a launch (the bonus count-up parks the ball off the table); the
  multiball soak compares only balls on the same layer (a ball on a rail passes over one below;
  with rails on every table this now happens in the soak); the mover clearance test ignores
  rails; three ramps tests follow the new mouth and Cider's ramp.
- `src/ramps.ts` (not a shared file, but 1a's): `railWall` leaves out wall segments where rails
  cross, `RAIL.crossingGap` added. Without it Crystal's balls stalled at the crossing until the
  2 s stall timer moved them.
- `src/perf-budget.test.ts`: `BUDGET` re-recorded per level (Confetti and Gale shadowBlurs had
  gone past +25 %: per-frame toys and ramp arrows; static drawing stays in the cached layer).
- No shared file (`world.ts`, `render.ts`, `table.ts`, ...) changed.

#### Open points
- ppm went up a lot on Confetti, Crystal, Gale and Nova (spinners and movers score often), so
  the door targets reach sooner (`min-to-target` 0.3-0.7). Issue 5a tunes targets and toy points
  from the table above.
- The random bot rarely reaches the door on Confetti (0-12 door entries in 30 minutes; the
  funnels and the bank catch most balls going up), though 24 of 182 aimed flipper shots reach it.
  Worth a look in 5a.
- Rails still cover some lower-layer parts at phone size, drawn see-through: Crystal's crossing
  rails pass over the right funnel's walls and the orbit lane, Nova's left rail over the orbit
  lane rollover, Buttercup's rail just touches the left bumper's top. Everything stays visible,
  but Crystal's top is busy.
- Lanes are only reachable from pulls of 28 frames up; the short-pull range (1-27) never leaves
  the plunger lane on any table.
