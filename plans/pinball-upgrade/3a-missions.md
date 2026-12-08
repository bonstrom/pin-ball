# Issue 3a: Missions

| | |
| --- | --- |
| Wave | 3 |
| Start when | 1c, 1d and 2a are merged (in practice: all of wave 2) |
| Runs beside | 3b, 3c |
| Unblocks | 4a |

Design and rules: `plans/pinball-upgrade.md`. Read the Phase Summaries of issues 0a, 1c, 1d and
2a (element ids per table) first.

Each pony has three missions played one at a time in a fixed order. The HUD shows the current
one with its progress, and the shots it needs are lit on the table. Missions are optional
bonuses; the door still opens on level points.

Status: Complete   <!-- Not started | In progress | Complete -->

**Seams to use (built by issue 0a; do not open up the shared files another way)**
- Register with one line in `src/features/index.ts` and one in `src/render/index.ts`; new events are one line each in `GameEvent`, sounds in `SOUNDS`, points in `POINTS`, dev settings in `src/dev.ts`.
- Missions listen to `onShot(world, kind, id)`: every element reports through `world.shot` (0a), including `skillShot` and `combo` from issue 1d and `spinner` half-turns from 1b.
- Multiball: `startMultiball(world)` from `src/multiball.ts`. Awards: `world.score` / `world.scorePoints`.
- The mission line and the banner go in the HUD slots of 0a's Phase Summary.
- Drawing goes in hooks and uses `frame.kit` (text, glow, card, popup, burst) and colours from `frame.theme`; a colour literal that must not change in dark mode gets `// mode-independent`.

- [x] New pure module `src/missions.ts`: a mission is data:
      `{ title, goal: { kind, id?, count }, award }` where `kind` is one of `ramp`, `spinner`
      (half-turns), `saucer`, `mover`, `bank`, `bumper`, `rollover`, `combo`, `skillShot`, and
      `id` optionally names one element. State `{ index, progress, completedSets }`;
      `onEvent(state, kind, id)` advances only the current mission and returns what happened
      (`progress`, `missionDone`, `allDone`).
- [x] Rewards: missions 1 and 2 award `POINTS.mission = 2000` base points (× level) and fill the
      magic meter (`charge.value = charge.threshold`, unless a sparkle is flying: then it fills
      when the sparkle is gone). Mission 3 awards `POINTS.missionSet = 5000` and calls
      `startMultiball(world)`. If a multiball cannot start right now (level transition), the
      points are still paid.
- [x] After mission 3 the set starts over at mission 1 once the multiball has ended. Progress
      is kept when a ball is lost and reset on a new level and a new game. Hits made by the
      magic sparkle count too.
- [x] New `src/mission-sets.ts`: three missions per pony, written for that table's elements
      from issue 2a and getting harder by level. Guide: level 1 is "ramp ×2", "bank ×1",
      "saucer ×2"; level 6 asks for named shots and combos ("left ramp ×3", "3-combo ×2",
      "both ramps then the saucer" as count goals). Titles are short and pony-flavoured (at
      most 18 characters, fits the HUD slot). A test checks every goal refers to an element
      that exists on that table.
- [x] Wire it as a `Feature` (`src/features/index.ts`): `onShot` feeds `onEvent`; events
      `missionProgress`, `missionDone`, `missionSetDone` with sounds in `src/sound.ts`.
- [x] `src/render/missions.ts`: the mission line in the HUD slot ("Mission 2/3: Apple Run
      1/3" with three pips); a banner in the popup slot when one is done, naming the reward;
      the elements the current mission needs pulse with the palette's accent colour (the lit
      look the rollovers already have). Check the HUD still fits on a phone-width canvas.
- [x] Dev settings: `?mission=N` starts on mission N of the level; `?missiondone=1` completes
      the current mission on the next hit.
- [x] Autoplay bot (`src/autoplay.test.ts`): also report missions completed and multiballs per
      10 minutes per table.
