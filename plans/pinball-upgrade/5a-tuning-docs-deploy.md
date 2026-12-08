# Issue 5a: Tuning, docs and deploy

| | |
| --- | --- |
| Wave | 5 |
| Start when | everything else is merged |
| Runs beside | nothing: it runs alone |
| Unblocks | the deploy |

Design and rules: `plans/pinball-upgrade.md`. Read every earlier Phase Summary first.

Make the whole game harder than it was before this work, document it, and deploy once the user
has approved it locally.

Status: Complete except the deploy   <!-- Not started | In progress | Complete -->

**Scope decided by the user on 2026-12-08** (it overrides the checkboxes below where they
differ): tuning is replaced by the educated guess already in `src/levels.ts` (wave 3 notes);
performance is accepted as it is (the user played the deployed game on their phone and found it
fine), so nothing is fixed for performance and the bench below is the new baseline; the deploy
waits until the user says so. Added the same day: fix the banner overlap in the popup slot, hide
"BALL SAVER" in a multiball, mention clicking in the desktop card hints.

**Tuning**
- [ ] Baseline: on commit `e5d8377` (before this work) run
      `AUTOPLAY=1 MINUTES=10 npx vitest run src/autoplay.test.ts --silent=false` in a temporary
      worktree and record minutes-to-target per level here. Not done: replaced by an educated
      guess on the user's decision, 2026-12-08.
- [ ] Run the same on current `main` with missions on and with missions off. Not done: replaced
      by an educated guess on the user's decision, 2026-12-08. (The switch exists as
      `NO_MISSIONS=1`, from issue 3a, whose Phase Summary has a with / without table at the old
      targets.)
- [ ] Difficulties: Easy keeps today's targets; run the bot with `DIFFICULTY=normal`. Not done:
      replaced by an educated guess on the user's decision, 2026-12-08. Easy keeps the original
      targets (checked by `src/levels.test.ts`).
- [ ] Set new Normal targets from the ratios. Not done: replaced by an educated guess on the
      user's decision, 2026-12-08. The targets in `src/levels.ts` now (set at the wave 3 merge):

      | Level | Pony | Easy | Normal | Hard |
      | --- | --- | --- | --- | --- |
      | 1 | Buttercup | 5,000 | 12,000 | 18,000 |
      | 2 | Cider | 12,000 | 40,000 | 60,000 |
      | 3 | Confetti | 21,000 | 80,000 | 120,000 |
      | 4 | Crystal | 32,000 | 125,000 | 190,000 |
      | 5 | Gale | 45,000 | 140,000 | 210,000 |
      | 6 | Nova | 60,000 | 200,000 | 300,000 |
- [ ] Set Hard targets at about 1.3× Normal's minutes. Not done: replaced by an educated guess on
      the user's decision, 2026-12-08. Hard is 1.5× Normal's points (table above).
- [ ] Sanity-check the reward sizes. Not done: replaced by an educated guess on the user's
      decision, 2026-12-08. `POINTS.mission` (2,000), `POINTS.missionSet` (5,000) and the door
      pulls are unchanged.
- [ ] Win bonus share per difficulty. Not done: replaced by an educated guess on the user's
      decision, 2026-12-08. Arithmetic only: a winning score is at least the sum of the targets
      (Easy 175,000, Normal 597,000, Hard 898,000), so the win bonus (50,000 + 25,000 per spare
      ball) is at most 22-36 % of it on Easy, 8-14 % on Normal and **5-10 % on Hard** (0 to 2
      spare balls). On Hard it is under 10 % unless the player keeps 3 or more spare balls.
- [ ] Update the tests that name targets and the README level table. The README table has one
      target column per difficulty (done); `src/levels.test.ts` was not touched because no target
      changed in this issue.

**Whole-game checks**
- [x] A full-run test: `src/full-run.test.ts`, one case per difficulty. A world with an extra
      feature that sums every award plays all six tables. On each: mission 1 is finished by a shot
      of its kind (points paid, mission 2 next); the pony's special goes off and makes a shot of
      its own kind (a ball put on a butterfly on Buttercup, `triggerSpecial` elsewhere, then the
      flip bot plays until it fires); mission 3 starts a real multiball (more than one ball on the
      table); then `forceDoorOpen` and a flipped ball put at the door take it to the next table
      (one ball left, multiball over). On Nova the ball hits the star. Checked: status `won`; win
      bonus = ball bonus + 50,000 + 25,000 × (balls left − 1); final score = every award the
      features heard + the win bonus, and = the high score; a `ScoreBoard` on a stub store asks
      for initials on the played tab, and after Enter exactly one entry (that score, level 6, won)
      is on that difficulty's table and none on the others. To keep the run on its path, a drained
      ball is put back in play (never a game over) and level points are held at 0 while the
      special is waited for.
