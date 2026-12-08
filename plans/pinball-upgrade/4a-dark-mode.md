# Issue 4a: Light and dark mode

| | |
| --- | --- |
| Wave | 4 |
| Start when | every issue of waves 1, 2 and 3 is merged |
| Runs beside | nothing: it runs alone |
| Unblocks | 5a |

Design and rules: `plans/pinball-upgrade.md`. Seams and HUD slots: Phase Summary of
`0a-foundation.md`. Mute icon and its tap zone (the pattern to copy): Phase Summary of
`1f-music.md`.

The game is a pastel, light-only design. This issue adds a dark "night" look and a switch.
It comes after all other drawing work so every colour is visited once, not twice. Code from
waves 1 to 3 should already take its colours from `frame.theme` (a rule since issue 0a), so the
audit below is mostly about the older code in `src/render.ts` and `src/symbols.ts`.

Status: Complete   <!-- Not started | In progress | Complete -->

**Rules (agreed with the user 2026-12-08)**
- Dark mode is a night look, not an inversion: deep backgrounds tinted with each pony's
  colours, while walls, bumpers, targets, the ball and the ponies keep their pastel colours
  and glow against it. The pony art is not redrawn.
- The mode follows the device setting (`prefers-color-scheme`) until the player chooses.
  A sun/moon icon in the top bar and the `L` key switch it; the choice is remembered in this
  browser. With no saved choice, a change of the device setting is followed live.
- The mode can be changed at any time, also in the middle of a ball and while paused. It is
  looks only: no effect on rules, physics, scores or high-score tables.
- Light mode must look exactly as it did before this issue.

**Tasks**
- [x] New pure module `src/color-mode.ts`: `type ColorMode = 'light' | 'dark'`,
      `parseColorMode(value)` (unknown gives `null` = follow the device), `resolveMode(saved,
      deviceIsDark)`, `toggle(mode)`.
- [x] `src/storage.ts`: `loadColorMode` / `saveColorMode` under key `pinball.colorMode`,
      tolerant of missing or bad values.
- [x] `src/theme.ts`: `themeFor(level, mode)`. Extend `Theme` with the roles the renderer
      needs but writes by hand today: `shadow` (replaces `rgba(palette.dark, a)` shading),
      `highlight` (replaces `WHITE` gloss), `card` and `cardText` (pause, game-over, win and
      start cards), `stone` (door frame), `pageTop` / `pageBottom` (the page behind the table).
      Dark values: `bgTop` / `bgBottom` are the palette's `dark` mixed towards `#0d0b1a`
      (about 0.55 and 0.75), `text` and `outline` come from the palette's `light`, `hud` is a
      dark tint, shadows go darker than the background and highlights are dimmed; `walls`,
      `bumper`, `target`, `rollover`, `paddle`, `accent`, `magic` stay as in light mode,
      lightened slightly only where the contrast test below fails.
- [x] Audit every colour literal and every `palette.dark` / `palette.light` / `WHITE` use in
      `src/render.ts`, `src/render/*.ts` and `src/symbols.ts` (list them with
      `grep -nE "#[0-9a-fA-F]{3,8}\b|rgba?\(|palette\.(dark|light)|WHITE" src/render.ts src/render/*.ts src/symbols.ts`).
      Each one either moves to a `Theme` role, or stays because it is part of an object that
      keeps its colours in both modes (pony coats and manes, bumper art, the ball); mark the
      kept ones with a short comment naming the reason. Record the counts (moved / kept) in the
      Phase Summary.
- [x] Renderer: the backdrop and anything else cached per level is rebuilt when the mode
      changes, the same way it is rebuilt on a level change. A mode change costs one rebuild,
      not one per frame.
- [x] `index.html` / page: the gradient behind the table gets a dark twin. Set it from the
      theme (CSS variables on `<html>` written by `src/main.ts`), and set
      `<meta name="theme-color">` and `color-scheme` to match, so the phone's browser bars
      follow. To avoid a white flash, a tiny inline script in `index.html` reads
      `pinball.colorMode` and the device setting and sets the class before first paint.
