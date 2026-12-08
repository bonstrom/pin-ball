# Issue 5a: Tuning, docs and deploy

| | |
| --- | --- |
| Wave | 5 |
| Start when | everything else is merged |
| Runs beside | nothing: it runs alone |
| Unblocks | the deploy |

Design and rules: `plans/pinball-upgrade.md`. Read every earlier Phase Summary first.

Make the whole game harder than it was before this work, document it, and deploy once the user
has approved it locally.

Status: Not started   <!-- Not started | In progress | Complete -->

**Tuning**
- [ ] Baseline: on commit `e5d8377` (before this work) run
      `AUTOPLAY=1 MINUTES=10 npx vitest run src/autoplay.test.ts --silent=false` in a temporary
      worktree and record minutes-to-target per level here.
- [ ] Run the same on current `main` with missions on and with missions off (add an env switch
      `MISSIONS=0` to the bot run). Record points per minute for both, per level.
- [ ] Difficulties (issue 2b): Easy keeps today's targets unchanged. The ratios below are for
      Normal. Run the bot with `DIFFICULTY=normal`.
- [ ] Set new Normal targets in `src/levels.ts` so that, for the bot: with missions, minutes-to-target
      is about 1.2× the baseline on levels 1–2 and about 1.5× on levels 3–6; without missions
      it is at least 2× the baseline on levels 4–6. Level 1 must stay friendly: at most 1.3×.
      Round targets to tidy numbers and record the before/after table here.
- [ ] Set Hard targets: with missions, minutes-to-target about 1.3× Normal on every level
      (`DIFFICULTY=hard`). Record them in the same table, one column per difficulty.
- [ ] Sanity-check the reward sizes against the new targets: one mission award should be worth
      roughly 10–15 % of the level target, a full set plus multiball roughly a third. Adjust
      `POINTS.mission`, `POINTS.missionSet` and the door `pull` values only if needed, and
      record every change.
- [ ] Win bonus (issue 3c): the amounts are fixed by the user (50,000 + 25,000 per spare ball,
      same on every difficulty). Do not change them; record what share of a winning bot game's
      score the bonus is on each difficulty, and tell the user if it is under 10 % on Hard.
- [ ] Update the tests that name targets (`src/levels.test.ts`) and the README level table
      (one target column per difficulty).

**Whole-game checks**
- [ ] A full-run test: a scripted world goes through all six levels using `forceDoorOpen` and
      a ball placed at the door, with missions, multiball and each special triggered once on
      the way, and ends in `won` with a consistent score (the win bonus of issue 3c included) and one high-score entry, on the tab of the
      difficulty played.
- [ ] Performance: `src/render.test.ts`-style loop drawing 600 frames of a multiball on Nova
      with the magnet active, in light and in dark mode (issue 4a); record the average time per frame. If it is more than 1.5× the
      same loop on commit `e5d8377`, find and fix the cause.
- [ ] `npm run perf` (issue 0b): record the table and compare it with issue 0b's final table.
      Every target of issue 0b must still hold with ramps, missions, multiball, music and dark
      mode in; a multiball on Nova is added to the scripted run. Fix what breaks them.
- [ ] `npm run build`: record the bundle size next to the size on `e5d8377`.

**Docs**
- [ ] README: controls (`M`, `L`), light and dark mode, the win bonus, rules for ramps, toys, missions, multiball, skill shot, combos,
      bonus, each pony's special, the difficulty choice, the high-score table and its tabs, music; the new level table; the new
      dev settings; the tuning section's file list.
- [ ] Update the memory note `pin-ball-deploy` only if the deploy procedure changed.
- [ ] Fill in **Final Recap** and **Deployment Plan** in `plans/pinball-upgrade.md` and set
      every status there.

**Deploy (only after the user says so)**
- [ ] Commit and push `main`. Serve the build locally for the user:
      `npm run build && npx vite preview` (http://localhost:4173/pin-ball/). Ask the user to
      play it and approve, in both light and dark mode. Apply their feedback as extra checkboxes in this file.
- [ ] After approval: `npm run deploy`, then confirm https://bonstrom.github.io/pin-ball
      serves the new build (the page's script file name matches the one in `dist/index.html`).

### Verification Plan
- `npm test && npm run build`: green.
- The autoplay table meets the ratios above; pasted below with the baseline.
- `grep -ciE "ramp|mission|multiball|skill shot|combo|spinner|saucer|high score|music" README.md`
  prints at least 9, and a read-through confirms every row of the main plan's design table has
  a README paragraph.
- After deploy: `curl -s https://bonstrom.github.io/pin-ball/ | grep -o 'assets/[^"]*\.js'`
  prints the same file name as `grep -o 'assets/[^"]*\.js' dist/index.html`.

### Phase Summary
_(write when phase completes)_