- [ ] Performance: a 600-frame draw loop against `e5d8377`. Not done: skipped on the user's
      decision, 2026-12-08 (performance accepted as it is).
- [x] `npm run perf`: run alone at the end; the table is under Verification results and is the
      new baseline. "Fix what breaks them": not done, on the user's decision, 2026-12-08
      (performance accepted; the cause and the known fix are in the Final Recap). The scripted
      multiball on Nova was not added to the bench.
- [x] `npm run build`: 234.06 kB (gzip 79.65 kB) now, against 137.44 kB (gzip 45.29 kB) on
      `e5d8377` (built in a temporary worktree, since removed).

**Docs**
- [x] README: controls (`M`, `L`, the mouse on cards, the card keys), light and dark mode, the
      difficulty choice with a three-target level table, the high-score table and its tabs, the
      win bonus, rules for ramps, toys, missions (all 18 by name), multiball, skill shot, combos,
      end-of-ball bonus, each pony's special, music and mute, every dev URL setting in
      `src/dev.ts`, `?perf=1`, `npm run perf` (with its options) and `perf:check`, the autoplay bot
      and its switches, and the tuning section's file list. Checked against the code.
- [ ] Update the memory note `pin-ball-deploy` only if the deploy procedure changed. Left to the
      coordinator (the note lives outside the repo). The procedure did not change.
- [x] Fill in **Final Recap** and **Deployment Plan** in `plans/pinball-upgrade.md`, and issue
      5a's row in the status table.

