# Issue 01: Foundation (seams for parallel work)

Wave 0. Needs: nothing. Blocks: every other issue.
Design and rules: `plans/pinball-upgrade.md`.

Refactor only: the game must play exactly as before. The goal is that issues 02–07 can each add
a feature mostly in their own files, touching `src/world.ts`, `src/render.ts`, `src/table.ts`
and `src/main.ts` only at small, documented registration points.

Status: Not started   <!-- Not started | In progress | Complete -->

- [ ] `src/world.ts`: replace the single `ball` with `balls: Matter.Body[]` plus per-ball state
      (`flipped`, gate closed, door passable, layer) held in a `Map` or a small `Ball` record.
      Keep a `ball` getter returning the first ball so existing tests and the renderer keep
      working. `loseBall`, `clampSpeed`, `updateGate`, `applyDoorPull`, `updateBanks`,
      `parkBall` and the out-of-bounds check loop over all balls. Still exactly one ball in play.
- [ ] `src/world.ts`: turn the `if (kind === ...)` chain in `handleHit` into a lookup of hit
      handlers keyed by label kind (`Record<string, (hit) => void>`), with the existing kinds
      registered in it, so a new element adds one entry.
- [ ] Add `src/features.ts` with a `Feature` interface: optional `onBuildLevel(world)`,
      `onStep(world, dtMs)`, `onHit(world, mover, other)`, `onBallServed`, `onBallLost`,
      `onScore(world, kind, points)`. `World` holds a `features: Feature[]` list and calls the
      hooks at the matching points. Start with an empty list.
- [ ] `src/scoring.ts`: give `award` one place where score multipliers are combined (level
      multiplier × a `ScoreContext.bonusMultiplier`, default 1), so multiball and Crystal's prism
      can both double points without knowing about each other. `POINTS` stays the base table.
- [ ] `src/table.ts`: add the optional `Layout` fields the later issues fill, typed but unused:
      `ramps?`, `spinners?`, `saucers?`, `movers?`, `special?`. `createTable` ignores them for
      now. Define and export new collision categories `RAIL` and `SENSOR_UPPER` next to
      `CATEGORY`.
- [ ] `src/render.ts`: add draw hooks without moving existing drawing code: arrays
      `underBall`, `overBall`, `hud`, `cards` of `(ctx, world, now, theme) => void`, called at
      the matching points of the frame. Create `src/render/` with an `index.ts` that exports
      the (empty) arrays; later issues add one file each and one line in `index.ts`.
- [ ] `src/render.ts`: draw every ball in `world.balls` (trail state kept per ball).
- [ ] `src/world.ts`: extend `GameEvent` handling so `SOUNDS` in `src/sound.ts` may be a
      `Partial` record with a silent default; a new event without a sound must not break the
      build of another branch.
- [ ] `src/main.ts`: move the dev-only URL settings into `src/dev.ts` behind a small table of
      `param -> (world, value) => void`, so issues can add settings without editing the same
      lines.
- [ ] HUD: reserve named slots for what is coming and document their rectangles in a comment
      and in the Phase Summary: a mission line (under the level progress bar), a combo/skill
      popup area (centre of the table, above the flippers), a mute icon (top bar, right).
      Nothing is drawn in them yet.
- [ ] Tests: add `src/world.test.ts` cases proving a second ball added to `balls` in a test
      collides and scores, and that every per-ball loop runs 600 frames with two balls without
      throwing. The drain rule for several balls is issue 04's, not this one's.

### Verification Plan
- `npm test`: all 127 existing tests still pass, plus the new ones.
- `npm run build`: no type errors, build succeeds.
- `git diff --stat main`: no change to `src/layouts.ts`, `src/levels.ts`, `src/config.ts` point
  values (proves the refactor did not touch the rules).
- `AUTOPLAY=1 MINUTES=2 npx vitest run src/autoplay.test.ts --silent=false` before and after:
  the printed numbers per level are identical (same seed, same physics).

### Phase Summary
_(write when phase completes; must list every seam with file, name and a two-line example of
how an issue registers with it, and the HUD slot rectangles)_
