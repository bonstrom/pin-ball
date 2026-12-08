# Issue 0a: Foundation (seams for parallel work)

| | |
| --- | --- |
| Wave | 0 |
| Start when | now (nothing needed) |
| Runs beside | 0b (performance) |
| Unblocks | every issue in waves 1 to 5 |

Design and rules: `plans/pinball-upgrade.md`.

Refactor only: the game must play exactly as before. The goal is that the six issues of wave 1
can each add a feature in their own files, and touch `src/world.ts`, `src/render.ts`,
`src/table.ts`, `src/main.ts`, `src/input.ts` and `src/touch.ts` only at the small registration
points listed here. Everything a later issue needs from the shared files is built here, so no
two issues have to open up the same private code in different ways.

Issue 0b runs at the same time in its own worktree and is merged first. It changes the loop in
`src/render.ts` (`startLoop`, `resize`), the input latch in `src/input.ts` / `src/touch.ts`, and
one line in `src/sound.ts`, and it may change the bodies of drawing helpers. Stay out of those
parts; when 0b is merged, rebase onto it and keep its latch, pixel-ratio cap, `src/perf.ts`
recorder and `?perf=1` switch working. Do the `src/render/kit.ts` move and the `src/input.ts` /
`src/touch.ts` tasks after that rebase, so they move 0b's final code.

Status: Complete   <!-- Not started | In progress | Complete -->

**Balls**
- [x] `src/world.ts`: replace the single `ball` with `balls: Ball[]`, where
      `Ball { body, flipped, layer: 'lower' | 'upper', state: 'live' | 'captured' | 'parked',
      saveUsed }`. Gate closed and door passable stay in the body's collision mask, per ball.
      There is always at least one entry in `balls`.
