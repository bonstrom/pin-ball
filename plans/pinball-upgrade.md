# Pony Pinball Upgrade: ramps, missions, multiball and more

Make Pony Pinball deeper and more like a real machine: a second layer of ramps and rails, new
table toys, per-pony missions that end in multiball, scoring extras, one special per pony, a
top-10 table with initials, and music. This file is the index and the source of truth for the
design; the work itself is split into the issue files in `plans/pinball-upgrade/`.

## Agreed Design (source of truth, confirmed with user 2026-12-08)

### What the user chose
| Area | Decision |
| --- | --- |
| Two layers | Ramps and raised rails that carry the ball over the table. No raised mini-playfield. |
| Missions | Three per pony, one at a time in a fixed order, shown in the HUD with the needed shots lit. Optional bonuses: the door still opens on level points. |
| Multiball | 3 balls, double points, started by finishing all three missions on a level. |
| New toys | Spinners, saucer holes and moving targets, spread over the six tables. |
| Scoring extras | Skill shot from the plunger, combos for shots in a row, end-of-ball bonus count-up. |
| Pony specials | Buttercup: butterflies that flutter across the table as moving targets. Cider: hitting the tree bumpers shakes loose a falling apple worth a bonus if the ball catches it. Confetti: a balloon that grabs the ball and lifts it to the top. Crystal: a prism that lights double points for a few seconds. Gale: wind gusts that push the ball sideways, shown with streaks. Nova: a star magnet that swings the ball around it. Small changes are fine if one plays badly; record the change. |
| Difficulty | Harder than today: targets raised so the later levels need missions to finish in reasonable time. |
| Difficulty choice | Easy / Normal / Hard picked on a start card and on the end cards; it changes only the level targets. Easy = today's targets. One high-score table per difficulty, shown as tabs (added 2026-12-08, issue 2b). |
| Win bonus | The final star ends the game as a win and pays 50,000 plus 25,000 per spare ball (the winning ball does not count), flat and the same on every difficulty, counted up on the win card. The end-of-ball bonus is also paid when a ball leaves through a door or hits the star. This makes finishing the best score (added 2026-12-08, issue 3c). |
| Light and dark mode | A dark "night" look beside today's light one: deep pony-tinted backgrounds, with walls, bumpers and ponies kept pastel. Follows the device setting until the player switches with `L` or the sun/moon icon in the top bar; the choice is remembered. Looks only (added 2026-12-08, issue 4a). |
| Performance | A player reported a delay between touching and the paddle moving on an Android phone. Measure it, fix lost short taps and slow frames, and leave a `?perf=1` overlay and an `npm run perf` bench behind. Runs in wave 0, beside the refactoring, and is merged first (added 2026-12-08, issue 0b). |
| High scores | Top 10 with three initials, in this browser only, pre-filled with the last initials used. |
| Music | One gentle tune per pony, made in code, with a mute button that is remembered and silences music and sound effects. |
| Delivery | Commit and push each issue on `main`; deploy to the live site only at the end, after the user approves it locally. |

### Confirmed assumptions
**Table and ramps**
- The table stays 600×900 with the same controls. The only new keys are `M` (mute all sound) and `L`
  (light / dark mode).
- Every table gets at least one ramp, entered from below by a strong flipper shot; a weak shot
  rolls back down.
- A ball on a rail ignores everything beneath it. The magic sparkle stays on the lower layer.

**Missions and multiball**
- Mission progress survives losing a ball; it resets with a new level or a new game.
- Missions 1 and 2 pay a big point award plus a full magic meter. Mission 3 starts multiball.
- After the multiball the three missions start over, so they can be repeated on the same level.
- In multiball a ball is lost only when the last one drains; multiball ends when one ball is left.
- With the door open, the first ball through it goes to the next level and the others are removed.

**Scoring and difficulty**
- Skill shot: hitting a lit lane or target straight from the plunger, before touching a flipper.
- Mission awards, combos and the end-of-ball bonus count towards the door and are multiplied by
  the level number.
- The end-of-ball bonus is paid when a ball drains, goes through a door or hits the final star
  (not on a ball save), so moving on never costs points.
- Winning pays the win bonus of issue 3c. It is flat (no level multiplier) and is in the score
  before the high-score check.
- 3 balls, +1 per door and the 10 s ball saver stay as they are; only the targets go up. This
  holds on every difficulty: Easy, Normal and Hard differ only in their targets.