- [x] `src/input.ts` and `src/main.ts`: `KeyL` toggles and saves (one entry in the shortcut
      list, so it does nothing while initials are typed). Listen to the
      `prefers-color-scheme` media query and follow it while nothing is saved.
- [x] `src/touch.ts`: a `colorMode` tap zone on the icon, reported like `mute`, taking
      precedence over the pause zone there.
- [x] `src/render/color-mode.ts` (hud hook): a small sun (light) or moon (dark) icon in the
      top bar next to the mute icon, in the slot issue 0a reserved; check the top bar still fits on a phone-width
      canvas with the difficulty tag (issue 2b) and both icons.
- [x] Cards and overlays in dark mode: start card with the difficulty picker, pause,
      game-over and win cards, high-score table and tabs, initials entry, win-bonus count-up,
      mission line and banners, combo and skill-shot popups, end-of-ball count-up. The chosen
      tab or button stays clearly different from the others.
- [x] Pony specials and toys in dark mode: Gale's wind streaks, Crystal's prism light, Nova's
      magnet, Confetti's balloon, butterflies, the falling apple, ramps and rails (a rail over
      the table must still read as raised), spinners, saucers, the magic sparkle and its trail.
- [x] Dev setting in `src/dev.ts`: `?mode=light|dark` forces a mode without saving it.
- [x] README: controls table gets `L` (light / dark) and the icon; one line on following the
      device setting.
- [x] Tests:
      `src/color-mode.test.ts`: parse, resolve (saved wins over device), toggle.
      `src/theme.test.ts`: for every level in both modes, WCAG contrast of `text` on `bgTop`,
      `bgBottom`, `hud` and `card` is at least 4.5, and of `walls`, `bumper`, `target`,
      `rollover`, `paddle` and the ball colour on `bgTop` and `bgBottom` at least 3; in light
      mode `themeFor(level, 'light')` equals a snapshot taken before this issue for the fields
      that existed then.
      `src/render.test.ts`: every level and every card draws in both modes without error; in
      dark mode the average brightness of the backdrop is under 35 % and in light mode over
      65 %; switching mode mid-game rebuilds the backdrop once.
      `src/touch.test.ts`: the `colorMode` zone, and that it does not overlap the mute zone.
      A stub-storage test: no saved choice follows the device and follows a device change;
      after pressing `L` the choice is saved, survives a reload and no longer follows the
      device.

### Verification Plan
- `npx vitest run src/color-mode.test.ts src/theme.test.ts src/render.test.ts src/touch.test.ts`:
  all pass.
- `npm test && npm run build`: green.
- Light mode is unchanged: a test draws each level's backdrop in light mode to the test canvas
  and compares the recorded draw calls with a snapshot generated on the commit before this
  issue (generate it in a temporary worktree and commit the snapshot file first).
- `grep -nE "#[0-9a-fA-F]{3,8}\b" src/render.ts src/render/*.ts | grep -v "mode-independent"`
  prints nothing: every remaining literal carries the comment that says why it stays.