- [x] Keep the old surface so existing tests and the autoplay bot work unchanged: a `ball`
      getter (the first ball's body), `ballFlipped` as a getter and setter on the first ball,
      `ballOnPlunger`, `gateClosed`, `doorPassable`.
- [x] `state` replaces today's use of `body.isStatic` to mean "hidden". `parked` = out of sight
      (door, win, game over); `captured` = held in place but visible (saucer, balloon). The
      renderer, the door pull, the plunger and the out-of-bounds check read `state`, not
      `isStatic` (today: `src/render.ts` draws the ball only `if (!world.ball.isStatic)`).
- [x] Public ball API: `addBall(position, velocity)`, `removeBall(ball)`, `ballOf(body)`.
      `clampSpeed`, `updateGate`, `applyDoorPull`, `updateBanks`, `parkBall` and the
      out-of-bounds check loop over all balls. Still exactly one ball in play in the real game.
- [x] `multiballActive = false` on `World`: a plain flag that issue 1c sets and issues 1f and
      3b read, so they do not depend on 1c's code.

**A ball leaving play (one path for drain, door and star)**
- [x] One method `endBall(ball, reason: 'drain' | 'door' | 'star')` replaces the bodies of
      `loseBall` and of the `door-sensor` and `final-target` handlers. Its stages, in order:
      1. `drain` with other live balls on the table: the ball is removed and
         `onBallRemoved` is called. Nothing else happens: no ball saver, no `ballsLeft`
         change. (With one ball this never runs, so the game is unchanged.)
      2. `drain` with the ball saver on: save and re-serve, as today. No hooks.
      3. Otherwise call every feature's `onBallEnd(world, ball, reason)`. Points scored inside
         it count: it runs before `drain()`, `advanceLevel()` and `win()`.
      4. `door` / `star`: remove all other balls, then start the transition or call `win()`.
         `drain`: `drain(game)`, then game over or the next serve.
- [x] `holdServe(ms)`: a feature may delay the next serve from inside `onBallEnd` (issue 1d's
      bonus count-up). `skipHold()` ends it early. Default: no hold.

**Features**
- [x] `src/features.ts` with the `Feature` interface. All members optional:
      `onBuildLevel(world)`, `onStep(world, dtMs)` (once per frame),
      `onSubstep(world, subMs)` (once per physics substep, before `Engine.update`: for moving
      bodies and forces), `hits: Record<kind, (world, mover, other) => void>` (label kind ->
      handler), `onShot(world, kind, id)`, `onScore(world, kind, points)`,
      `onBallServed(world, ball, saved)`, `onBallEnd(world, ball, reason)`,
      `onBallRemoved(world, ball)`.
- [x] `src/features/index.ts` exports `FEATURES: Feature[]`, empty for now. A later issue adds
      one file and one line here. `World` calls the hooks at the matching points.
- [x] `handleHit`: turn the `if (kind === ...)` chain into a lookup of hit handlers keyed by
      label kind. The existing kinds are registered by the world itself; a feature's `hits`
      are merged in. A new element never edits `handleHit`.
- [x] What a feature may call on `World` (make these public, with doc comments; they are
      private or missing today):
      `emit(event)`; `score(kind, source)` (base points from `POINTS`, opens the door when the
      target is reached, calls `onScore`); `scorePoints(basePoints, source)` for computed
      amounts (combo steps, bonus counts); `shot(kind, id?)`; `flash(label, ms)`;
      `addBody(body)` / `removeBody(body)` (bodies added this way are removed on a level
      change); `setMultiplier(name, value)` / `clearMultiplier(name)`; the ball API above;
      `holdServe`; read access to `time`, `table`, `game`, `charge`, `bullets`, `transition`.

**Shots (who hit what)**
- [x] `world.shot(kind, id?)` is the one way to say "this element was hit". It adds 1 to
      `world.shots[kind][id ?? '']` and calls every feature's `onShot`. `shots` is cleared on a
      level change. The existing elements report through it: `bumper`, `slingshot`, `target`,
      `bank`, `rollover` (id = the index as a string).
- [x] Missions (3a) and combos (1d) listen to `onShot`; ramps (1a) and toys (1b) call `shot`.
      Events (`GameEvent`) stay for sound only and carry no id.

**Scoring**
- [x] `src/scoring.ts`: one place where score multipliers are combined: level multiplier ×
      the product of all values set with `setMultiplier`. Multiball (`'multiball'`, 2) and
      Crystal's prism (`'prism'`, 2) then stack to ×4 without knowing about each other.
      `POINTS` stays the base table. Multipliers are cleared on a level change and a new game.

**Table**
- [x] `src/table.ts`: define the spec types the later issues fill, exactly as below, and add
      them to `Layout` as optional fields that `createTable` ignores for now. Every spec has a
      stable `id` (missions refer to it).
      - `RampSpec { id, entry: { a: Point, b: Point, direction: Point }, minSpeed,
        path: Point[], exit: { at: Point, velocity: Point } }` -> `ramps?`
      - `SpinnerSpec { id, x, y, angle, width }` -> `spinners?`
      - `SaucerSpec { id, x, y, r, kick: Point }` -> `saucers?`
      - `MoverSpec { id, path: Point[], periodMs, w, h }` -> `movers?`
      - `special?: { kind: string }` (issue 3b replaces this with its tagged union).
- [x] New collision categories `RAIL` and `SENSOR_UPPER` next to `CATEGORY`.

**Drawing**
- [x] `src/render/kit.ts`: move the drawing helpers out of the `createRenderer` closure so new
      files can use them: `glow`, `noGlow`, `dropShadow`, `line`, `circle`, `text`,
      `candyPath`, `bar`, `card`, `popup`, `burst`, and `drawBall(c, ball, options)`. They
      depend on the canvas scale, so build them with `createKit(getScale)`. This moves helper
      code only; the drawing functions stay where they are and call the kit.
- [x] Draw hooks: arrays `backdrop`, `underBall`, `overBall`, `hud`, `cards` of
      `(c, frame) => void`, where `frame = { world, now, theme, kit, touch, lit }`. `backdrop`
      runs once per level into the cached backdrop (for static parts: ramp mouths, saucer
      dimples); the others run every frame at the matching point. `src/render/index.ts`
      exports the (empty) arrays; a later issue adds one file and one line there.
- [x] Balls: the renderer draws every `live` and `captured` ball on the lower layer, with the
      trail kept per ball. Upper-layer balls are not drawn by the core: issue 1a draws them in
      an `overBall` hook with `kit.drawBall`, above its rails.
- [x] Colours: hooks take their colours from `frame.theme` (and `mix` / `rgba` of them), not
      from new colour literals. A literal that must stay the same in light and dark mode gets
      the comment `// mode-independent`. This keeps issue 4a's audit small.
- [x] HUD: reserve named slots and document their rectangles in a comment and in the Phase
      Summary: a mission line (under the level progress bar), a popup area (centre of the
      table, above the flippers: banners, combo, skill shot, bonus count-up), and in the top
      bar from the right: mute icon, sun/moon icon, difficulty tag. Nothing is drawn in them
      yet. Check that the top bar still fits with all three on a phone-width canvas.

**Input, sound, storage, dev settings**
- [x] `src/storage.ts`: the only file that touches `localStorage`: `load(key)` and
      `save(key, value)` on strings, in try/catch as today. Move the high-score load and save
      from `src/main.ts` into it. Issues 1e, 1f, 2b and 4a add their keys here.
- [x] `src/input.ts`: a `textEntry` switch. While it is on, letter keys are reported only as
      typed letters and never as shortcut presses (`M`, `L`, `Q`, `E`, `P`). Off by default;
      issue 1e turns it on while initials are entered. A small list of shortcut keys that
      later issues extend by one entry.
- [x] `src/touch.ts`: turn `zoneAt` into a list of zones checked in order (first match wins),
      with today's zones in it, so an issue adds a zone as one entry instead of editing the
      same `if` chain.
- [x] `src/sound.ts`: `SOUNDS` becomes a `Partial` record with a silent default, so an event
      without a sound does not break another branch's build. `GameEvent` is written one
      member per line.
- [x] `src/dev.ts`: move the dev-only URL settings out of `src/main.ts` into a table of
      `param -> (world, value) => void`, so issues add settings without editing the same
      lines. `?perf=1` from issue 0b is not a dev setting and stays outside it.

**Tests**
- [x] `src/world.test.ts`: a second ball added with `addBall` collides and scores; every
      per-ball loop runs 600 frames with two balls without throwing; with two balls a drain
      removes one and costs no ball; a captured ball is drawn and a parked one is not.
- [x] `src/features.test.ts`: a test feature registered in a test world gets every hook at the
      right moment (`onBallEnd` before the score is final, `onSubstep` 8 times per step); its
      `hits` handler fires; `shot` counts and reaches `onShot`; two multipliers of 2 give ×4;
      `holdServe` delays the serve.
- [x] `src/input.test.ts` (created by 0b; add to it), `src/touch.test.ts`: text entry swallows
      shortcut letters; the zone list gives the same zone as before for a grid of points.
- [x] `src/autoplay.test.ts`: build the bot's report from a list of columns
      `{ title, value }`, so later issues (2a, 2b, 3a, 3b, 3c) add a column as one entry. The
      printed numbers stay the same.

### Verification Plan
- `npm test`: all tests that existed before still pass unchanged (136 passed and 1 skipped on
  commit `70e764b`), plus the new ones.
- `npm run build`: no type errors, build succeeds.
- `git diff --stat <start commit>` (the commit this issue's branch was cut from): no change to
  `src/layouts.ts`, `src/levels.ts` or the point values in `src/config.ts`.
- `AUTOPLAY=1 MINUTES=2 npx vitest run src/autoplay.test.ts --silent=false` on the start commit
  and at the end: the printed numbers per level are identical (same seed, same physics).
- After the rebase onto 0b: `npm run perf` (run it alone, nothing else busy on the machine)
  shows input delay and frame time no worse than 0b's final table.

### Phase Summary
Done in two parts on `issue/0a-foundation`: part one beside 0b (cut from `fe479bd`, whose code
is identical to `e5d8377`), part two after rebasing onto `main` at `f5c4864` (0b merged).
A refactor: the physics and rules are unchanged (autoplay numbers identical, see below). The
one visible change is the HUD's BEST, which moved (see "HUD slots").

**Verification results (2026-12-08)**
- `npm test`: 193 passed, 3 skipped (main after 0b: 156 passed, 3 skipped). Every test that
  existed before passes unchanged; existing test files only gained imports and new tests, and
  `autoplay.test.ts` had its report rewritten as a column list as this issue asks.
- `npm run build`: no type errors, build succeeds.
- `git diff --stat fe479bd`: no change to `src/layouts.ts` or `src/levels.ts`; `src/config.ts`
  only lost `HIGH_SCORE_KEY` (moved to `src/storage.ts`), point values untouched.
- Autoplay (`MINUTES=2`): per-level numbers identical to the start commit, checked after every
  commit and again after the rebase onto 0b.
- `npm run perf:check`: 2 passed, budget unchanged.
- `npm run perf` (run alone, after the rebase, canvas 824x1332, devicePixelRatio 3), against
  0b's "Bench after the merge into `main`" table. No worse; the small gains are within noise.

  | Throttling | fps (main / 0a) | draw ms avg / p95 (main / 0a) | input delay ms avg / p95 (main / 0a) | taps moved / sent | holds moved / sent |
  | --- | --- | --- | --- | --- | --- |
  | 4x, all levels | 57.5 / 59.3 | 2.1 / 3.4 — 1.9 / 3.0 | 45.3 / 59.0 — 43.0 / 55.7 | 106 / 106 | 106 / 106 |
  | 6x, all levels | 39.1 / 41.1 | 3.3 / 5.3 — 3.0 / 4.7 | 66.4 / 87.7 — 64.5 / 84.4 | 94 / 94 | 94 / 94 |

  Per level at 4x, fps and input delay p95: L1 60.0 / 52.8, L2 59.4 / 57.9, L3 58.8 / 52.1,
  L4 58.3 / 56.2, L5 60.0 / 54.2, L6 59.0 / 61.1.
- Screenshots (headless Chromium, built game, frozen clock and seeded random, level 1 after a
  launch): phone 390×844 at scale 3 and desktop 1280×900, `main` against this branch. A pixel
  diff finds exactly two changed regions in each: BEST's old place (top right) and its new place
  (under the score). An extra phone shot with the slot rectangles outlined shows the three
  top-bar slots, the badge and the mission line clear of each other and of today's HUD.

**Seams and how an issue registers with each**

| Seam | File, name | Register (example) |
| --- | --- | --- |
| Game rules / table elements | `src/features.ts` `Feature`; list in `src/features/index.ts` `FEATURES` | `export const toys: Feature = { onBuildLevel: buildToys, hits: { saucer: catchBall } };` then in `features/index.ts`: `export const FEATURES: Feature[] = [toys];` |
| Collision handlers | `Feature.hits` (label kind -> `HitHandler(world, mover, other)`) | body labelled `saucer:left` -> `hits: { saucer: (world, mover, other) => ... }`. A kind already handled (core or another feature) throws. |
| Drawing | `src/render/hooks.ts` `Drawing`; list in `src/render/index.ts` `DRAWINGS` | `export const toysDrawing: Drawing = { backdrop: drawDimples, underBall: drawSpinners };` then `const DRAWINGS: Drawing[] = [toysDrawing];` |
| Drawing helpers | `src/render/kit.ts` `createKit(getScale, getTheme, effects)` -> `Kit` | in a hook: `frame.kit.text(c, 'COMBO ×2', x, y, 20);` `frame.kit.drawBall(c, ball, { now: frame.now, scale: 1.15, lift: 12 });` |
| Events and sounds | `GameEvent` in `src/world.ts` (one member per line); `src/sound.ts` table (a `Partial`, silent default) | add `\| 'ramp'` to `GameEvent`; add `ramp: [note(...)],` to the sound table. An event without a sound is silent. |
| Points | `POINTS` in `src/config.ts` | add `ramp: 500,`; score it with `world.score('ramp')`. |
| Storage keys | `src/storage.ts` `KEYS`, `load`, `save` | add `muted: 'pinball.muted',` to `KEYS`; `save(KEYS.muted, '1')`, `load(KEYS.muted) === '1'`. |
| Dev URL settings | `src/dev.ts` `DEV_SETTINGS` (`param -> (world, value)`, run in order, only under `import.meta.env.DEV`) | add `ramp: (world, value) => { if (value === '1') serveAtRamp(world); },` |
| Shortcut keys | `src/input.ts` `SHORTCUT_KEYS`; `input.textEntry`, `input.takeTyped()` | add `'KeyM',` to the list; read it with `input.takePress('KeyM')`. While `input.textEntry` is true, letters only come out of `takeTyped()`. |
| Touch zones | `src/touch.ts` `ZONES` (ordered, first match wins), `Zone` union one member per line | add `\| 'mute'` to `Zone` and `{ zone: 'mute', contains: (x, y) => y < 0 && x > 560 },` before the `pause` entry. |
| Table specs | `src/table.ts` `RampSpec`, `SpinnerSpec`, `SaucerSpec`, `MoverSpec`, `Layout.ramps? / spinners? / saucers? / movers? / special?`; `CATEGORY.RAIL`, `CATEGORY.SENSOR_UPPER` | fill `ramps: [{ id: 'left', entry, minSpeed, path, exit }]` in a layout; build its bodies in `onBuildLevel` with `world.addBody`. |
| Autoplay report columns | `COLUMNS` in `src/autoplay.test.ts` (`{ title, value: (run) => string }`) | add `{ title: 'ramps/min', value: (r) => ... },` (extend `Run` if it needs a new number). |

**Feature hooks (`Feature`, all optional), in the order they run**
- `onBuildLevel(world)`: a table was built (new game, level change, dev jump), before the serve.
- `onBallServed(world, ball, saved)`: a ball was put on the plunger (`saved` = ball saver).
- `onSubstep(world, subMs)`: 8 times per step, before `Engine.update` (move bodies, forces).
- `hits[kind](world, mover, other)`: during a substep, for a ball or bullet touching that kind.
- `onShot(world, kind, id, ball)`: from `world.shot`; `ball` is the `Ball`, or null for a bullet.
- `onScore(world, kind, points)`: after every award, with the points after all multipliers.
- `onStep(world, dtMs)`: once per frame after the substeps (not while paused or aiming).
- `onBallRemoved(world, ball)`: a drained ball was removed while others stay in play.
- `onBallEnd(world, ball, reason)`: a ball leaves for good (`'drain' | 'door' | 'star'`),
  before `drain()`, the level change or `win()`, so points scored there count.

**`World` API for features** (`src/world.ts`; also readable: `time`, `table`, `game`, `charge`,
`bullets`, `transition`, `balls`, `shots`, `multipliers`, `flashes`, `finalTarget`)
- Balls: `balls: Ball[]` (never empty), `Ball { body, flipped, layer: 'lower' | 'upper',
  state: 'live' | 'captured' | 'parked', saveUsed }`; `addBall(position, velocity?)`,
  `removeBall(ball)` (the last ball is parked, never removed), `ballOf(body)`. The old surface
  stays: `ball` (first body), `ballFlipped` (get/set on the first ball), `ballOnPlunger`,
  `gateClosed`, `doorPassable`. The gate and door live in each body's collision mask.
- `endBall(ball, reason)`: the one path out of play. 1) drain with other non-parked balls:
  remove it, `onBallRemoved`, nothing else. 2) drain with the ball saver on: save and re-serve,
  no hooks. 3) every `onBallEnd`. 4) door / star: remove the other balls, then the transition
  or `win()`; drain: `drain()`, then game over or the next serve.
