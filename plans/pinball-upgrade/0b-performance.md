# Issue 0b: Performance and flipper response

| | |
| --- | --- |
| Wave | 0 |
| Start when | now (nothing needed) |
| Runs beside | 0a (foundation) |
| Unblocks | wave 1, together with 0a. Merged into `main` before 0a |

Design and rules: `plans/pinball-upgrade.md`.

**The report.** A player on an Android phone felt a delay between touching the screen and the
paddle moving (told to the user, 2026-12-08; no device model or browser known). It may be that
phone. This issue measures first, fixes what the measurements and the code reading below
support, and leaves tools behind so later issues cannot make it worse unnoticed.

It runs beside issue 0a, in its own worktree cut from the same commit, and is merged first: the
report is about the game that is live today, so this fix must be deployable by itself. Issue 0a
rebases onto it. Do not move or rename drawing helpers here (0a moves them into
`src/render/kit.ts` after the rebase); changing what is inside them is fine.

Status: Complete   <!-- Not started | In progress | Complete -->

**Suspects from reading the code (2026-12-08, commit `70e764b`; not measured yet)**
1. *Short taps can be lost.* The flippers read `touch.isDown('left')` once per physics step
   (`src/main.ts`). A finger that goes down and up between two frames is removed from
   `TouchInput.pointers` before any step sees it, so the flipper never moves. The slower the
   frames, the longer the tap that gets lost. Keyboard has the same hole (`Input.held`).
2. *Canvas at full device resolution.* `resize()` in `src/render.ts` sizes the canvas with the
   whole `devicePixelRatio`. On a phone with ratio 3 that is about nine times the pixels of
   ratio 1, drawn every frame with about 28 gradients / shadow blurs. Slow frames add directly
   to the delay, because input is only read once per frame.
3. *Input waits for the next frame.* A touch is acted on at the next `requestAnimationFrame`
   and shown one frame later: one to two frames at best (17–33 ms at 60 Hz), more when frames
   are slow.
4. *Catch-up after slow frames.* `startLoop` runs up to 6 physics steps (100 ms backlog) in
   one frame, each with 8 substeps. On a slow phone this can keep frames slow.
5. *Sound latency.* `new AudioContext()` in `src/sound.ts` uses the default latency; on
   Android the "paddle" click can come 100 ms or more after the touch and make the flipper
   feel late even when it is not.