- With `npx vite preview` (not the user's dev server), take one screenshot per level in dark
  mode with `?mode=dark&level=N` if a headless browser is available in WSL; otherwise record
  that this check was skipped. The user's own look at it is part of issue 5a's approval.

**Verification results (2026-12-08, run alone on the machine)**
- `npx vitest run src/color-mode.test.ts src/theme.test.ts src/render.test.ts src/touch.test.ts src/light-mode.test.ts`:
  5 files, 82 tests pass.
- `npm test`: 654 passed, 5 skipped (main at `77ccd11`: 621 passed). `npm run build`: green.
  `npm run perf:check`: 3 passed, `BUDGET` unchanged.
- Light mode unchanged, two ways:
  1. `src/light-mode.test.ts` records every canvas call and property set of a few frames
     (backdrop, glass, sprites and frame; all six tables at rest and with the door open, the
     start, pause, game-over, transition and win cards) with a fixed clock and seeded random,
     and compares their hashes with `src/__snapshots__/light-mode.test.ts.snap`, committed first
     (`f962ce6`) and generated on the code of `77ccd11`. It passes; only the new sun icon is
     left out of the frames. `src/theme.test.ts` compares `themeFor(level, 'light')` with
     `src/__snapshots__/theme-light.json`, dumped from the `77ccd11` theme.
  2. Screenshots of the built game before (`77ccd11`) and after, with a hand-driven clock and
     seeded random, forced light (saved choice and `colorScheme: 'light'`), phone 390x844 at
     scale 3 (six tables, multiball with popups, a lit mission, pause, start, game over with the
     initials entry and with the table, the win count-up) and the six tables at 1280x900. A pixel
     diff of all 19 pairs finds one changed region in each, the `mode` slot (phone: device px
     1040..1100 x 320..380; desktop: 860..900 x 0..20), where the sun now is. Nothing else changed,
     not by one level of one channel. (Two runs of `main` were identical, so the method has no noise.)
- `grep -nE "#[0-9a-fA-F]{3,8}\b" src/render.ts src/render/*.ts | grep -v "mode-independent"`:
  prints nothing (also with `src/render/specials/*.ts`).
- Dark screenshots: every state above at phone size, the six tables at desktop size, each special
  while it runs and the magic shot (from a development build with `?level=N&special=now&mode=dark`,
  which also showed that `?mode=dark` saves nothing), and an `L` switch in the middle of a
  multiball and twice while paused. All checked by eye; see "Dark look" below.

### Phase Summary
Branch `issue/4a-dark-mode`, cut from `77ccd11`. Commits: `f962ce6` the light-mode hashes (before
any change), `25f5b5e` the dark mode and the switch, then this file.

**Public surface**
- `src/color-mode.ts` (pure): `type ColorMode = 'light' | 'dark'`, `parseColorMode(value)` (anything
  but `light` / `dark` gives null = follow the device), `resolveMode(saved, deviceIsDark)`,
  `toggle(mode)`, and `ColorModeSetting(store, deviceIsDark, forced?)` with `mode`,
  `deviceChanged(isDark)` and `toggle()` (saves). `store` is `{ load, save }`; `forced` is shown and
  never saved.
- `src/storage.ts`: `KEYS.colorMode` (`pinball.colorMode`), `loadColorMode()` (null when missing
  or bad), `saveColorMode(mode)`.
- `src/theme.ts`: `themeFor(level, mode = 'light')`; `Theme.mode`; new roles, each with its light
  value equal to what was drawn before: `shadow` (was `palette.dark` shading), `highlight` (white
  light on the table: centre halo, glass sheen, lane studs, rollover cups, empty target slots, mover
  grooves, saucer rims), `card` (white faces of cards, banners, touch buttons, the aim hint),
  `textHalo` (the white outline of `kit.text`), `stone` (castle), `cabinet`, `hudBottom`, `clouds`
  (alpha of the painted clouds), `groove` (empty part of `kit.bar`) and `plastic` (rail floor).
  Also `textFor(level, mode)`, `luminance`, `contrast` (WCAG).
- `createRenderer(canvas, hooks)` now returns `draw(world, touch?, mode = 'light')`. A change of
  `mode` rebuilds the theme, the backdrop (with its backdrop hooks) and the glass once, like a new
  table, but keeps sparks, popups, trails and the door animation. Caches keyed on the theme
  object rebuild by themselves: the specials' sprites (`src/render/specials/sprites.ts`, a
  `WeakMap` by theme) and now the rails sprite (`src/render/ramps.ts` checks `sprite.theme`).