- `holdServe(ms)` (from `onBallEnd`, after a drain), `skipHold()`, `serveHeld`.
- `score(kind, source = 'ball')`, `scorePoints(basePoints, source = 'ball', kind = 'points')`:
  both multiply by `scoreMultiplier` (level × every named multiplier), fill the meter (ball only),
  open the door at the target, call `onScore`.
- `setMultiplier(name, value)`, `clearMultiplier(name)`: cleared on a level change and a new game.
- `shot(kind, id = '', ball = null)`: counts in `shots[kind][id]` (cleared on a level change),
  calls `onShot`. The core reports `bumper`, `slingshot`, `rollover` (id = index), `target`
  (id = `bank:index`) and `bank` (id = bank index), for ball and bullet hits (ball = null).
- `emit(event)`, `flash(label, ms)`, `addBody(body)` / `removeBody(body)` (removed on a level
  change), `multiballActive` (a plain flag issue 1c sets).
- Constructor: `new World(highScore = 0, features = FEATURES)`, so a test registers its own.

**Drawing**
- Hook points (`DrawHooks`): `backdrop` (once per table into the cached backdrop, table
  coordinates), `hud` (after the core HUD, HUD coordinates), `underBall` (after the table
  elements, before plunger, flippers and balls), `overBall` (after the balls, before sparks,
  glass and cards), `cards` (last). Each call is wrapped in `save()` / `restore()`.
  `frame = { world, now, theme, kit, touch, lit }`. `createRenderer(canvas, hooks = DRAW_HOOKS)`.
