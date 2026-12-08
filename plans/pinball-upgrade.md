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
| Difficulty choice | Easy / Normal / Hard picked on a start card and on the end cards; it changes only the level targets. Easy = today's targets. One high-score table per difficulty, shown as tabs (added 2026-12-08, issue 12). |
| Win bonus | The final star ends the game as a win and pays 50,000 plus 25,000 per spare ball (the winning ball does not count), flat and the same on every difficulty, counted up on the win card. The end-of-ball bonus is also paid when a ball leaves through a door or hits the star. This makes finishing the best score (added 2026-12-08, issue 13). |
| High scores | Top 10 with three initials, in this browser only, pre-filled with the last initials used. |
| Music | One gentle tune per pony, made in code, with a mute button that is remembered and silences music and sound effects. |
| Delivery | Commit and push each issue on `main`; deploy to the live site only at the end, after the user approves it locally. |

### Confirmed assumptions
**Table and ramps**
- The table stays 600×900 with the same controls. The only new key is `M` (mute all sound).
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
- Winning pays the win bonus of issue 13. It is flat (no level multiplier) and is in the score
  before the high-score check.
- 3 balls, +1 per door and the 10 s ball saver stay as they are; only the targets go up. This
  holds on every difficulty: Easy, Normal and Hard differ only in their targets.
- Targets are tuned with the autoplay bot and the numbers are recorded in issue 11.

**High scores and music**
- The table is shown on the game-over and win cards; the HUD's "best" shows the top entry.
- The existing best score (`pinball.highScore`) is carried over as one entry with blank initials.
- Initials: type letters or use arrow keys; on touch, tap up/down arrows per letter.
- Mute is `M` and a small icon in the top bar on touch. It mutes everything: music and sound
  effects (confirmed by the user 2026-12-08).

**Out of scope**
- A victory lap or endless play after the win, a repeatable jackpot star, nudge and tilt, level select or saved progress, difficulty changes other than targets, an online leaderboard, a raised mini-playfield,
  new ponies or levels.

## Issues and running them in parallel

Each issue is one phase with its own checkboxes, verification plan and summary.

| # | Issue file | Wave | Needs |
| --- | --- | --- | --- |
| 01 | `01-foundation.md` | 0 | nothing |
| 02 | `02-ramps-and-rails.md` | 1 | 01 |
| 03 | `03-table-toys.md` | 1 | 01 |
| 04 | `04-multiball.md` | 1 | 01 |
| 05 | `05-scoring-extras.md` | 1 | 01 |
| 06 | `06-high-scores.md` | 1 | 01 |
| 07 | `07-music.md` | 1 | 01 |
| 08 | `08-table-layouts.md` | 2 | 02, 03 |
| 12 | `12-difficulty.md` | 2 | 01, 06 |
| 09 | `09-missions.md` | 3 | 04, 05, 08 |
| 10 | `10-pony-specials.md` | 3 | 03, 08 |
| 13 | `13-win-bonus.md` | 3 | 05, 06, 12 |
| 11 | `11-tuning-docs-deploy.md` | 4 | all |

- **Wave 0 runs alone.** Today almost everything lives in two big files (`src/world.ts`,
  `src/render.ts`), so parallel work would collide. Issue 01 adds the seams (several balls,
  feature modules, draw hooks) that let the later issues each work mostly in their own files.
- **Wave 1 is six issues in parallel.** Issues 02 and 03 build mechanics and prove them on one
  assigned table each (02 on Buttercup, 03 on Cider); they do not redesign the other tables.
- **Wave 2:** placing ramps and toys on all six tables (08) has to be done by one head, or
  elements end up on top of each other. Issue 12 (difficulty) runs beside it: it works on
  levels, game state, cards and high scores, not on the table layouts.
- **Wave 3 is three in parallel** (09, 10 and 13; issue 13 works on the win path, game state
  and the win card, not on missions or specials), then wave 4 finishes alone.

### How to run a wave in parallel
1. One agent per issue, each in its own git worktree on a branch `issue/NN-name` cut from
   `main` after the previous wave is merged.
2. Each agent works only on its issue, keeps to the files its issue names where it can, and
   fills in its issue file (checkboxes, verification result, Phase Summary) on its branch.
3. Merge the branches into `main` in issue-number order. After each merge run
   `npm test && npm run build`; fix conflicts in the shared registration points (see issue 01's
   Phase Summary) before merging the next one. Push `main` after the wave is green.
4. Update the status table below.

## For Future Agents
- Read this file, then issue 01's Phase Summary (it documents the seams), then your issue.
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
- Do not deploy (`npm run deploy`) before issue 11 and the user's approval.

## Status
| # | Issue | Status |
| --- | --- | --- |
| 01 | Foundation | Not started |
| 02 | Ramps and rails | Not started |
| 03 | Table toys | Not started |
| 04 | Multiball | Not started |
| 05 | Scoring extras | Not started |
| 06 | High scores | Not started |
| 07 | Music | Not started |
| 08 | Table layouts | Not started |
| 09 | Missions | Not started |
| 10 | Pony specials | Not started |
| 11 | Tuning, docs, deploy | Not started |
| 12 | Difficulty choice | Not started |
| 13 | Win bonus | Not started |

## Final Recap
_(write when all issues complete: summary of the entire piece of work)_

## Deployment Plan
_(write when all issues complete: step-by-step deployment instructions)_
