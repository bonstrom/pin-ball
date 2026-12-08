# Issue 09: Missions

Wave 3. Needs: 04, 05, 08. Parallel with: 10.
Design and rules: `plans/pinball-upgrade.md`. Read the Phase Summaries of issues 01, 04, 05 and
08 (element ids per table) first.

Each pony has three missions played one at a time in a fixed order. The HUD shows the current
one with its progress, and the shots it needs are lit on the table. Missions are optional
bonuses; the door still opens on level points.

Status: Not started   <!-- Not started | In progress | Complete -->

- [ ] New pure module `src/missions.ts`: a mission is data:
      `{ title, goal: { kind, id?, count }, award }` where `kind` is one of `ramp`, `spinner`
      (half-turns), `saucer`, `mover`, `bank`, `bumper`, `rollover`, `combo`, `skillShot`, and
      `id` optionally names one element. State `{ index, progress, completedSets }`;
      `onEvent(state, kind, id)` advances only the current mission and returns what happened
      (`progress`, `missionDone`, `allDone`).
- [ ] Rewards: missions 1 and 2 award `POINTS.mission = 2000` base points (× level) and fill the
      magic meter (`charge.value = charge.threshold`, unless a sparkle is flying: then it fills
      when the sparkle is gone). Mission 3 awards `POINTS.missionSet = 5000` and calls
      `world.startMultiball()`. If a multiball cannot start right now (level transition), the
      points are still paid.
- [ ] After mission 3 the set starts over at mission 1 once the multiball has ended. Progress
      is kept when a ball is lost and reset on a new level and a new game. Hits made by the
      magic sparkle count too.
- [ ] New `src/mission-sets.ts`: three missions per pony, written for that table's elements
      from issue 08 and getting harder by level. Guide: level 1 is "ramp ×2", "bank ×1",
      "saucer ×2"; level 6 asks for named shots and combos ("left ramp ×3", "3-combo ×2",
      "both ramps then the saucer" as count goals). Titles are short and pony-flavoured (at
      most 18 characters, fits the HUD slot). A test checks every goal refers to an element
      that exists on that table.
- [ ] Wire it as a `Feature` in `src/world.ts`: element events feed `onEvent`; events
      `missionProgress`, `missionDone`, `missionSetDone` with sounds in `src/sound.ts`.
- [ ] `src/render/missions.ts`: the mission line in the HUD slot ("Mission 2/3: Apple Run
      1/3" with three pips); a banner in the popup slot when one is done, naming the reward;
      the elements the current mission needs pulse with the palette's accent colour (the lit
      look the rollovers already have). Check the HUD still fits on a phone-width canvas.
- [ ] Dev settings: `?mission=N` starts on mission N of the level; `?missiondone=1` completes
      the current mission on the next hit.
- [ ] Autoplay bot (`src/autoplay.test.ts`): also report missions completed and multiballs per
      10 minutes per table.
- [ ] Tests: `src/missions.test.ts` (order, only the current mission advances, id filter,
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
_(write when phase completes)_
