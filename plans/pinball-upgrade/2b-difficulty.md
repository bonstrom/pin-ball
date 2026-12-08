# Issue 2b: Pick a difficulty when starting a game

| | |
| --- | --- |
| Wave | 2 |
| Start when | 1e is merged (in practice: all of wave 1) |
| Runs beside | 2a |
| Unblocks | 3c |

Design and rules: `plans/pinball-upgrade.md`. Seams: Phase Summary of `0a-foundation.md`.
High-score storage and cards: Phase Summary of `1e-high-scores.md`.

The player picks Easy, Normal or Hard before a game starts. The difficulty changes only the
level targets (the points needed to open each door, and to summon the final target). Balls,
ball saver, door pull, physics and point values are the same on every difficulty.

Status: Not started   <!-- Not started | In progress | Complete -->

**Seams to use (built by issue 0a; do not open up the shared files another way)**
- Register drawing with one line in `src/render/index.ts` (`cards` and `hud` hooks). The E/N/H tag goes in the slot 0a reserved for it.
- `src/storage.ts`: add `pinball.difficulty`. Touch zones and shortcut keys (`1` `2` `3`, `Q` `E`, Tab) are entries in the lists in `src/touch.ts` and `src/input.ts`; shortcut letters do nothing while initials are typed.
- Issue 2a runs beside this one and also adds a column to the bot's report in `src/autoplay.test.ts`.
- Drawing goes in hooks and uses `frame.kit` (text, glow, card, popup, burst) and colours from `frame.theme`; a colour literal that must not change in dark mode gets `// mode-independent`.

**Rules (confirmed with the user 2026-12-08)**
- Easy = today's targets (commit `e5d8377`: 5000, 12000, 21000, 32000, 45000, 60000).
- Normal = the harder targets that issue 5a tunes. Hard = harder still; issue 5a tunes it too.
- Until issue 5a runs, Normal uses today's targets and Hard uses 1.3× today's, rounded to 1000.
- A separate top-10 high-score table per difficulty, shown as three tabs (Easy / Normal /
  Hard) on the game-over and win cards. The cards open on the tab of the difficulty just
  played; a score only has to qualify for that difficulty's table.
- The difficulty is chosen before a game and cannot change during it. The last choice is
  remembered in this browser; the first time it is Normal.

**Tasks**
- [ ] New pure module `src/difficulty.ts`: `type Difficulty = 'easy' | 'normal' | 'hard'`,
      `DIFFICULTIES` in that order with label and one-letter tag, `parseDifficulty(value)`
      (anything unknown gives `'normal'`), `next` / `previous` (wrap around).
- [ ] `src/levels.ts`: replace `target: number` with `targets: Record<Difficulty, number>` and
      add `targetFor(level, difficulty)`. Every place that reads `level.target` goes through
      it. Keep `src/levels.test.ts` checks that targets rise level by level on each difficulty
      and that easy ≤ normal ≤ hard on each level.
- [ ] `src/game-state.ts`: `GameState.difficulty`; `createGameState(difficulty)` and
      `restart` keep it unless a new one is passed. The door and final target use
      `targetFor(level, state.difficulty)`.
- [ ] `src/storage.ts` (from issue 1e): `loadDifficulty` / `saveDifficulty` under key
      `pinball.difficulty`, tolerant of missing or bad values.
- [ ] Start card: the page now opens on a start card (a new `title` status, or a flag on
      `ready`, whichever fits issue 0a's seams better) with the pony title, the three choices
      and "Press Enter" / "Tap to start". The game-over and win cards show the same picker
      after the initials are saved (issue 1e), so a new game can start on another difficulty.
- [ ] Keyboard on the start card and game-over/win cards: ←/→ (and `1`/`2`/`3`) change the
      choice, Enter starts. Flippers must not change the choice by accident: keep issue 1e's
      600 ms input guard, and on the start card ←/→ only change the choice, they do not flip.
- [ ] `src/touch.ts`: three tap zones (Easy / Normal / Hard buttons) on the start and end
      cards, reported as taps like `pause` / `shot`; a tap on the chosen button, or on the card
      outside the buttons, starts the game.
- [ ] `src/render/difficulty.ts` (cards hook): draw the picker as three rounded buttons, the
      chosen one in the level palette's accent (same look as the high-score tabs). HUD: a small E/N/H tag next to the level name
      in the top bar, in the difficulty slot issue 0a reserved.
- [ ] High scores (issue 1e's module): one table per difficulty, stored as
      `{ easy: Entry[], normal: Entry[], hard: Entry[] }` under `pinball.highScores`.
      `qualifies` and `insert` work on the table of the game's difficulty. `parse` accepts the
      old single-array format from issue 1e and moves it to `normal` (the migrated `---`
      entry included). HUD "best" shows the top score of the current difficulty.
- [ ] High-score tabs on the game-over and win cards: three tabs (Easy / Normal / Hard) above
      the table, the active one in the level palette's accent, opening on the difficulty just
      played; the new entry is highlighted on its tab. Switch tabs with Tab / Shift+Tab (or
      `Q`/`E`, so ←/→ stay free for the difficulty picker); on touch, tap a tab. Each tab
      shows "No scores yet" when empty. The card must still fit 600×900 on a phone.
- [ ] Dev settings in `src/dev.ts`: `?difficulty=easy|normal|hard` starts on that difficulty
      and skips the start card. Autoplay bot: `DIFFICULTY=easy|normal|hard` env switch,
      default `normal`.
- [ ] Tests: `src/difficulty.test.ts` (parse, wrap-around); `src/levels.test.ts` (targets per
      difficulty as above, `targetFor`); `src/game-state.test.ts` (door opens at the target for
      the chosen difficulty, restart keeps it); `src/high-scores.test.ts` (old single table moves
      to `normal`, a score goes only into its own difficulty's table, a score that qualifies on
      Easy but not on Hard); `src/touch.test.ts` (the three picker zones and the three tabs);
      `src/render.test.ts` (start card with each choice, end card with the picker, tabs with 0 and
      10 entries, each tab active).

### Verification Plan
- `npx vitest run src/difficulty.test.ts src/levels.test.ts src/game-state.test.ts src/high-scores.test.ts src/touch.test.ts src/render.test.ts`:
  all pass.
- `npm test && npm run build`: green.
- A test with a stub storage: the first load shows Normal; pick Hard, play to game over, reload:
  Hard is pre-selected, the saved entry is on the Hard tab only, and the end card opens on
  the Hard tab.
- A test with a scripted world on Easy: the door on level 1 opens at exactly 5000 level points,
  as on commit `e5d8377`.

### Phase Summary
_(write when phase completes)_