6. *By design:* the flipper takes about 54 ms to sweep up (56° at `FLIPPER.upSpeed` 18 rad/s).
   Do not change it here (it would change the physics and the bot's tuning); record it.
7. *Small:* `getBoundingClientRect()` on every `pointerdown` forces a layout; the canvas has a
   large CSS `box-shadow`; the 2D context is created without the `desynchronized` hint.

**Measure first**
- [x] `src/perf.ts`: a small recorder with fixed-size ring buffers for: frame interval,
      `update()` time, `draw()` time, physics steps per frame, and input delay = time from a
      `pointerdown` / `keydown` (`event.timeStamp`) to the end of the first `draw()` after the
      step that used it. Gives average, 95th percentile and worst over the last 300 frames.
      No allocation per frame.
- [x] `?perf=1` shows these numbers as a small text overlay in the top-left corner, plus the
      canvas size in pixels, `devicePixelRatio` and the display's refresh rate. This switch
      must work on the live site (the person who reported the delay can read the numbers off
      their phone), so it is the one URL setting not guarded by `import.meta.env.DEV`. Without
      `?perf=1` the recorder does nothing.
- [x] `scripts/perf.mjs` (`npm run perf`): builds, serves `dist` with `vite preview` on a free
      port, opens it in the headless Chromium that Playwright has in `~/.cache/ms-playwright`
      (add `playwright-core` as a dev dependency and start the cached binary by `executablePath`:
      `~/.cache/ms-playwright/chromium_headless_shell-1255/*/chrome-headless-shell`, checked
      2026-12-08, it starts with `--no-sandbox`; do not download another browser) with a
      phone viewport (412×915, device scale factor 3, touch) and CPU throttling 4× and 6×
      (`Emulation.setCPUThrottlingRate`). For each level 1–6 it plays 20 s with scripted
      touches on the flipper zones (hold, and 30 ms taps) and prints a table: frames per
      second, update ms, draw ms, input delay (average / 95th), and taps that moved a flipper
      out of taps sent. `--json` writes the same to a file. Headless Chromium draws in
      software, so the numbers are for comparing before and after, not absolute phone values.
- [x] Run it on the starting commit and paste the table into the Phase Summary as the baseline.

**Fix: input**
- [x] Latch presses so a short tap always counts: `TouchInput` and `Input` remember that a
      zone / key went down since the last physics step; `isDown` is true for at least one
      step after a press even if it was released before the step. `src/main.ts` clears the
      latch after each `world.step`. The plunger keeps using the plain held state (a latched
      tap must not fire a weak launch); record this choice.
- [x] Cache the canvas rectangle used by `toTable` and refresh it on `resize` and
      `orientationchange`, instead of reading it on every `pointerdown`.
- [x] `src/sound.ts`: create the context with `{ latencyHint: 'interactive' }`. Show
      `audio.baseLatency + audio.outputLatency` in the `?perf=1` overlay.

**Fix: frame time**
- [x] Cap the canvas resolution: use `Math.min(devicePixelRatio, cap)` in `resize()`, with
      `PERF.maxPixelRatio` in `src/config.ts`. Start at 2; pick the final value from the bench
      and from how the text and thin lines look, and record it.
- [x] Profile `draw()` under 4× throttling (Chromium trace from the perf script, or timing
      sections with the recorder) and list the five most expensive parts in the Phase Summary.
      Fix those that are cheap to fix: static parts that can move into the cached backdrop,
      gradients rebuilt every frame that can be created once per level, `shadowBlur` glows
      that can be drawn once to a small offscreen canvas and stamped. No visible change in the
      look, except where recorded.
- [x] Loop: lower the backlog cap in `startLoop` so one frame runs at most 3 physics steps,
      and measure whether it helps under 6× throttling. Keep the change only if the bench
      shows better input delay without the game running visibly slow at 4×; record the result
      either way.
- [x] Try `getContext('2d', { desynchronized: true })` and the page without the canvas
      `box-shadow`: keep each only if the bench or a real phone shows a gain; record it.
- [ ] Low detail mode (particles and glows reduced when the 95th-percentile frame time stays
      over 25 ms for 3 s; back to full after 10 s under 14 ms): do not build it on the bench
      numbers alone, because headless Chromium draws in software. Show the user the final
      table, and any numbers that came back from a real phone, and build it only if they say
      yes. Record the decision.
      *Open (2026-12-08): not built. The final bench already meets the frame-rate aim at 4×,
      and there are no real-phone numbers yet. This waits for the user's answer and the
      player's `?perf=1` photo.*

**Keep it that way**
- [x] `src/perf-budget.test.ts`, skipped unless `PERF=1` (like the autoplay bot), run with a new
      `npm run perf:check`: on the stub canvas, count the canvas calls of one frame per level
      (total calls, `createLinearGradient` / `createRadialGradient` calls, `shadowBlur` sets)
      and fail if a level goes over the recorded budget plus 25 %.
- [x] A physics timing check in the same file, also behind `PERF=1`: 600 `world.step` calls on
      the busiest level take, on average, under 2 ms per step on this machine.
- [x] Neither check is part of `npm test`: several agents run `npm test` at the same time in a
      parallel wave, and a timing test would fail at random on a loaded machine.
- [x] `plans/pinball-upgrade.md`, "How to run a wave": the bench and `npm run perf:check` are
      run by whoever merges, after each branch is merged and with nothing else running, not
      inside the parallel branches. The merger raises the budget on purpose when an issue adds
      drawing, and records the bench table in that issue's Phase Summary.
- [x] README: a short "Performance" note: `?perf=1` and `npm run perf`.

**Tests**
- [x] `src/touch.test.ts`: a `pointerdown` and `pointerup` with no step in between still
      reports the zone down for exactly one step; a held finger is unchanged; blur clears the
      latch. `src/input.test.ts` (new): the same for keys.
- [x] `src/world.test.ts` or a new `src/main-loop.test.ts`: a 10 ms tap on the left zone
      between two frames raises the left flipper and emits one `paddle` event.
- [x] `src/perf.test.ts`: ring buffer statistics, input-delay pairing, no recording when off.
- [x] `src/render.test.ts`: with `devicePixelRatio` 3 the canvas is sized with the cap.

**Hand over**
- [ ] Ask the user whether to deploy this fix by itself now (`npm run deploy`, the game as it
      is today plus this issue), since the report is about the live site. This is the one
      exception to "deploy only at the end", and only with the user's yes.
      *Open: a sub-agent that cannot ask the user implemented this issue. The coordinator asks
      after merging 0b.*
- [ ] Give the user the link with `?perf=1` to pass on to the player who reported the delay,
      and ask for the phone model, the browser, and a photo of the overlay. If numbers come
      back, add them to the Phase Summary; they decide whether the low detail task is needed.
      *Open, for the coordinator: the link is <https://bonstrom.github.io/pin-ball/?perf=1>
      (it works once 0b is deployed).*

### Targets
In `npm run perf`, phone viewport, on every level, compared with the baseline run:
- Every scripted 30 ms tap moves a flipper (taps moved = taps sent), at 4× and at 6×.
- Input delay at the 95th percentile at least 30 % lower than the baseline, at 4× and at 6×.
- Frames per second not lower than the baseline at either setting.
- Aim, not a pass mark, because the bench draws in software: 55 frames per second and 50 ms
  input delay (95th percentile) at 4×. Record how close it gets.
If a target cannot be met, record the numbers reached and why, and tell the user.

### Verification Plan
- `npx vitest run src/touch.test.ts src/input.test.ts src/perf.test.ts src/render.test.ts src/world.test.ts`:
  all pass. `npm run perf:check`: passes.
- `npm test && npm run build`: green.
- `npm run perf`: the table meets the targets above; paste the baseline and the final table
  side by side into the Phase Summary.
- `AUTOPLAY=1 MINUTES=10 npx vitest run src/autoplay.test.ts --silent=false` before and after:
  points per minute per level within 5 %, which shows the physics and flipper timing did not
  change.
- Not possible from this machine: a run on a real Android phone. The `?perf=1` overlay is the
  stand-in; note in the Phase Summary whether real numbers were received.

### Verification result (2026-12-08, branch `issue/0b-performance`)
Other agents were working on the machine during these runs, so absolute timings are noisy.
The coordinator re-runs the bench alone after the merge.
- `npx vitest run src/touch.test.ts src/input.test.ts src/perf.test.ts src/render.test.ts src/world.test.ts src/main-loop.test.ts`:
  6 files, 62 tests passed. `npm run perf:check`: 2 passed (physics 0.074 ms per step on
  L4 Crystal, 76 bodies).
- `npm test`: 13 files passed, 2 skipped; 156 tests passed, 3 skipped. `npm run build`: passes.
- `npm run perf`: every target met (tables below). Taps moved = taps sent at 4× (105/105) and
  at 6× (89/89). Input delay p95 is 63 % lower at 4× (150.6 → 55.6 ms) and 66 % lower at 6×
  (263.1 → 89.2 ms). Frames per second went from 20.3 to 58.7 at 4× and from 12.0 to 38.8 at
  6×. Aim at 4× (55 fps, 50 ms p95): fps reached (58.7); p95 55.6 ms, about 6 ms short (the
  average is 43.6 ms).
- Autoplay, `MINUTES=10`, before (start commit) and after (final code): the printed lines are
  identical, character for character (same seed, same physics):
  `L1 ppm=29952, L2 41598, L3 38394, L4 37338, L5 50646, L6 44928`.
- Real Android phone: not possible from this machine; no numbers received yet.

### Phase Summary
**Start commit:** `e5d8377`. The worktree was cut there, four plan-only commits behind
`main`, so it was fast-forwarded to `fe479bd` (the plan commits) to get the issue files.
Commits: `774f541` measuring tools (game unchanged; the baseline bench ran here), `9c63ed2`
input latch, pixel-ratio cap and audio latency, `5735fc7` draw fixes, `5556047` budget check
and docs, then this file.

**What exists now (performance tools and rules for later issues)**
- `src/perf.ts`: `PerfRecorder` keeps ring buffers of 300 for frame interval, update ms, draw
  ms, steps per frame and input delay. It also counts presses and flipper raises per side.
  `perfRequested` reads the URL switch. The recorder is off unless `?perf=1`; when off, every
  method returns at once. `startLoop(update, draw, perf?)` in `src/render.ts` feeds it.
- `?perf=1` works on the live site too: on purpose, it is not behind `import.meta.env.DEV`.
  `src/perf-overlay.ts` shows a DOM `<pre>` in the top-left, refreshed twice a second:
  - fps, and the display refresh rate (from the fastest 10 % of frames)
  - frame, update, draw and input delay (avg / p95 / max), and steps per frame
  - canvas size, `devicePixelRatio`, and audio latency (`audioLatencyMs()` in `src/sound.ts`)

  It also sets `window.__pinball = { world, perf }`. Only the bench should use this.
- `npm run perf` (`scripts/perf.mjs`):
  - Builds, then serves the build with `vite preview` on a free port.
  - Runs the cached `chrome-headless-shell` from `~/.cache/ms-playwright` through
    `playwright-core` (a dev dependency): 412×915 at device scale 3 with touch, CPU
    throttling 4× and 6×, 20 s per level.
  - Each cycle holds the right button 350 ms, then taps the left button for 30 ms. "Taps
    moved" counts left flipper raises, so holds and taps never mix.
  - It keeps the game alive: balls are topped up, and level points are held at 0 so the door
    never opens and no level change swallows input.
  - Options: `--json file`, `--rates 4,6`, `--levels 1-6`, `--seconds 20`, `--no-build`,
    `--no-box-shadow`. Under the table it warns if the page saw fewer touches than were sent.
- `npm run perf:check` (`src/perf-budget.test.ts`, skipped in `npm test`) runs two checks:
  - Canvas calls of one steady frame per level, on a counting stub: door closed, ball on the
    plunger, touch buttons shown, window 412×915 at ratio 3. It counts total calls, gradients
    created and non-zero `shadowBlur` sets, and fails above `BUDGET` + 25 %.
  - 600 physics steps on the level with the most bodies must average under 2 ms per step.

  Raise `BUDGET` on purpose when an issue adds drawing.
- New config in `src/config.ts`: `PERF.maxPixelRatio = 2` and `PERF.maxStepsPerFrame = 6`.
- Input:
  - `Input` and `TouchInput` have `isDown` (held, or pressed since the last `clearLatch()`),
    `isHeld` (held now) and `clearLatch()`.
  - `readControls` in `src/controls.ts` builds each step's `Controls`. The flippers use
    `isDown`; the plunger and Space use `isHeld`.
  - `src/main.ts` calls `clearLatches()` after each `world.step` and on the paused path.
    Issue 0a: keep that call order when moving code in `main.ts`, `input.ts` and `touch.ts`.

**Baseline** (commit `774f541` = start + measuring tools only; canvas 1236×1998)

| | fps | update ms | draw ms avg / p95 | input delay ms avg / p95 | taps moved / sent |
| --- | --- | --- | --- | --- | --- |
| 4×, L1 | 21.5 | 1.0 | 2.4 / 3.9 | 110.6 / 142.2 | 14 / 14 |
| 4×, L2 | 19.5 | 1.1 | 2.8 / 3.3 | 131.8 / 154.8 | 12 / 13 |
| 4×, L3 | 19.6 | 1.1 | 2.7 / 4.0 | 118.1 / 154.2 | 13 / 13 |
| 4×, L4 | 20.3 | 1.1 | 2.5 / 3.4 | 127.5 / 153.0 | 13 / 13 |
| 4×, L5 | 20.9 | 1.0 | 2.5 / 3.5 | 120.7 / 145.9 | 14 / 14 |
| 4×, L6 | 20.1 | 1.1 | 2.5 / 3.7 | 127.0 / 153.3 | 14 / 14 |
| **4×, all** | **20.3** | 1.1 | 2.6 / 3.6 | **122.6 / 150.6** | 80 / 81 |
| 6×, L1 | 11.6 | 2.8 | 4.1 / 7.1 | 183.6 / 255.8 | 11 / 11 |
| 6×, L2 | 11.3 | 2.8 | 5.2 / 7.1 | 209.7 / 355.4 | 10 / 11 |
| 6×, L3 | 11.5 | 2.8 | 4.5 / 8.0 | 189.5 / 241.4 | 11 / 11 |
| 6×, L4 | 11.6 | 2.8 | 4.3 / 6.6 | 199.1 / 265.2 | 12 / 12 |
| 6×, L5 | 13.4 | 2.2 | 3.9 / 6.5 | 158.4 / 218.8 | 11 / 11 |
| 6×, L6 | 12.6 | 2.4 | 4.2 / 6.6 | 180.8 / 242.2 | 12 / 12 |
| **6×, all** | **12.0** | 2.6 | 4.4 / 7.0 | **186.9 / 263.1** | 67 / 68 |

The two lost taps in the baseline came from a bench bug, now fixed, not from lost short taps.
Each one lost its hold in the same cycle too: the keep-alive let a ball through the door, and
the level change that followed ignored input.

**Final** (commit `5556047`; canvas 824×1332)

| | fps | update ms | draw ms avg / p95 | input delay ms avg / p95 | taps moved / sent |
| --- | --- | --- | --- | --- | --- |
| 4×, L1 | 60.0 | 0.4 | 2.0 / 3.2 | 45.0 / 54.5 | 19 / 19 |
| 4×, L2 | 59.0 | 0.4 | 2.1 / 3.2 | 42.5 / 53.9 | 17 / 17 |
| 4×, L3 | 57.9 | 0.6 | 2.3 / 3.6 | 43.6 / 57.5 | 18 / 18 |
| 4×, L4 | 56.6 | 0.6 | 2.2 / 3.7 | 42.8 / 56.3 | 16 / 16 |
| 4×, L5 | 60.0 | 0.3 | 1.9 / 2.4 | 44.3 / 56.1 | 17 / 17 |
| 4×, L6 | 58.8 | 0.4 | 2.2 / 3.6 | 43.2 / 55.2 | 18 / 18 |
| **4×, all** | **58.7** | 0.4 | 2.1 / 3.3 | **43.6 / 55.6** | 105 / 105 |
| 6×, L1 | 41.6 | 1.0 | 3.1 / 4.9 | 63.7 / 89.3 | 16 / 16 |
| 6×, L2 | 37.5 | 1.1 | 3.3 / 5.5 | 62.8 / 85.0 | 15 / 15 |
| 6×, L3 | 39.0 | 1.1 | 3.4 / 5.7 | 66.7 / 89.1 | 16 / 16 |
| 6×, L4 | 32.7 | 1.2 | 3.9 / 6.8 | 73.6 / 96.3 | 10 / 10 |
| 6×, L5 | 42.3 | 0.9 | 2.9 / 4.4 | 64.3 / 89.0 | 16 / 16 |
| 6×, L6 | 39.6 | 1.0 | 3.7 / 6.0 | 66.1 / 86.4 | 16 / 16 |
| **6×, all** | **38.8** | 1.1 | 3.4 / 5.5 | **66.2 / 89.2** | 89 / 89 |

"draw ms" times only the JavaScript of `draw()`. Chromium rasterises the canvas afterwards, so
most of the drawing cost shows in the frame time (fps), not in this column.

**Pixel-ratio cap: 2.** It gives most of the gain: on a ratio-3 phone the canvas now has 4
times the pixels of ratio 1 instead of 9. Screenshots of all six levels at ratio 2 keep text
and thin lines as sharp as before. A cap of 1.5 was not tried.

**Draw profile.** Method: a temporary, uncommitted build timed each part of the frame at 4×
with cap 2. A `getImageData` flush before and after each part bills deferred rasterising to
the part that caused it. Times are ms per frame, averaged over the six levels.

Five most expensive parts before the fixes:
1. Glass sheen, 8.84 ms: a clipped gradient fill over the whole table every frame.
2. Bumpers, 3.72 ms.
3. Backdrop blit, 1.88 ms.
4. Drop targets, 1.77 ms.
5. Castle, 1.74 ms. (Flippers 1.52 and HUD 1.41 came next.)

Fixed:
- Glass: drawn once per table into a sprite and stamped at device pixels. The sprite is
  cropped to 505×481 table px, the part where the gradient has colour; past its 0.4 stop the
  gradient is transparent. The glass dropped out of the top list.
- Bumper base rings and their shadows: they never change, so they moved into the cached
  backdrop. Bumpers went from 3.72 to 1.83 ms. Recorded look change: a ring is now drawn
  before rollovers, targets and slingshots instead of after them. No layout puts those on a
  ring, and screenshots before and after match.

After the fixes: backdrop blit 1.92, bumpers 1.83, castle 1.77, targets 1.66, flippers 1.51.
These stay as they are because they are not cheap to fix. The backdrop blit is what clears
the frame. Targets, bumper domes, the castle and the flippers would need pre-rendered sprites
with rotation and sub-pixel placement.

**Loop backlog cap.** With all other fixes in, `maxStepsPerFrame` 6 (today) was benched
against 3:
- 6×: p95 input delay 93.4 vs 97.0 ms; fps 37.8 vs 36.5.
- 4×: p95 65.5 vs 62.1 ms.

That is no gain beyond noise: at about 37 fps a frame rarely needs more than 2 steps. The cap
stays at 6, the same behaviour as before, now as `PERF.maxStepsPerFrame`.

**Tried and dropped** (levels 1-3, compared with a run of the same build without the change):

| Change | 4× p95 / fps | without it | 6× p95 / fps | without it |
| --- | --- | --- | --- | --- |
| `desynchronized: true` | 55.7 ms / 53.8 | 57.8 ms / 55.3 | 89.6 ms / 33.0 | 92.4 ms / 35.9 |
| no canvas `box-shadow` (`--no-box-shadow`) | 59.7 ms / 57.2 | 57.8 ms / 55.3 | 86.4 ms / 38.0 | 92.4 ms / 35.9 |

Both are within noise, so neither was kept and the canvas keeps its shadow. The bench also
cannot see the compositor latency that `desynchronized` is meant to save. Both could be tried
again on a real phone.

**Which suspects were real**
1. Lost short taps: real in the code. A press and release between two frames was never seen by
   a step. The latch fixes it, and `src/main-loop.test.ts` proves it. The bench did not
   reproduce the loss even at baseline, because the page acknowledges each CDP touch before
   the next one is sent.
2. Full device resolution: real, and the biggest cause (fps ×2.9 at 4×, ×3.2 at 6×).
3. Waiting for the next frame: built in; it shrank as frames got faster.
4. Catch-up steps: not significant (see the loop cap).
5. Audio latency: `latencyHint: 'interactive'` is set. It cannot be measured headless; on a
   real phone the overlay shows `baseLatency + outputLatency`.
6. Flipper sweep: about 54 ms (56° at 18 rad/s), unchanged on purpose. Autoplay is identical.
7. Small items: `getBoundingClientRect` is now read once after each resize or orientation
   change instead of on every touch. `desynchronized` and `box-shadow` showed no gain.

**Decisions to know**
- The plunger keeps the plain held state, so a latched tap cannot fire a weak launch. Space
  also keeps the plain held state, which the issue did not ask for: a latched Space would turn
  the aim for one step instead of firing at once, which changes behaviour.
- The canvas rectangle is not re-read straight away. `resize` and `orientationchange` drop it,
  and the next touch reads it once.
- Low detail mode was not built (see its checkbox). No real-phone numbers have come back yet.

#### Bench after the merge into `main` (2026-12-08, commit `915dcd2`, run alone)
This is the table later merges compare with (`npm run perf`, canvas 824x1332, devicePixelRatio 3).

| Throttling | fps | update ms | draw ms (avg / p95) | input delay ms (avg / p95) | taps moved / sent | holds moved / sent |
| --- | --- | --- | --- | --- | --- | --- |
| 4x, all levels | 57.5 | 0.5 | 2.1 / 3.4 | 45.3 / 59.0 | 104 / 104 | 104 / 104 |
| 6x, all levels | 39.1 | 1.0 | 3.3 / 5.3 | 66.4 / 87.7 | 93 / 93 | 93 / 93 |

Per level at 4x, fps and input delay p95: L1 60.0 / 52.9, L2 57.5 / 60.8, L3 54.9 / 62.7,
L4 55.7 / 58.8, L5 57.9 / 58.4, L6 59.2 / 60.2. `npm run perf:check`: 2 passed.
`npm test`: 156 passed, 3 skipped.
