# 2D Pinball Game with Charged Bullet

A browser 2D pinball game (Vite + TypeScript + Matter.js, neon-on-dark canvas) with
arrow-key paddles, a plunger, classic table features, and a charged "bullet" that is
aimed with the arrows while Space is held and fired on Space release. Workshop project:
local play only, light verification.

## Agreed Design (source of truth — confirmed with user 2026-12-07)

**Stack & run**
- Vite + TypeScript (strict) + Matter.js. Canvas rendering done by our own code
  (not `Matter.Render`), neon glow style on dark background, no image assets.
- Project lives in repo root `/home/danielbon/pin-ball-2d`. Played locally via
  `npm run dev`; `npm run build` produces static `dist/`.
- No git, no Playwright, no hosting, no mobile controls (out of scope).
- Stay inside the WSL Linux filesystem; never touch `/mnt/c` (user rule).

**Controls**
| Key | Normal | Aim mode (Space held, meter full) |
|---|---|---|
| ← / → | Flip left / right paddle | Rotate aim arrow left / right (paddles stay down) |
| Space | Ignored if meter not full | Hold = aim; release = fire |
| ↓ | Hold to pull plunger, release to launch ball | — |
| P | Pause / resume | Pause / resume |
| Enter | Restart after game over | — |

**Table**: outer walls, 2 paddles, right-side plunger lane, 3 pop bumpers (upper
middle), 2 slingshots (above paddles), a bank of drop targets (hit all → bonus, row
resets), rollover lanes at top (sensors), drain at the bottom.

**Game flow**: 3 balls per game. Ball starts in plunger lane. Drain → next ball;
after 3rd drain → Game Over; Enter restarts. High score in `localStorage`.
WebAudio-generated sound effects (no files).

**Charge meter**: fills only from *ball* scoring hits. Full meter = 1 shot; firing
empties it to 0. Multiple bullets may be in flight if recharged quickly.

**Bullet**
- Spawn point: centred between the paddles, just above the drain gap.
- Aim cone: ±75° from straight up, rotated smoothly with arrows while Space is held.
- Fast initial speed, affected by gravity, bounces off walls/bumpers/slingshots/targets.
- Collides physically with the ball (pushes it per mass/velocity; bullet keeps flying).
- Does NOT collide with paddles (collision filter) → eventually falls out the drain
  and is removed.
- Scores the same points as the ball on everything the ball scores on (bumpers,
  slingshots, drop targets + bank bonus, rollover lanes). Hitting the ball gives no
  points. Bullet hits do NOT fill the charge meter.
- Bullets don't collide with each other.

**Suggested point values** (tunable constants in one file): bumper 100,
slingshot 10, drop target 250, full-bank bonus 1000, rollover lane 50.
Charge meter: full at 1000 ball-scored points (tunable).

## For Future Agents
As work proceeds: mark checkboxes `- [x]` as items complete; when a phase is done,
set its status to `Complete` and write its **Phase Summary** (what was done, key
decisions, anything needed to continue with zero context); run the phase's
**Verification Plan** and record the result before moving on. When all phases are
done, fill in **Final Recap** and **Deployment Plan**.

Keep game rules (scoring, charge, aim clamping, ball/game state) in pure TS modules
with no Matter.js or DOM imports so they can be unit-tested with Vitest.

## Phase 1: Project scaffold & physics table
Status: Complete

- [x] Create Vite vanilla-TS project in repo root (`package.json`, `index.html`, `tsconfig.json` strict, `src/main.ts`); add deps `matter-js`, `@types/matter-js`, dev dep `vitest`
- [x] Add npm scripts: `dev`, `build` (`tsc --noEmit && vite build`), `test` (`vitest run`)
- [x] `src/config.ts`: table dimensions, physics constants, point values, charge threshold, aim cone, bullet speed
- [x] `src/table.ts`: build static Matter bodies — outer walls, angled inlanes/outlanes guiding to paddles, drain sensor, plunger lane wall
- [x] `src/render.ts`: fixed-timestep game loop + canvas renderer (neon glow via `shadowBlur`), scales to window keeping aspect ratio
- [x] Spawn a ball that falls and bounces on the table (temporary, for the check)

### Verification Plan
- `npm install` succeeds
- `npm run build` exits 0 (no type errors)
- `timeout 8 npx vite --port 5173 & sleep 4; curl -s localhost:5173 | grep -q '<canvas'` → match found

### Phase Summary
Scaffold written by hand (no `npm create`). Vite 8, TypeScript 7, Vitest 5, Matter.js 0.20.
`src/config.ts` holds tunables, `src/table.ts` the geometry (also collision categories), `src/render.ts` the loop and canvas.
Verified 2026-12-07: install OK, build exit 0, dev server page contains `<canvas`.

## Phase 2: Paddles, plunger, ball lifecycle
Status: Complete

- [x] `src/input.ts`: keyboard state for ←, →, ↓, Space, P, Enter (preventDefault on game keys to stop page scrolling)
- [x] `src/flippers.ts`: two paddles as dynamic bodies on pivot constraints with angle limits (or kinematic rotation), driven by ←/→; robust against ball tunnelling (sufficient substeps)
- [x] Plunger in right lane: hold ↓ to charge power, release to launch ball up the lane; one-way gate so ball can't return to lane
- [x] `src/game-state.ts` (pure): balls remaining (3), score, high score, states `ready | playing | paused | gameOver`; drain → next ball → game over; Enter restarts
- [x] High score persisted to `localStorage` key `pinball.highScore`
- [x] HUD: score, high score, balls left, state overlays (Paused / Game Over — press Enter)

