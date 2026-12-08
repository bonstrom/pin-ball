# Issue 1d: Skill shot, combos and end-of-ball bonus

| | |
| --- | --- |
| Wave | 1 |
| Start when | 0a and 0b are merged |
| Runs beside | 1a, 1b, 1c, 1e, 1f |
| Unblocks | 2a, 3a, 3c |

Design and rules: `plans/pinball-upgrade.md`. Seams: Phase Summary of `0a-foundation.md`.

All awards here count towards the door and are multiplied by the level number.

Status: Complete   <!-- Not started | In progress | Complete -->

**Seams to use (built by issue 0a; do not open up the shared files another way)**
- Register with one line in `src/features/index.ts` and one in `src/render/index.ts`; new events are one line each in `GameEvent`, sounds in `SOUNDS`, points in `POINTS`, dev settings in `src/dev.ts`.
- Skill shot: `onBallServed(world, ball, saved)` opens the chance, `onShot('rollover', id)` wins it, `ball.flipped` ends it.
- Combos and the bonus tally listen to `onShot(world, kind, id)`. Award computed amounts with `world.scorePoints`.
- Also report your own awards as shots, so missions (3a) can count them: `world.shot('skillShot')` and `world.shot('combo')`.
- End-of-ball bonus: pay it in `onBallEnd(world, ball, reason)`, which runs before `drain()`, `advanceLevel()` and `win()`. Hold the next serve with `world.holdServe(2000)`; a flipper press calls `skipHold()`. Do not edit `endBall`.
- Popups, banners and the count-up card go in the popup slot: see 0a's Phase Summary.
- Drawing goes in hooks and uses `frame.kit` (text, glow, card, popup, burst) and colours from `frame.theme`; a colour literal that must not change in dark mode gets `// mode-independent`.

**Skill shot**
- [x] New pure module `src/skill-shot.ts`: when a ball is served, one of the table's rollovers
      is chosen as the lit skill-shot lane (rotate through them ball by ball; a table with one
      rollover always uses it). Hitting it before the ball touches a flipper and within 6 s of
      launch awards `POINTS.skillShot = 1500` and emits `skillShot`. Touching a flipper, or the
      timeout, ends the chance. Not offered on a ball-saver re-serve.
- [x] The plunger already has variable power (`PLUNGER.minSpeed..maxSpeed`); check with a test
      sweep over plunger power that on every table at least one power band reaches the lit
      lane and at least one misses it. If a table has no such band, note it for issue 2a
      instead of changing the layout here.
- [x] `src/render/scoring-extras.ts`: the lit lane pulses while the chance is open; "SKILL
      SHOT!" in the popup slot on success.

**Combos**
- [x] New pure module `src/combo.ts`: a combo shot is any event in a configurable set
      (`COMBO.kinds` in `src/config.ts`; start with `bank`, and include `ramp`, `saucer`,
      `spinnerStart` (a spin starting) and `mover` by name so they join in once issues 1a and 1b are
      merged; unknown kinds simply never fire). Two combo shots within 4 s make a 2-combo, and
      so on up to 5; each step awards `POINTS.combo = 250 × step`. Emits `combo`.
- [x] Show "COMBO ×N" in the popup slot with a short timer bar.

**End-of-ball bonus**
- [x] New pure module `src/bonus.ts`: per turn (one ball of `ballsLeft`; in a multiball all
      balls on the table add to the same tally), count bumper hits, targets, and combo shots.
      When the ball is lost, goes through a door or hits the final star (not when saved) award
      `bumpers × 10 + targets × 50 + comboShots × 100` base points, then clear the tally.
      (Changed 2026-12-08: paying only on a drain made moving on cost points. See issue 3c.)
- [x] Door: pay the tally with the multiplier of the level being left, before
      `advanceLevel`, with a short "BALL BONUS +N" in the popup slot and no hold: the level
      change is not delayed. Final star: expose the tally so issue 3c can pay it inside the
      win bonus; until issue 3c is merged, pay it just before `win()`.
- [x] After a drain (in `onBallEnd`, with `world.holdServe`): hold the next serve for up to 2 s while the bonus counts
      up (a `bonusCount` state the renderer reads); any flipper press skips it. The bonus is
      added before the game-over check so it can open the door and counts for the high score.
- [x] Draw the count-up card in the popup slot; sound `bonusTick` per step and `bonusDone`.

**Shared**
- [x] `src/config.ts`: the point values and `COMBO` settings above. `src/sound.ts`:
      `skillShot`, `combo` (pitch rises with the step), `bonusTick`, `bonusDone`.
