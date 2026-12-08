# Issue 1e: High-score table with initials

| | |
| --- | --- |
| Wave | 1 |
| Start when | 0a and 0b are merged |
| Runs beside | 1a, 1b, 1c, 1d, 1f |
| Unblocks | 2b, 3c |

Design and rules: `plans/pinball-upgrade.md`. Seams: Phase Summary of `0a-foundation.md`.

A top-10 table kept in this browser. When a game ends (game over or win) with a score that
makes the table, the player confirms three initials, pre-filled with the last ones used.

Issue 3c later adds a win bonus and a count-up on the win card before the initials: decide
whether a score qualifies from `game.score` at the moment entry starts, not earlier.

Issue 2b later splits the table into one per difficulty, shown as tabs. Build a single table
here, but keep the table logic working on one `Entry[]` passed in, so issue 2b can hold three.

Status: Complete      <!-- Not started | In progress | Complete -->

**Seams to use (built by issue 0a; do not open up the shared files another way)**
- Register drawing with one line in `src/render/index.ts` (`cards` hook); dev settings in `src/dev.ts`.
- `src/storage.ts` already exists (`load` / `save` on strings, with the old high score moved into it). Add the new keys there.
- While initials are entered, turn on `input.textEntry`: letter keys then only type and never fire a shortcut (`M` mute, `L` dark mode, `Q` / `E` tabs, `P` pause).
- Touch zones are entries in the zone list in `src/touch.ts`, not edits to an `if` chain.
- Drawing goes in hooks and uses `frame.kit` (text, glow, card, popup, burst) and colours from `frame.theme`; a colour literal that must not change in dark mode gets `// mode-independent`.

- [x] New pure module `src/high-scores.ts`: `Entry { initials, score, level, won, date }`;
      `qualifies(table, score)` (score > 0 and better than the 10th entry, or fewer than 10);
      `insert(table, entry)` (sorted by score, newest first on ties, cut to 10, returns the
      rank); `parse(json)` that tolerates missing or corrupt data and returns `[]`.
- [x] Storage through `src/storage.ts` from issue 0a (the only place that touches
      `localStorage`): key `pinball.highScores` for the table and `pinball.initials` for the
      last initials. Migration: if the table is empty and the old `pinball.highScore` is above
      0, create one entry with initials `---` from it. Keep writing `pinball.highScore` too, so
      an older cached build still works.
- [x] `GameState.highScore` stays as the top score; seed it from the table's first entry.
- [x] New pure module `src/initials.ts`: state `{ letters: [a, b, c], cursor }`, with actions
      `type(letter)`, `up()`, `down()`, `left()`, `right()`, `backspace()`. Alphabet A–Z plus
      space. Starts from the saved initials, or `AAA` the first time.
- [x] `src/main.ts`: when the game ends and the score qualifies, enter an `enteringInitials`
      mode: keyboard letters type, ↑/↓ change the letter, ←/→ move, Enter saves; Enter with
      nothing changed also saves (one press when pre-filled). Only after saving does Enter (or
      a tap) start a new game. A score that does not qualify skips entry, as today.
- [x] `src/input.ts`: with `textEntry` on, expose typed letter keys and ↑ for the entry mode without changing the
      play controls (flippers must not start a new game or change letters by accident: ignore
      input for the first 600 ms of the card).
- [x] `src/touch.ts`: on the entry card, tap zones for an up and a down arrow above and below
      each letter and an "OK" button; they are reported as taps the same way as today's
      `pause` / `shot` zones.
- [x] `src/render/high-scores.ts` (cards hook): on the game-over and win cards draw the entry
      row (three big letters with arrows, the active one highlighted) when entering, then the
      top-10 table with rank, initials, score and pony reached; the new entry is highlighted. A
      win is marked with a star. The cards must still fit the 600×900 table on a phone.
- [x] HUD "best" keeps showing the top score.
- [x] Dev settings: `?demo=initials` shows the entry card; `?demo=scores` shows a full table of
      sample entries.
- [x] Tests: `src/high-scores.test.ts` (qualify, insert order, ties, cut to 10, corrupt JSON,
      migration from the old key), `src/initials.test.ts` (typing, wrap-around, cursor,
      pre-fill), `src/touch.test.ts` cases for the new zones, `src/render.test.ts` drawing both
      cards with 0 and 10 entries.