- Targets are tuned with the autoplay bot and the numbers are recorded in issue 5a.

**High scores and music**
- The table is shown on the game-over and win cards; the HUD's "best" shows the top entry.
- The existing best score (`pinball.highScore`) is carried over as one entry with blank initials.
- Initials: type letters or use arrow keys; on touch, tap up/down arrows per letter.
- Mute is `M` and a small icon in the top bar on touch. It mutes everything: music and sound
  effects (confirmed by the user 2026-12-08).

**Out of scope**
- A victory lap or endless play after the win, a repeatable jackpot star, nudge and tilt, level select or saved progress, difficulty changes other than targets, an online leaderboard, a raised mini-playfield,
  new ponies or levels.

## Issues: order and what runs in parallel

Each issue is one file in `plans/pinball-upgrade/` with its own checkboxes, verification plan
and summary. **The file name says when it runs: the digit is the wave, the letter tells the
issues of a wave apart.** Issues with the same digit run at the same time. A wave starts when
every issue of the wave before it is merged into `main`.

```
Wave 0   0a foundation   | 0b performance                       2 in parallel
Wave 1   1a ramps | 1b toys | 1c multiball | 1d scoring extras
         | 1e high scores | 1f music                            6 in parallel
Wave 2   2a table layouts | 2b difficulty                       2 in parallel
Wave 3   3a missions | 3b pony specials | 3c win bonus          3 in parallel
Wave 4   4a light and dark mode                                 alone
Wave 5   5a tuning, docs, deploy                                alone
```

| Wave | Issue | File | What it is | Needs |
| --- | --- | --- | --- | --- |
| 0 | 0a | `0a-foundation.md` | Refactoring: the seams that make the parallel waves possible | nothing |
| 0 | 0b | `0b-performance.md` | Flipper delay on phones: measure, fix, bench | nothing |
| 1 | 1a | `1a-ramps-and-rails.md` | Ramps and raised rails, proven on Buttercup | 0a, 0b |
| 1 | 1b | `1b-table-toys.md` | Spinners, saucers, moving targets, proven on Cider | 0a, 0b |
| 1 | 1c | `1c-multiball.md` | Multiball | 0a, 0b |
| 1 | 1d | `1d-scoring-extras.md` | Skill shot, combos, end-of-ball bonus | 0a, 0b |
| 1 | 1e | `1e-high-scores.md` | Top-10 table with initials | 0a, 0b |
| 1 | 1f | `1f-music.md` | Music and mute | 0a, 0b |
| 2 | 2a | `2a-table-layouts.md` | Ramps and toys placed on all six tables | 1a, 1b, 1d |
| 2 | 2b | `2b-difficulty.md` | Easy / Normal / Hard and a table per difficulty | 1e |
| 3 | 3a | `3a-missions.md` | Three missions per pony | 1c, 1d, 2a |
| 3 | 3b | `3b-pony-specials.md` | One special per pony | 1b, 2a |
| 3 | 3c | `3c-win-bonus.md` | Win bonus | 1d, 1e, 2b |
| 4 | 4a | `4a-dark-mode.md` | Light and dark mode | all of waves 1 to 3 |
| 5 | 5a | `5a-tuning-docs-deploy.md` | Tuning, docs, deploy | everything |

"Needs" is the real dependency. The simple rule (finish a wave, then start the next) always
satisfies it.

- **Wave 0, two in parallel.** Today almost everything lives in two big files (`src/world.ts`,
  `src/render.ts`), so parallel feature work would collide. Issue 0a adds the seams (several
  balls, feature modules, draw hooks, one path for a ball leaving play) that let the later
  issues each work in their own files. Issue 0b fixes the flipper delay reported on the live
  game. They overlap in only a few places, so they run side by side; **0b is merged first**,
  so it can be deployed by itself, and 0a rebases onto it.
- **Wave 1, six in parallel.** Issues 1a and 1b build mechanics and prove them on one assigned
  table each (1a on Buttercup, 1b on Cider); they do not redesign the other tables.
- **Wave 2, two in parallel.** Placing ramps and toys on all six tables (2a) has to be done by
  one head, or elements end up on top of each other. Issue 2b (difficulty) works on levels,
  game state, cards and high scores, not on the table layouts.
- **Wave 3, three in parallel.** Issue 3c works on the win path, game state and the win card,
  not on missions or specials.