- `src/render/color-mode.ts` (`colorModeDrawing`, hud hook, last in `DRAWINGS`): a sun (light) or
  crescent moon (dark) in `HUD_SLOTS.mode`, drawn 2 px right of the slot centre to keep clear of
  the difficulty tag's text, in `theme.text`.
- `src/touch.ts`: zone `colorMode`, after `mute`: `x >= 536 && x < 562 && y < -hudHeight + 30`.
  A mouse may click it (next to `mute` in the mouse filter).
- `src/input.ts`: `'KeyL'` in `SHORTCUT_KEYS` (types an L during initials).
- `src/main.ts`: builds the `ColorModeSetting` after the dev settings, listens to
  `prefers-color-scheme` and follows it while nothing is saved, toggles and saves on `L` or a
  `colorMode` tap (before the pause and card logic, so it works on the start card, the end cards,
  in play and while paused; a `colorMode` tap does not resume a pause, start a game or count as a
  card tap), passes the mode to `draw`, and keeps the page in step (`html.dark` class,
  `color-scheme`, `<meta name="theme-color">`).
- `index.html`: an inline script sets `html.dark` and `color-scheme` from the saved choice or the
  device before the first paint; CSS for the dark page and canvas frame.
- `src/dev.ts`: `?mode=light|dark` (sets `devColorMode.forced`, read by `src/main.ts`).
- `scripts/perf.mjs --dark`: saves `dark` as the choice before the pages load.

**Dark look** (judged by eye at phone size, every state, all six tables)
- Table: bg is the pony's dark colour mixed 0.55 / 0.75 towards `#0d0b1a`; cabinet 0.45; HUD 0.7
  with a faint coat tint at its foot; text is the palette's light colour lifted 0.3 towards white.
  Walls, bumpers, targets, slings, paddles, rollovers, accent and magic keep their light values,
  except six walls too dark to stand out (contrast under 3), lifted towards white just enough:
  Crystal `#7259be -> #7961c1`, `#5842a2 -> #7968b5`; Gale `#5d3587 -> #8668a5`; Nova
  `#2d3786 -> #6269a4`, `#643b97 -> #7b58a7`, `#404e98 -> #5d69a7`.