- [x] Tests: `src/missions.test.ts` (order, only the current mission advances, id filter,
      rewards, reset rules, restart of the set), `src/mission-sets.test.ts` (data validity for
      all six tables), `src/world.test.ts` cases (finishing mission 1 fills the meter;
      finishing mission 3 starts multiball; progress survives a drain; a new level resets),
      `src/render.test.ts` with a mission line and a banner.

### Verification Plan
- `npx vitest run src/missions.test.ts src/mission-sets.test.ts src/world.test.ts src/render.test.ts`:
  all pass.
- `npm test && npm run build`: green.
- `AUTOPLAY=1 MINUTES=10 npx vitest run src/autoplay.test.ts --silent=false`: the bot completes
  at least one mission on every table in 10 minutes (proves every first mission is achievable);
  paste the table into the Phase Summary.

### Phase Summary
Done on `issue/3a-missions`, cut from `main` at `f5f3f9c`, beside 3b and 3c.

**Verification results (2026-12-08)**
- `npx vitest run src/missions.test.ts src/mission-sets.test.ts src/world.test.ts src/render.test.ts`:
  4 files, 103 tests passed.
- `npm test`: 526 passed, 3 skipped (main at `f5f3f9c`: 497 passed, 3 skipped). Every existing
  test passes unchanged. `npm run build`: no type errors. `npm run perf:check`: 2 passed, `BUDGET`
  not raised (see Drawing).
- `AUTOPLAY=1 MINUTES=10 npx vitest run src/autoplay.test.ts --silent=false` (seed 7): every
  table completes all three missions at least twice in 10 minutes:

  ```
  L1 Buttercup  ppm=  8009 ... ramps/min=0.8 ... mins-on-level=10.0 target(normal)=5000  missions/10min(1,2,3)=2.0/2.0/2.0 multiballs/10min=2.0
  L2 Cider      ppm= 39978 ... ramps/min=1.3 ... mins-on-level=10.0 target(normal)=12000 missions/10min(1,2,3)=2.0/2.0/2.0 multiballs/10min=2.0
  L3 Confetti   ppm= 60993 ... ramps/min=1.6 ... mins-on-level=10.0 target(normal)=21000 missions/10min(1,2,3)=2.0/2.0/2.0 multiballs/10min=2.0
  L4 Crystal    ppm= 94156 ... ramps/min=1.7 ... mins-on-level=10.0 target(normal)=32000 missions/10min(1,2,3)=3.0/3.0/2.0 multiballs/10min=2.0
  L5 Gale       ppm= 91455 ... ramps/min=0.8 ... mins-on-level=10.0 target(normal)=45000 missions/10min(1,2,3)=2.0/2.0/2.0 multiballs/10min=2.0
  L6 Nova       ppm=137166 ... ramps/min=3.0 ... mins-on-level=10.0 target(normal)=60000 missions/10min(1,2,3)=3.0/2.0/2.0 multiballs/10min=2.0
  ```

- **30 bot-minutes per table, seeds 7 / 99 / 12345** (`MINUTES=30`, with and without missions:
  `NO_MISSIONS=1`). Missions done and multiballs started, per 10 minutes, mean of the seeds
  (mission 3 per seed in brackets, seeds 7 / 99 / 12345); "a set every" = 10 / multiballs.

  | Table | M1 | M2 | M3 (per seed) | multiballs | a set every | ppm without | ppm with | gain |
  | --- | --- | --- | --- | --- | --- | --- | --- | --- |
  | Buttercup | 2.4 | 2.4 | 2.1 (2.0/1.7/2.7) | 2.1 | 4.7 min | 6,196 | 9,012 | +45 % |
  | Cider | 2.2 | 2.1 | 2.0 (2.3/1.7/2.0) | 2.0 | 5.0 min | 29,170 | 38,087 | +31 % |
  | Confetti | 2.1 | 2.1 | 2.0 (2.0/2.0/2.0) | 2.0 | 5.0 min | 55,176 | 64,878 | +18 % |
  | Crystal | 2.4 | 2.3 | 2.1 (1.7/2.0/2.7) | 2.1 | 4.7 min | 64,012 | 93,145 | +46 % |
  | Gale | 1.9 | 1.9 | 1.7 (1.0/2.0/2.0) | 1.7 | 6.0 min | 82,623 | 100,822 | +22 % |
  | Nova | 2.2 | 2.2 | 1.9 (2.3/2.0/1.3) | 1.9 | 5.4 min | 104,527 | 117,679 | +13 % |

  Every mission is completed by the bot on every table and seed (the rarest, Gale's mission 3
  with seed 7, 3 times in 30 minutes); no table runs a permanent multiball. "ppm with" includes
  the mission awards and everything scored in the multiballs (×2, three balls). The
  "without" column equals 2a's "after" column: the bot fix below changes nothing without missions.
