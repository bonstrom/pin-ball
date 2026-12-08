# Issue 10: One special per pony

Wave 3. Needs: 03, 08. Parallel with: 09.
Design and rules: `plans/pinball-upgrade.md`. Read the Phase Summaries of issues 01, 03 and 08
(the reserved zone per table) first.

Each special is a `Feature` in its own file under `src/specials/`, switched on by
`Layout.special`, with its drawing in `src/render/specials/`. Small changes are fine if one
plays badly: record the change and the reason in the Phase Summary.

Status: Not started   <!-- Not started | In progress | Complete -->

- [ ] `src/table.ts`: `Layout.special` as a tagged union, one variant per pony with its
      positions and numbers; set it on each layout in `src/layouts.ts` inside the reserved zone.
- [ ] **Buttercup, butterflies** (`butterflies.ts`): two or three butterflies drift across the
      open middle on slow curved paths (reuse the moving-target mechanic from issue 03 but as
      sensors: the ball passes through). Catching one scores 400 base points, it bursts into
      sparkles and a new one flutters in after 5 s.
- [ ] **Cider, falling apple** (`apple.ts`): every 8th hit on the tree bumpers shakes loose an
      apple that falls straight down at a steady, slow speed (a sensor, not a physics ball).
      The ball touching it before it reaches the flippers scores 1500; otherwise it fades.
      One apple at a time.
- [ ] **Confetti, balloon lift** (`balloon.ts`): a balloon tied low on one side. A ball that
      touches it is captured (`world.capture` from issue 03), carried up the clear column to
      y ≈ 150 in about 1.5 s, and let go with a small sideways drift; scores 500. 6 s cooldown,
      shown by the balloon re-inflating.
- [ ] **Crystal, prism** (`prism.ts`): a target near the top; hitting it lights "double
      points" for 10 s through `ScoreContext.bonusMultiplier` (stacks with multiball to ×4).
      20 s cooldown after it ends. The table gets rainbow glints while lit and the HUD shows a
      "×2" timer.
- [ ] **Gale, wind gusts** (`wind.ts`): every 12–18 s a gust blows for 3 s, left or right,
      announced 1 s ahead by streaks. It adds a small sideways acceleration (start at 0.12
      px/frame²) to balls above y = 620 only, so it never pushes a ball off a flipper. Uses a
      seeded random source so tests are repeatable.
- [ ] **Nova, star magnet** (`magnet.ts`): a magnet star in the reserved circle. A ball inside
      its radius is pulled towards a circular orbit around it and flung out after at most one
      turn, scoring 300 per pass. 2 s cooldown per ball. It must not hold a ball for more than
      1.5 s and must not act on a ball heading for the open final star.
- [ ] All specials: ignore balls on a rail (upper layer), work with several balls (multiball),
      stop during level transitions, and are cleaned up when the level changes. The magic
      sparkle can trigger the prism and the butterflies, nothing else.
- [ ] Events and sounds: `butterfly`, `appleDrop`, `appleCatch`, `balloon`, `prism`, `gust`,
      `magnet` in `src/sound.ts`. Point values in `src/config.ts` under `SPECIAL`.
- [ ] Drawing: each in the pony's palette, consistent with the raised-and-lit pastel look.
- [ ] Dev setting `?special=now` triggers the level's special immediately (apple drops, gust
      starts, prism lights).
- [ ] Tests, one file per special under `src/specials/`: the trigger, the score, the cooldown,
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
  drains/min on Gale and Nova is at most 1.3× the value recorded in issue 08.

### Phase Summary
_(write when phase completes)_