- Fixed after the first look: the castle was olive on Buttercup (stone is now the coat mixed with
  the pony's dark colour); the door and magic bars had lost their track (`groove`); the rail floors
  read as dark grooves (`plastic`, a pale film, so they read as clear plastic again); the clouds
  were blotchy (alpha 0.07); the moon touched the tag text (smaller, moved right).
- Cards, banners, the high-score table and tabs, the initials entry, the picker, the win count-up,
  mission line and banners, popups, touch buttons: all read well; the perf overlay is untouched.
  The chosen tab or button keeps the accent fill with white text.

**Colour audit** (`src/render.ts`, `src/render/**/*.ts`, `src/symbols.ts`; occurrences of a
literal, `WHITE` or `palette.dark/light/coat`): 173 before, 128 after, so about 45 moved to theme
roles. Kept, with a comment saying why: the pony art in `src/symbols.ts` (26 literals and a header
note), the gloss and sparks of the pastel parts (`WHITE` in `kit.ts`, the bumpers, targets,
flippers, plunger, gate, ball, toys and specials: one note at `WHITE` in `src/render/kit.ts` and
one before the slingshots), the gold star, the wooden door and the dark doorway, Gale's sky-blue
domes, the pearly ball, the celebration pink and white text on accent buttons. Outside the
renderer: `src/perf-overlay.ts` (left alone, marked), `PAGE_BAR` in `src/main.ts` and the CSS in
`index.html` (the page palette, one per mode).

**Performance** (`node scripts/perf.mjs --rates 4`, nothing else running, same session; wave 3
merge: 51.2 fps, 51.5 / 70.2 ms)

| Build | fps | update ms | draw ms avg / p95 | input delay ms avg / p95 | taps moved / sent |
| --- | --- | --- | --- | --- | --- |
| `main` (`77ccd11`), light | 52.0 | 0.7 | 2.2 / 3.9 | 50.3 / 66.2 | 102 / 102 |
| 4a, light (run 1) | 46.6 | 0.9 | 2.7 / 4.4 | 53.8 / 75.0 | 101 / 101 |
| 4a, light (run 2) | 50.9 | 0.8 | 2.3 / 3.8 | 50.9 / 71.3 | 101 / 101 |
| 4a, dark (`--dark`) | 51.3 | 0.8 | 2.3 / 3.7 | 52.0 / 67.7 | 101 / 101 |

Per level, 4a dark: 54.5, 52.8, 48.9, 49.6, 57.5, 44.6 fps; 4a light run 2: 55.7, 53.6, 50.3,
49.9, 52.2, 43.6. Two runs of the same light build differ by more (46.6 / 50.9) than any two
builds, so no cost of dark mode is measurable. The canvas calls agree: dark has the same gradients
and blurs as light and a few calls fewer, the moon being simpler than the sun (`perf:check`
asserts it). Nothing was added per frame: the night look is in the cached backdrop and the
theme's colours. The open regression from 3a's glows (Nova, still the slowest at about 44 fps) was
left alone, as decided.

**Departures from the issue text**
- `outline` in dark mode is a deep dark tint, not the palette's light colour: every use of it is
  an edge or a cast shadow (walls, `dropShadow`, the dim behind cards, the ball's contact shadow),
  which must stay dark at night. Text uses `text`, as before.
- No `cardText` role: text on cards is `text` in both modes (its contrast on `card` is tested).
  No `pageTop` / `pageBottom` roles and no CSS variables: the page gradient never followed the
  level, so `index.html` has a light and a dark gradient chosen by the `html.dark` class, which the
  inline script and `src/main.ts` set. Roles beyond the list: `cabinet`, `hudBottom`, `clouds`,
  `groove`, `plastic`, `mode`.
- Contrast test: the parts (walls, bumpers, targets, rollovers, paddles, ball) are held to 3 only
  in dark mode. Light mode is pastel on pastel by design and must not change (the ball is about
  1.3 on its table), so it cannot meet it. Text passes 4.5 in both modes.
- The backdrop brightness test estimates the average from the backdrop's big fills (playfield
  gradient, cabinet, HUD, by area), because the stub canvas has no pixels.
- The light-mode snapshot hashes whole frames (backdrop, glass, sprites, frame), not only the
  backdrop, and leaves the new sun icon out.
- Existing tests changed: `src/touch.test.ts` "gives the same zone as before for a grid of points"
  also leaves out the new `colorMode` zone (as it did `mute`); `src/perf-budget.test.ts`'s
  `frameCount` helper takes an optional mode (its existing assertions are unchanged).
- Shared files beyond one line: `src/render.ts` (the colour substitutions and the mode parameter
  of the draw function), `src/render/kit.ts` (text halo, card face, bar track), `src/main.ts`
  (about 25 lines: the setting, the page and the toggle), `src/dev.ts` (the `devColorMode` holder
  besides its entry), `src/storage.ts` (two functions besides the key), `src/render/ramps.ts` (the
  rails sprite also keys on the theme).

**Open points**
- A popup made just before a switch keeps the colour it was made with until it fades (at most
  about 2 s).
- The overlapping "SKILL SHOT!" and "MULTIBALL" banners (wave 3 open point) look the same in both
  modes.
- Nobody has seen the dark mode on a real phone, nor the phone's browser bar taking the
  `theme-color`. In headless Chromium (emulated `prefers-color-scheme`): with nothing saved the
  page, canvas and `theme-color` follow a live change of the device setting both ways; `L` on the
  start card switches and saves, and from then on device changes and a reload keep the choice; a
  mouse click on the icon switches back.
- 5a: check new drawing in both modes; take colours from the theme roles above.
