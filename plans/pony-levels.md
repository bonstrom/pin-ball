# Pony Pinball: Themed Levels with a Score Gate

Turn Neon Pinball into a pony-themed pinball game with six levels, one per Mane 6 pony.
Each level has its own table layout, look and score multiplier. Reaching a level's score
target opens a castle door at the top centre. Sending the ball through it loads the next
level. On the last level a final target appears instead. Hitting it wins the game.

## Agreed Design (source of truth, confirmed with user 2026-12-07)

**Levels, in order** (multiplier = level number):

| # | Pony | Multiplier | Level target (multiplied points, tunable) | Theme ideas for the table |
|---|---|---|---|---|
| 1 | Fluttershy | ×1 | 5,000 | Open, gentle layout; butterflies; soft yellow/pink |
| 2 | Applejack | ×2 | 12,000 | Apple-tree bumper cluster; apples; orange/green/red |
| 3 | Pinkie Pie | ×3 | 21,000 | Balloon bumpers; party look; pink/blue/yellow |
| 4 | Rarity | ×4 | 32,000 | Diamond drop targets; white/purple/blue |
| 5 | Rainbow Dash | ×5 | 45,000 | Fast lanes and orbits; rainbow bolt; sky blue + rainbow |
| 6 | Twilight Sparkle | ×6 | 60,000 (shows the final target) | Star targets; magic; lavender/purple/pink |

**Art and style**
- Everything is drawn in code as **original** pony-inspired vector art: colours, coat and mane
  gradients, and each pony's cutie-mark-style symbol (butterflies, apples, balloons, diamonds,
  rainbow bolt, star). Don't copy, download or trace official artwork. No image files.
- The dark neon look is replaced by a **pastel, soft-glow** style: a light pastel table in the
  current pony's palette, soft glows, sparkles and hearts, rounded friendly fonts. Keep the
  existing polish (static backdrop cache, particles, popups, flashes, trails).
- The game is renamed to **Pony Pinball** (window title, HUD, README).

**Tables**
- Each level has its **own layout**, designed by the agent around the pony (see table above).
- Shared on every table: outer frame and dome, flippers, plunger lane and its one-way gate,
  inlane/outlane guides, drain, and the castle-door spot at the top centre of the dome.
- Everything else varies per level: number and position of bumpers, slingshots, drop-target
  banks, rollovers, extra walls and lanes.
- Point values per element type stay as in `POINTS` (bumper 100, etc.) and are multiplied by the
  level multiplier.

**Scoring and HUD**
- Every scoring hit (ball or bullet) awards `POINTS[kind] × level`.
- The game tracks **level points** (counted from 0 on each level; they open the door) and the
  **total score** (sum over all levels).
- The HUD shows the pony name and level (e.g. "Level 3 · Pinkie Pie ×3"), level points against
  the target as a progress bar, total score, high score, balls left and the charge meter.
- High score = best total score, kept in `localStorage` (same key `pinball.highScore` is fine).
- The charge meter fills from ball hits as before. Use the **multiplied** points so it fills
  faster on later levels. ~~It keeps its value across level changes.~~ Changed in Phase 6:
  it starts empty on every level, and only one shot can exist at a time.

**Castle door (levels 1–5)**
- Top centre of the dome, drawn as a closed castle doorway in the pony's palette.
- Closed: a solid wall plugs the gap.
- Opens (blocker removed, glow and animation, jingle) when level points ≥ level target.
- Stays open until the **ball** goes through. Bullets never use it: the blocker stays solid for
  bullets, or bullets bounce off a bullet-only wall there.
