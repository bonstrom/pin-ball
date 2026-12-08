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

Status: Not started   <!-- Not started | In progress | Complete -->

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
- [ ] `src/perf.ts`: a small recorder with fixed-size ring buffers for: frame interval,
      `update()` time, `draw()` time, physics steps per frame, and input delay = time from a
      `pointerdown` / `keydown` (`event.timeStamp`) to the end of the first `draw()` after the
      step that used it. Gives average, 95th percentile and worst over the last 300 frames.
      No allocation per frame.
- [ ] `?perf=1` shows these numbers as a small text overlay in the top-left corner, plus the
      canvas size in pixels, `devicePixelRatio` and the display's refresh rate. This switch
      must work on the live site (the person who reported the delay can read the numbers off
      their phone), so it is the one URL setting not guarded by `import.meta.env.DEV`. Without
      `?perf=1` the recorder does nothing.
- [ ] `scripts/perf.mjs` (`npm run perf`): builds, serves `dist` with `vite preview` on a free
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
- [ ] Run it on the starting commit and paste the table into the Phase Summary as the baseline.

**Fix: input**
- [ ] Latch presses so a short tap always counts: `TouchInput` and `Input` remember that a
      zone / key went down since the last physics step; `isDown` is true for at least one
      step after a press even if it was released before the step. `src/main.ts` clears the
      latch after each `world.step`. The plunger keeps using the plain held state (a latched
      tap must not fire a weak launch); record this choice.
- [ ] Cache the canvas rectangle used by `toTable` and refresh it on `resize` and
      `orientationchange`, instead of reading it on every `pointerdown`.
- [ ] `src/sound.ts`: create the context with `{ latencyHint: 'interactive' }`. Show
      `audio.baseLatency + audio.outputLatency` in the `?perf=1` overlay.

**Fix: frame time**
- [ ] Cap the canvas resolution: use `Math.min(devicePixelRatio, cap)` in `resize()`, with
      `PERF.maxPixelRatio` in `src/config.ts`. Start at 2; pick the final value from the bench
      and from how the text and thin lines look, and record it.
- [ ] Profile `draw()` under 4× throttling (Chromium trace from the perf script, or timing
      sections with the recorder) and list the five most expensive parts in the Phase Summary.
      Fix those that are cheap to fix: static parts that can move into the cached backdrop,
      gradients rebuilt every frame that can be created once per level, `shadowBlur` glows
      that can be drawn once to a small offscreen canvas and stamped. No visible change in the
      look, except where recorded.
- [ ] Loop: lower the backlog cap in `startLoop` so one frame runs at most 3 physics steps,
      and measure whether it helps under 6× throttling. Keep the change only if the bench
      shows better input delay without the game running visibly slow at 4×; record the result
      either way.
- [ ] Try `getContext('2d', { desynchronized: true })` and the page without the canvas
      `box-shadow`: keep each only if the bench or a real phone shows a gain; record it.
- [ ] Low detail mode (particles and glows reduced when the 95th-percentile frame time stays
      over 25 ms for 3 s; back to full after 10 s under 14 ms): do not build it on the bench
      numbers alone, because headless Chromium draws in software. Show the user the final
      table, and any numbers that came back from a real phone, and build it only if they say
      yes. Record the decision.

**Keep it that way**
- [ ] `src/perf-budget.test.ts`, skipped unless `PERF=1` (like the autoplay bot), run with a new
      `npm run perf:check`: on the stub canvas, count the canvas calls of one frame per level
      (total calls, `createLinearGradient` / `createRadialGradient` calls, `shadowBlur` sets)
      and fail if a level goes over the recorded budget plus 25 %.
- [ ] A physics timing check in the same file, also behind `PERF=1`: 600 `world.step` calls on
      the busiest level take, on average, under 2 ms per step on this machine.
- [ ] Neither check is part of `npm test`: several agents run `npm test` at the same time in a
      parallel wave, and a timing test would fail at random on a loaded machine.
- [ ] `plans/pinball-upgrade.md`, "How to run a wave": the bench and `npm run perf:check` are
      run by whoever merges, after each branch is merged and with nothing else running, not
      inside the parallel branches. The merger raises the budget on purpose when an issue adds
      drawing, and records the bench table in that issue's Phase Summary.
- [ ] README: a short "Performance" note: `?perf=1` and `npm run perf`.

**Tests**
- [ ] `src/touch.test.ts`: a `pointerdown` and `pointerup` with no step in between still
      reports the zone down for exactly one step; a held finger is unchanged; blur clears the
      latch. `src/input.test.ts` (new): the same for keys.
- [ ] `src/world.test.ts` or a new `src/main-loop.test.ts`: a 10 ms tap on the left zone
      between two frames raises the left flipper and emits one `paddle` event.
- [ ] `src/perf.test.ts`: ring buffer statistics, input-delay pairing, no recording when off.
- [ ] `src/render.test.ts`: with `devicePixelRatio` 3 the canvas is sized with the cap.

**Hand over**
- [ ] Ask the user whether to deploy this fix by itself now (`npm run deploy`, the game as it
      is today plus this issue), since the report is about the live site. This is the one
      exception to "deploy only at the end", and only with the user's yes.
- [ ] Give the user the link with `?perf=1` to pass on to the player who reported the delay,
      and ask for the phone model, the browser, and a photo of the overlay. If numbers come
      back, add them to the Phase Summary; they decide whether the low detail task is needed.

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

### Phase Summary
_(write when phase completes: include the baseline and final perf tables, the pixel-ratio cap
chosen, which suspects were real, and what was tried and dropped)_
