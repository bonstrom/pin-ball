# Issue 1d: Skill shot, combos and end-of-ball bonus

| | |
| --- | --- |
| Wave | 1 |
| Start when | 0a and 0b are merged |
| Runs beside | 1a, 1b, 1c, 1e, 1f |
| Unblocks | 2a, 3a, 3c |

Design and rules: `plans/pinball-upgrade.md`. Seams: Phase Summary of `0a-foundation.md`.

All awards here count towards the door and are multiplied by the level number.

Status: Not started   <!-- Not started | In progress | Complete -->

**Seams to use (built by issue 0a; do not open up the shared files another way)**
- Register with one line in `src/features/index.ts` and one in `src/render/index.ts`; new events are one line each in `GameEvent`, sounds in `SOUNDS`, points in `POINTS`, dev settings in `src/dev.ts`.
- Skill shot: `onBallServed(world, ball, saved)` opens the chance, `onShot('rollover', id)` wins it, `ball.flipped` ends it.
- Combos and the bonus tally listen to `onShot(world, kind, id)`. Award computed amounts with `world.scorePoints`.
- Also report your own awards as shots, so missions (3a) can count them: `world.shot('skillShot')` and `world.shot('combo')`.
- End-of-ball bonus: pay it in `onBallEnd(world, ball, reason)`, which runs before `drain()`, `advanceLevel()` and `win()`. Hold the next serve with `world.holdServe(2000)`; a flipper press calls `skipHold()`. Do not edit `endBall`.
- Popups, banners and the count-up card go in the popup slot: see 0a's Phase Summary.
- Drawing goes in hooks and uses `frame.kit` (text, glow, card, popup, burst) and colours from `frame.theme`; a colour literal that must not change in dark mode gets `// mode-independent`.

**Skill shot**
- [ ] New pure module `src/skill-shot.ts`: when a ball is served, one of the table's rollovers
      is chosen as the lit skill-shot lane (rotate through them ball by ball; a table with one
      rollover always uses it). Hitting it before the ball touches a flipper and within 6 s of
      launch awards `POINTS.skillShot = 1500` and emits `skillShot`. Touching a flipper, or the
      timeout, ends the chance. Not offered on a ball-saver re-serve.
- [ ] The plunger already has variable power (`PLUNGER.minSpeed..maxSpeed`); check with a test
      sweep over plunger power that on every table at least one power band reaches the lit
      lane and at least one misses it. If a table has no such band, note it for issue 2a
      instead of changing the layout here.
- [ ] `src/render/scoring-extras.ts`: the lit lane pulses while the chance is open; "SKILL
      SHOT!" in the popup slot on success.

**Combos**
- [ ] New pure module `src/combo.ts`: a combo shot is any event in a configurable set
      (`COMBO.kinds` in `src/config.ts`; start with `bank`, and include `ramp`, `saucer`,
      `spinnerStart` (a spin starting) and `mover` by name so they join in once issues 1a and 1b are
      merged; unknown kinds simply never fire). Two combo shots within 4 s make a 2-combo, and
      so on up to 5; each step awards `POINTS.combo = 250 × step`. Emits `combo`.
- [ ] Show "COMBO ×N" in the popup slot with a short timer bar.

**End-of-ball bonus**
- [ ] New pure module `src/bonus.ts`: per turn (one ball of `ballsLeft`; in a multiball all
      balls on the table add to the same tally), count bumper hits, targets, and combo shots.
      When the ball is lost, goes through a door or hits the final star (not when saved) award
      `bumpers × 10 + targets × 50 + comboShots × 100` base points, then clear the tally.
      (Changed 2026-12-08: paying only on a drain made moving on cost points. See issue 3c.)
- [ ] Door: pay the tally with the multiplier of the level being left, before
      `advanceLevel`, with a short "BALL BONUS +N" in the popup slot and no hold: the level
      change is not delayed. Final star: expose the tally so issue 3c can pay it inside the
      win bonus; until issue 3c is merged, pay it just before `win()`.
- [ ] After a drain (in `onBallEnd`, with `world.holdServe`): hold the next serve for up to 2 s while the bonus counts
      up (a `bonusCount` state the renderer reads); any flipper press skips it. The bonus is
      added before the game-over check so it can open the door and counts for the high score.
- [ ] Draw the count-up card in the popup slot; sound `bonusTick` per step and `bonusDone`.

**Shared**
- [ ] `src/config.ts`: the point values and `COMBO` settings above. `src/sound.ts`:
      `skillShot`, `combo` (pitch rises with the step), `bonusTick`, `bonusDone`.
- [ ] Dev setting `?bonus=N` shows the count-up for N points.
- [ ] Tests: `src/skill-shot.test.ts`, `src/combo.test.ts`, `src/bonus.test.ts` for the pure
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
_(write when phase completes)_
