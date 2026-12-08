# Issue 3b: One special per pony

| | |
| --- | --- |
| Wave | 3 |
| Start when | 1b and 2a are merged (in practice: all of wave 2) |
| Runs beside | 3a, 3c |
| Unblocks | 4a |

Design and rules: `plans/pinball-upgrade.md`. Read the Phase Summaries of issues 0a, 1b and 2a
(the reserved zone per table) first.

Each special is a `Feature` in its own file under `src/specials/`, switched on by
`Layout.special`, with its drawing in `src/render/specials/`. Small changes are fine if one
plays badly: record the change and the reason in the Phase Summary.

Status: Complete   <!-- Not started | In progress | Complete -->

**Seams to use (built by issue 0a; do not open up the shared files another way)**
- Register with one line in `src/features/index.ts` and one in `src/render/index.ts`; new events are one line each in `GameEvent`, sounds in `SOUNDS`, points in `POINTS`, dev settings in `src/dev.ts`.
- `Layout.special` is a placeholder `{ kind: string }` in `src/table.ts`: replace it with the tagged union.
- Balloon: `capture()` from `src/capture.ts` (issue 1b). Prism: `world.setMultiplier('prism', 2)`, which stacks with multiball by itself.
- Skip balls with `ball.layer === 'upper'` or a `state` other than `live`. Loop over `world.balls`. Forces and moving parts go in `onSubstep`.
- Drawing goes in hooks and uses `frame.kit` (text, glow, card, popup, burst) and colours from `frame.theme`; a colour literal that must not change in dark mode gets `// mode-independent`.

- [x] `src/table.ts`: `Layout.special` as a tagged union, one variant per pony with its
      positions and numbers; set it on each layout in `src/layouts.ts` inside the reserved zone.
- [x] **Buttercup, butterflies** (`butterflies.ts`): two or three butterflies drift across the
      open middle on slow curved paths (reuse the moving-target mechanic from issue 1b but as
      sensors: the ball passes through). Catching one scores 400 base points, it bursts into
      sparkles and a new one flutters in after 5 s.
- [x] **Cider, falling apple** (`apple.ts`): every 8th hit on the tree bumpers shakes loose an
      apple that falls straight down at a steady, slow speed (a sensor, not a physics ball).
      The ball touching it before it reaches the flippers scores 1500; otherwise it fades.
      One apple at a time.
- [x] **Confetti, balloon lift** (`balloon.ts`): a balloon tied low on one side. A ball that
      touches it is captured (`capture()` from issue 1b), carried up the clear column to
      y ≈ 150 in about 1.5 s, and let go with a small sideways drift; scores 500. 6 s cooldown,
      shown by the balloon re-inflating.
- [x] **Crystal, prism** (`prism.ts`): a target near the top; hitting it lights "double
      points" for 10 s through `world.setMultiplier('prism', 2)` (stacks with multiball to ×4).
      20 s cooldown after it ends. The table gets rainbow glints while lit and the HUD shows a
      "×2" timer.
- [x] **Gale, wind gusts** (`wind.ts`): every 12–18 s a gust blows for 3 s, left or right,
      announced 1 s ahead by streaks. It adds a small sideways acceleration (start at 0.12
      px/frame²) to balls above y = 620 only, so it never pushes a ball off a flipper. Uses a
      seeded random source so tests are repeatable.
- [x] **Nova, star magnet** (`magnet.ts`): a magnet star in the reserved circle. A ball inside
      its radius is pulled towards a circular orbit around it and flung out after at most one
      turn, scoring 300 per pass. 2 s cooldown per ball. It must not hold a ball for more than
      1.5 s and must not act on a ball heading for the open final star.
- [x] All specials: ignore balls on a rail (upper layer), work with several balls (multiball),
      stop during level transitions, and are cleaned up when the level changes. The magic
      sparkle can trigger the prism and the butterflies, nothing else.
- [x] Events and sounds: `butterfly`, `appleDrop`, `appleCatch`, `balloon`, `prism`, `gust`,
      `magnet` in `src/sound.ts`. Point values in `src/config.ts` under `SPECIAL`.
- [x] Drawing: each in the pony's palette, consistent with the raised-and-lit pastel look.
- [x] Dev setting `?special=now` triggers the level's special immediately (apple drops, gust
      starts, prism lights).
- [x] Tests, one file per special under `src/specials/`: the trigger, the score, the cooldown,
      the safety rule (apple one at a time; balloon releases inside the table; prism multiplier
      on and off; wind never applies below y = 620 and is deterministic with a seed; magnet
      releases within 1.5 s). Plus a shared test: each special with three balls and with a
      ball on a rail does not throw. `src/render.test.ts` draws each special in its active
      state.

