# Pony Pinball

A pastel 2D browser pinball game with six pony-themed levels, a castle door that opens when
you score enough, and a charged, aimable magic sparkle shot. Vite + TypeScript + Matter.js.
All art and sound are made in code; there are no image or audio files.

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

## Controls

| Key   | Action                                                        |
| ----- | ------------------------------------------------------------- |
| ← / → | Left / right flipper                                          |
| ↓     | Hold to pull the plunger, release to launch                   |
| Space | With a full magic meter: hold to pause and aim (← / →), release to fire |
| P     | Pause / resume                                                |
| M     | Mute / unmute all sound (music and effects)                   |
| L     | Light / dark mode (also the sun / moon icon in the top bar)   |
| Enter | New game after game over or a win                             |

On a touch screen: round buttons outside each flipper work the flippers (the whole lower
left/right of the screen counts). Hold the plunger lane and release to launch. When the magic
meter is full the sparkle spawn between the flippers pulses: tap it to aim, turn with the
flipper buttons, and tap it again to fire. Tap the top bar to pause, and tap to resume or to
start a new game. The note and the sun / moon icons at the top right mute the sound and switch
between light and dark mode (a mouse can click them too).

The game starts in the light or dark mode of the device and follows it when the device setting
changes, until you pick one with `L` or the icon; that choice is remembered in this browser.

## Levels

| Level | Pony             | Points | Target to open the door |
| ----- | ---------------- | ------ | ----------------------- |
| 1     | Buttercup        | ×1     | 5,000                   |
| 2     | Cider            | ×2     | 12,000                  |
| 3     | Confetti         | ×3     | 21,000                  |
| 4     | Crystal          | ×4     | 32,000                  |
| 5     | Gale             | ×5     | 45,000                  |
| 6     | Nova             | ×6     | 60,000 (summons the star) |

Each pony has her own table layout, colours and symbol.

## Rules

- **3 balls to start, +1 ball for every door you go through.** Losing a ball keeps you on the
  same level. Game over sends you back to level 1.
- **Ball saver:** a ball that drains within 10 seconds of its launch is served again for free,
  once per ball. "BALL SAVER" shows between the flippers while it is on.
- Base points: bumper 100, slingshot 10, drop target 250, whole bank 1000, rollover 50. Each is
  multiplied by the level number.
- The HUD shows **level points** (the bar to the door, counted from 0 on each level) and your
  **total score** (all levels added up). The high score is the best total, kept in your
  browser.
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

## Tuning and development

- Level targets, multipliers, colours and door pull: `src/levels.ts`.
- Table layouts: `src/layouts.ts` (the shared frame and door are in `src/table.ts`).
- Point values, speeds and forces: `src/config.ts`. Sounds: `src/sound.ts`.
- On the dev server only, URL settings help with testing: `?level=N` starts on level N (1–6);
  `&door=open` opens the door; `&magic=full` fills the magic meter; `&score=N` sets the score; `&demo=won|win|over|transition|paused`
  shows that screen; `&mode=light|dark` shows that colour mode without saving it. `score` and `demo` skip the game rules, so use them only to look at
  screens.
- `AUTOPLAY=1 MINUTES=6 npx vitest run src/autoplay.test.ts --silent=false` runs a simple bot on
  every table and prints points per minute, minutes to reach each target, and time to get
  through the open door.

## Performance

- Add `?perf=1` to the address (it works on the live site too:
  <https://bonstrom.github.io/pin-ball/?perf=1>) for a small overlay in the top-left corner:
  frames per second, update and draw time, input delay (touch or key to the frame that shows
  it), physics steps per frame, canvas size, `devicePixelRatio`, display refresh rate and audio
  latency. Averages, 95th percentile and worst over the last 300 frames.
- `npm run perf` builds the game and plays every level for 20 s in headless Chromium with a
  phone viewport under 4× and 6× CPU throttling, with scripted held and 30 ms flipper taps, and
  prints a table (`-- --json out.json` also writes it to a file; `-- --dark` plays in dark mode).
  It draws in software, so use it to compare before and after a change, with nothing else running.
- `npm run perf:check` checks the canvas calls per frame against a recorded budget and the
  physics step time. Neither it nor the bench is part of `npm test`.
