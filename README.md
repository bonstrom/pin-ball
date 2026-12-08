# Pony Pinball

A pastel 2D browser pinball game with six pony-themed tables, a castle door that opens when you
score enough, ramps, spinners, saucers and moving targets, three missions per pony that end in a
multiball, one special per pony, a charged, aimable magic sparkle shot, music, and a light and a
dark look. Vite + TypeScript + Matter.js. All art, sound and music are made in code; there are no
image or audio files.

## Run

```sh
npm install
npm run dev      # then open the printed http://localhost:5173
```

Other scripts: `npm test` (rules, physics, table, renderer and sound checks), `npm run build`
(static site in `dist/`), `npx vite preview` (serve that build at `/pin-ball/`).

## Deploy

Live at <https://bonstrom.github.io/pin-ball>. `npm run deploy` runs the tests, builds, and
pushes `dist/` to the `gh-pages` branch, which GitHub Pages serves. The site path comes from
`homepage` in `package.json` (see `vite.config.ts`).

### Install on a phone

The site is an installable web app (PWA): open it on the phone, then **Add to Home Screen**
(Safari's Share menu on iPhone; Chrome's ⋮ menu or install prompt on Android). It opens
full screen in portrait and plays offline. The pieces: `public/manifest.webmanifest`, the
icons in `public/icons` (drawn in `scripts/icon.svg`, rendered by `npm run icons`), and the
service worker `public/sw.js`, registered from `src/main.ts` in production builds only. Pages
load network first, so a new deploy reaches installed copies the next time they open online.

## Controls

| Key   | Action                                                        |
| ----- | ------------------------------------------------------------- |
| ← / → | Left / right flipper (a flipper press also skips the ball bonus count-up) |
| ↓     | Hold to pull the plunger, release to launch                   |
| Space | With a full magic meter: hold to pause and aim (← / →), release to fire |
| P     | Pause / resume                                                |
| M     | Mute / unmute all sound (music and effects)                   |
| L     | Light / dark mode (also the sun / moon icon in the top bar)   |
| Enter | Start the game on the start card; save your initials; play again from an end card |

On the cards: ← / → or 1 / 2 / 3 choose the difficulty; Tab / Shift+Tab (or E / Q) switch the
high-score tabs; type letters (or use ↑ ↓ ← → and Backspace) for your initials. While you type
initials, M, L, P, Q and E type letters instead of acting as shortcuts.

**Mouse:** a mouse can click everything on a card: the difficulty buttons, the tabs, the
initials arrows and OK, and the card itself to start or play again. It can also click the note
and sun / moon icons in the top bar and the magic sparkle. Clicks on the table do nothing else;
the keyboard plays.

**Touch screen:** round buttons outside each flipper work the flippers (the whole lower
left/right of the screen counts). Hold the plunger lane and release to launch. When the magic
meter is full the sparkle spawn between the flippers pulses: tap it to aim, turn with the
flipper buttons, and tap it again to fire. Tap the top bar to pause, and tap to resume. The note
and the sun / moon icons at the top right mute the sound and switch between light and dark mode.
On the cards, tap a difficulty to choose it and tap again (or tap the card) to start; tap the
arrows above and below each letter, then OK, to save your initials.

## Light and dark mode

The game starts in the light or dark mode of the device and follows it when the device setting
changes, until you pick one with `L` or the sun / moon icon; that choice is remembered in this
browser. The dark "night" look has deep pony-tinted backgrounds; walls, bumpers, flippers and
ponies keep their pastel colours. The mode changes only the look, never the game.

## Difficulty and levels

The start card (shown when the page loads) lets you pick **Easy**, **Normal** or **Hard**; the
end cards offer the same choice for the next game ("NEXT GAME"). The choice is remembered. The
difficulty changes only the level targets: balls, ball saver, points and everything else are the
same. The small tag in the top bar shows the difficulty being played.

