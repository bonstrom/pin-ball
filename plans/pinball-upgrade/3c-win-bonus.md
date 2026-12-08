# Issue 3c: Win bonus, so finishing the game is the best score

| | |
| --- | --- |
| Wave | 3 |
| Start when | 1d, 1e and 2b are merged (in practice: all of wave 2) |
| Runs beside | 3a, 3b |
| Unblocks | 4a |

Design and rules: `plans/pinball-upgrade.md`. Seams: Phase Summary of `0a-foundation.md`.
Count-up card and ball bonus: Phase Summary of `1d-scoring-extras.md`. End cards and initials:
Phase Summaries of `1e-high-scores.md` and `2b-difficulty.md`.

**The problem.** Before this issue the final star on Nova ends the game and pays nothing
(`win()` in `src/game-state.ts`). Every ball the player still holds is points not yet scored,
so the best score comes from avoiding the star and farming at ×6. Score and progression pull
in opposite directions. This issue makes hitting the star always part of the best score, and
makes spare balls worth more cashed in than played on.

Status: Not started   <!-- Not started | In progress | Complete -->

**Seams to use (built by issue 0a; do not open up the shared files another way)**
- The star path is `endBall(ball, 'star')` in `src/world.ts` (0a): features' `onBallEnd` runs, the other balls are removed, then `win()` is called. This issue changes what is passed to `win()` there; it is the one issue of this wave that edits that method.
- Issue 1d pays the ball bonus in its `onBallEnd`. For the reason `star`, change it to hand the amount to `win()` instead of paying it, so it shows as the "Ball bonus" line and is not paid twice.
- Register drawing with one line in `src/render/index.ts` (`cards` hook); the bot column in `src/autoplay.test.ts` is one entry.
- Drawing goes in hooks and uses `frame.kit` (text, glow, card, popup, burst) and colours from `frame.theme`; a colour literal that must not change in dark mode gets `// mode-independent`.

**Rules (confirmed with the user 2026-12-08)**
- Hitting the final star still ends the game as a win. It now pays, in this order:
  1. the winning ball's end-of-ball bonus from issue 1d (× 6, Nova's multiplier);
  2. a win bonus of 50,000;
  3. 25,000 for every spare ball.
- Spare balls = `ballsLeft - 1`: the ball that hit the star does not count. Extra balls on the
  table during a multiball never count (they are not in `ballsLeft`).
- The win bonus and the spare-ball bonus are flat: not multiplied by the level, and the same on
  Easy, Normal and Hard.
- The whole bonus is in the score before the high-score check, so it counts for the table.
- The win card counts the three lines up into the total over about 2 s; any press skips it.
  Initials entry (issue 1e) and the difficulty picker (issue 2b) come after the count-up.
- The star's pull on the ball stays as it is.
- Not chosen: a victory lap after the win, a repeatable jackpot star, bonus sizes that scale
  with difficulty. Do not build these.

**Tasks**
- [ ] `src/config.ts`: `export const WIN_BONUS = { base: 50000, perSpareBall: 25000 } as const`.
      Keep it out of `POINTS`, so it cannot be passed to `award()` and get the level multiplier.
- [ ] `src/game-state.ts`: new `GameState.winBonus: { ball: number; base: number; spareBalls:
      number; spares: number; total: number } | null` (null until a win; reset by
      `createGameState`, so by `restart` too). `win(state, ballBonus = 0)` computes
      `spareBalls = max(0, ballsLeft - 1)`, fills `winBonus`, adds `total` to `score`, raises
      `highScore` if beaten, then sets status `won`. The points are added directly, not through
      `addScore` (which would multiply them and returns 0 once the game is over). `ballBonus`
      arrives already multiplied.
- [ ] `src/world.ts`: on the `final-target` hit, take the current ball's tally from issue 1d's
      `src/bonus.ts`, multiply it by the level multiplier, clear the tally, and pass it to
      `win()`. Emit a `winBonus` event. In a multiball the other balls are removed as on a door.
- [ ] Check the door path from issue 1d (the ball bonus is paid when a ball goes through a
      door): the tally is paid with the multiplier of the level being left and cleared before
      `advanceLevel`. If issue 1d did not build this, build it here and record it.
- [ ] `src/render/win-bonus.ts` (cards hook): on the win card, three lines ("Ball bonus",
      "Win bonus", "Spare balls × N") tick up one after the other into a running total, using
      the count-up look and the `bonusTick` / `bonusDone` sounds from issue 1d. The line
      "Spare balls × 0" is shown with 0, so the player learns that spares pay. `game.score`
      already holds the final total; the count-up is display only, so a skip or a reload
      cannot lose points.
- [ ] `src/main.ts`: on a win, run the count-up first; a press after issue 1e's 600 ms input
      guard skips to the end. Only then start initials entry (if the score qualifies) or show
      the picker. The qualify check uses the score with the bonus.
- [ ] HUD and cards: the win card's total and the HUD "best" show the score with the bonus.
- [ ] Dev setting in `src/dev.ts`: `?demo=win` shows the win card with a sample bonus (2 spare
      balls) counting up.
- [ ] README: in the scoring section, add the win bonus and that spare balls pay on a win.
- [ ] Tests:
      `src/game-state.test.ts`: win with 1, 2 and 4 balls left pays 50,000 / 75,000 / 125,000
      plus the ball bonus passed in; the bonus is not multiplied; `highScore` includes it; a
      second `win()` adds nothing; `restart` clears `winBonus`; the amounts are the same on
      each difficulty.
      `src/world.test.ts`: a scripted Nova game with the star summoned and a flipped ball
      placed on it ends `won` with `score` = score before + ball tally × 6 + 50,000 + 25,000 ×
      spares; a win during a multiball counts spares from `ballsLeft` only; a ball through a
      door on level 1 is paid its tally × 1 and the next level starts with an empty tally.
      `src/render.test.ts`: the win card draws at the start, middle and end of the count-up,
      with 0 and with 3 spare balls.
      A stub-storage test: a win whose score only makes the top 10 because of the bonus asks
      for initials, and the saved entry holds the score with the bonus.
- [ ] Autoplay bot (`src/autoplay.test.ts`): for games that end in a win, report the bonus and
      its share of the final score.

### Verification Plan
- `npx vitest run src/game-state.test.ts src/world.test.ts src/render.test.ts src/high-scores.test.ts`:
  all pass.
- `npm test && npm run build`: green.
- A test that plays the same scripted Nova state two ways: (a) hit the star at once with 2 spare
  balls; (b) drain both spare balls without scoring, then hit the star. (a) must end exactly
  50,000 higher than (b). This is the proof that holding balls back from the star no longer
  pays by itself.
- `grep -n "WIN_BONUS" src/` shows it is read only in `src/game-state.ts` (and tests): no
  second place computes the bonus.

### Phase Summary
_(write when phase completes)_