- **Wave 4, alone.** Issue 4a goes over every colour in the renderer, so it runs after all
  other drawing work and with nothing beside it.
- **Wave 5, alone.** Issue 5a tunes, documents and deploys.

### How to run a wave in parallel
1. Before the first wave: commit the plan files, so every worktree has them.
2. One agent per issue, each in its own git worktree on a branch named after the issue file
   (`issue/1a-ramps-and-rails`), cut from `main` after the previous wave is merged. Run
   `npm ci` in each new worktree (`node_modules` is not shared).
3. Each agent works only on its issue, uses the seams listed at the top of its issue file
   instead of opening up the shared files another way, and fills in its issue file
   (checkboxes, verification result, Phase Summary) on its branch.
4. Merge the branches into `main` in file-name order (in wave 0: 0b, then 0a). After each
   merge run `npm test && npm run build`. Conflicts are expected only where issues append a
   line to the same list (`GameEvent`, `SOUNDS`, `POINTS`, `src/features/index.ts`,
   `src/render/index.ts`, `src/dev.ts`, the zone and shortcut lists, the bot's columns): keep
   both lines.
5. Performance is checked here, not in the branches: after each merge, with nothing else
   running on the machine, run `npm run perf` and `npm run perf:check`. Timing numbers taken
   while several agents work at once mean nothing. Record the table in the merged issue's
   Phase Summary; raise the draw budget on purpose if the issue added drawing (the `BUDGET`
   table at the top of `src/perf-budget.test.ts`; say in the commit which level and why).
   Compare with the last table recorded (issue 0b's Phase Summary, or the latest merged
   issue's): input delay and taps moved must not get worse.
6. Push `main` when the wave is green and update the status table below.

## For Future Agents
- Read this file, then the Phase Summaries of issue 0a (the seams and the `World` API for
  features) and issue 0b (performance tools and rules), then your issue.
- As work proceeds: mark checkboxes `- [x]` in the issue file; when an issue is done, set its
  status to `Complete` and write its **Phase Summary** (what was done, key decisions, anything
  needed to continue with zero context); run its **Verification Plan** and record the result.
  Then update the status table here. When all issues are done, fill in **Final Recap** and
  **Deployment Plan** below.
- Rules of the machine: work only inside the WSL Linux filesystem (nothing under `/mnt/c`, no
  `.exe`); pass this on to subagents. The `gh` CLI is not installed; pushing uses SSH. The user
  often has `npm run dev` on port 5173 and Vite refuses a second dev server for the same
  project: use theirs read-only or `npx vite preview`.
- House style: all art and sound are made in code (no image or audio files); game rules live in
  pure modules with unit tests; `src/world.ts` has no DOM access; dev-only URL settings are
  guarded by `import.meta.env.DEV`.
- Colours: from issue 0a on, new drawing code takes its colours from the `Theme` it is handed,
  not from new colour literals; a literal that must not change in dark mode gets the comment
  `// mode-independent`. After issue 4a, check new drawing in both modes.
- Keys: letter shortcuts (`M`, `L`, `Q`, `E`, `P`) do nothing while initials are being typed
  (`input.textEntry`, issue 0a).
- Performance: the bench and the draw budget are run at merge time (see "How to run a wave"),
  not inside a parallel branch. The path from a touch to the flipper moving must not get slower.
- Do not deploy (`npm run deploy`) before issue 5a and the user's approval. The one exception
  is issue 0b, which may be deployed by itself if the user says yes.

## Status
| Issue | What | Status |
| --- | --- | --- |
| 0a | Foundation | Complete (merged) |
| 0b | Performance and flipper response | Complete (merged; low detail mode and deploy wait for the user) |
| 1a | Ramps and rails | Complete (merged) |
| 1b | Table toys | Complete (merged) |
| 1c | Multiball | Complete (merged) |
| 1d | Scoring extras | Complete (merged) |
| 1e | High scores | Complete (merged) |
| 1f | Music | Complete (merged) |
| 2a | Table layouts | Complete (merged) |
| 2b | Difficulty choice | Complete (merged) |
| 3a | Missions | Complete (merged) |
| 3b | Pony specials | Complete (merged) |
| 3c | Win bonus | Complete (merged) |
| 4a | Light and dark mode | Complete (merged) |
| 5a | Tuning, docs, deploy | Complete except the deploy (targets guessed, not tuned, and performance accepted, both on the user's decision; deploy waits for the user) |

### Notes from the wave 1 merge (2026-12-08)
Merged in file-name order at `68745af`: 415 tests pass, build and `npm run perf:check` pass.
`npm run perf`, run alone: 4x 57.9 fps, input delay 43.8 / 57.7 ms, 101 / 101 taps; 6x 36.7 fps,
68.3 / 91.5 ms, 94 / 94 taps (0b's table: 57.5 fps, 45.3 / 59.0 ms; 39.1 fps, 66.4 / 87.7 ms).

Open points handed on:
- **Autoplay bot (2a fixes it):** its door-shut run forces `doorOpen = true`, so a ball served
  later can leave through the door and the bot drifts into later levels; the per-level numbers
  are not per level. Hold the level points at 0 instead. It also flips too early for a ball
  coming down an inlane.
- **Skill shot (2a):** the plunger pull that reaches a given lane is only 1 to 3 frames wide on
  every table, and Buttercup's lane 2 (x 234) cannot be reached from the plunger at all.
- **Popup slot (2a):** Confetti's lowest bumper (150, 430) and the first target of its right
  bank lie inside the popup slot, under the bonus card and the multiball banner.
- **"BALL SAVER" label (5a):** stays lit during a multiball although drains then do not use it.
- **Sounds and music (user):** nothing added in wave 1 has been heard by a person.
  `node scripts/render-tunes.mjs --wav <folder>` writes each tune to a file.
- Merge interplay found: two ramps in a row are a 2-combo (the ramp test was updated).

### Notes from the wave 2 merge (2026-12-08)
Merged without conflicts at `efcb256`: 497 tests pass, build and `npm run perf:check` pass.
`npm run perf`, run alone: 4x 57.0 fps, input delay 43.9 / 59.5 ms, 106 / 106 taps; 6x 34.7 fps,
72.7 / 93.6 ms, 94 / 94 taps. The 6x frame rate has gone 39.1 (0b) -> 36.7 (wave 1) -> 34.7
(wave 2); update time per frame 1.0 -> 1.3 -> 1.6 ms. Issue 5a should look at the slowest
tables (Gale 31.3 fps, Nova 33.0 fps at 6x).

Open points handed on:
- **Scoring rate (5a):** the bot's points per minute roughly doubled to tripled on Confetti,
  Crystal, Gale and Nova (spinners and movers score often), so today's targets are reached
  much sooner. Tune Normal and Hard against the fixed bot.
- **Confetti's door (5a):** the bot rarely reaches it (0 to 12 door entries in 30 minutes),
  although 24 of 182 aimed flipper shots do.
- **Crystal's top (user to judge):** the two crossing rails make it the busiest table.
- **Game-over card (user to judge):** Easy / Normal / Hard appears twice, as table tabs and as
  the "NEXT GAME" picker.
- The autoplay bot now stays on its level (2a), so numbers from before `fbe1c19` are not
  comparable.

### Notes from the wave 3 merge (2026-12-08)
Merged at `01b0cd4`: 621 tests pass, build and `npm run perf:check` pass.

**Performance regression, left open on the user's decision (2026-12-08): finish first, fix later.**
`npm run perf`, run alone: 4x 51.2 fps, input delay 51.5 / 70.2 ms (wave 2: 57.0 fps, 43.9 /
59.5 ms); 6x 31.2 fps, 80.8 / 111.3 ms. No taps lost. Benching each step on Nova at 4x:
before wave 3 59.0 fps, with 3a alone 46.0 fps, with 3b and 3c on top 44.7 fps. So the drop
comes from issue 3a's per-frame drawing (the glow of the lit shots in `src/render/missions.ts`;
script time did not change, so it is painting cost). The fix is to render the glows once into
sprites and stamp them, as 0b did for the glass sheen. An unfinished attempt is uncommitted in
the 3a agent's worktree and is not on `main`.

**Targets, set by an educated guess on the user's instruction (not tuned):** Easy unchanged
(5,000 / 12,000 / 21,000 / 32,000 / 45,000 / 60,000). Normal 12,000 / 40,000 / 80,000 /
125,000 / 140,000 / 200,000: about 0.9 to 1.4 minutes of the bot's play per level at its
scoring rate with missions and specials (about 15k, 40k, 74k, 106k, 94k, 139k points per
minute). Hard is 1.5x Normal. Easy is now very quick, because the new tables score several
times faster than the old ones. Adjust from the user's play.

Open points handed on:
- When mission 3 starts a multiball right after a serve, the "MULTIBALL" and "SKILL SHOT"
  banners overlap.
- Buttercup's butterflies raise its scoring by 64 % (about 10 catches a minute).
- The "BALL SAVER" label stays lit during a multiball.
- No sound or music has been heard by a person; nobody has played by hand.

### Notes from the wave 4 merge (2026-12-08)
Issue 4a merged: 654 tests pass, build and `npm run perf:check` (3 tests) pass. Light mode is
unchanged apart from the sun/moon icon (draw-call hashes and 19 pixel-compared screenshot
pairs). Bench at 4x by the 4a agent, alone: light 46.6 and 50.9 fps (two runs), dark 51.3 fps;
no measurable cost of dark mode.

**Decisions by the user on 2026-12-08:**
- The frame rate regression from issue 3a is left as it is: the user played the deployed game
  on their own phone and found the performance fine. Today's bench numbers are the baseline
  from here on. No fix is planned.
- Waves 0 to 3 were deployed to the live site on the user's request (`77c1f47`, before dark
  mode). Further deploys need the user's say-so.
- A mouse can now click everything on a card (initials arrows, OK, start, play again); with
  no card up a mouse click on the table is still ignored (`77c1f47`).

## Final Recap
Written by issue 5a on 2026-12-08, before the final deploy (the user deploys after play-testing).

**What was built, per issue**
- **0a Foundation:** the seams that let six issues work side by side: several balls, `Feature`
  modules with hooks, draw hooks and the `Kit`, one path for a ball leaving play (`endBall`), HUD
  slots and the popup slot. A refactor: the physics and rules did not change.
- **0b Performance:** the flipper delay on phones. The pixel-ratio cap (2), an input latch so a
  short tap is never lost, the glass and bumper rings cached; 4× fps 20 -> 58, input delay
  p95 151 -> 56 ms. Left behind: `?perf=1`, `npm run perf`, `npm run perf:check`.
- **1a Ramps and rails:** ramps entered by a strong shot, a raised rail that ignores everything
  beneath it, a weak shot rolls back. Proven on Buttercup.
- **1b Table toys:** spinners, saucers (a shared `capture()`) and moving targets. Proven on Cider.
- **1c Multiball:** 3 balls, ×2 points, an 8 s grace period, the balls collide with each other.
- **1d Scoring extras:** skill shot from the plunger, combos (×2 to ×5), the end-of-ball bonus with
  a count-up card.
- **1e High scores:** top 10 with three initials, in the browser, pre-filled with the last ones.
- **1f Music:** one tune per pony made in code, a scheduler that pauses with the game, `M` and the
  note icon mute everything.
- **2a Table layouts:** all six tables redrawn with ramps, toys and a reserved zone for each
  special; the autoplay bot fixed so its numbers are per table.
- **2b Difficulty:** Easy / Normal / Hard on a start card and the end cards, one high-score table
  per difficulty as tabs.
- **3a Missions:** three named missions per pony shown in the HUD with the shots lit; mission 3
  starts the multiball; the set repeats.
- **3b Pony specials:** butterflies, falling apple, balloon lift, prism double points, wind gusts,
  star magnet. None adds a physics body.
- **3c Win bonus:** 50,000 + 25,000 per spare ball, flat, counted up on a win card before the
  high-score table.
- **4a Light and dark mode:** a night look with theme roles, following the device until `L` or the
  sun / moon icon picks one; light mode unchanged.
- **5a Wrap-up:** the popup slot shows one banner at a time (skill shot and combo wait for the
  MULTIBALL banner); "BALL SAVER" hidden in a multiball; desktop card hints mention clicking; a
  scripted full-game test on each difficulty; README rewritten; this recap.

**What departed from the original design, and why**
- **Targets were not tuned with the bot** (the design said they would be). On the user's decision
  they were set by an educated guess from the bot's scoring rates (wave 3 notes): Normal 12,000 /
  40,000 / 80,000 / 125,000 / 140,000 / 200,000, Hard 1.5× Normal, Easy the original targets. The
  bot's run at these targets is in issue 5a's file.
- **Performance:** wave 3 made the game slower (4× fps 57 -> about 51, input delay p95 60 -> 70
  ms). The user played the deployed game on their phone, found it fine and accepted it; no fix.
- The mission line reads "<pips> TITLE n/N" instead of "Mission 2/3: ..." (space); mission goals
  are one kind each, so "both ramps then the saucer" style missions were not made.
- Specials changed in small ways (3b): the prism is a sensor you roll over, not a solid target;
  the balloon lifts to y 200, not 150; the magnet holds at most 1.3 s and always flings upward;
  the wind is capped and fades near the flippers and walls so it never sends more balls to the
  outlanes than still air.
- Mouse: a mouse can click everything on a card (`77c1f47`), not only the keyboard; clicks on the
  table still do nothing.
- Low detail mode (0b) was not built: the pixel-ratio cap was enough.

**Knowingly left open**
- **Frame rate regression from issue 3a:** the lit-shot glows in `src/render/missions.ts`
  (`drawLitShots`, one `kit.glow` plus stroked rings every frame) cost painting time: benching
  Nova at 4×, 59.0 fps before wave 3, 46.0 with 3a alone. The known fix is to render the glows once
  into sprites and stamp them, as 0b did for the glass sheen. Not planned: the user accepted the
  performance (wave 4 notes). Issue 5a's bench is the baseline from now on: 4x 48.4 fps, input
  delay 54.0 / 76.4 ms; 6x 31.6 fps, 80.8 / 108.3 ms; no tap lost; Nova at 6x is the slowest
  (23.8 fps).
- **Targets are a guess.** At Normal the bot needs 1.0 to 1.9 minutes of play per level while it
  drains 1.3 to 2.2 balls a minute, so it would rarely finish a whole game; Gale is the slowest.
  Adjust `targets` in `src/levels.ts` from the user's own play.
- **Sound and music** have been heard only in the user's own play; no tune or effect was
  checked by ear during development (`node scripts/render-tunes.mjs --wav <folder>` writes them
  out).
- **Autoplay bot limits:** it flips the near flipper when a ball arrives and launches with a
  random pull; it never aims, never uses the magic shot, rarely reaches Confetti's door, and plays
  each table with the door held shut. Its numbers are scoring rates, not how a person plays.
- Smaller points: an owed multiball carried over a door could start while mission 1 of the new
  table finishes, and then the MULTIBALL banner and that mission banner touch at the bottom of
  the popup slot (not seen in play); a popup made just before a mode switch keeps its old colour
  until it fades; no person has seen the dark mode on a phone; Crystal's crossing rails make its
  top busy; Easy / Normal / Hard appears twice on the game-over card (tabs and picker).

## Deployment Plan
The live site is GitHub Pages at https://bonstrom.github.io/pin-ball, served from the `gh-pages`
branch. `npm run deploy` runs `predeploy` (`npm test && npm run build`) and then `gh-pages -d dist`,
which pushes `dist/` to that branch. Deploy only when the user says so.

1. On `main` with a clean tree (`git status`), at the commit to deploy: `npm ci` if
   `package-lock.json` changed.
2. `npm test` (all pass), `npm run build` (no type errors), `npm run perf:check` (passes).
3. Local preview for the user: `npx vite preview` and open http://localhost:4173/pin-ball/
   (the build is served under `/pin-ball/`, as on the live site). Check light and dark mode, a
   phone-size window, the start card, a game over with initials and a win (`?perf=1` gives
   `window.__pinball` to set up states). Stop the preview afterwards.
4. Push `main` (`git push`, SSH; there is no `gh` CLI).
5. `npm run deploy`. It repeats the tests and the build, then pushes `dist/` to `gh-pages`.
6. Confirm the live site serves the new build (GitHub Pages can take a minute or two):
   `curl -s https://bonstrom.github.io/pin-ball/ | grep -o 'assets/[^"]*\.js'` must print the
   same file name as `grep -o 'assets/[^"]*\.js' dist/index.html`. Then open the site on a phone
   (hard refresh) and play a ball; `?perf=1` shows the overlay.
7. Roll back by redeploying an earlier commit: `git worktree add ../pinball-rollback <commit>`,
   then in that folder `npm ci && npm run deploy`, check step 6 against that folder's
   `dist/index.html`, and remove the worktree (`git worktree remove ../pinball-rollback`). The
   last deploy before this work's final one is `77c1f47` (waves 0 to 3, before dark mode).