| Level | Pony      | Points | Easy target | Normal target | Hard target |
| ----- | --------- | ------ | ----------- | ------------- | ----------- |
| 1     | Buttercup | ×1     | 5,000       | 12,000        | 18,000      |
| 2     | Cider     | ×2     | 12,000      | 40,000        | 60,000      |
| 3     | Confetti  | ×3     | 21,000      | 80,000        | 120,000     |
| 4     | Crystal   | ×4     | 32,000      | 125,000       | 190,000     |
| 5     | Gale      | ×5     | 45,000      | 140,000       | 210,000     |
| 6     | Nova      | ×6     | 60,000      | 200,000       | 300,000     |

Reaching the target opens the door; on Nova it summons the final star. Easy keeps the game's
original targets. Normal and Hard (1.5× Normal) were set by an educated guess from the autoplay
bot's scoring rates and are meant to be adjusted from real play.

Each pony has her own table layout, colours, symbol, special and tune.

## High scores

A top-10 table with three initials **per difficulty**, kept in this browser. The game-over and
win cards show it, with one tab per difficulty (it opens on the tab you played). If your score
makes the table you type your initials; the last initials you used are filled in. The HUD's
BEST is the top entry of the difficulty you are playing. An older single best score is carried
over once, as a Normal entry with blank initials.

## Rules

- **3 balls to start, +1 ball for every door you go through.** Losing a ball keeps you on the
  same level. Game over sends you back to level 1.
- **Ball saver:** a ball that drains within 10 seconds of its launch is served again for free,
  once per ball. "BALL SAVER" shows between the flippers while it is on (it is hidden during a
  multiball, when a drain costs nothing anyway).
- **Points** are multiplied by the level number (and by any double points that are lit). Base
  points: bumper 100, slingshot 10, drop target 250, whole bank 1000, rollover 50, ramp 500,
  spinner 20 per half-turn, saucer 300, moving target 400.
- The HUD shows **level points** (the bar to the door, counted from 0 on each level) and your
  **total score** (all levels added up).
- **Castle door:** when level points reach the target, the door at the top opens and stays
  open. Send the ball through it to go to the next level. While open, it gently draws in a
  ball that has touched a flipper; the pull gets weaker on later levels.
- **Final star:** on Nova's level, reaching the target summons a star under the castle.
  Hit it with the ball (after it has touched a flipper) to win the game.
- **Win bonus:** hitting the star ends the game as a win and pays the ball's end-of-ball bonus
  (× 6), **50,000**, and **25,000 for every spare ball** (balls left besides the one that hit
  the star; winning on your last ball pays no spare-ball bonus). The win bonus is flat: the same
  on Easy, Normal and Hard, never multiplied. It is in your score before the high-score table is
  checked, and the win card counts it up first (press Enter or tap to skip). So holding balls
  back from the star never pays: finishing is the best score.
- **Magic shot:** points scored by the ball fill the magic meter (full at 1000). A full meter
  gives one shot. Hold Space and **the game pauses** while you turn the aim with ← / →, then
  release to fire. The sparkle scores like the ball and can push the ball around, passes
  through the flippers, but can't use the door or hit the star. Only one sparkle at a time:
  the meter doesn't fill while it's flying. Every game and every level starts with an empty
  meter.

### Ramps and toys

- **Ramps:** every table has one or two. A strong flipper shot into a ramp's mouth carries the
  ball up onto a raised rail, over the table, and drops it back into a lane or inlane (500
  points). A weak shot rolls back out. A ball on a rail passes over everything beneath it.
- **Spinners** (Cider, Confetti, Gale, Nova) spin when the ball passes and score for every
  half-turn; a faster ball spins them longer.
- **Saucers** (Buttercup, Cider, Crystal, Nova) catch a slow ball, hold it for a moment and kick
  it back out.
- **Moving targets** (Cider, Confetti, Nova) glide back and forth and score when hit.

### Missions

Each pony has three missions, played one at a time in a fixed order. The current one is shown
under the door bar in the top bar (three dots, its name and the progress), and the shots it
needs are lit on the table. Missions 1 and 2 pay **2,000** (× level) and fill the magic meter;
mission 3 pays **5,000** (× level) and starts a **multiball**. When that multiball is over, the
three missions start again. Progress is kept when you lose a ball and starts over on a new level
or a new game. The awards count towards the door. The magic sparkle counts for every goal except
combos (and it cannot make a ramp or enter a saucer).

