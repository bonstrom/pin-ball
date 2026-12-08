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

Status: Not started   <!-- Not started | In progress | Complete -->

**Seams to use (built by issue 0a; do not open up the shared files another way)**
- Register drawing with one line in `src/render/index.ts` (`cards` hook); dev settings in `src/dev.ts`.
- `src/storage.ts` already exists (`load` / `save` on strings, with the old high score moved into it). Add the new keys there.
- While initials are entered, turn on `input.textEntry`: letter keys then only type and never fire a shortcut (`M` mute, `L` dark mode, `Q` / `E` tabs, `P` pause).
- Touch zones are entries in the zone list in `src/touch.ts`, not edits to an `if` chain.
- Drawing goes in hooks and uses `frame.kit` (text, glow, card, popup, burst) and colours from `frame.theme`; a colour literal that must not change in dark mode gets `// mode-independent`.

- [ ] New pure module `src/high-scores.ts`: `Entry { initials, score, level, won, date }`;
      `qualifies(table, score)` (score > 0 and better than the 10th entry, or fewer than 10);
      `insert(table, entry)` (sorted by score, newest first on ties, cut to 10, returns the
      rank); `parse(json)` that tolerates missing or corrupt data and returns `[]`.
- [ ] Storage through `src/storage.ts` from issue 0a (the only place that touches
      `localStorage`): key `pinball.highScores` for the table and `pinball.initials` for the
      last initials. Migration: if the table is empty and the old `pinball.highScore` is above
      0, create one entry with initials `---` from it. Keep writing `pinball.highScore` too, so
      an older cached build still works.
- [ ] `GameState.highScore` stays as the top score; seed it from the table's first entry.
- [ ] New pure module `src/initials.ts`: state `{ letters: [a, b, c], cursor }`, with actions
      `type(letter)`, `up()`, `down()`, `left()`, `right()`, `backspace()`. Alphabet A–Z plus
      space. Starts from the saved initials, or `AAA` the first time.
- [ ] `src/main.ts`: when the game ends and the score qualifies, enter an `enteringInitials`
      mode: keyboard letters type, ↑/↓ change the letter, ←/→ move, Enter saves; Enter with
      nothing changed also saves (one press when pre-filled). Only after saving does Enter (or
      a tap) start a new game. A score that does not qualify skips entry, as today.
- [ ] `src/input.ts`: with `textEntry` on, expose typed letter keys and ↑ for the entry mode without changing the
      play controls (flippers must not start a new game or change letters by accident: ignore
      input for the first 600 ms of the card).
- [ ] `src/touch.ts`: on the entry card, tap zones for an up and a down arrow above and below
      each letter and an "OK" button; they are reported as taps the same way as today's
      `pause` / `shot` zones.
- [ ] `src/render/high-scores.ts` (cards hook): on the game-over and win cards draw the entry
      row (three big letters with arrows, the active one highlighted) when entering, then the
      top-10 table with rank, initials, score and pony reached; the new entry is highlighted. A
      win is marked with a star. The cards must still fit the 600×900 table on a phone.
- [ ] HUD "best" keeps showing the top score.
- [ ] Dev settings: `?demo=initials` shows the entry card; `?demo=scores` shows a full table of
      sample entries.
- [ ] Tests: `src/high-scores.test.ts` (qualify, insert order, ties, cut to 10, corrupt JSON,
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
_(write when phase completes)_