### Verification Plan
- `npm run build` exits 0
- `npm test` passes: tests in `src/game-state.test.ts` cover drain decrementing balls, game over after 3rd drain, restart resets score/balls, high score updates only when beaten

### Phase Summary
Flippers are kinematic static bodies rotated each substep (8 per frame) with Matter's `updateVelocity`
(not in @types, so cast in `flippers.ts`). The whole simulation is in `src/world.ts` (no DOM), driven by `main.ts`,
so it can be tested headlessly. The lane gate is open for the ball until it reaches the playfield; bullets always hit it.
Verified: build exit 0, `game-state.test.ts` passes.

## Phase 3: Table features & scoring
Status: Complete

- [x] `src/scoring.ts` (pure): `award(source: 'ball' | 'bullet', kind)` adds points from config; only `'ball'` source adds to charge meter
- [x] 3 pop bumpers: circles that apply an outward impulse on ball contact; flash on hit
- [x] 2 slingshots: angled kickers above paddles that kick the ball on contact
- [x] Drop-target bank: targets disappear (collision disabled) when hit; when all down → bank bonus and reset
- [x] Rollover lanes at top: sensors that score when passed; light up
- [x] Central collision handler (`Matter.Events.on(engine, 'collisionStart')`) maps body labels → scoring events
- [x] WebAudio sound effects in `src/sound.ts`: bumper, slingshot, target, rollover, paddle, drain, bullet fire (oscillator blips; audio context resumed on first keypress)

### Verification Plan
- `npm run build` exits 0
- `npm test` passes: `src/scoring.test.ts` covers each point value, bank bonus on last target, ball hits add to charge, bullet hits add points but not charge

### Phase Summary
Scoring and the drop-target bank are pure (`scoring.ts`). Contacts are collected in `collisionStart` and handled
after each substep so kicks aren't undone by the solver. The bank resets 600 ms after completion, once clear.
Verified: build exit 0, `scoring.test.ts` passes.

## Phase 4: Charge meter & bullet
Status: Complete

- [x] `src/charge.ts` (pure): meter 0..threshold, `isFull()`, `consume()` resets to 0; filled only via ball scoring
- [x] `src/aim.ts` (pure): aim angle state, rotate by input × dt, clamp to ±75° from straight up; aim mode active only while Space held AND meter full at the moment Space was pressed
- [x] While in aim mode, ←/→ rotate the aim and do NOT flip paddles; draw an aim arrow from the bullet spawn point
- [x] On Space release in aim mode: spawn bullet body at spawn point with velocity from aim angle × bullet speed, consume charge, play fire sound
- [x] Collision filtering: categories for ball, bullet, paddle, table. Bullet mask excludes paddles and other bullets; includes ball, walls, bumpers, slingshots, targets, rollover sensors
- [x] Bullet hits on scoring objects call `award('bullet', kind)`; bullet–ball contact gives no points
- [x] Remove bullets when they hit the drain sensor or leave the table bounds; a bullet entering the drain does NOT count as losing a ball
- [x] HUD: charge meter bar, glows/pulses when full ("SPACE ready")

### Verification Plan
- `npm run build` exits 0
- `npm test` passes: `src/charge.test.ts` (fill, full, consume, cannot fire when not full) and `src/aim.test.ts` (clamping at ±75°, rotation direction, aim mode not entered when meter not full)

### Phase Summary
`charge.ts` and `aim.ts` are pure. Losing window focus cancels aiming so it can't fire by accident.
Added a 12 s maximum bullet lifetime as a safety net against a bullet coming to rest.
Verified: build exit 0, `charge.test.ts`, `aim.test.ts` and bullet checks in `world.test.ts` pass.

## Phase 5: Polish & tuning
Status: In progress (awaiting user playtest)

- [x] Pause with P (freezes physics and input except P)
- [x] Tune gravity, restitution, paddle strength, bumper force, and bullet speed so play feels good and the ball doesn't tunnel through paddles
- [x] Short `README.md`: how to install, run, controls
- [ ] Ask the user to playtest (`npm run dev`) and record any feedback/tweaks below

### Verification Plan
- `npm run build` exits 0 and `npm test` passes
- `ls dist/index.html` exists after build
- User playtest confirmation recorded in Phase Summary

### Phase Summary
Tuning found by headless auto-play and tracing, then fixed:
- Hard launches ran round the dome into the left outlane (instant drain): added a deflector on the left wall.
- Ball jammed between slingshot and flipper: slingshots raised; inlane guides made flush with the flippers.
- Slingshots ping-ponged the ball between each other: kick lowered to 8.
Regression tests added for the first and third. `README.md` written.
Verified: build exit 0, 37 tests pass, `dist/index.html` exists, headless Chrome run (launch, flip, pause) with no
page errors; start, aim and pause screens checked by screenshot. Sound has NOT been checked by ear.

**Open:** user playtest. Feedback/tweaks:

## Final Recap
_(pending the playtest)_ Implementation is complete: all planned features, 37 tests, README. Run with `npm run dev`.

## Deployment Plan
Local play only (hosting is out of scope).
1. `npm install`
2. `npm run dev` and open the printed URL.
3. Optional static build: `npm run build`, then `npx vite preview`.