- The core draws the balls of `ballsDrawnByCore(world)`: lower layer, `live` or `captured`,
  each with its own trail. Upper-layer balls are left to issue 1a (`kit.drawBall` with `scale`
  and `lift`).
- `Kit` (`src/render/kit.ts`): `glow`, `noGlow`, `dropShadow`, `line`, `circle`,
  `text(c, value, x, y, size, align?, weight?, outline?)`, `candyPath`,
  `bar(c, x, y, w, h, k, colors, pulse?)`, `card(c, lines, symbol, now, alpha?)`,
  `popup(x, y, value, color, size?, maxMs?)`, `burst(x, y, color, count, speed)`,
  `drawBall(c, ball, { now, trail?, scale?, lift? })`. The signature is
  `createKit(getScale, getTheme, effects)`, not `createKit(getScale)`: several helpers need the
  current theme, and `popup` / `burst` add to the renderer's particle and popup lists. The
  renderer uses the same kit it hands to hooks.
- Colours come from `frame.theme`; a literal that must not change in dark mode gets
  `// mode-independent`.

**HUD slots** (`HUD_SLOTS` / `POPUP_SLOT` in `src/render/hooks.ts`; HUD coordinates are the
600×70 top bar, the popup slot is in table coordinates). Nothing is drawn in them yet.

