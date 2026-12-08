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

Status: Complete   <!-- Not started | In progress | Complete -->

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
- [x] `src/config.ts`: `export const WIN_BONUS = { base: 50000, perSpareBall: 25000 } as const`.
      Keep it out of `POINTS`, so it cannot be passed to `award()` and get the level multiplier.
- [x] `src/game-state.ts`: new `GameState.winBonus: { ball: number; base: number; spareBalls:
      number; spares: number; total: number } | null` (null until a win; reset by
      `createGameState`, so by `restart` too). `win(state, ballBonus = 0)` computes
      `spareBalls = max(0, ballsLeft - 1)`, fills `winBonus`, adds `total` to `score`, raises
      `highScore` if beaten, then sets status `won`. The points are added directly, not through
      `addScore` (which would multiply them and returns 0 once the game is over). `ballBonus`
      arrives already multiplied.
- [x] `src/world.ts`: on the `final-target` hit, take the current ball's tally from issue 1d's
      `src/bonus.ts`, multiply it by the level multiplier, clear the tally, and pass it to
      `win()`. Emit a `winBonus` event. In a multiball the other balls are removed as on a door.
- [x] Check the door path from issue 1d (the ball bonus is paid when a ball goes through a
      door): the tally is paid with the multiplier of the level being left and cleared before
      `advanceLevel`. If issue 1d did not build this, build it here and record it.
- [x] `src/render/win-bonus.ts` (cards hook): on the win card, three lines ("Ball bonus",
      "Win bonus", "Spare balls × N") tick up one after the other into a running total, using
      the count-up look and the `bonusTick` / `bonusDone` sounds from issue 1d. The line
      "Spare balls × 0" is shown with 0, so the player learns that spares pay. `game.score`
      already holds the final total; the count-up is display only, so a skip or a reload
      cannot lose points.
- [x] `src/main.ts`: on a win, run the count-up first; a press after issue 1e's 600 ms input
      guard skips to the end. Only then start initials entry (if the score qualifies) or show
      the picker. The qualify check uses the score with the bonus.
- [x] HUD and cards: the win card's total and the HUD "best" show the score with the bonus.
- [x] Dev setting in `src/dev.ts`: `?demo=win` shows the win card with a sample bonus (2 spare
      balls) counting up.
- [x] README: in the scoring section, add the win bonus and that spare balls pay on a win.
- [x] Tests:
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
- [x] Autoplay bot (`src/autoplay.test.ts`): for games that end in a win, report the bonus and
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
Branch `issue/3c-win-bonus`, cut from `main` at `f5f3f9c`.

**Verification results (2026-12-08)**
- `npx vitest run src/win-bonus.test.ts src/render/win-bonus.test.ts src/levels.test.ts src/world.test.ts`: pass. New files: `src/win-bonus.test.ts` (26 tests) and `src/render/win-bonus.test.ts` (4).
- `npm test`: 527 passed, 3 skipped (main at `f5f3f9c`: 497 passed). `npm run build`: ok. `npm run perf:check`: 2 passed, `BUDGET` unchanged (the card only draws on a win).
- Same scripted Nova state two ways (`src/win-bonus.test.ts`, "holding both spare balls back"): (a) star at once with 2 spare balls pays ball bonus + 100,000; (b) both spare balls drained first, then the star, pays 50,000. The win bonus of (a) is 50,000 higher than (b)'s.
- Score before + ball bonus + 50,000 + 25,000 x spares = score after, for 0, 1 and 2 spare balls on Easy, Normal and Hard (9 cases, a real ball placed on the star), and in a real multiball (`startMultiball`, 3 balls, x2 on).
- `grep -n WIN_BONUS src/`: read only in `src/game-state.ts` (defined in `src/config.ts`).
- Autoplay, `MINUTES=1`: Nova's door run wins; the new column printed `100600 (89%, 1.1 min)`: about 100,600 bonus, 89% of the score of that short run (so it says little), worth 1.1 minutes of play at the bot's rate (90,000 points/min).
- Screenshots (preview build, headless Chromium, phone 390x844 at scale 3 and desktop 1280x900), through a real win (`world.endBall(ball, 'star')` through `window.__pinball`): in `/tmp/claude-1000/s/226524889928/scratchpad/shots-3c/` (`<phone|desktop>-<2spare|0spare>-1-start|2-mid|3-done`, and for 2 spare plus phone 0 spare `4-board-entering`, `5-board-saved`). The count card, then the board's card with initials (AAA, then typed ZOE), tabs, ten rows and the picker, fit the phone; nothing overlaps. On the phone the skip and the continue were real touch taps.