- Ball through the door → a short transition (~2 s, with the next pony's name and symbol) →
  next table loads → ball waits on the plunger in `ready` status.
- On level change: remove bullets in flight, clear flashes and cooldowns, keep balls left,
  charge and total score, reset level points to 0.

**Door pull (added in Phase 3, agent decision: needs user OK at playtest)**
- Without help, a flipper shot almost never got through the 40 px door gap (0–11 of 182
  scripted shots per table). So the open door (and the final star) now **draws in** a ball
  that is below it and within a radius, with a strength that falls per level
  (`LEVELS[i].pull`). This also sets the difficulty curve.
- The pull and the final star only work on a ball that has **touched a flipper since it was
  served** (`World.ballFlipped`), so a plunger launch can't fly in or win on its own.

**Final level (Twilight, level 6)**
- No door. When level points ≥ 60,000, a **final target** (star-shaped, glowing) appears at the
  door spot.
- When the ball hits it (bullets don't count), the game stops with status `won`. A
  congratulations screen shows the total score and high score (and "New high score!" if it is
  one). Enter starts a new game at level 1.

**Balls and game over**
- 3 balls for the whole game. Draining keeps you on the same level.
- Game over shows the total score and high score. Enter restarts at level 1 (Fluttershy).

**Bullet**
- Same mechanics as now (aim with Space + arrows, fire on release). Drawn as a magic sparkle in
  the current pony's accent colour. Scores multiplied points. Can't open or enter the door, and
  can't hit the final target.

**Sound**
- Keep code-generated WebAudio effects but make them cuter (chimes, sparkles, bells).
- Add multi-note jingles for `doorOpen`, `levelUp` and `victory`. No music.

**Dev and testing**
- Dev-only URL setting `?level=N` (1–6) starts the game on level N. Only active when
  `import.meta.env.DEV` is true.
- Unit tests for level rules. Headless physics tests on all six tables.

**Git**
- Work on a new branch `pony-theme` (create it from the current HEAD `d5748fb` before
  Phase 1). Commit after each phase passes verification. Don't push.
- Stay inside the WSL Linux filesystem; never touch `/mnt/c` (user rule; pass it on to
  subagents).

**Out of scope**: music, image assets, mobile/touch controls, hosting, changing the controls.

## Codebase Notes (as of d5748fb)
- `src/config.ts`: all constants (`TABLE`, `PHYSICS`, `FLIPPER`, `PLUNGER`, `KICK`, `POINTS`,
  `AIM`, `BULLET`).
- `src/table.ts`: `createTable()` builds a single hard-coded layout. Its `gate` is the
  **plunger-lane one-way gate**. Call the new level exit the **door** to avoid a name clash.
  Collision categories are in `CATEGORY`. The dome is an ellipse (cx 300, cy 230, rx 280,
  ry 210), so its top is at y ≈ 20.
- `src/world.ts`: `World` owns the Matter engine, table, flippers, ball, bullets and game state.
  Body labels like `bumper:0` route hits in `handleHit`.
- `src/game-state.ts`: status `ready | playing | paused | gameOver`, plus score, highScore and
  ballsLeft.
- `src/scoring.ts`: `award()` adds `POINTS[kind]` to the score and charge.
- `src/render.ts` (~940 lines): canvas renderer. The static backdrop is cached per resize; live
  pieces are drawn each frame. The `COLOR` constant holds the neon palette.
- `src/sound.ts`: one-oscillator sweeps keyed by `GameEvent`.
- Tests: `npm test` (vitest). `src/world.test.ts` has headless physics helpers (`run`,
  `launchBall`, `placeBall`, `fire`) that hard-code current layout coordinates.

## For Future Agents
As work proceeds: mark checkboxes `- [x]` as items complete; when a phase is done,
set its status to `Complete` and write its **Phase Summary** (what was done, key
decisions, anything needed to continue with zero context); run the phase's
**Verification Plan** and record the result before moving on. When all phases are
done, fill in **Final Recap** and **Deployment Plan**.

## Phase 1: Level rules (pure logic)
Status: Complete

- [x] `git switch -c pony-theme` from `d5748fb` (or the current HEAD if it has moved and the
      user agrees).
- [x] Add `src/levels.ts`: a `LEVELS` array of
      `{ id, pony, multiplier, target, palette: { ...named colours }, symbol: 'butterfly' | 'apple' | 'balloon' | 'diamond' | 'bolt' | 'star' }`
      in the order above. Mark the last level `final: true`. Put targets in
      `config.ts` as `LEVEL_TARGETS` (or keep them in `LEVELS`, but in one place).
- [x] Extend `GameState` in `src/game-state.ts`: `level` (0-based index), `levelScore`,
      `doorOpen: boolean`, and a new status `'won'`. Keep `score` as the total score.
- [x] `addScore(state, basePoints)` multiplies by the current level multiplier and adds to both
      `score` and `levelScore`. It sets `doorOpen = true` once `levelScore >= target` and
      returns whether the door just opened. No scoring in `gameOver` or `won`.
- [x] Add `advanceLevel(state)`: level+1, levelScore 0, doorOpen false, status `ready`. Keep
      score and ballsLeft. Do nothing on the final level.
- [x] Add `win(state)`: status `won`, update the high score. `restart()` accepts `gameOver` and
      `won`, and resets to level 0.
- [x] `togglePause` ignores `won` like it ignores `gameOver`. `drain` does nothing in `won`.
- [x] Update `scoring.ts`: `award()` uses the multiplied points for score and charge, and
      reports door-opened so `World` can emit a `doorOpen` event.
- [x] Update `game-state.test.ts` and `scoring.test.ts`. Add `levels.test.ts` covering:
      multiplier per level; door opens exactly at the target; levelScore resets but total
      persists after `advanceLevel`; `advanceLevel` does nothing on the final level; `win` sets
      status and high score; restart from `won` goes back to level 0 with 3 balls; no scoring
      after `won`.

### Verification Plan
- `npm test` → all tests pass, including the new level tests.
- `npx tsc --noEmit` → no errors.
- Commit: `Add level rules: multiplier, level score, door state, win`.

### Phase Summary
- Branch `pony-theme` created from `d5748fb`.
- `src/levels.ts`: `LEVELS` (pony, multiplier, target, palette {coat, mane[], accent, light,
  dark}, symbol, final) and `FINAL_LEVEL`. **Targets live only in `LEVELS`** (not in
  `config.ts`); this is the one place to tune them.
- `src/game-state.ts`: new fields `level`, `levelScore`, `doorOpen`; status `'won'`.
  `addScore(state, basePoints)` returns `{ points, doorOpened }` (points = multiplied).
  New `advanceLevel(state)` (returns false on the final level or when over) and `win(state)`.
  `restart`, `togglePause` and `drain` treat `won` like `gameOver`.
- `src/scoring.ts`: `award()` returns the `ScoreResult`; charge gets multiplied points (ball
  only). `hitTarget()` also returns `doorOpened` (true if either the target or the bank bonus
  opened it).
- `World` does not use the new return values yet. Emitting `doorOpen` and freezing input on
  `won` are Phase 2 work. The renderer still shows only the total score.
- Verification: `npm test` → 6 files, 52 tests pass (new `src/levels.test.ts`);
  `npx tsc --noEmit` → clean.

## Phase 2: Data-driven tables, door and level switching
Status: Complete

- [x] Refactor `src/table.ts` into `createFrame()` (shared parts: outer walls and dome with a
      gap at the top centre for the door, plunger lane, plunger-lane gate, inlane/outlane
      guides, plunger face, drain) and `createTable(layout: Layout)`. `Layout` describes
      bumpers, slingshots, target banks, rollovers and extra walls/lanes.
- [x] Port the current layout to a `Layout` object so the game still plays exactly as before
      (it becomes the starting point for the per-pony layouts in Phase 3).
- [x] Door pieces in the frame:
  - `door` blocker: a static body plugging the gap, label `door`.
  - `doorSensor`: a sensor just outside the gap, label `door-sensor`.
  - Add `CATEGORY.DOOR`. When the door opens, remove `DOOR` from the ball's mask so the ball
    passes, but keep it in bullet masks so bullets still bounce.
- [x] Support several target banks per table: `TargetBank` per bank, labels like
      `target:<bank>:<i>`, and per-bank reset timers in `World`.
- [x] `World.loadLevel(index)`: remove all table bodies from the engine, build the table from
      `LAYOUTS[index]`, add it, clear bullets/flashes/cooldowns/bank timers, close the door,
      and respawn the ball on the plunger. Flippers stay.
- [x] Ball touches `door-sensor` while the door is open → emit `levelUp`, start a transition
      (`World.transition = { toLevel, untilMs }`, ~2000 ms). During it, freeze the ball
      (static, hidden) and ignore controls. Then `advanceLevel` + `loadLevel`.
- [x] Final level: the door blocker stays closed. When `doorOpen` becomes true, add a
      `final-target` body (static, round/star-ish hitbox) just inside the door spot. A ball hit
      → `win()`, emit `victory`, park the ball. Bullet hits on it do nothing (no points; they
      just bounce).
- [x] `World.restart()` works from `won` as well, and loads level 0.
- [x] Dev-only `?level=N` in `main.ts` (guarded by `import.meta.env.DEV`): calls
      `world.loadLevel(N-1)` and sets `game.level` after construction.
- [x] Extend `GameEvent` with `doorOpen`, `levelUp`, `victory` (sound map entries can be
      placeholders until Phase 5).
- [x] Update `world.test.ts` helpers so they don't hard-code a single layout where avoidable.
      Add tests:
  - the door blocks the ball while closed (ball placed below the gap moving up bounces back);
  - setting levelScore to the target opens the door, and a ball fired up through the gap
    triggers the level change after the transition (level 1→2, ball back on the plunger,
    `ready`, total score kept);
  - a bullet can't pass the open door;
  - on the final level, reaching the target adds the final target; a ball hit gives status
    `won`; a bullet hit does not;
  - `restart()` after `won` → level 0, 3 balls, score 0.

### Verification Plan
- `npm test` → all pass (old physics tests still pass on the ported layout, or have been
  updated deliberately with the reason noted here).
- `npx tsc --noEmit` → no errors.
- `npm run build` → succeeds.
- Commit: `Data-driven tables, castle door and level switching`.

### Phase Summary
- `src/table.ts`: `createTable(layout: Layout)` builds the shared frame plus the layout.
  `Layout` = `{ bumpers {x,y,r}[], slingshots [top,bottom,tip][], targetBanks TargetSpec[][],
  rollovers Point[], walls Line[] }`. A slingshot's kick normal is now computed generically
  (perpendicular to top→tip, pointing away from the bottom corner). The frame = outer walls
  and dome (split into two halves with a gap at the apex), plunger lane + its one-way `gate`,
  inlane/outlane guides, plunger face, drain, and the `door`. Exports `pt`, `mirror`,
  `polyline`, `DOME_CX`, and `DOOR` = `{ x: 300, y ≈ 21, opening: 40, finalTarget: { x: 300,
  y: 62, r: 18 } }`.
  **Phase 3 layouts must keep clear of the door gap (x 273–327) and of the final-target
  circle.**
- Door: blocker `door` (category `CATEGORY.DOOR` = 32) plugs the gap. Sensor `door-sensor`
  (40×12) sits above it, so a ball bouncing off the closed door never touches it. Open door =
  the ball's mask loses `DOOR` (`World.doorPassable`). Bullets always have `DOOR` in their
  mask. On the final level the ball keeps `DOOR`, and `World.finalTarget` (circle, label
  `final-target`) is added when the target is reached.
- Targets are labelled `target:<bank>:<i>`; `Table.targets[]` carries `bank`/`index`;
  `Table.bankSizes`. `World.banks: TargetBank[]` (replaces `World.bank`), with a reset timer
  per bank.
- `src/layouts.ts`: `CLASSIC` (the original layout, ported 1:1; its deflector and lane
  dividers are now layout walls) and `LAYOUTS` = CLASSIC × 6 as a placeholder for Phase 3.
- `World`: `table` is replaced on each level (renderer rebuilds its backdrop when
  `world.table` changes). Private `buildLevel()` (used by the constructor, `restart()`, the
  transition and `jumpToLevel(i)`). `transition: { toLevel, untilMs } | null` with
  `TRANSITION_MS = 2000`; the ball is parked (static, off-screen) and controls are ignored
  during it. New events `doorOpen`, `levelUp`, `victory` (placeholder single-sweep sounds in
  `sound.ts`). Input is frozen in `won` like in `gameOver`.
- `main.ts`: `?level=N` → `world.jumpToLevel(N-1)` when `import.meta.env.DEV`. Added
  `src/vite-env.d.ts` for the Vite types.
- `render.ts` got only minimal changes: placeholder door (blue bar closed, glowing dashed line
  open, yellow circle for the final target), a "LEVEL N / pony ×N" transition overlay, a
  "YOU WIN!" overlay, multiplied popups, bank popups per bank. The HUD still only shows the
  total score; Phase 4 replaces all of this.
- Verification: `npx tsc --noEmit` clean; `npm test` → 6 files, 58 tests pass (all old
  physics tests unchanged except `world.bank` → `world.banks[0]`; 6 new door/level tests);
  `npm run build` OK. A scratch probe confirmed a ball shot at the closed door turns back at
  y≈42 and an open door lets it through to the sensor and starts the transition. The dev
  server serves the page with the `?level` code (not checked in a browser).

## Phase 3: Six pony table layouts
Status: Complete

- [x] Add `src/layouts.ts` with `LAYOUTS[6]` designed around each pony (ideas in the design
      table). Rules for every layout:
  - nothing overlaps the shared frame, the flipper sweep area (y > ~640 between the guides),
    the plunger lane, or a clear channel below the door gap;
  - the door gap can be reached by a ball shot from a flipper or bounced off a bumper (leave a
    clear upward path to the top centre);
  - no pocket where a ball can come to rest (slanted tops, no flat ledges, gaps either
    ≥ 2.5× ball diameter or < ball diameter);
  - difficulty roughly rises with the level (e.g. narrower door approach, faster lanes on
    Rainbow Dash).
- [x] Each layout records cosmetic hints the renderer will use (e.g. bumper style
      `'flower' | 'apple' | 'balloon' | 'gem' | 'cloud' | 'star'`).
- [x] Headless tests in `src/layouts.test.ts`, looped over all six layouts:
  - **No resting spots**: drop the ball from a grid of ~40 start points across the playfield
    with flippers down; after 15 s simulated each ball has drained or is still moving (speed
    > 0.05) — none stuck above the flippers.
  - **Door reachable**: with the door open, a scripted sweep of launches (plunger power ×
    flipper timing, or ball placed on a flipper and flipped at several timings) gets the ball
    through the door sensor in at least one attempt.
  - **Plunger launch**: a full-power launch reaches the playfield (ball left of the lane wall
    within 3 s).
  - The body count and label routing work (every `bumper:*`, `slingshot:*`, `target:*:*`,
    `rollover:*` label scores when hit).

### Verification Plan
- `npm test` → all pass for all six layouts.
- `npx tsc --noEmit` → no errors.
- Commit: `Add six pony table layouts`.

### Phase Summary
- `src/layouts.ts`: six layouts (`FLUTTERSHY`, `APPLEJACK`, `PINKIE_PIE`, `RARITY`,
  `RAINBOW_DASH`, `TWILIGHT`) plus `CLASSIC` (unused, kept for reference). Helpers: `row()`
  (slanted target bank), `mirrorRow()`, `lanes()` (rollover lanes with dividers), `bumper()`.
  Shared on every table: the classic slingshots and the left-wall deflector.
  - Fluttershy: 3 big flower bumpers, a right bank of 3, top-left lanes.
  - Applejack: a 3-bumper apple tree on the left + 1 right bumper; a left bank of 4 and a right
    bank of 3; 2 lanes right of the door.
  - Pinkie Pie: 6 small balloon bumpers kept off the centre column; a right bank of 3.
  - Rarity: 2 gem bumpers + 1 high on the right; banks left 4, right 4, upper-left 3; 1
    rollover lane on the right.
  - Rainbow Dash: two rails forming a funnel towards the door, 3 cloud bumpers outside it,
    2 rollovers inside the funnel, a right bank of 3.
  - Twilight: 3 star bumpers, banks left 4 and right 3, top-left lanes.
- `Layout.bumperStyle` (`flower | apple | balloon | gem | cloud | star`) → `Table.bumperStyle`,
  for the renderer.
- **Door pull** (see design addendum): `LEVELS[i].pull = { radius, strength }`, applied once
  per frame in `World.applyDoorPull()` with a falloff (`strength × (0.5 + 0.5 × (1 − d/r))`),
  only to a ball below the target and with `ballFlipped` set. Values: Fluttershy 380/1.0,
  Applejack 270/0.7, Pinkie 250/0.6, Rarity 230/0.55, Rainbow Dash 160/0.4, Twilight 170/0.45.
  Measured door hits out of 182 scripted flipper shots: **36 / 26 / 16 / 12 / 12 / 12**.
- The final star moved to y 88: at y 62 it sat in the plunger orbit path. It only counts for a
  ball with `ballFlipped`; otherwise the ball just bounces off.
- Bumper kicks are never perfectly vertical (minimum ±0.1 sideways), because a ball dead
  centre over a bumper juggled on it forever.
- `World.forceDoorOpen()` (dev/test) and a public `World.ballFlipped`.
- Tests: `src/layouts.test.ts`, 7 checks × 6 tables (clear area under the door, full-power
  launch reaches the playfield, no plunger launch through the open door or onto the star,
  drop-anywhere grid never rests, flipper shots reach the door/star (and logs the count), every
  scoring element scores). `world.test.ts`: the bank test no longer assumes 4 targets; new
  tests for the pull/flipped rule and for an unflipped ball bouncing off the star.
- Tuning probe used (not committed): the scratchpad script `zz-probe.test.ts`. Copy it into
  `src/` to rerun; it counts door hits per level via the `LEVELS=0,1` env var. If kept in
  `src/`, `tsc` needs Node types for `process`.
- Verification: `npx tsc --noEmit` clean; `npm test` → 7 files, 102 tests pass (~25 s);
  `npm run build` OK.

## Phase 4: Pastel pony renderer
Status: Complete

- [x] Replace the neon `COLOR` constant with a per-level theme from `LEVELS[level].palette`.
      Rebuild the cached backdrop whenever the level changes (as well as on resize).
- [x] Backdrop: pastel gradient playfield in the pony's colours, soft clouds/sparkles/hearts,
      the pony's symbol as large faint centre art, themed wall colours, rounded friendly font
      (system stack, e.g. `"Trebuchet MS", "Comic Sans MS", "Segoe UI Rounded", system-ui`).
- [x] Draw the symbols in code as small reusable path functions: `butterfly`, `apple`,
      `balloon`, `diamond`, `bolt` (rainbow lightning), `star` (six-point/sparkle). Use them on
      bumper caps, targets, popups and particles.
- [x] Bumpers, slingshots, targets and rollovers styled from the layout's cosmetic hints and
      palette. Keep the lit/flash animations.
- [x] Castle door: arched doorway with turrets in palette colours. Closed: wooden door with a
      heart lock. Open: doors swing (animated over ~0.6 s), with a glowing interior and
      sparkles drawn in. Final level: the glowing star target in place of the door once the
      target is reached, plus a hint beforehand ("Reach 60,000 to summon the star").
- [x] Ball: pearly white with a soft pastel shine. Bullet: magic sparkle in the accent colour
      with a twinkling trail.
- [x] HUD: "Level N · Pony ×N", level-progress bar to the target (with a heart or symbol
      marker; flashes "DOOR OPEN!" when ready), total score, high score, balls left, charge
      meter re-styled.
- [x] Overlays: level transition (pony name, symbol, "×N points!"), paused, game over, ready
      hint, and the **victory** screen ("Congratulations!", total score, high score,
      "New high score!" if set, "Press Enter to play again").
- [x] Rename to Pony Pinball in `index.html` `<title>` and any in-game logo text.
- [x] Headless smoke test: render one frame per level, plus the transition, victory and game
      over states, into a mocked/stub 2D context (or an `OffscreenCanvas` polyfill, if one is
      already available) without throwing. If neither is practical, skip it and note that
      here.

### Verification Plan
- `npm test` and `npx tsc --noEmit` → pass.
- `npm run build` → succeeds.
- Start `npm run dev` in the background and `curl -s localhost:5173 | grep -i "Pony Pinball"`
  → matches. Check `?level=1` … `?level=6` load without console errors, if a browser tool is
  available; otherwise ask the user for a quick visual playtest of each level and record the
  feedback here.
- Commit: `Pastel pony renderer, castle door, HUD and overlays`.

### Phase Summary
- New `src/symbols.ts`: `drawSymbol(ctx, kind, x, y, size, rotation)` for `butterfly | apple |
  balloon | diamond | bolt | star | flower | heart | sparkle | cloud`, all original vector
  shapes; plus `heartPath`, `starPath`, `sparklePath`.
- New `src/theme.ts`: `themeFor(level)` derives the pastel theme from the pony palette
  (backgrounds, wall colours cycling through the mane colours, so Rainbow Dash gets rainbow
  walls; bumper/sling/target/paddle colours, `magic` glow, text). Also `mix()`, `rgba()`, and
  `BUMPER_SYMBOL` (bumper style → symbol).
- `src/render.ts` rewritten in the same structure. The cached backdrop is rebuilt whenever
  `world.table` changes, and the theme is switched then too. The castle is drawn live: towers,
  pennants, an arch, door leaves that swing open over 600 ms, and a heart lock (a star lock
  on the final level). On the final level the star appears as a dashed outline with a
  "Reach 60,000…" hint until it is summoned. Magic particles drift into the open door or star,
  using the pull radius. Popups have a white outline.
  - HUD: left = level · pony, symbol, total score; centre = door/star progress bar (mane
    gradient, pulsing "DOOR OPEN — GO!"); right = BEST, balls, and the MAGIC (charge) meter.
    The meter moved to the right because the castle roofs overlap the HUD centre bottom.
  - Overlays are rounded white cards with a mane-gradient border: transition (next pony's
    symbol, name, "Every point ×N!"), victory ("Congratulations!", total, "★ New high score!
    ★" or best, Enter), game over (total, level reached, high score), paused, and the ready
    hint.
- `GameState.bestBefore` (the high score at game start) drives "New high score!".
- `index.html`: title Pony Pinball, pastel page background.
- Dev URL settings (DEV only, in `main.ts`): `?level=N`, `&score=N`, `&door=open`,
  `&demo=won|over|transition|paused`. Note: `demo`/`score` bypass the rules (BEST may show 0;
  the won demo shows no star), so they're for looking at screens only.
- New `src/render.test.ts`: stub canvas/window/document/Path2D. It draws every level (door
  closed + open), the transition, pause, game over, victory, aiming and bullets without
  throwing.
- Visual check: a cached Playwright headless Chromium exists at
  `~/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell`.
  `--screenshot` with `--virtual-time-budget` only renders a few frames. For real-time
  screenshots and key presses use a small DevTools-protocol driver (the scratchpad
  `cdp.mjs`; not committed). With it I checked all six tables, the open door, the summoned
  star, the transition, victory, game over and pause, and played a ball on Pinkie Pie (launch,
  flips, scoring popups, pause) with **no console errors**.
- Verification: `npx tsc --noEmit` clean; `npm test` → 8 files, 110 tests pass; `npm run
  build` OK; `curl localhost:5199 | grep "Pony Pinball"` matches.

## Phase 5: Sounds, docs and tuning
Status: Complete

- [x] `src/sound.ts`: support multi-note sounds (a list of `[freq, start, duration, type]`
      notes). Re-voice the existing events as cuter chimes. Add jingles: `doorOpen` (rising
      arpeggio), `levelUp` (short fanfare), `victory` (longer fanfare).
- [x] Update `README.md`: name, levels and ponies, multiplier, door and final-target rules,
      HUD, the `?level=N` dev setting, where to tune targets (`levels.ts` / `config.ts`) and
      layouts (`layouts.ts`).
- [x] Tuning pass: run a headless "autoplay" estimate if useful (random flips over N simulated
      minutes per layout, recording points per minute) to check that targets are reachable in
      a reasonable time (roughly 2–5 minutes of play per level). Adjust `LEVEL_TARGETS` and
      record the numbers here.
- [x] Ask the user to playtest all six levels and the victory screen. Apply their feedback.

### Verification Plan
- `npm test`, `npx tsc --noEmit`, `npm run build` → all pass.
- `grep -n "Pony Pinball" README.md index.html` → matches in both.
- User playtest feedback recorded here, with any changes made.
- Commit: `Pony sounds, README and tuning`.

### Phase Summary
Playtest (2026-12-07): "It plays nicely." The requested changes (freeze while aiming, one shot at a time, depth) became Phase 6. The user accepted the door pull, the difficulty and the sounds without changes.
- `src/sound.ts`: a sound is now a list of notes `[fromHz, toHz, at, duration, wave, volume]`
  with an 8 ms attack and an exponential decay (`VOLUME` 0.07). Events are re-voiced as chimes;
  new jingles `doorOpen` (7-note rising arpeggio), `levelUp` (short fanfare) and `victory`
  (~2.1 s fanfare). `src/sound.test.ts` checks the note data and plays through a fake
  AudioContext.
- `README.md` rewritten for Pony Pinball (levels table, rules, door/star/pull, tuning files,
  dev URL settings, autoplay tool).
- Tuning: `src/autoplay.test.ts` (skipped unless `AUTOPLAY=1`) runs a bot: it flips the near
  flipper when the ball arrives, with an 18-frame cool-down so it doesn't cradle, and
  re-pulls any ball resting on the plunger. It has infinite balls. Results for 6 simulated
  minutes per table:

  | Level | pts/min | min to target | s to get through open door | drains/min |
  |---|---|---|---|---|
  | Fluttershy | 19,740 | 0.3 | 16 | 3.5 |
  | Applejack | 25,560 | 0.5 | 25 | 3.8 |
  | Pinkie Pie | 33,600 | 0.6 | 20 | 3.8 |
  | Rarity | 31,910 | 1.0 | 29 | 4.7 |
  | Rainbow Dash | 46,010 | 1.0 | 36 | 4.3 |
  | Twilight | 47,470 | 1.3 | 56 | 3.8 |

  **Targets left unchanged (5k/12k/21k/32k/45k/60k).** The plan's "2–5 minutes per level"
  conflicts with the agreed 3 balls for the whole game: a full run is already ~7–8 minutes of
  bot play time, and the bot drains a ball every ~15 s. Raised as an open question for the
  playtest (options: keep, lower targets, or a bonus ball per level).
- The bot found that after a weak launch rolls back onto the plunger there was no "hold ↓"
  hint. The hint now shows whenever the ball rests on the plunger (status ready or playing).
- Verification: `npx tsc --noEmit` clean; `npm test` → 9 files pass + 1 skipped (124 tests);
  `npm run build` OK; `grep "Pony Pinball" README.md index.html` matches both. A browser
  session with key presses (audio unlocked) showed no console exceptions. Sound can't be heard
  headless, so the user needs to listen.

## Phase 6: Playtest feedback: calm aiming, one shot, depth
Status: Complete

User feedback 2026-12-07: "It plays nicely." Requested: pause the game while aiming; allow only
one shot and start with none; give the visuals some depth. Clarified with the user:
- **One shot = one at a time**: the meter fills as before, but you can hold at most one
  shot, and only one sparkle can be on the table. The meter doesn't fill while a sparkle is in
  flight. The meter starts **empty at every game and every level** (replaces the earlier
  "charge keeps its value across level changes").
- **Depth = "raised and lit"**: one light from the top-left. Walls, flippers, slingshots and
  targets get bevels and cast shadows; bumpers become shiny domes on bases; the ball gets a
  contact shadow; lanes and rollovers look carved into the table; a faint glass reflection
  over the table. No parallax and no perspective tilt.

- [x] While aiming (Space held with a full meter) the simulation is frozen: no physics, no
      `world.time`, flippers ignored. Only the aim arrow turns. Releasing Space fires and play
      resumes in the same frame. The HUD/aim shows that the game is paused for aiming.
- [x] Charge can't fill while a bullet is in flight (`ScoreContext.chargeLocked`); firing
      requires no bullet in flight; `buildLevel()` empties the meter.
- [x] Renderer depth: cast shadows for walls/slingshots/targets/bumpers/flippers/castle;
      bevel highlights; dome bumpers with bases; ball contact shadow; inset rollovers and
      plunger lane; inner shadow along the outer walls; glass sheen.
- [x] Tests: frozen while aiming (ball position and time unchanged, aim still rotates); no
      second shot while one is flying; no charge while flying; meter empty after a level
      change; existing tests still pass.

### Verification Plan
- `npx tsc --noEmit`, `npm test`, `npm run build` → pass.
- Browser screenshots of several levels via the DevTools driver (scratchpad `cdp.mjs`):
  depth visible, nothing unreadable; an aiming screenshot while frozen.
- User playtest.
- Commit: `Freeze while aiming, one shot at a time, raised-and-lit visuals`.

### Phase Summary
- **Aim freeze** (`World.step`): when `aim.active`, holding Space only turns the aim and
  returns before physics, so time, ball, flippers and plunger are frozen. Releasing fires and
  that same frame continues normally. Flippers are no longer forced down on the release frame.
- **One shot at a time**: `World.canFire` = meter full && no bullet in flight; `pressSpace`
  uses it. `ScoreContext.chargeLocked` (set while a bullet flies) stops ball hits filling the
  meter. `buildLevel()` sets `charge.value = 0` (covers new game, level change and
  `jumpToLevel`); the separate reset in `restart()` was removed.
- **Raised-and-lit renderer**: `dropShadow(ctx, height)` (shadow offset down-right, blur by
  height; `glow`/`noGlow` now reset the offsets). Walls cast shadows and get a lit upper-left
  band and a shaded lower-right band inside the stroke. The floor darkens towards the rim, and
  the plunger lane is sunk with the lane wall's shadow. Slingshots are raised blocks with a
  gradient. Rollovers are carved cups. Bumpers are a base ring with studs plus a glossy dome
  (specular + rim light) that presses down when hit. Targets are blocks with a visible side
  face. Flippers have a shadow, shaded underside and a rivet pivot. The ball has a contact +
  cast shadow and a reflected table colour. Castle towers are shaded and cast shadows. A
  glass sheen (`drawGlass`, clipped to the stored `fieldPath`) sits over the table.
- HUD: the balls moved to their own row under BEST; the magic label says `MAGIC IN FLIGHT`
  while a sparkle flies. While aiming the table dims and shows "Paused to aim · ← → to turn ·
  release Space to fire".
- Dev URL setting `&magic=full` (fills the meter after any `level=` jump). README updated
  (controls, magic-shot rules, dev setting).
- Note: the user had their own `npm run dev` on port 5173, and Vite 8 refuses a second dev
  server for the same project (command lock). Screenshots were taken read-only against the
  user's server instead.
- User reviewed it: "Looks great."
- Verification: `npx tsc --noEmit` clean; `npm test` → 127 passed + 1 skipped (new: freeze
  while aiming, one shot at a time and no charging in flight, empty meter on level change);
  `npm run build` OK. Screenshots of Fluttershy, Rarity aiming/fired and Rainbow Dash aiming
  checked by eye; no console exceptions.

## Final Recap
Neon Pinball became **Pony Pinball** on branch `pony-theme` (7 commits on top of `d5748fb`):
- **Levels** (`src/levels.ts`): six Mane 6 levels (Fluttershy → Twilight Sparkle) with ×1–×6
  multipliers, rising targets (5k/12k/21k/32k/45k/60k), palettes, symbols and a per-level door
  pull. `GameState` tracks level, level points, total score, door state and a `won` status.
- **Tables** (`src/table.ts`, `src/layouts.ts`): a shared frame (dome with a door gap,
  plunger lane, guides, drain) plus six themed layouts. The castle door opens at the target,
  draws in a flipped ball, and moves you to the next level after a 2 s transition. On the
  final level a star appears instead; hitting it with a flipped ball wins.
- **Look** (`src/render.ts`, `src/theme.ts`, `src/symbols.ts`): a pastel, raised-and-lit
  renderer themed per pony with original vector symbols. It has a castle, HUD with level
  progress / total / best / balls / magic, and cards for transition, victory, game over and
  pause. No image files.
- **Magic shot**: one at a time, the meter starts empty on every level, and the game freezes
  while aiming.
- **Sound** (`src/sound.ts`): multi-note chimes and jingles for door, level-up and victory.
- **Tests**: 127 (rules, levels, physics, door, all six tables, renderer smoke test, sounds)
  plus an opt-in autoplay tuning bot.
- Decisions made along the way: the door pull (pure flipper shots almost never hit the 40 px
  gap); the star and pull only count for a ball that has touched a flipper; bumper kicks never
  go perfectly vertical; targets left as-is because 3 balls per game already makes a full run
  hard.

## Deployment Plan
Deployed 2026-12-07 to **https://bonstrom.github.io/pin-ball** (repo `bonstrom/pin-ball`,
public), the same way as the user's `athena` project: the `gh-pages` npm package publishes
`dist/` to the `gh-pages` branch.
1. Work on `main` (`pony-theme` was fast-forwarded into it). Commit, then `git push`.
2. `npm run deploy`: `predeploy` runs `npm test` and `npm run build` (tsc + vite), then
   `gh-pages -d dist` pushes the build. The site updates within about a minute.
3. The base path `/pin-ball/` comes from `homepage` in `package.json` via `vite.config.ts`.
   Check locally with `npm run build && npx vite preview` →
   `http://localhost:4173/pin-ball/`.
4. Dev-only URL settings (`?level=`, `&door=open`, `&magic=full`, `&score=`, `&demo=`) are
   left out of the production build.
5. Pushing uses SSH (`git@github.com:bonstrom/pin-ball.git`). The GitHub CLI is not installed
   on this machine, so repo or Pages settings changes have to be done by the user on GitHub.