| Slot | x, y, w, h | For |
| --- | --- | --- |
| `mute` | 564, 2, 22, 20 | mute icon, top bar first from the right (1f) |
| `mode` | 538, 2, 22, 20 | sun / moon icon, second from the right (4a) |
| `difficulty` | 476, 4, 56, 16 | difficulty tag, third from the right (2b) |
| `mission` | 200, 34, 230, 14 | mission line under the door progress bar (3a) |
| `badge` | 168, 36, 28, 14 | score badge right of the score, e.g. multiball "×2" (1c) |
| `POPUP_SLOT` | 117.5, 440, 320, 150 | banners, combo, skill shot, bonus count-up (1c, 1d) |

To make room, BEST moved from the top right to under the score (label at x 14, value at x 46,
y 62; the value is 11 px instead of 14). Today's HUD otherwise: level and pony (y 14), score
(y 43), door text and bar (x 200..415, y 12 and 20..30) with a heart, balls left (right, y 24..36),
magic label (y 44) and bar (x 436..586, y 52..60).

**Departures from the issue text, accepted by the coordinator (2026-12-08)**
The wave 1 issue files were written before these:
- `createKit(getScale, getTheme, effects)` instead of `createKit(getScale)` (see Drawing).
- BEST under the score (see HUD slots), checked with screenshots.
- `SOUNDS` keeps the type `Record<GameEvent, Note[]>`: the table is written as a `Partial` and
  wrapped so a missing event returns `[]`. This keeps the existing `sound.test.ts` type-checking.
