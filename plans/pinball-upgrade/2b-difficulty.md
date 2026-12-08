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

Status: Complete   <!-- Not started | In progress | Complete -->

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
- [x] New pure module `src/difficulty.ts`: `type Difficulty = 'easy' | 'normal' | 'hard'`,
      `DIFFICULTIES` in that order with label and one-letter tag, `parseDifficulty(value)`
      (anything unknown gives `'normal'`), `next` / `previous` (wrap around).
- [x] `src/levels.ts`: replace `target: number` with `targets: Record<Difficulty, number>` and
      add `targetFor(level, difficulty)`. Every place that reads `level.target` goes through
      it. Keep `src/levels.test.ts` checks that targets rise level by level on each difficulty
      and that easy ≤ normal ≤ hard on each level.
- [x] `src/game-state.ts`: `GameState.difficulty`; `createGameState(difficulty)` and
      `restart` keep it unless a new one is passed. The door and final target use
      `targetFor(level, state.difficulty)`.
- [x] `src/storage.ts` (from issue 1e): `loadDifficulty` / `saveDifficulty` under key
      `pinball.difficulty`, tolerant of missing or bad values.
- [x] Start card: the page now opens on a start card (a new `title` status, or a flag on
      `ready`, whichever fits issue 0a's seams better) with the pony title, the three choices
      and "Press Enter" / "Tap to start". The game-over and win cards show the same picker
      after the initials are saved (issue 1e), so a new game can start on another difficulty.
- [x] Keyboard on the start card and game-over/win cards: ←/→ (and `1`/`2`/`3`) change the
      choice, Enter starts. Flippers must not change the choice by accident: keep issue 1e's
      600 ms input guard, and on the start card ←/→ only change the choice, they do not flip.
- [x] `src/touch.ts`: three tap zones (Easy / Normal / Hard buttons) on the start and end
      cards, reported as taps like `pause` / `shot`; a tap on the chosen button, or on the card
      outside the buttons, starts the game.
- [x] `src/render/difficulty.ts` (cards hook): draw the picker as three rounded buttons, the
      chosen one in the level palette's accent (same look as the high-score tabs). HUD: a small E/N/H tag next to the level name
      in the top bar, in the difficulty slot issue 0a reserved.
- [x] High scores (issue 1e's module): one table per difficulty, stored as
      `{ easy: Entry[], normal: Entry[], hard: Entry[] }` under `pinball.highScores`.
      `qualifies` and `insert` work on the table of the game's difficulty. `parse` accepts the
      old single-array format from issue 1e and moves it to `normal` (the migrated `---`
      entry included). HUD "best" shows the top score of the current difficulty.
- [x] High-score tabs on the game-over and win cards: three tabs (Easy / Normal / Hard) above
      the table, the active one in the level palette's accent, opening on the difficulty just
      played; the new entry is highlighted on its tab. Switch tabs with Tab / Shift+Tab (or
      `Q`/`E`, so ←/→ stay free for the difficulty picker); on touch, tap a tab. Each tab
      shows "No scores yet" when empty. The card must still fit 600×900 on a phone.
- [x] Dev settings in `src/dev.ts`: `?difficulty=easy|normal|hard` starts on that difficulty
      and skips the start card. Autoplay bot: `DIFFICULTY=easy|normal|hard` env switch,
      default `normal`.
- [x] Tests: `src/difficulty.test.ts` (parse, wrap-around); `src/levels.test.ts` (targets per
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
Branch `issue/2b-difficulty`, cut from `main` at `6371695`.

**Verification results (2026-12-08)**
- `npx vitest run src/difficulty.test.ts src/levels.test.ts src/game-state.test.ts src/high-scores.test.ts src/touch.test.ts src/render.test.ts`: 6 files, 93 tests pass.
- `npm test`: 454 passed, 3 skipped (main at `6371695`: 415 passed, 3 skipped). `npm run build`: ok. `npm run perf:check`: 2 passed, `BUDGET` unchanged (the steady game frame draws only the new HUD tag).
- Stub-storage test (`src/score-board.test.ts`, "first load: Normal; pick Hard, ..."): the first load offers Normal; → picks Hard, Enter starts and stores it; the game-over entry is saved on Hard only (Easy and Normal stay empty); a new `ScoreBoard` on the same store ("reload") pre-selects Hard, its best is the Hard entry, and the next end card opens on the Hard tab.
- Scripted world (`src/world.test.ts`, "issue 2b: on easy the level 1 door opens at exactly 5000 ..."): through `world.scorePoints`, 4999 level points leave the door shut, the 5000th opens it (event, `doorPassable`); the same on Normal (5000) and Hard (7000). `src/levels.test.ts` compares Easy with the literal list 5000, 12000, 21000, 32000, 45000, 60000.
- Migration tested from every starting state (`src/high-scores.test.ts`): nothing stored, only `pinball.highScore`, 1e's single table (with its `---` entry) plus the old key, the three tables stored, storage throwing or missing. Each writes at most once and loses no entry.
- `node scripts/perf.mjs --levels 1-2 --rates 4 --seconds 6`: the bench taps the start card and plays both levels (4x: 58.5 fps, input delay 44.0 / 59.8 ms, taps 12 / 12, holds 12 / 12; numbers taken with other agents running, for "it plays", not for comparison).
- `AUTOPLAY=1 MINUTES=0.1 DIFFICULTY=hard`: runs, last column `target(hard)=7000 ... 78000`.
- Screenshots of the preview build, phone 390x844 at scale 3 and desktop 1280x900 (in the coordinator's scratchpad, `shots-2b/`): start card with each choice, HUD tag (E/N/H), initials entry with the tabs, game-over card on each tab, the picker, the win card saved, a card that did not qualify, an empty tab ("No scores yet"). Three tabs + entry + OK + ten rows fit the phone card; nothing overlaps. A real touch run (playwright touchscreen) picked Easy with one tap, started with a second tap on it, and switched to the Hard tab with a tap.

**Decisions**
- Card flow. The start card shows only when the page loads (`board.showTitle()` in `src/main.ts`); after a game over or win there is no start card: the end card itself carries the picker once the initials are saved (or at once when the score did not qualify), and Enter / a tap starts the next game on the chosen difficulty.
  - Keyboard on the start card: ←/→ (wrap) and 1/2/3 choose, Enter starts. Touch: a tap on another button chooses it; a tap on the chosen button or on the card (`none` zone) starts. Taps on the flipper, plunger, shot and HUD zones do nothing there.
  - While the start card is up `src/main.ts` does not step the world at all, so the plunger, flippers and magic shot cannot act; Space and P presses are taken and dropped (P does not pause; a HUD tap does not pause); M and the mute icon work; the music is silent (`setTrack(-1)`) and starts with the game. Each frame `setDifficulty(world.game, choice, best)` keeps the waiting game on the choice, so the HUD tag, the target and BEST behind the card follow it.
  - End cards: the picker's keys and buttons are ignored for issue 1e's 600 ms after the card appears (and 400 ms after saving); Enter and a tap on the card keep 1e's behaviour exactly. Tabs: Tab / E next, Shift+Tab / Q previous (wrap), or tap a tab; the card opens on the tab just played; saving switches back to the played tab so the new row is in view.
  - During the initials: Q and E type; Tab, Shift+Tab, 1/2/3 are taken and do nothing; a tapped tab only changes which table is shown (never saves or cancels); the entry row is shown on its own tab only.
  - Every card key is taken every frame (also during play), so a press made while playing never acts on a later card.
- The start-card state lives in the `ScoreBoard` (new phase `title`), not in `GameState`: every `World` built by tests and the bot starts as before (`ready`, Normal), with no card in the way.
- High scores: `pinball.highScores` now holds `{ easy, normal, hard }`. Migration (in `loadHighScores`, runs until that format is stored, then never): 1e's single array moves to Normal whole; with no scores stored at all, `pinball.highScore` becomes one blank-initials Normal entry. Normal, because until 5a Normal has the targets those scores were made on. The result is written at once, even when empty, so an old best score showing up later is not carried over again. `src/main.ts` no longer writes `pinball.highScore` (it is now only read by the migration).
- HUD BEST = `game.highScore`, which starts from the top entry of the difficulty being played (`board.bestFor(d)`), as before it rises with the score.
- `?perf=1`: the bench (`scripts/perf.mjs`) taps the start card at table (277, 300) and waits for `__pinball.board.phase !== 'title'` before playing; `window.__pinball` gained `board`.

**Public pieces**
- `src/difficulty.ts`: `Difficulty`, `DIFFICULTIES` (`{ id, label, tag }`), `DIFFICULTY_IDS`, `DEFAULT_DIFFICULTY` (`'normal'`), `parseDifficulty`, `infoOf`, `next`, `previous`.
- `src/levels.ts`: `Level.targets: Record<Difficulty, number>` (Easy 5000..60000; Normal = Easy; Hard 7000, 16000, 27000, 42000, 59000, 78000), `targetFor(level, difficulty)`. Issue 5a changes the Normal and Hard numbers there; the test "until issue 5a: Normal is the same as Easy and Hard is 1.3×" must then be replaced by 5a's numbers.
- `src/game-state.ts`: `GameState.difficulty`; `createGameState(highScore = 0, difficulty = 'normal')`; `currentTarget(state)` (every door / star check and the HUD use it); `setDifficulty(state, d, highScore)` (only before a game has started); `restart(state, difficulty?, highScore?)`. `World.restart(difficulty?, highScore?)` passes them on.
- `src/high-scores.ts`: `ScoreTables`, `emptyTables`, `parseTables(json) -> { tables, format: 'tables' | 'single' | 'none' }`, `serializeTables`; `parse` / `serialize` still work on one array.
- `src/storage.ts`: `KEYS.difficulty` (`pinball.difficulty`), `loadDifficulty` / `saveDifficulty`; `loadHighScores(): ScoreTables` (migration), `saveHighScores(tables)`.
- `src/score-board.ts`: `ScoreBoard.tables`, `difficulty` (game played; its table counts), `tab`, `choice`, phase `title`, `showTitle()`, `bestFor(d)`, `best` (of `difficulty`), `table` (get/set `tables[difficulty]`), `view() -> { table, rank, tab }`. `ScoreStore.loadScores(d)` / `saveScores(table, d)`, optional `loadDifficulty` / `saveDifficulty`. `update` returns true to start a game on `board.choice`.
- `src/card-layout.ts`: `CARD_LAYOUT` (start card, entering card, finished card: tops, heights, tab and picker rows), `buttonX(i)`, `inButton`, `CardView`.
- `src/touch.ts`: zones `pickEasy|Normal|Hard`, `tabEasy|Normal|Hard`; `PICK_ZONES`, `TAB_ZONES`, `CARD_ZONES[view]`; `TouchInput.card: CardView | null` (main sets it from `board.phase`). Checked before everything else only while a card is up, so the old zone grid test is unchanged. A mouse may click these zones too.
- `src/input.ts`: `KeyQ`, `KeyE`, `Digit1..3`, `Tab`, `ShiftTab` in `SHORTCUT_KEYS`.
- `src/render/difficulty.ts` (`difficultyDrawing`, `cards` + `hud`): the start card, the end-card picker ("NEXT GAME"), the HUD tag in `HUD_SLOTS.difficulty` (accent dot with E/N/H, then the name), and the shared `drawButtonRow` (tabs and picker look). `src/render/high-scores.ts` now places its card by `CARD_LAYOUT`, draws the tabs, "No scores yet" on an empty tab, and the difficulty in the score line.
- `src/dev.ts`: `?difficulty=easy|normal|hard`; `applyDevSettings` now returns whether any setting applied, and any dev setting skips the start card. Bot: `DIFFICULTY=` env, column `target(<difficulty>)`.

**Shared-file changes beyond a registration line**
- `src/main.ts`: start-card handling (P taken but ignored, early return without stepping, `setDifficulty` each frame), `touch.card` line, `world.restart(board.choice, board.bestFor(board.choice))`, `setTrack(-1)` on the card, `board` in `window.__pinball`; removed the `pinball.highScore` writes.
- `src/input.ts`: Shift+Tab is reported as code `ShiftTab` (3 lines in the key handlers), besides the list entries.
- `src/touch.ts`: the `card` property, the zone lists, and the pointerdown line choosing the list plus the mouse filter.
- `src/world.ts`: `restart` takes optional `difficulty`, `highScore`; `forceDoorOpen` uses `currentTarget`. `src/render.ts`: the HUD door text and the "Reach N to summon the star" label use `currentTarget`.
- `src/dev.ts`: `applyDevSettings` returns a boolean.

**Departures from the issue text**
- `createGameState(highScore, difficulty)` instead of `createGameState(difficulty)`: every existing caller passes the high score first.
- The start card is a board phase (`title`), not a `GameState` status or a flag on `ready`.
- `parseTables` (new) accepts the old single array; `parse` stays the single-table parser.
- Any dev URL setting skips the start card, not only `?difficulty` (otherwise `?demo=...`, `?level=...` would be hidden behind it).
- A mouse can click the picker buttons and tabs (desktop), not only the keyboard.
- Existing tests changed because the issue changes what they read or store: `src/levels.test.ts`, `src/dev.test.ts`, `src/world.test.ts` read `targetFor(level, 'normal')` instead of `level.target` (same numbers); `src/autoplay.test.ts` reads the target through `targetFor` (plus one column); `src/high-scores.test.ts`'s migration block was rewritten for the three-table format (1e's four cases are all still covered, now as five).

**For issue 3c (win bonus)**
- `board.update` calls `begin` on the first frame the game is over (phase `idle` -> `entering` or `shown`); `begin` reads `game.score`, `game.difficulty` and sets `tab` / `choice`. To count the bonus first, hold the board back (do not call `board.update` until the count-up is done, or keep `phase` at `idle` and call it afterwards) — the picker and tabs appear only after `begin`, so nothing else changes. While held, keep taking Enter yourself (a press skips the count-up).
- The win card is `src/render/high-scores.ts`'s card at `CARD_LAYOUT.shown` (top 60, 630 tall: tabs at y 212, table 250..537, picker label 564, picker 604, prompt 662) or `CARD_LAYOUT.entering` (top 40, 790 tall). There is no free room on either for the three bonus lines: draw the count-up as its own card (or the popup slot) before the board's card appears, or shorten the table while counting.
- The qualify check is per difficulty (`qualifies(board.tables[game.difficulty], game.score)`); the bonus is the same on every difficulty.

**Open points**
- Issue 4a: the start card, tabs and picker use `WHITE` (`// mode-independent`) for the card and the chosen button's text, like issue 1e's card; the rest comes from the theme. Its sun/moon icon goes in `HUD_SLOTS.mode` (x 538..560), right of the tag (x 476..532); the tag needs no change.
- Issue 5a: tune `targets.normal` and `targets.hard` in `src/levels.ts` (Easy must stay as it is; a test checks the literal list) and replace the interim "1.3×" test.
- The bot only changes its target column with `DIFFICULTY` (its worlds play the same; difficulty changes nothing else).
- Weakly verified: keyboard flows ran in a real browser only through the screenshot script (keys 1/2/3, Enter, Tab, E, ←); touch flows through one playwright touchscreen run (pick, start, tab). No person has played it on a phone.