| Pony      | Mission 1                        | Mission 2                         | Mission 3 (multiball)           |
| --------- | -------------------------------- | --------------------------------- | ------------------------------- |
| Buttercup | Buttercup Nap: the saucer ×2     | Petal Drop: a whole bank ×1       | Over the Meadow: the ramp ×2    |
| Cider     | Apple Bobbing: the moving target ×6 | Cider Press: the spinner, 40 half-turns | Orchard Run: the ramp ×2 |
| Confetti  | Pop the Balloons: bumpers ×20    | Party Crashers: the left moving target ×5 | Confetti Cannon: the ramp ×3 |
| Crystal   | Gem Collector: a whole bank ×4   | Crystal Cave: the saucer ×3       | Prism Climb: the left ramp ×2   |
| Gale      | Whirlwind: the orbit spinner, 40 half-turns | Gust Chain: a 3-combo ×2 | Ride the Storm: the loop ramp ×2 |
| Nova      | Shooting Stars: a 3-combo ×2     | Star Catcher: the saucer ×2       | Nova Rising: the left ramp ×3   |

### Multiball

Three balls and **double points**. The extra balls launch from the plunger lane one after
another. For the first 8 seconds a drained ball is put back and launched again. A ball is lost
only when the last one drains: the multiball ends when one ball is left, and that ball plays on
by the normal rules. With the door open, the first ball through it goes to the next level and the
others are removed; on Nova any ball that has touched a flipper can hit the star. The music
plays a little faster during a multiball.

### Skill shot, combos and the end-of-ball bonus

- **Skill shot:** one top lane is lit (a pulsing ring) when a ball is served; the lit lane takes
  turns with each new ball. Roll through it straight from the plunger, before the ball touches a
  flipper and within 6 seconds, for **1,500** (× level).
- **Combos:** bank completions, ramps, saucers, spinners set turning and moving-target hits within
  4 seconds of each other chain up. The 2nd shot of a chain pays 2 × 250, the 3rd 3 × 250, up
  to 5 × 250 (× level). "COMBO ×N" shows with a bar for the time left.
- **End-of-ball bonus:** bumper hits (10 each), target hits (50 each) and combos (100 each) are
  counted while a ball is in play (all balls together in a multiball); the sum, × level, is paid when the ball drains, goes through a door or hits
  the star (not on a ball save). After a drain the bonus counts up before the next serve (a
  flipper press skips it). It counts towards the door and the high score.
- The popup area in the middle of the table shows one banner at a time: a skill shot or combo
  banner waits while the MULTIBALL banner is up.

### Pony specials

| Pony      | Special |
| --------- | ------- |
| Buttercup | Three **butterflies** flutter across the middle of the table; catching one with the ball pays 400 (× level), and it comes back after 5 seconds. |
| Cider     | Every 8th hit on the apple-tree bumpers shakes loose an **apple**; catch it with the ball as it falls for 1,500 (× level). Pips under the tree count the hits. |
| Confetti  | A **balloon** low on the left grabs the ball, lifts it to the top of the table and lets it go (500 × level); it refills over 6 seconds. |
| Crystal   | Roll over the **prism** near the top left to light **double points for 10 seconds** (it then rests for 20 seconds). |
| Gale      | **Wind gusts** every 12 to 18 seconds, warned a second ahead and shown with streaks, push the ball sideways for 3 seconds. |
| Nova      | A **star magnet** in the middle swings a passing ball around it and flings it upward (300 × level per pass). |

### Music and sound

Each pony has her own gentle tune, made in code; it changes with the level, pauses with the
game, stops at game over and gives way to a victory jingle on a win. `M` or the note icon mutes
everything (music and sound effects); the choice is remembered in this browser.

## Tuning and development

- Level targets per difficulty, multipliers, colours and door pull: `src/levels.ts`.
- Table layouts (ramps, toys, specials' places): `src/layouts.ts` (the shared frame and door are
  in `src/table.ts`).
