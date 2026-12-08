# Issue 08: Six table layouts with ramps and toys

Wave 2. Needs: 02, 03. Runs alone (one designer for all tables). Blocks: 09, 10.
Design and rules: `plans/pinball-upgrade.md`. Read the Phase Summaries of issues 01, 02, 03 and
the skill-shot table in issue 05's summary first.

Redesign all six tables in `src/layouts.ts` so each has its own mix of ramps and toys and its
own character, with room left for the pony special that issue 10 adds.

Status: Not started   <!-- Not started | In progress | Complete -->

- [ ] Write the floor plan for each table as a comment block above its layout: the zones (x/y
      rectangles) used by bumpers, banks, lanes, each ramp mouth and rail, each toy, and one
      **reserved zone for the pony special** (see the list in the main plan). Copy the six
      floor plans into this issue's Phase Summary.
- [ ] Buttercup (gentle): keep the ramp from issue 02, easy to hit; one saucer; few elements.
      Leave open air across the middle for the butterflies.
- [ ] Cider (orchard): keep the toys from issue 03; add a ramp on the right that returns to the
      left inlane. Leave a clear fall line under the bumper "tree" for the apple.
- [ ] Confetti (party): a spinner lane, two small moving targets, one ramp. Reserve a spot low
      on one side for the balloon and a clear column above it up to y ≈ 150.
- [ ] Crystal (gems): two ramps that cross (one rail passes over the other), a saucer between
      the banks. Reserve a spot near the top centre-left for the prism.
- [ ] Gale (speed): a long loop ramp around the funnel and two spinners; the funnel stays.
      Leave the mid-table open so wind has something to push.
- [ ] Nova (finale): two ramps, a saucer, a spinner and a moving target. Reserve a circle of
      radius 70 in the upper middle for the star magnet, away from the final star at (300, 88).
- [ ] Every table keeps the rules at the top of `src/layouts.ts` and adds: every ramp mouth is
      hittable from at least one flipper; no ramp exit or saucer kick feeds an outlane; rails
      do not hide the flippers, the door or the HUD; each table has at least one rollover
      usable as a skill-shot lane (fix any table issue 05 flagged).
- [ ] Give every ramp, spinner, saucer and mover a stable `id` (`'left-ramp'`, `'top-saucer'`,
      ...) and list them per table in the Phase Summary: issue 09's missions refer to them.
- [ ] `src/layouts.test.ts`: the new rules above as tests over all six layouts, plus the
      existing playability checks (plunger launch reaches the playfield, door reachable, no
      resting pockets: a ball dropped on a grid of points always ends on a flipper, in the
      drain, in a saucer or on the plunger within 20 s).
- [ ] `src/render.test.ts`: all six tables draw with a ball on each rail.

### Verification Plan
- `npx vitest run src/layouts.test.ts src/render.test.ts src/ramps.test.ts src/toys.test.ts`:
  all pass.
- `npm test && npm run build`: green.
- `AUTOPLAY=1 MINUTES=6 npx vitest run src/autoplay.test.ts --silent=false`: every table
  finishes, shows at least one ramp completion and one hit on each toy type it has (extend the
  bot's report with these counts), and no table has more than 1.5× the drains/min it had on
  `main`. Paste the printed table into the Phase Summary; issue 11 tunes from it.

### Phase Summary
_(write when phase completes)_