- [x] Dev setting `?bonus=N` shows the count-up for N points.
- [x] Tests: `src/skill-shot.test.ts`, `src/combo.test.ts`, `src/bonus.test.ts` for the pure
      rules (timing windows, caps, rotation, multiplier), plus `src/world.test.ts` cases: skill
      shot awarded from a real plunger launch on Buttercup; not awarded after a flipper touch;
      bonus paid on drain and through a door (at the old level's multiplier), not on ball save; bonus on the last ball is added before game over.

### Verification Plan
- `npx vitest run src/skill-shot.test.ts src/combo.test.ts src/bonus.test.ts src/world.test.ts`:
  all pass.
- `npm test && npm run build`: green.
- The plunger-power sweep test prints, per table, which power bands hit the lit lane; record
  the table in the Phase Summary.

### Phase Summary
Done on `issue/1d-scoring-extras`, cut from `main` at `a3cb277`.

**Verification results (2026-12-08)**
- `npx vitest run src/skill-shot.test.ts src/combo.test.ts src/bonus.test.ts src/world.test.ts`:
  4 files, 61 tests passed.
- `npm test`: 229 passed, 3 skipped (main at `a3cb277`: 193 passed, 3 skipped). `npm run build`:
  no type errors. `npm run perf:check`: 2 passed, `BUDGET` unchanged (the lit-lane ring and the
  banners fit in the 25 % slack; timing numbers are for the merge, not this branch).
- Screenshots of the preview build (phone 390×844 at scale 3, desktop 1280×900): lit lane on
  Buttercup, "SKILL SHOT!", "COMBO ×3" with its timer bar, the count-up card mid-count and done
  (Confetti, ×3, with a Multiplier row), and "BALL BONUS +270" under the level card after a door.
  Nothing outside its slot; the card covers the top of Confetti's lowest bumper (150, 430), which
  sits in 0a's popup slot.
- Plunger-power sweep (`src/skill-shot.test.ts`, printed with `--silent=false`). A pull of N
  frames on ↓; 54 frames = full power. Listed: the pulls whose launched ball touches that lane
  before any flipper touch and within 6 s of the launch.

  | Table | Lane 0 | Lane 1 | Lane 2 |
  | --- | --- | --- | --- |
  | Buttercup | 35, 38-39 | 35-37 | **none** |
  | Cider | 34 | 32, 36 | - |
  | Confetti | 34, 36 | 35 | - |
  | Crystal | 30 | - | - |
  | Gale | 40 | 32, 40 | - |
  | Nova | 30, 36-37 | 31 | - |

  Every table has a power that reaches a lit lane and powers that miss it. **For issue 2a:**
  Buttercup's lane 2 (x 234) is never reached from the plunger, so every third ball on Buttercup
  has a skill shot that cannot be won; and every band is only 1-3 frames wide (hard to hit on
  purpose). The test fails if a lane is hit by every power; an unreachable lane is only printed.

**Files**
- `src/skill-shot.ts` (pure): `SkillShot { lane, launchedAt }`, `litLane(serve, lanes)`,
  `offerSkillShot(serve, lanes, saved)`, `updateSkillShot(shot, time, onPlunger, flipped)` (per
  frame: starts the window when the ball leaves the plunger, restarts it if the ball rolls back,
  closes on a flipper touch or timeout), `hitLane(shot, lane, time, flipped)`, `isOpen`,
  `closeSkillShot`.
- `src/combo.ts` (pure): `ComboChain`, `newChain`, `isComboKind(kind, kinds = COMBO.kinds)`,
  `comboShot(chain, time)` -> step, `comboPoints(step)` (0 for step 1), `comboTimeLeft`,
  `resetChain`.
- `src/bonus.ts` (pure): `Tally { bumpers, targets, combos }`, `emptyTally`, `countShot(tally,
  kind)`, `bonusBase`, `bonusPoints(tally, multiplier)`, `takeTally` (returns and clears),
  `bonusLines` (card rows), `countUp(total, elapsedMs, countMs?, ticks?)` -> `{ shown, ticks,
  done }` (display timing; reusable by 3c).
- `src/scoring-extras.ts`: the feature `scoringExtrasFeature` (hooks `onBuildLevel`,
  `onBallServed`, `onStep`, `onShot`, `onBallEnd`) and its per-world state
  `scoringExtras(world)` -> `{ serves, servedBall, skill, chain, tally, banner, count }`.
  Award helpers: `payBallBonus(world)` -> `{ lines, multiplier, points }` (pays the tally through
  `scorePoints` and clears it), `startBonusCount(world, title, lines, multiplier, total, held)`
  (shows a count-up card), `showBonusDemo(world, points)` (dev).
- `src/render/scoring-extras.ts`: `scoringExtrasDrawing` (`underBall`: the lit lane's pulsing
  ring; `overBall`: skill/combo banners and the count-up card in `POPUP_SLOT`; `cards`: the
  door's "BALL BONUS +N"). Exported `drawCountUpCard(c, frame, rect, title, rows, total, alpha)`
  with `CountUpRow = [label, detail, points]`.
- Tests: `src/skill-shot.test.ts` (rules + the sweep), `src/combo.test.ts`, `src/bonus.test.ts`,
  `src/render/scoring-extras.test.ts` (draws every state, `?bonus=N`, the new sounds), and a
  `scoring extras (issue 1d)` block in `src/world.test.ts`.

**Registration points used (shared files)**
- `src/features/index.ts`: `scoringExtrasFeature`; `src/render/index.ts`: `scoringExtrasDrawing`.
- `src/world.ts` `GameEvent`: `skillShot`, `combo2`..`combo5`, `bonusTick`, `bonusDone`.
- `src/sound.ts`: those seven sounds, plus a small `comboNotes(step)` helper.
- `src/config.ts`: `POINTS.skillShot = 1500`, `POINTS.combo = 250`, and new `SKILL_SHOT`,
  `COMBO`, `BALL_BONUS` blocks at the end.
- `src/dev.ts`: `bonus` entry (`?bonus=N`). `src/main.ts`: one line after `world.step`
  (see below).

**Rules as built**
- Skill shot: lane `(serves % rollovers)`, where `serves` counts non-saved serves and restarts at a
  new game; offered to the served ball only; awards `world.score('skillShot')` (×level),
  emits `skillShot`, reports `world.shot('skillShot', '', ball)`. A different lane leaves the
  chance open.
- Combos: kinds `bank`, `ramp`, `saucer`, `spinnerStart`, `mover` (`COMBO.kinds`); window 4 s;
  step caps at 5 and stays there. Step ≥ 2 pays `scorePoints(250 × step, 'ball', 'combo')`, emits
  `combo<step>`, shows "COMBO ×N" and reports `world.shot('combo', String(step), ball)`: **the
  shot id is the step**, so 3a can count "3-combos" as `shots.combo['3']` (or `≥ 3` in `onShot`).
  The chain resets on every serve and ball end.
- Bonus tally: `bumper` and `target` shots and combos made (`combo` shots), by balls only, all
  balls together; cleared on payment and on every table build (new level, new game, dev jump),
  kept across a ball save.
- Payment in `onBallEnd` for every reason, through `world.scorePoints(base, 'bullet',
  'ballBonus')`: it gets the level multiplier and any named multiplier (multiball, prism), counts
  towards the door (it can open it) and the high score. Source `'bullet'` only so the bonus does
  not fill the magic meter.
  - drain: if a ball is left after it and the bonus is not 0: `holdServe(2000)` and a count-up
    card (ticks over 1.2 s, then it waits); the card goes when the serve comes. The last ball:
    paid before game over, no card (the game-over card shows the total).
  - door: paid at the old level's multiplier before `advanceLevel`; "BALL BONUS +N" for 1.8 s, no
    hold.
  - star: paid just before `win()`, nothing shown.
- `main.ts`: after `world.step`, `if (world.serveHeld && <a flipper went down this step>)
  world.skipHold()`, using the `controls` that `readControls` made and `flippersBefore`. Nothing
  added before the step.

**Departures from the issue text**
- Bullet hits feed nothing (no skill shot, combo or bonus tally), as the coordinator suggested.
- `onShot` has the 4th `ball` argument (0a); the skill shot requires the served ball itself.
- Sound events are `combo2`..`combo5` instead of one `combo` event, because events carry no step
  and the pitch has to rise with it. Missions still count `world.shot('combo', step)`.
- "Combo shots" in the bonus are combos made (step ≥ 2), not every combo-kind shot.
- The hold is only asked for when there is a bonus to show (an empty tally serves at once).
- The door's banner is drawn just below the level card (y ≈ 615), not inside the popup slot: the
  transition card covers the slot.
- Point values sit in `BALL_BONUS` (with `holdMs`, `countMs`, `ticks`), not in `POINTS`, so
  `world.score` cannot be called with them.
- Two existing tests changed because this issue changes what they test:
  `features.test.ts` "none are registered yet" (now: the registered features are distinct and
  build a world) and `world.test.ts` "reaching the target opens the door..." (the score after the
  door now includes the 10-point ball bonus of the bumper hit that opened it). Every wave 1 branch
  that registers a feature has to change the first one too: expect a conflict there.

**For issue 3c (win bonus)**
- Star: replace the `'star'` branch in `onBallEnd` of `src/scoring-extras.ts` (today it just
  lets `payBallBonus` pay) with: `const tally = takeTally(scoringExtras(world).tally)`, multiply
  `bonusBase(tally)` by `scoreMultiplier(world.game, world.multipliers)` (or the level
  multiplier only) and hand it to `win()`. `payBallBonus` is called before the `reason` switch,
  so move that call into the `drain` / `door` branches.
- Win card count-up: `countUp(total, elapsedMs, countMs, ticks)` for timing, `drawCountUpCard`
  for the look, `bonusTick` / `bonusDone` for sound (emit them like `onStep` here does).
  `startBonusCount` can also be reused if the card belongs in the popup slot.

**For issue 3a (missions):** count `skillShot` and `combo` shots in `onShot` (combo id = step).
**For issue 2a:** see the sweep table: Buttercup lane 2 is unreachable from the plunger.

**Open points**
- No count-up on the last ball (game over) or at the star; the score already holds the bonus.
- The skill-shot bands are narrow on every table; 2a may want wider lanes or a launch guide.
- The count-up card and banners take colours from the theme (`theme.hud`, `accent`, `text`,
  `outline`, `magic`); no literals. Check them in dark mode in 4a.