- Point values, speeds and forces: `src/config.ts` (`POINTS`, `MULTIBALL`, `SKILL_SHOT`,
  `COMBO`, `BALL_BONUS`, `SPECIAL`, `WIN_BONUS`).
- Missions: `src/mission-sets.ts` (the three per pony), rules in `src/missions.ts`.
- Toys: `src/toys.ts` (`SPINNER`, `SAUCER`, `MOVER`); ramps and rails: `src/ramps.ts` (`RAIL`);
  specials: `src/specials/*.ts`.
- Sounds: `src/sound.ts`. Music: `src/music.ts` (`node scripts/render-tunes.mjs --wav <folder>`
  writes each tune to a file to listen to). Colours of both modes: `src/theme.ts`.
- On the dev server only (`npm run dev`), URL settings help with testing. Any of them skips the
  start card:
  - `?level=N` starts on level N (1–6);
  - `&score=N` sets the score; `&door=open` opens the door; `&magic=full` fills the magic meter;
  - `&demo=won|win|over|transition|paused|initials|scores` shows that screen (`win` is the win
    card counting up a sample bonus; `initials` and `scores` are the game-over card with the
    initials entry or a full sample table);
  - `&ramp=1` serves the ball at the first ramp's mouth, fast enough to go up;
  - `&multiball=1` starts a multiball right after the first launch;
  - `&bonus=N` shows the ball bonus count-up for N points;
  - `&difficulty=easy|normal|hard` plays on that difficulty;
  - `&mission=1|2|3` starts on that mission of the table; `&missiondone=1` finishes the current
    mission on the next shot of its kind;
  - `&special=now` sets the table's pony special off at once;
  - `&mode=light|dark` shows that colour mode without saving it.

  `score` and `demo` skip the game rules, so use them only to look at screens.
- **Autoplay bot** (a tuning tool, skipped in `npm test`):
  `AUTOPLAY=1 MINUTES=6 npx vitest run src/autoplay.test.ts --silent=false` plays every table
  with a simple bot (it flips the near flipper as the ball arrives and launches with a random
  pull) and prints, per table: points per minute, minutes to reach the target, drains per minute,
  door entries and time to get through the open door, ramps, toys, missions, multiballs and
  specials per minute, and the win bonus. Switches: `MINUTES=` (default 6), `SEED=` (default 7),
  `DIFFICULTY=easy|normal|hard` (whose targets it measures against; default normal),
  `NO_MISSIONS=1` (play without missions). The bot is crude: it does not aim, so it measures
  scoring rates, not how a person plays. `AUTOPLAY=1 MINUTES=30 SEEDS=7,99,12345 LEVELS=1-6 npx
  vitest run src/specials/specials-autoplay.test.ts --silent=false` compares each table with
  its special on and off.

## Performance

- Add `?perf=1` to the address (it works on the live site too:
  <https://bonstrom.github.io/pin-ball/?perf=1>) for a small overlay in the top-left corner:
  frames per second, update and draw time, input delay (touch or key to the frame that shows
  it), physics steps per frame, canvas size, `devicePixelRatio`, display refresh rate and audio
  latency. Averages, 95th percentile and worst over the last 300 frames. It also exposes
  `window.__pinball` (`world`, `perf`, `board`) for scripts.
- `npm run perf` builds the game and plays every level for 20 s in headless Chromium with a
  phone viewport under 4× and 6× CPU throttling, with scripted held and 30 ms flipper taps, and
  prints a table. Options go after `--`: `--json out.json` also writes it to a file, `--dark`
  plays in dark mode, and `--rates 4,6`, `--levels 1-6`, `--seconds 20`, `--no-build` narrow it
  down.
  It draws in software, so use it to compare before and after a change, with nothing else running.
- `npm run perf:check` checks the canvas calls per frame against a recorded budget (`BUDGET` in
  `src/perf-budget.test.ts`) and the physics step time. Neither it nor the bench is part of
  `npm test`.