- Screenshots of the preview build (phone 390×844 at scale 3, desktop 1280×900), driven through
  `window.__pinball` with `world.shot`: see "Screenshots" below.

**Files**
- `src/missions.ts` (pure): `GoalKind` (`ramp`, `spinner`, `saucer`, `mover`, `bank`, `bumper`,
  `rollover`, `combo`, `skillShot`), `GOAL_KINDS`, `BALL_ONLY_KINDS` (`combo`, `skillShot`),
  `Goal { kind, id?, count }`, `Award` (`'points' | 'multiball'`), `Mission { title, goal, award }`,
  `MissionState { index, progress, completedSets }`, `MISSIONS_PER_SET = 3`, `MAX_TITLE = 18`;
  `createMissionState`, `currentMission(state, set)` (null while a finished set waits),
  `matches(goal, kind, id, byBall)`, `onEvent(state, set, kind, id, byBall?, finishNow?)` ->
  `'none' | 'progress' | 'missionDone' | 'allDone'` (counts `completedSets` on `allDone`; the set
  then waits at `index === 3`), `setDone`, `restartSet`, `resetMissions`, `startAt`.
- `src/mission-sets.ts`: `MISSION_SETS` (indexed like `LAYOUTS`), `missionSetFor(level)`.
- `src/missions-feature.ts`: the feature `missions` (`onBuildLevel`, `onShot`, `onStep`) and its
  per-world state `missionPlay(world)` -> `{ state, set, banner, chargeOwed, multiballOwed,
  multiballRunning, finishNext }`; `activeMission(world)`, `waitingForMultiball(world)`,
  `MISSION_BANNER_MS = 2600`, `MissionBanner { kind: 'mission' | 'set', title, points, at }`;
  dev helpers `startOnMission(world, n)`, `finishNextMission(world)`.
- `src/render/missions.ts`: `missionsDrawing` (`hud`: the mission line; `underBall`: the lit
  shots; `overBall`: the banner); exported `litSpots(world, goal)` and `bannerStart(banner,
  multiballStartedAt)` for tests.
- Tests: `src/missions.test.ts` (rules, awards, dev settings), `src/mission-sets.test.ts` (data
  for all six tables, every named id exists on its table, every mission and every goal kind
  lights something), a `missions (issue 3a)` block in `src/world.test.ts` (8 tests) and an
  `issue 3a: missions` block in `src/render.test.ts` (3 tests).

**Registration points used (shared files, all appended at the end of their lists)**
- `src/features/index.ts`: `missions`; `src/render/index.ts`: `missionsDrawing`.
- `src/world.ts` `GameEvent`: `missionProgress`, `missionDone`, `missionSetDone`; `src/sound.ts`:
  their three sounds.
- `src/config.ts` `POINTS`: `mission: 2000`, `missionSet: 5000`.
- `src/dev.ts`: `mission` and `missiondone` entries (with their import and a comment above them,
  not in the header list, so the header line other issues edit stays untouched).
- `src/autoplay.test.ts`: two columns (`missions/10min(1,2,3)`, `multiballs/10min`), counters in
  `toyCounter`, `NO_MISSIONS=1`, and the door-hold fix (below).

**Rules as built (decisions)**
- **Sparkle hits count** for every kind except `combo` and `skillShot` (issue 1d never reports
  those for a bullet anyway). In practice a sparkle can advance bumper, bank, rollover, spinner
  and mover goals; it never makes a ramp or a saucer (1a and 1b ignore bullets there).