### Verification Plan
- `npx vitest run src/high-scores.test.ts src/initials.test.ts src/touch.test.ts src/render.test.ts`:
  all pass.
- `npm test && npm run build`: green.
- A test simulating two games in a row with a stub storage: the first asks for initials from
  `AAA`, the second is pre-filled with the first game's initials and saves with a single Enter.

### Phase Summary
Branch `issue/1e-high-scores`, cut from `a3cb277`.

**Verification results (2026-12-08)**
- `npx vitest run src/high-scores.test.ts src/initials.test.ts src/score-board.test.ts src/touch.test.ts src/render.test.ts`: pass.
- `npm test`: 221 passed, 3 skipped (0a: 193 passed, 3 skipped). `npm run build`: ok. `npm run perf:check`: 2 passed, budget unchanged.
- Two games in a row with a stub store: `src/score-board.test.ts` ("two games in a row"): AAA the first time, ZOE typed, Enter saves; the second game opens pre-filled with ZOE and a single Enter saves.
- Migration tested in `src/high-scores.test.ts` for: nothing stored, only the old key (one blank-initials entry, stored at once, not repeated), table present (old key ignored), storage throwing or missing.
- Screenshots (built game, headless Chromium, phone 390x844 at scale 3 and desktop 1280x900): game-over and win cards with ten rows, with the entry block, saved with the highlighted row, empty table. Ten rows plus the entry block fit the card on the phone, nothing overlaps; the card hides the core's small card.
  Typing ZOE and Enter in the real browser saved and highlighted the row.

**Public pieces**
- `src/high-scores.ts`: `Entry`, `TABLE_SIZE`, `qualifies(table, score)`, `insert(table, entry)` (in place, returns the 0-based rank or -1), `parse`, `serialize`, `shownInitials`. All on one `Entry[]` (issue 2b: keep one per difficulty and give each its own storage key).
- `src/initials.ts`: `InitialsState`, `createInitials(saved?)`, `type/up/down/left/right/backspace`, `initialsText`, `ENTRY_LAYOUT` (positions shared by drawing and touch).
- `src/storage.ts`: keys `highScores`, `initials`; `loadHighScores()` (does the migration), `saveHighScores`, `loadInitials`, `saveInitials`. `pinball.highScore` is still written by `main.ts`.
- `src/score-board.ts`: `ScoreBoard` (phase `idle | entering | saved | shown`, `table`, `initials`, `rank`, `best`, `view()`, `update(game, input, taps, now)` returns true when a new game should start, `begin(...)`), the singleton `board`, `ENTRY_LOCK_MS` 600, `SAVED_LOCK_MS` 400. Store and date are injectable.
- `src/touch.ts`: zones `initialsUp0..2`, `initialsDown0..2`, `initialsOk`, in `ENTRY_ZONES`. They are active only while `touch.entryZones` is true (main sets it from `board.phase`), so every other tap is unchanged.
- `src/render/high-scores.ts` (`highScoresDrawing`, registered in `src/render/index.ts`), dev `?demo=initials` and `?demo=scores` in `src/dev.ts`.

**Departures and notes**
- Migrated entry has blank initials (shown as `---`), not the string `---` (wave brief).
- Qualifying is decided in `ScoreBoard.begin`, called on the first frame the game is over, from `game.score`. Issue 3c (win bonus before the entry): do not call `update` for the table until the count-up is done, or call `begin` yourself after it; `update` starts entry itself when phase is `idle`, so the simplest change is to hold `phase` back until the bonus is counted.
- Backspace was added to `PLAY_KEYS` in `src/input.ts` (the only `input.ts` change); `Input.textEntry` and `takeTyped` from 0a were used as they were. Arrow keys, Space and Enter are read with `takePress`.
- Typing P / M / L etc. during the entry types the letter (tested with the real `Input`).
- The entry card is drawn by the cards hook as a large opaque card over the core's game-over / win card; the core card in `src/render.ts` is untouched (its lines still draw, hidden behind).
- Win rows carry a star after the pony name; the win card has a star either side of the title.
- A tap anywhere (`none`) on the card restarts only after the initials were saved or when the score did not qualify; while entering, only OK saves.
- In a preview build (no `import.meta.env.DEV`) the demo settings do not exist; screenshots set `world.game` through `?perf=1` and the table through `localStorage`.
- `src/main.ts`: `board.update` replaces the old Enter / tap line; `touch.entryZones` line; `new World(board.best)`.
