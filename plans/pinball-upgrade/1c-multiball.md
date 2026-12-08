# Issue 1c: Multiball

| | |
| --- | --- |
| Wave | 1 |
| Start when | 0a and 0b are merged |
| Runs beside | 1a, 1b, 1d, 1e, 1f |
| Unblocks | 3a |

Design and rules: `plans/pinball-upgrade.md`. Seams: Phase Summary of `0a-foundation.md`.

Builds the multiball itself and a `startMultiball(world)` entry point. The real trigger
(finishing mission 3) is wired in issue 3a; here it is started by a dev setting and by tests.

Status: Complete   <!-- Not started | In progress | Complete -->

**Seams to use (built by issue 0a; do not open up the shared files another way)**
- Register with one line in `src/features/index.ts` and one in `src/render/index.ts`; new events are one line each in `GameEvent`, sounds in `SOUNDS`, points in `POINTS`, dev settings in `src/dev.ts`.
- Balls: `world.addBall` / `world.removeBall`. Set `world.multiballActive` while a multiball runs (issues 1f and 3b read it).
- The basic drain rule is already in 0a's `endBall`: with other live balls on the table a drained ball is removed and costs nothing, and `onBallRemoved` is called. The door and the star already remove the other balls. This issue adds what is special to multiball in `onBallRemoved` and `onBallEnd`; it does not rewrite `endBall`.
- Double points: `world.setMultiplier('multiball', 2)` and `clearMultiplier`.
- `startMultiball(world)` is a function exported from `src/multiball.ts`, not a new method in `src/world.ts`.
- The banner goes in the popup slot, the "×2" badge by the score: see the slot rectangles in 0a's Phase Summary.
- Drawing goes in hooks and uses `frame.kit` (text, glow, card, popup, burst) and colours from `frame.theme`; a colour literal that must not change in dark mode gets `// mode-independent`.

- [x] New `src/multiball.ts` (a `Feature`) with pure state `{ active, endsWhenBalls: 1 }` and
      `startMultiball(world)`: adds balls until 3 are in play. Extra balls are auto-launched
      from the plunger lane one after another (600 ms apart, fixed strong launch speed) so they
      enter over the dome like a normal launch. No-op if already active, during a level
      transition, or when the game is over.
- [x] Drain rule: while more than one ball is in play, a drained ball is just removed (0a's
      `endBall` does this: no `drain()` on the game state, no `ballsLeft` change, no ball saver
      use). Here, in `onBallRemoved`: when one ball is left, multiball ends and the normal
      rules apply to it.
- [x] Grace period: for the first 8 s of a multiball a drained ball is re-launched for free
      (`MULTIBALL.graceMs` in `src/config.ts`).
- [x] Double points while active through `world.setMultiplier('multiball', 2)` from issue 0a.
- [x] Door: the first ball through the open door starts the level transition; all other balls
      are removed and multiball ends. Final level: any flipped ball hitting the star wins.
- [x] Magic shot: works as today during multiball; the sparkle can push any ball; aiming still
      freezes the game. The charge meter fills from all balls.
- [x] Per-ball state from issue 0a is respected: the gate closes behind each ball, and the door
      pull applies to each flipped ball.
- [x] Events `multiballStart`, `multiballEnd`; sounds for both in `src/sound.ts` (start: a
      rising jingle; end: a soft falling chime).
- [x] `src/render/multiball.ts`: a "MULTIBALL ×2" banner in the popup slot at the start, and a
      small "×2" badge by the score while active.
- [x] Touch and keyboard: no control changes. `ballOnPlunger` must not block the auto-launch.
- [x] Dev setting `?multiball=1` starts one right after the first launch.
- [x] Tests in new `src/multiball.test.ts`: start gives 3 balls within 2 s; draining one of
      three keeps `ballsLeft` and status; draining down to one ends multiball; the last ball
      draining costs a ball as usual; grace re-launch within 8 s; points are doubled only while
      active; door entry by one ball removes the rest and advances; `startMultiball` twice is
      one multiball; game over during multiball is impossible while 2+ balls remain.
- [x] Extend `src/render.test.ts` to draw three balls and the banner.

### Verification Plan
- `npx vitest run src/multiball.test.ts src/world.test.ts src/render.test.ts`: all pass.
- `npm test && npm run build`: green.
- A 3-minute headless soak in the test file (multiball restarted whenever it ends, bot from
  `src/autoplay.test.ts` flipping): never throws, never more than 3 balls, every ball stays
  inside the table bounds or is removed.
  *Done with the test's own bot and on all six tables; see the results below.*