- Shot ids: `target` is `bank:index` (not one index); a completed bank also reports `bank`.
- A hit kind registered twice (core or features) throws when the `World` is built.
- `removeBall` on the last ball parks it, so `balls` is never empty.
- Captured balls count as "other balls on the table": a drain beside a held ball only removes it.
- `World(highScore, features)` and `createRenderer(canvas, hooks)` take injectable lists.
- `HUD_SLOTS.badge` added (not in the issue text; issue 1c asks for a badge by the score).
- `RampSpec.id` is required (issue 1a calls it optional; this issue says every spec has an id).
- `onShot(world, kind, id, ball)` and `world.shot(kind, id?, ball?)`: the trailing `ball` is the
  ball that hit, or null for a bullet, so a skill shot or combo can ignore the magic sparkle.
- Also: `scorePoints` takes an optional `kind` for `onScore`; `Input.takeTyped()` returns
  the typed letters; arrows, Space and Enter keep working during text entry; switching
  `textEntry` drops pending shortcut presses and untaken letters.

**Open points for later issues**
- Issue 1d: nothing calls `world.skipHold()` yet. Wire a flipper press to it in `src/main.ts`
  while `world.serveHeld` is true.
- Issue 1c: balls pass through each other (`BALL_MASK` has no `CATEGORY.BALL`), as before 0a.
  Add `BALL` to the mask if multiball balls should collide.
- `holdServe` only works after a drain. Door and star ignore it, as the issue asks.

**Kept from 0b:** the latch (`isDown` latched, `isHeld`, `clearLatch`), `readControls` in
`src/controls.ts`, the `main.ts` order (`readControls` -> `world.step` -> `clearLatches()`, also
on the paused return), the cached canvas rectangle, `PERF.maxPixelRatio` in `resize`,
`PERF.maxStepsPerFrame` and the `perf` parameter of `startLoop`, the glass sprite and bumper
base rings, `src/perf.ts`, `?perf=1` and `window.__pinball`. The only rebase conflicts were
import lists in `src/main.ts` and `src/render.test.ts`; both were merged by keeping both sides.