- **Awards**: `world.score('mission' | 'missionSet', 'bullet')`, so × level and × any named
  multiplier (a multiball running when mission 3 is done pays it ×2). Source `'bullet'` only so
  the points do not fill the meter by themselves: missions 1 and 2 fill it outright
  (`charge.value = threshold`, or as soon as the sparkle in flight is gone); mission 3 does not
  touch it. The awards count towards the door: on Buttercup a set alone (9,000) opens it.
- **Mission 3's multiball is never lost.** It is owed (`multiballOwed`) and started from `onStep`
  as soon as `startMultiball` allows it **and** `game.status === 'playing'` with the first ball
  off the plunger: so after a held serve (1d's count-up) it starts when the player launches,
  and with a multiball already running it starts the frame that one ends. An owed multiball is
  **carried across a level change** (mission 3 done in the door transition, e.g. by a spinner
  still turning) and starts after the first launch on the new table; a new game drops it.
- **The set restarts** when the multiball it started has ended (`world.multiballActive` back to
  false, whatever the reason). While the set waits, no shot counts and nothing is lit.
- **Resets**: `onBuildLevel` resets progress and loads the table's set, so a level change, a new
  game (`world.restart`) and a dev jump all start at mission 1. A drain keeps everything.
- `missionProgress` sounds on each counted shot except for a spinner goal (every half-turn
  counts, and the spinner has its own tick).
- Dev: `?mission=N` (1-3) starts on mission N of the starting table (after `?level=`);
  `?missiondone=1` finishes the current mission on the next shot of its kind (any id), once.

**The sets** (sized from per-element bot rates, 30 minutes × 3 seeds; rates per minute in
brackets: e.g. Buttercup's side saucer 1.6, left ramp 0.6, bank 0.8)

| Table | Mission 1 (points) | Mission 2 (points) | Mission 3 (multiball) |
| --- | --- | --- | --- |
| Buttercup | Buttercup Nap: saucer `side-saucer` ×2 | Petal Drop: bank ×1 | Over the Meadow: ramp `left-ramp` ×2 |
| Cider | Apple Bobbing: mover `middle` ×6 | Cider Press: spinner `lane` ×40 half-turns | Orchard Run: ramp `right-ramp` ×2 |
| Confetti | Pop the Balloons: bumper ×20 | Party Crashers: mover `left-mover` ×5 | Confetti Cannon: ramp `right-ramp` ×3 |
| Crystal | Gem Collector: bank ×4 (either) | Crystal Cave: saucer `gem-saucer` ×3 | Prism Climb: ramp `left-ramp` ×2 |
| Gale | Whirlwind: spinner `orbit` ×40 half-turns | Gust Chain: 3-combo ×2 | Ride the Storm: ramp `loop-ramp` ×2 |
| Nova | Shooting Stars: 3-combo ×2 | Star Catcher: saucer `star-saucer` ×2 | Nova Rising: ramp `left-ramp` ×3 |

Every mission 3 is a named ramp (the multiball is earned by the table's signature shot). Gale's
funnel spinner (over 200 half-turns a minute) is left out: it would be free.

**Drawing**
- Mission line in `HUD_SLOTS.mission` (x 200-430, y 34-48): three pips (done = filled accent,
  current = pulsing, to come = outline), the title in capitals (10 px) and `progress/count`
  right-aligned at x 430. While the set waits: "ALL DONE · MULTIBALL!" or, while owed,
  "ALL DONE · MULTIBALL NEXT" (the longest text, ends near x 395).
- Lit shots: one `kit.glow` per frame, then one stroked path of rings (saucers, spinners, movers
  at their current place, each target of a bank, bumpers, rollovers) and one of bars (a ramp is
  lit by a thick bar 12 px in front of its mouth: the mouth itself lies under the rail's
  see-through floor and a line there was hard to see). A combo goal lights every combo-kind
  element (ramps, saucers, spinners, movers, banks); a skill-shot goal lights the rollovers.
- Banner: a two-line pill at the bottom of `POPUP_SLOT` (y ≈ 546-590): "<TITLE> DONE!" and
  "+2,000 · MAGIC FULL" or "+5,000 · MULTIBALL!" (points as paid), with a small burst. After
  mission 3 it waits until 1c's MULTIBALL banner (2.6 s) is over, so they never overlap. Not
  drawn during a level transition or while 1d's count-up card fills the slot.
- Draw budget (`perf:check`, one frame, mission 1 lit): +1 shadow blur and +36 to +50 calls per
  level (L1 783 calls / 19 blurs, L2 894 / 24, L3 1118 / 26, L4 893 / 23, L5 781 / 24, L6
  1029 / 23), inside the 25 % slack, so `BUDGET` was not raised. With 3b and 3c merged too,
  re-record it at the merge.

**Screenshots** (`/tmp/claude-1000/s/226524889928/scratchpad/shots-3a/`, `phone-*` and
`desktop-*`): `L1-mission1-lit` (saucer), `L2-mission1-lit` (mover), `L2-mission2-lit` (spinner),
`L3-mission1-lit` (five bumpers), `L4-mission1-lit` (both banks), `L5-mission2-lit` (combo: every
combo element), `L6-mission3-lit` (left ramp), `banner-mission1`, `mission3-multiball-start`,
`mission3-set-banner`, `owed-multiball-line`, `multiball-longest-title` (Confetti's "POP THE
BALLOONS 0/20" beside the ×2 badge, the NORMAL tag and the mute icon, during a multiball carried
over from Cider's door). On the phone the line and badge fit between the score and the magic
label; nothing overlaps.

**Departures from the issue text**
- The mission line reads "<TITLE>  1/3" after three pips instead of "Mission 2/3: Apple Run 1/3":
  the pips say which mission it is, and the full text did not fit 230 px at a readable size.
- Feature file `src/missions-feature.ts` beside the pure `src/missions.ts` (the issue names only
  the pure module and "wire it as a Feature").
- `onEvent` takes the set and two flags (`byBall`, `finishNow`): `onEvent(state, set, kind, id,
  byBall?, finishNow?)`.
- An owed multiball waits for the player's ball to leave the plunger (not only for
  `startMultiball` to allow it), and is carried across a level change (the issue says only that
  the points are paid). Recorded above.
- "Both ramps then the saucer" is not used: goals are single kind + optional id + count, as the
  issue's data shape says; Nova uses the guide's "3-combo ×2" and "left ramp ×3".
- **Autoplay bot fix** (`src/autoplay.test.ts`): the door-shut run held `levelScore` at 0 before
  each step, so one award at least the level target (a mission set's 5,000 on Buttercup) opened
  the door in a single step and the bot moved on to Cider, which tripled Buttercup's ppm. It now
  holds `levelScore` at -1e9 and counts the change. Numbers without missions are identical. The
  door-time run (b) now plays with missions (multiball balls can reach the door too).
- No existing test changed; the only edited test file outside new blocks is the skipped bot
  (`autoplay.test.ts`, as above).

**Open points for later issues**
- **5a (tuning):** missions raise ppm by 13-46 % (table above), most on Buttercup and Crystal;
  Buttercup's set (9,000 points) alone passes its door target (5,000). Mission points
  (`POINTS.mission`, `POINTS.missionSet`) and the counts in `src/mission-sets.ts` are the knobs.
- **5a:** the multiball banner (1c) and the SKILL SHOT banner (1d) overlap in the popup slot
  when a skill shot lands as a multiball starts (seen in `phone-mission3-multiball-start`); not
  3a's drawing.
- **4a:** colours come from `theme.accent`, `theme.text`, `theme.hud`; no literals. Check the
  lit rings and the pill in dark mode.
- **3b / 3c at merge:** all three append to `FEATURES`, `DRAWINGS`, `GameEvent`, `SOUNDS`,
  `POINTS`, `DEV_SETTINGS`, `world.test.ts` and `render.test.ts`: keep both sides. A 3b special
  that reports shots through `world.shot` with a new kind does not affect missions (no set asks
  for it).
- Rollover and skill-shot goals are supported and lit (tested) but no set uses them.
- Weakly verified: sounds were not heard by a person; the lit look was judged from screenshots
  only, not in motion.