**What was built**
- `src/config.ts`: `WIN_BONUS = { base: 50000, perSpareBall: 25000 }` (outside `POINTS`).
- `src/game-state.ts`: `GameState.winBonus: WinBonus | null` (`{ ball, base, spareBalls, spares, total }`), `win(state, ballBonus = 0)`. Spare balls = `max(0, ballsLeft - 1)` read at the moment of the star (the winning ball does not count; extra balls of a multiball are not in `ballsLeft`). The whole `total` goes into `score` at once, directly (no multiplier), raises `highScore`, sets `won`. A second call does nothing. `restart` clears it.
- `src/world.ts` (shared, small): `GameEvent` `'winBonus'` (silent); public `winBallBonus` (set by a feature's `onBallEnd` for `star`, read by `endBall`, zeroed after); `endBall` passes it to `win()` and emits `winBonus`.
- `src/scoring-extras.ts`: the `'star'` branch of `onBallEnd` takes the tally and sets `world.winBallBonus = bonusBase(tally) * scoreMultiplier(world.game)` instead of paying it. Drain and door still use `payBallBonus`.
- `src/win-count.ts` (pure): `WIN_COUNT` timings, `winCountView(bonus, elapsedMs)`, class `WinCount` and the singleton `winCount` (`update(game, input, taps, now)`, `takeEvents()`, `view(game)`, `phase`, `elapsed`).
- `src/render/win-bonus.ts` (`winBonusDrawing`, `cards`): "YOU WIN!" with stars, 1d's `drawCountUpCard` scaled 1.4x (three rows, running total), "Total score N" and "Press Enter / Tap to skip | continue". It covers the whole table with an opaque theme gradient, hiding the core's win card and the board's card behind it.
- `src/main.ts`: `winCount.update` before `board.update`; the sounds are played from `winCount.takeEvents()`; while it returns true the board is not called (`enter = !counting && board.update(...)`).
- `src/dev.ts`: `?demo=win` (final level, 3 balls, 2,700 ball bonus, so 2 spare balls); `?demo=won` still works and pays the bonus for the balls it has. README: the win bonus in Rules and `demo=win` in the dev list.

**Rules as built**
- Flow: star hit -> score final -> win card (`YOU WIN!`, rows empty, +0) for 1,700 ms while the victory jingle plays -> the three rows fill one after the other as one running total counts up over 2,000 ms in 20 ticks (`bonusTick` x19, `bonusDone` on the 20th) -> the card waits (Enter or a tap on the card to go on; 3.5 s without a press goes on by itself) -> `board.update` runs for the first time, so `begin` sees the final score and asks for initials or shows the picker.
- One press does one thing. While counting, a press after 600 ms skips to the end (plays `bonusDone`, nothing else); when the count is at its end, a press after 400 ms goes on. The press that goes on is used up: the board gets the card from the next frame, with no Enter or tap, so it cannot save initials or start a game (tested: `saved` stays empty, `go` false). Taps count only on the card (`none`), not on the flipper buttons or the HUD. While counting, the board's keys (tabs, picker) are taken and dropped, so they do not act on the card later.
- Rows: "Ball bonus", "Win bonus", "Spare balls x N" (with 0, a row of 0 is shown at the end). Rows with nothing before the delay show only labels.
- Ball bonus under the multiplier: the star's ball bonus is `bonusBase x level multiplier` only. The multiball's x2 does not double it, and no named multiplier does. Reason: the issue says "tally x level multiplier" (x6 on Nova) and the win bonus is flat; and `multiball`'s own `onBallEnd` runs before scoring-extras' and ends its x2 first, so the door and drain paths already pay level-only in a multiball (a door's bonus did before this issue). Using `scoreMultiplier(game)` without named multipliers makes the star's bonus independent of the feature order.
- Sound: the `victory` jingle (about 1.7 s) plays when the star is hit; the music is silent from that moment (main's `setTrack(-1)`); the count starts 1,700 ms later, so the ticks never overlap the jingle; `bonusDone` closes the count, or plays at once on a skip (it may overlap the jingle's tail if skipped early).
- Door path (the checkbox): 1d had built it (paid before `advanceLevel`, at the level being left, tally cleared). Tested here: a ball through the door on level 1 is paid tally x 1, the next level starts with an empty tally.
- Multiball at the star: any flipped ball wins, `endBall` removes the others, `win()` runs once; spares come from `ballsLeft` only.

**Departures from the issue text**
- The count card is not a state of the world: it lives in `src/win-count.ts` (real time, `performance.now`), not world time, because the world's time keeps running but the count must work from the first frame of the win card; it is display only.
- The count has a 1,700 ms still delay before it counts (to leave the jingle alone) and waits for a second press at its end, instead of going straight to the board: the issue says only "any press skips it". 2b's note ("hold the board back, handle Enter and a tap yourself") is followed.
- Tests: three existing tests changed because a win now pays: `src/levels.test.ts` "win ends the game..." and "restart after a win..." (expected high score now includes 50,000 + 2 x 25,000 for the 3 balls those tests hold) and `src/world.test.ts` "the final star pays the bonus before the win" (renamed "...pays the ball bonus and the win bonus"; expected score adds the win bonus). The new tests are in two new files, not appended to `game-state.test.ts` and `world.test.ts`, to avoid merge conflicts with 3a and 3b.
- The bot column's share of score is measured on the door run (which scores almost nothing besides the bonus), so it is near 90%; the "min" figure is the more useful number.

**Open points**
- 4a: the card uses theme colours only (`bgTop`, `bgBottom`, `hud`, `accent`, `text`, `outline`); no literals. Check it in dark mode.
- 5a: tune the bonus against real rates: 100,000 is about 1.1 minutes of Nova play for the bot at 90,000 points/min; a Normal/Hard player scores less per minute, so the bonus is a larger part of the game.
- The core's own "Congratulations!" card in `src/render.ts` and the board's card are still drawn under the count card (hidden by it); the HUD still reads "THE STAR IS OUT - HIT IT!" on the win frames (as before).
- Weakly verified: no person has heard the ticks after the jingle or tried the 3.5 s auto-continue on a phone; the keyboard skip and continue ran through unit tests and one desktop screenshot run (Enter continue), the touch ones in a real browser.