### Verification Plan
- `npx vitest run src/specials src/render.test.ts src/layouts.test.ts`: all pass.
- `npm test && npm run build`: green.
- `AUTOPLAY=1 MINUTES=6 npx vitest run src/autoplay.test.ts --silent=false`: each table's
  special fires at least once (add the count to the bot's report), no stuck ball, and
  drains/min on Gale and Nova is at most 1.3× the value recorded in issue 2a.

**Results (2026-12-08, run at the final commit):**
- `npx vitest run src/specials src/render.test.ts src/layouts.test.ts`: 9 files pass, 1 skipped
  (the AUTOPLAY-only bot below); 198 tests pass, 1 skipped.
- `npm test`: 35 files pass, 3 skipped; 562 tests pass, 4 skipped. `npm run build`: green.
  `npm run perf:check`: passes (budget re-recorded, see below); physics 0.09 ms per step on L4.
- `AUTOPLAY=1 MINUTES=6 ...autoplay.test.ts`: passes (no stuck ball). The new `specials/min`
  column: L1 10.3, L2 1.7, L3 1.8, L4 0.8, L5 3.8, L6 6.8, so every special fires many times in
  6 minutes. drains/min: Gale 1.7 (2a: 1.57, 1.08×), Nova 1.8 (2a: 1.90, 0.95×).

### Phase Summary

**What was built.** Each pony now has one special. Each is a `Feature` in `src/specials/`,
switched on by `Layout.special` and drawn by a module in `src/render/specials/`. None of them
adds a physics body: each one is a geometric sensor or a force, so 2a's zone tests and the
layout tests still hold.

| Table | Special | Where it lives (reserved zone) |
| --- | --- | --- |
| Buttercup | 3 butterflies, 400 each, back 5 s after a catch | They fly on slow Lissajous paths inside the open middle rect x 140-440, y 350-435. The door shot passes above them. |
| Cider | Apple shaken loose by every 8th tree-bumper hit; falls at 1.2 px/frame; 1500 if caught | It falls from y 345 to 640 between x 165 and 225, below the tree and left of the door lane. Pips under the tree count the hits. |
| Confetti | Balloon at (68, 528): `capture()`, rises to y 200 in 1.5 s, lets go at (4, -1.5); scores 500; refills over 6 s | In the clear left column. |
| Crystal | Prism at (185, 160), r 18: ×2 for 10 s, then rests 20 s | Top-left zone. The HUD pill "PRISM ×2 Ns" sits in the top bar. Rainbow beams and glints show while it is lit. |
| Gale | A gust every 12-18 s, warned 1 s ahead, blows for 3 s at 0.12 px/frame², only above y 620, seeded | The force acts over the whole table above y 620. The streaks are drawn in the two zones beside the funnel. |
| Nova | Star magnet at (300, 290), field r 70, orbit 40: 300 per pass, holds at most 1.3 s and at most one turn, then flings the ball upward; 2 s cooldown per ball | Inside the reserved circle. |

**Public API**
- `SpecialSpec` and `SpecialKind` (`src/table.ts`).
- `SPECIAL` points (`src/config.ts`).
- `SPECIALS` and `triggerSpecial(world)` (`src/specials/index.ts`).
- Per special:
  - `butterfliesOf`, `butterflyPosition`
  - `appleOf`, `dropApple`
  - `balloonOf`, `balloonFill`, `liftY`
  - `prismOf`, `prismLeftMs`, `lightPrism`
  - `windOf`, `windPhase`, `windStrength`, `seedWind`, `gustNow`
  - `magnetOf`
  - The `*Now` helpers used by `?special=now`.
- `SPECIAL_DRAWINGS` (`src/render/specials/index.ts`).

**Shot kinds** (each reported through `world.shot`). Other issues can use these without
importing anything from 3b:

| Kind | Id | Ball |
| --- | --- | --- |
| `butterfly` | butterfly index | the ball, or null for the sparkle |
| `appleDrop` | `''` | — |
| `apple` | `''` | the catching ball |
| `balloon` | `''` | the ball |
| `prism` | `''` | the ball, or null for the sparkle |
| `gust` | `'left'` / `'right'` | null |
| `magnet` | `''` | the ball |

**Registration points**
- `FEATURES`: `...SPECIALS` at the end.
- `DRAWINGS`: `...SPECIAL_DRAWINGS` at the end.
- `GameEvent`: 7 events appended: `butterfly`, `appleDrop`, `appleCatch`, `balloon`, `prism`, `gust`, `magnet`.
- `SOUNDS`: 7 entries appended. All are short, with volumes 0.18-0.5.
- `SPECIAL` appended to `config.ts`.
- `DEV_SETTINGS.special` and one doc line in `src/dev.ts`.
- One entry, `specials/min`, appended to `COLUMNS` in `src/autoplay.test.ts`.

**Fairness proof**
- Each special file steps the real world to check its own rule:
  - The apple: one at a time.
  - The balloon: lets the ball go in the open table, never into an outlane, and never hangs as the only ball.
  - The magnet: over a grid of 320 entries, it always lets go within 1.3 s and after at most one turn, and the release goes upward.
  - The wind: over a grid of drops, a gust held on in either direction sends no more falling balls to an outlane than still air does (still 1, left 0, right 0).
- Bot: 30 simulated minutes, seeds 7, 99 and 12345, special off and on. Results are means over the 3 seeds (`src/specials/specials-autoplay.test.ts`):

| Table | drains/min off → on | ppm off → on | specials/min |
| --- | --- | --- | --- |
| Buttercup | 1.66 → 1.66 (0 %) | 6196 → 10174 (+64 %) | 9.9 |
| Cider | 1.74 → 1.74 (0 %) | 30987 → 32520 (+5 %) | 0.5 |
| Confetti | 1.62 → 1.35 (−17 %) | 54603 → 61979 (+14 %) | 1.8 |
| Crystal | 1.81 → 1.81 (0 %) | 68171 → 78027 (+14 %) | 0.8 |
| Gale | 1.52 → 1.57 (+3 %) | 85712 → 80075 (−7 %) | 4.1 |
| Nova | 1.75 → 1.75 (0 %) | 98570 → 116263 (+18 %) | 6.9 |

The butterflies, apple and prism are pure sensors: they leave the ball's path unchanged, so the
drains are the same with them on or off. The worst single seed was Gale seed 99, at +16 %.

**Departures from the issue text**
- **Prism:** it is a sensor the ball rolls over, not a solid target. A solid one would add a
  body inside 2a's zone. It scores `SPECIAL.prism` = 250 when lit.
- **Balloon:**
  - It rises to y 200, not y 150, because the reserved column starts at y 180.
  - It holds the ball at the height where the ball touched it, then eases up.
- **Magnet:**
  - It holds at most 1.3 s, safely under the 1.5 s limit.
  - It lets go once the ball has turned ¾ of a circle and is moving upward. Otherwise it lets go
    at one full turn or at 1.3 s, whichever comes first. This makes every release go up the
    table.
  - A ball knocked out of the field is let go without a fling.
- **Wind:** three numbers tuned with `wind.test.ts`:
  - The push is capped at the wind's own speed (3.5 px/frame).
  - It fades out from y 420 down to y 620.
  - It is zero within 40 px of the downwind wall.

  The first values (a 60 px fade, a 30 px wall gap, a 4 px/frame cap) sent more falling balls
  into the outlanes than still air.
- **Apple:**
  - A separate `appleDrop` shot is reported when the apple falls; the catch is reported as `apple`.
  - Pips under the tree show the hit count.
- **Butterflies:** the catch radius is 15 px plus the ball's radius.
- **`src/layouts.test.ts`:** "a ball dropped anywhere ... never comes to rest" now counts
  stillness only while the ball is `live`. Before, a ball dropped onto Confetti's balloon was
  held still for 1.5 s on purpose and the test failed.
- **`src/perf-budget.test.ts`:** `BUDGET` re-recorded, with the reason in its comment. The steady
  frame has 26-56 more calls and no new gradient or blur. While a special is active the frame
  is busier, up to about 1100 calls on Crystal (lit prism) and 1190 on Nova (magnet pass). That
  is not measured in the budget.

**Open points**
- The scoring rate rises on Buttercup (+64 %) and Nova (+18 %): butterflies are caught about 10
  times a minute. This is a matter for 5a's balance pass, using `SPECIAL` in `config.ts`.
- Gale's wind lowers the scoring rate by about 7 %.
- Nobody has listened to the new sounds yet.
- The multiball soak in `src/multiball.test.ts` runs with the specials on (the default
  `FEATURES`), but it does not set them off on purpose. `src/specials/specials.test.ts` does:
  three balls, `triggerSpecial` and a rail ball on every table.