**Added on 2026-12-08 (the user's scope)**
- [x] Popup slot, one banner at a time: the skill shot and combo banners wait while the
      MULTIBALL banner shows (`afterMultiballBanner` in `src/render/multiball.ts`, used by
      `src/render/scoring-extras.ts`). Tested and screenshotted (below).
- [x] "BALL SAVER" hidden while a multiball runs (`src/render.ts`, one condition). Tested.
- [x] Desktop card hints mention clicking: "Press Enter or click to start", "Choose with ← → or
      1 2 3, or click one", "Type, use ↑ ↓ ← → or click · Enter saves", "Enter or click plays
      again · Tab: other tables". Touch texts unchanged. The win count-up card keeps "Press Enter
      to skip / continue": a mouse cannot click it (no card zones are active while it counts).

**Deploy (only after the user says so)**
- [ ] Commit and push `main`. Serve the build locally for the user:
      `npm run build && npx vite preview` (http://localhost:4173/pin-ball/). Ask the user to
      play it and approve, in both light and dark mode. Apply their feedback as extra checkboxes in this file.
      Open: the coordinator pushes and the user play-tests.
- [ ] After approval: `npm run deploy`, then confirm https://bonstrom.github.io/pin-ball
      serves the new build (the page's script file name matches the one in `dist/index.html`).
      Open: waits for the user.

### Verification Plan
- `npm test && npm run build`: green.
- The autoplay table meets the ratios above; pasted below with the baseline.
- `grep -ciE "ramp|mission|multiball|skill shot|combo|spinner|saucer|high score|music" README.md`
  prints at least 9, and a read-through confirms every row of the main plan's design table has
  a README paragraph.
- After deploy: `curl -s https://bonstrom.github.io/pin-ball/ | grep -o 'assets/[^"]*\.js'`
  prints the same file name as `grep -o 'assets/[^"]*\.js' dist/index.html`.

**Verification results (2026-12-08, branch `issue/5a-wrap-up`, start `d670c69`)**
- `npm test`: 660 passed, 5 skipped (main at `d670c69`: 654 passed). `npm run build`: no type
  errors. `npm run perf:check`: 3 passed, `BUDGET` unchanged.
- The autoplay ratios: not applicable (no tuning, see above). The bot was run once at the guessed
  targets as a record (`AUTOPLAY=1 MINUTES=6 npx vitest run src/autoplay.test.ts
  --silent=false`, Normal, seed 7, each table played with the door held shut):

  ```
  L1 Buttercup        ppm= 11960 min-to-target=  1.0 drains/min=1.7 door-entries=21 avg-secs-to-door=17 drains-while-door-open/min=0.7 ramps/min=0.3 toys/min(spin,saucer,mover)=0.0/2.0/0.0 mins-on-level=6.0 target(normal)=12000 missions/10min(1,2,3)=1.7/1.7/1.7 multiballs/10min=1.7 specials/min=10.2 win-bonus=-
  L2 Cider            ppm= 34217 min-to-target=  1.2 drains/min=1.3 door-entries=19 avg-secs-to-door=19 drains-while-door-open/min=0.7 ramps/min=0.3 toys/min(spin,saucer,mover)=2.7/0.0/7.0 mins-on-level=6.0 target(normal)=40000 missions/10min(1,2,3)=3.3/3.3/1.7 multiballs/10min=1.7 specials/min=1.2 win-bonus=-
  L3 Confetti         ppm= 68440 min-to-target=  1.2 drains/min=1.5 door-entries=2 avg-secs-to-door=20 drains-while-door-open/min=0.2 ramps/min=1.5 toys/min(spin,saucer,mover)=3.2/0.0/9.3 mins-on-level=6.0 target(normal)=80000 missions/10min(1,2,3)=1.7/1.7/1.7 multiballs/10min=1.7 specials/min=1.7 win-bonus=-
  L4 Crystal          ppm=110260 min-to-target=  1.1 drains/min=2.2 door-entries=10 avg-secs-to-door=28 drains-while-door-open/min=1.3 ramps/min=1.8 toys/min(spin,saucer,mover)=0.0/3.5/0.0 mins-on-level=6.0 target(normal)=125000 missions/10min(1,2,3)=3.3/3.3/1.7 multiballs/10min=1.7 specials/min=0.5 win-bonus=-
  L5 Gale             ppm= 72083 min-to-target=  1.9 drains/min=1.3 door-entries=10 avg-secs-to-door=36 drains-while-door-open/min=1.0 ramps/min=0.7 toys/min(spin,saucer,mover)=11.2/0.0/0.0 mins-on-level=6.0 target(normal)=140000 missions/10min(1,2,3)=1.7/1.7/0.0 multiballs/10min=0.0 specials/min=3.8 win-bonus=-
  L6 Nova             ppm=137240 min-to-target=  1.5 drains/min=2.0 door-entries=19 avg-secs-to-door=19 drains-while-door-open/min=0.8 ramps/min=3.2 toys/min(spin,saucer,mover)=3.5/2.8/4.3 mins-on-level=6.0 target(normal)=200000 missions/10min(1,2,3)=3.3/3.3/1.7 multiballs/10min=1.7 specials/min=6.7 win-bonus=100815 (85%, 0.7 min)
  ```

  (The last column's full title is "win-bonus (share of the door run score, = minutes of play at
  ppm)".) In words: the bot needs 1.0 to 1.9 minutes of play per level to reach the Normal
  target while it drains 1.3 to 2.2 balls a minute, so it spends about one to three balls per
  level. Buttercup, Crystal, Cider and Confetti are the quickest (1.0-1.2 min); Gale is the
  slowest (1.9 min, and no mission 3 in 6 minutes), then Nova (1.5 min). No level is out of the
  bot's reach, but a whole game (about 8 minutes of play for 8 balls, ball saves aside) is at the
  edge of what it lasts.
- README grep: 52 (at least 9). Every row of the design table has a README section: two layers
  and new toys (Ramps and toys), missions, multiball, scoring extras (Skill shot, combos and the
  end-of-ball bonus), pony specials, difficulty and its choice (Difficulty and levels), win bonus
  (Rules), light and dark mode, performance, high scores, music, delivery (Deploy).
- After deploy: not run (no deploy).
- `npm run perf`, run alone (nothing else running; canvas 824x1332, devicePixelRatio 3), against
  0b's final table and the wave 3 merge. This is the baseline from now on.

  | Throttling | fps | update ms | draw ms avg / p95 | input delay ms avg / p95 | taps moved / sent | holds moved / sent |
  | --- | --- | --- | --- | --- | --- | --- |
  | 4x, L1 Buttercup | 52.6 | 0.8 | 2.5 / 4.0 | 50.7 / 82.4 | 17 / 17 | 17 / 17 |
  | 4x, L2 Cider | 51.4 | 0.8 | 2.6 / 4.6 | 53.8 / 76.3 | 17 / 17 | 17 / 17 |
  | 4x, L3 Confetti | 44.1 | 1.1 | 2.8 / 4.7 | 56.2 / 78.7 | 16 / 16 | 16 / 16 |
  | 4x, L4 Crystal | 42.6 | 1.0 | 2.9 / 5.0 | 53.5 / 76.0 | 17 / 17 | 17 / 17 |
  | 4x, L5 Gale | 56.1 | 0.7 | 2.1 / 3.5 | 46.2 / 63.3 | 16 / 16 | 16 / 16 |
  | 4x, L6 Nova | 43.6 | 0.9 | 2.5 / 4.0 | 63.4 / 81.5 | 16 / 16 | 16 / 16 |
  | **4x, all** | **48.4** | 0.9 | 2.6 / 4.3 | **54.0 / 76.4** | 99 / 99 | 99 / 99 |
  | 6x, L1 Buttercup | 34.8 | 1.6 | 3.7 / 5.9 | 75.4 / 102.8 | 15 / 15 | 15 / 15 |
  | 6x, L2 Cider | 33.2 | 1.7 | 4.1 / 6.4 | 72.8 / 101.3 | 16 / 16 | 16 / 16 |
  | 6x, L3 Confetti | 30.6 | 1.8 | 4.3 / 6.6 | 83.1 / 106.5 | 15 / 15 | 15 / 15 |
  | 6x, L4 Crystal | 32.5 | 1.6 | 3.8 / 5.9 | 77.6 / 105.8 | 16 / 16 | 16 / 16 |
  | 6x, L5 Gale | 34.6 | 1.5 | 3.5 / 4.9 | 75.2 / 96.6 | 16 / 16 | 16 / 16 |
  | 6x, L6 Nova | 23.8 | 2.2 | 5.2 / 8.3 | 100.6 / 136.6 | 15 / 15 | 15 / 15 |
  | **6x, all** | **31.6** | 1.7 | 4.1 / 6.3 | **80.8 / 108.3** | 93 / 93 | 93 / 93 |

  For comparison, all levels: 0b final 4x 58.7 fps, 43.6 / 55.6 ms; 6x 38.8 fps, 66.2 / 89.2 ms.
  Wave 3 merge 4x 51.2 fps, 51.5 / 70.2 ms; 6x 31.2 fps, 80.8 / 111.3 ms. So 6x matches the wave 3
  merge and 4x is about 3 fps lower (two runs of one build differed by 4 fps in issue 4a); no tap
  or hold is lost. Against 0b's targets: taps all count, but the input delay p95 (76 / 108 ms) is
  well above 0b's final (56 / 89 ms), the regression from issue 3a's glows, accepted by the user.
  Nova at 6x (23.8 fps, p95 137 ms) is the slowest level.

- Screenshots (`/tmp/claude-1000/s/226524889928/scratchpad/shots-5a/`, built game, phone 390x844
  at scale 3 and desktop 1280x900, light and dark): `<view>-<mode>-1-multiball-banner.png` (all
  three Buttercup missions done right after the launch, plus a skill shot by the served ball:
  only the MULTIBALL banner shows, and no BALL SAVER label), `-2-skill-shot-after.png` (2.4 s
  later: "SKILL SHOT!" on the top row and the mission set banner on the bottom row, apart),
  `-3-later.png`, `-start-card.png`, and on desktop `-4-entry.png` and `-5-saved.png` (the new
  hint texts fit inside the card).

### Phase Summary
Branch `issue/5a-wrap-up`, cut from `main` at `d670c69`. Reduced scope by the user's decision
(see the top of this file): no tuning, no performance work, no deploy.

**What changed**
- `src/render/multiball.ts`: `afterMultiballBanner(at, ms, multiballStartedAt)` returns when a
  popup-slot banner shown from `at` for `ms` may start: if it would meet the MULTIBALL banner
  (`BANNER_MS` from `multiballStartedAt`), it starts when that banner is gone. The popup slot's
  rule is now "one banner at a time; the MULTIBALL banner goes first". Rows in the slot: skill
  shot and combo at the top (y ≈ 452-515), MULTIBALL in the middle (≈ 466-564), mission banners at
  the bottom (≈ 540-592); the count-up card fills the slot and hides the others.
- `src/render/scoring-extras.ts`: `drawPopups` uses it for the skill shot and combo banners
  (`drawBanner` takes the start time as an optional last argument). A combo banner still goes
  when its chain runs out.
- `src/render.ts` (shared file, one condition): `drawBallSaver` returns while
  `world.multiballActive`.
- `src/render/difficulty.ts`, `src/render/high-scores.ts`: the desktop hint texts.
- Tests: `src/render/popup-slot.test.ts` (new: the rule; a skill shot as a multiball starts,
  drawn frame by frame on a canvas that records text; the BALL SAVER label) and
  `src/full-run.test.ts` (new, above). One existing test changed because its text changed:
  `src/render.test.ts`'s start-card test expects "Press Enter or click to start".
- README rewritten; Final Recap, Deployment Plan and 5a's status row in `plans/pinball-upgrade.md`.

**Open points**
- Missions' own banner (`bannerStart` in `src/render/missions.ts`) is as 3a made it: a mission 1
  or 2 banner is not delayed by the MULTIBALL banner (an existing test pins this). The two only
  meet if an owed multiball carried over a door starts while mission 1 of the new table finishes;
  they would touch at the bottom of the slot. Not seen in play.
- Everything in the Final Recap's "Knowingly left open".
- Weakly verified: the hint texts and banners were judged from screenshots, not by a person; the
  full-run test puts drained balls back in play, so it proves the path through the game, not that
  a game can be won by playing.