### Verification results (2026-12-08, branch `issue/1c-multiball`, start commit `a3cb277`)
Other agents were working on the machine at the same time; no timing numbers were tuned against.
- `npx vitest run src/multiball.test.ts src/world.test.ts src/render.test.ts`: 3 files, 71 tests
  passed.
- `npm test`: 17 files passed, 2 skipped; 215 tests passed, 3 skipped (main at `a3cb277`: 193
  passed, 3 skipped). `npm run build`: no type errors, build succeeds. `npm run perf:check`: 2
  passed, budget unchanged (the badge and banner draw only during a multiball, and the budget
  frame has none).
- Soak (in `src/multiball.test.ts`, part of `npm test`): 3 minutes (10,800 frames) on **each of
  the six tables**, multiball restarted whenever it ends, a bot flipping for every ball near the
  flippers and launching any ball on the plunger. Checked every frame: no throw, at most 3
  balls, every ball on the table inside the walls (x 15..585, y 0..940) or removed, no live
  ball within 20 px of the same spot for 10 s (stuck), and two playfield balls never closer
  than one radius. Result: per table 6 to 10 multiballs and 15 to 31 drained balls; the
  closest two balls ever came was 21.5 px (2 radii = 22 px), so they touch but never sink
  into each other or pass through.
- Single-ball play unchanged: `AUTOPLAY=1 MINUTES=1` on `a3cb277` and on this branch print
  identical lines (the ball's extra `BALL` mask bit has no partner with one ball).
- Screenshots of the built game (development build, so `?multiball=1` works; headless
  Chromium), phone 390×844 at scale 3 on Buttercup and desktop 1280×900 on Confetti: three
  balls with the banner ~1.2 s after the start, and the "×2" badge with no banner ~3.8 s after.
  The banner sits in the popup slot; on Confetti its right end overlaps the first drop target
  of the right bank for its 2.6 s (the popup slot itself reaches over that bank). The badge
  sits right of the score, clear of the score, BEST and the door bar.

### Phase Summary
**What exists now**
- `src/multiball.ts` (a `Feature`, registered first in `src/features/index.ts`):
  - `startMultiball(world): boolean`: double points (`setMultiplier('multiball', 2)`),
    `world.multiballActive = true`, event `multiballStart`, and balls added until 3 are on the
    table. Returns false and does nothing when one is running, during a level transition or a
    held serve (`world.serveHeld`), or when the game is over or won. Allowed in `ready` and
    `playing`.
  - `startMultiballAfterLaunch(world)`: the dev setting; starts one once the first ball has
    left the plunger with the game `playing`.
  - `multiballState(world): MultiballState` (`{ active, endsWhenBalls: 1, startedAt, waiting,
    nextLaunchAt, startAfterLaunch }`), one per world in a `WeakMap` (the feature object is
    shared by every `World`).
  - Pure rules, unit-tested: `createMultiball()`, `canStart(state, status, inTransition)`,
    `inGrace(state, now)`, `afterDrain(state, onTable, now) -> 'relaunch' | 'end' | 'continue'`.
- `MULTIBALL` in `src/config.ts`: `balls 3`, `launchGapMs 600`, `launchSpeed 26` (a strong
  plunger shot; every table's dome tested), `graceMs 8000`, `multiplier 2`.
- Events `multiballStart` (rising square-wave arpeggio) and `multiballEnd` (soft falling sine
  chime) in `GameEvent` and `src/sound.ts`. Dev setting `multiball` in `src/dev.ts`.
- `src/render/multiball.ts` (`multiballDrawing`, registered in `src/render/index.ts`): an
  `overBall` hook draws the "MULTIBALL / ×2 POINTS" banner centred in `POPUP_SLOT` for
  `BANNER_MS` = 2600 ms of game time after the start (pops in, fades out; `bannerLook(age)` is
  exported and tested); a `hud` hook draws the "×2" pill in `HUD_SLOTS.badge` while active.
  Colours: `theme.accent`, `theme.text`, `theme.magic` and the kit's `WHITE`.

**How the rules map onto 0a's seams**
- Extra balls are added with `world.addBall` at the plunger rest point and marked
  `state: 'captured'` while they wait (pinned there each substep). Being captured, they count
  as balls on the table for `endBall` stage 1, so a drain while only waiting balls remain is
  still free. The first waiting ball is launched (`state: 'live'`, velocity straight up at
  `launchSpeed`, event `launch`) at the start and then at most every 600 ms, from `onStep`. It
  does not wait for the lane: balls in the lane do not collide with each other (below), so the
  player's ball resting on the plunger never blocks it. No ball saver is started by an
  auto-launch, and `game.status` is not touched.
- `onBallRemoved`: in the grace period (8 s from the start) a new waiting ball is queued while
  fewer than 3 are on the table; after it, multiball ends (`multiballEnd`, multiplier cleared,
  flag off) when one ball is left. `onStep` has the same end check as a safety net for a ball
  removed without a drain.
- `onBallEnd`: door / star end it silently (the world removes the other balls next, so the
  waiting list is dropped); a drain reaching `onBallEnd` (only with one ball left) ends it with
  the event. `onBallServed` and `onBuildLevel` reset it silently. 0a's `endBall` is unchanged:
  in multiball only the last ball's drain reaches `onBallEnd`.
- Ball saver, `ballsLeft`, door and star, checked by tests that step the real world: a drain
  with others on the table never uses the saver or costs a ball, even with the saver timer on;
  after the multiball the last ball plays by the normal rules (saved if the timer from the
  player's own launch is still on, else a ball is lost); the first flipped ball through the
  open door advances and the rest (waiting ones too) are removed; on the final level any
  flipped ball (not only the first) wins at the star, an unflipped one bounces off.

**Decision: balls collide with each other.** Real pinballs do, and it looks and plays better.
Done through the collision filter only, in `onSubstep` (no change to `src/world.ts`'s
`BALL_MASK`): a ball that is `live`, on the `lower` layer and in the playfield
(`x < TABLE.laneWallX`) gets `CATEGORY.BALL` in its mask; every other ball (waiting, captured,
parked, upper layer, or in the plunger lane) has it cleared. Both bodies need the bit, so a
ball on a rail (issue 1a) never hits a ball beneath it, whatever mask 1a gives it. With one
ball the bit changes nothing (autoplay identical).

**Shared-file changes (all additive, at the end of their lists)**: `MULTIBALL` record in
`src/config.ts`; two `GameEvent` members in `src/world.ts`; two sound entries; one dev
setting plus its import and doc line in `src/dev.ts`; one entry each in `FEATURES` and
`DRAWINGS` (the lists are now written one entry per line).

**Departures from the issue text**
- `src/features.test.ts` "none are registered yet" (`FEATURES` equals `[]`) had to change: the
  first registered feature breaks it by design. It now checks every feature is listed once.
  Every other wave 1 branch that registers a feature hits the same test: at merge, keep this
  version.
- The soak uses its own small bot in `src/multiball.test.ts` (same flip rule as
  `src/autoplay.test.ts`'s, applied to every ball): that bot is not exported, and importing a
  test file from another one would register its tests. It runs inside `npm test` (about 6 s
  for all six tables), not behind `AUTOPLAY=1`.
- "Auto-launched one after another, 600 ms apart": they launch at least 600 ms apart, the first
  one at once. The extra balls wait visibly on the plunger rather than appearing at launch time.
- No-op conditions also include a held serve (`world.serveHeld`), where the only ball is parked.

**Open points for later issues**
- Issue 3a: `startMultiball(world)` returns false when it cannot start (pay the points anyway).
  "Multiball has ended" = `world.multiballActive` back to false; `multiballEnd` is emitted only
  when it ends in play (down to one ball), not at a door, the star or a level change.
- `world.ballOnPlunger` and `world.ball` read `balls[0]`. Live balls always come before waiting
  ones in `balls`, so `balls[0]` is a waiting ball only when every live ball drained in the
  grace period; then, for at most 600 ms, the "hold ↓ and release to launch" hint shows and
  the autoplay bot pulls the plunger for nothing (`updatePlunger` ignores captured balls).
- The "BALL SAVER" label keeps showing while the saver timer from the player's launch runs,
  although drains during a multiball do not use it. Left as is (core drawing).
- Issue 1f / 3b read `world.multiballActive`, as 0a planned.
- The ×2 badge sits in 0a's `HUD_SLOTS.badge` (x 168); with a short score it stands a little
  apart from the number. If issue 4a or 5a wants it next to the score, it needs the score's
  text width from the core HUD.
