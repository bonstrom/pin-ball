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

Status: Not started   <!-- Not started | In progress | Complete -->

**Seams to use (built by issue 0a; do not open up the shared files another way)**
- Register with one line in `src/features/index.ts` and one in `src/render/index.ts`; new events are one line each in `GameEvent`, sounds in `SOUNDS`, points in `POINTS`, dev settings in `src/dev.ts`.
- Balls: `world.addBall` / `world.removeBall`. Set `world.multiballActive` while a multiball runs (issues 1f and 3b read it).
- The basic drain rule is already in 0a's `endBall`: with other live balls on the table a drained ball is removed and costs nothing, and `onBallRemoved` is called. The door and the star already remove the other balls. This issue adds what is special to multiball in `onBallRemoved` and `onBallEnd`; it does not rewrite `endBall`.
- Double points: `world.setMultiplier('multiball', 2)` and `clearMultiplier`.
- `startMultiball(world)` is a function exported from `src/multiball.ts`, not a new method in `src/world.ts`.
- The banner goes in the popup slot, the "×2" badge by the score: see the slot rectangles in 0a's Phase Summary.
- Drawing goes in hooks and uses `frame.kit` (text, glow, card, popup, burst) and colours from `frame.theme`; a colour literal that must not change in dark mode gets `// mode-independent`.

- [ ] New `src/multiball.ts` (a `Feature`) with pure state `{ active, endsWhenBalls: 1 }` and
      `startMultiball(world)`: adds balls until 3 are in play. Extra balls are auto-launched
      from the plunger lane one after another (600 ms apart, fixed strong launch speed) so they
      enter over the dome like a normal launch. No-op if already active, during a level
      transition, or when the game is over.
- [ ] Drain rule: while more than one ball is in play, a drained ball is just removed (0a's
      `endBall` does this: no `drain()` on the game state, no `ballsLeft` change, no ball saver
      use). Here, in `onBallRemoved`: when one ball is left, multiball ends and the normal
      rules apply to it.
- [ ] Grace period: for the first 8 s of a multiball a drained ball is re-launched for free
      (`MULTIBALL.graceMs` in `src/config.ts`).
- [ ] Double points while active through `world.setMultiplier('multiball', 2)` from issue 0a.
- [ ] Door: the first ball through the open door starts the level transition; all other balls
      are removed and multiball ends. Final level: any flipped ball hitting the star wins.
- [ ] Magic shot: works as today during multiball; the sparkle can push any ball; aiming still
      freezes the game. The charge meter fills from all balls.
- [ ] Per-ball state from issue 0a is respected: the gate closes behind each ball, and the door
      pull applies to each flipped ball.
- [ ] Events `multiballStart`, `multiballEnd`; sounds for both in `src/sound.ts` (start: a
      rising jingle; end: a soft falling chime).
- [ ] `src/render/multiball.ts`: a "MULTIBALL ×2" banner in the popup slot at the start, and a
      small "×2" badge by the score while active.
- [ ] Touch and keyboard: no control changes. `ballOnPlunger` must not block the auto-launch.
- [ ] Dev setting `?multiball=1` starts one right after the first launch.
- [ ] Tests in new `src/multiball.test.ts`: start gives 3 balls within 2 s; draining one of
      three keeps `ballsLeft` and status; draining down to one ends multiball; the last ball
      draining costs a ball as usual; grace re-launch within 8 s; points are doubled only while
      active; door entry by one ball removes the rest and advances; `startMultiball` twice is
      one multiball; game over during multiball is impossible while 2+ balls remain.
- [ ] Extend `src/render.test.ts` to draw three balls and the banner.

### Verification Plan
- `npx vitest run src/multiball.test.ts src/world.test.ts src/render.test.ts`: all pass.
- `npm test && npm run build`: green.
- A 3-minute headless soak in the test file (multiball restarted whenever it ends, bot from
  `src/autoplay.test.ts` flipping): never throws, never more than 3 balls, every ball stays
  inside the table bounds or is removed.

### Phase Summary
_(write when phase completes)_
