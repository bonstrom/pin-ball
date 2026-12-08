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

Status: In progress   <!-- Not started | In progress | Complete -->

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
- [ ] `src/render/kit.ts`: move the drawing helpers out of the `createRenderer` closure so new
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
- [ ] `src/input.ts`: a `textEntry` switch. While it is on, letter keys are reported only as
      typed letters and never as shortcut presses (`M`, `L`, `Q`, `E`, `P`). Off by default;
      issue 1e turns it on while initials are entered. A small list of shortcut keys that
      later issues extend by one entry.
- [ ] `src/touch.ts`: turn `zoneAt` into a list of zones checked in order (first match wins),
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
- [ ] `src/input.test.ts` (created by 0b; add to it), `src/touch.test.ts`: text entry swallows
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

### Notes from part one (before the rebase onto 0b; input for the Phase Summary)
- Branch cut from `fe479bd` (main with the plan files; code identical to `e5d8377`). Part one
  is everything except the four unchecked tasks, which wait for 0b.
- Autoplay (`MINUTES=2`) per-level numbers identical to the start commit after every step.
- Seams built: `src/features.ts` (`Feature`, `HitHandler`) + `src/features/index.ts`
  (`FEATURES`); `World` constructor takes `(highScore, features = FEATURES)` so tests register
  their own. `src/render/hooks.ts` (`Kit`, `DrawFrame`, `DrawHook`, `Drawing`, `DrawHooks`,
  `collectHooks`, `ballsDrawnByCore`, `HUD_SLOTS`, `POPUP_SLOT`) + `src/render/index.ts`
  (`DRAWINGS` list -> exported `backdrop`, `underBall`, `overBall`, `hud`, `cards`, `DRAW_HOOKS`);
  `createRenderer(canvas, hooks = DRAW_HOOKS)`. `src/storage.ts` (`KEYS`, `load`, `save`,
  `loadHighScore`, `saveHighScore`; `HIGH_SCORE_KEY` moved here from `config.ts`).
  `src/dev.ts` (`DEV_SETTINGS`, `applyDevSettings`). `src/scoring.ts` (`scoreMultiplier`,
  `awardPoints`; `ScoreContext.multipliers` / `onAward`), `src/game-state.ts` (`addPoints`).
- Kit: part one builds `frame.kit` in `src/render.ts` from the closure helpers (`text`, `bar`,
  `card` got a trailing `c = ctx` parameter; `drawBall(c, ball, options)` is new). Part two
  moves those bodies into `src/render/kit.ts` (`createKit`) and replaces the `kit` object.
- Decisions: shots are reported for ball and bullet hits alike (like events); `target` id is
  `bank:index`, `bank` id is the bank index. A duplicate hit kind (core or feature) throws.
  `removeBall` of the last ball parks it. `scorePoints(base, source = 'ball', kind = 'points')`.
  `SOUNDS` keeps the type `Record<GameEvent, Note[]>` (a Proxy over the `Partial` table with a
  silent `[]` default) so the existing `sound.test.ts` still type-checks. BEST moved from the
  top right to under the score, to free the top-right corner for the three icon slots.
  Balls do not collide with each other (`BALL_MASK` has no `BALL`), as before.

### Phase Summary
_(write when phase completes; must list every seam with file, name and a two-line example of
how an issue registers with it, the public `World` API for features, and the HUD slot
rectangles)_
