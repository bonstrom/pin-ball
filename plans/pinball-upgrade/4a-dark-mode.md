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

Status: Not started   <!-- Not started | In progress | Complete -->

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
- [ ] New pure module `src/color-mode.ts`: `type ColorMode = 'light' | 'dark'`,
      `parseColorMode(value)` (unknown gives `null` = follow the device), `resolveMode(saved,
      deviceIsDark)`, `toggle(mode)`.
- [ ] `src/storage.ts`: `loadColorMode` / `saveColorMode` under key `pinball.colorMode`,
      tolerant of missing or bad values.
- [ ] `src/theme.ts`: `themeFor(level, mode)`. Extend `Theme` with the roles the renderer
      needs but writes by hand today: `shadow` (replaces `rgba(palette.dark, a)` shading),
      `highlight` (replaces `WHITE` gloss), `card` and `cardText` (pause, game-over, win and
      start cards), `stone` (door frame), `pageTop` / `pageBottom` (the page behind the table).
      Dark values: `bgTop` / `bgBottom` are the palette's `dark` mixed towards `#0d0b1a`
      (about 0.55 and 0.75), `text` and `outline` come from the palette's `light`, `hud` is a
      dark tint, shadows go darker than the background and highlights are dimmed; `walls`,
      `bumper`, `target`, `rollover`, `paddle`, `accent`, `magic` stay as in light mode,
      lightened slightly only where the contrast test below fails.
- [ ] Audit every colour literal and every `palette.dark` / `palette.light` / `WHITE` use in
      `src/render.ts`, `src/render/*.ts` and `src/symbols.ts` (list them with
      `grep -nE "#[0-9a-fA-F]{3,8}\b|rgba?\(|palette\.(dark|light)|WHITE" src/render.ts src/render/*.ts src/symbols.ts`).
      Each one either moves to a `Theme` role, or stays because it is part of an object that
      keeps its colours in both modes (pony coats and manes, bumper art, the ball); mark the
      kept ones with a short comment naming the reason. Record the counts (moved / kept) in the
      Phase Summary.
- [ ] Renderer: the backdrop and anything else cached per level is rebuilt when the mode
      changes, the same way it is rebuilt on a level change. A mode change costs one rebuild,
      not one per frame.
- [ ] `index.html` / page: the gradient behind the table gets a dark twin. Set it from the
      theme (CSS variables on `<html>` written by `src/main.ts`), and set
      `<meta name="theme-color">` and `color-scheme` to match, so the phone's browser bars
      follow. To avoid a white flash, a tiny inline script in `index.html` reads
      `pinball.colorMode` and the device setting and sets the class before first paint.
- [ ] `src/input.ts` and `src/main.ts`: `KeyL` toggles and saves (one entry in the shortcut
      list, so it does nothing while initials are typed). Listen to the
      `prefers-color-scheme` media query and follow it while nothing is saved.
- [ ] `src/touch.ts`: a `colorMode` tap zone on the icon, reported like `mute`, taking
      precedence over the pause zone there.
- [ ] `src/render/color-mode.ts` (hud hook): a small sun (light) or moon (dark) icon in the
      top bar next to the mute icon, in the slot issue 0a reserved; check the top bar still fits on a phone-width
      canvas with the difficulty tag (issue 2b) and both icons.
- [ ] Cards and overlays in dark mode: start card with the difficulty picker, pause,
      game-over and win cards, high-score table and tabs, initials entry, win-bonus count-up,
      mission line and banners, combo and skill-shot popups, end-of-ball count-up. The chosen
      tab or button stays clearly different from the others.
- [ ] Pony specials and toys in dark mode: Gale's wind streaks, Crystal's prism light, Nova's
      magnet, Confetti's balloon, butterflies, the falling apple, ramps and rails (a rail over
      the table must still read as raised), spinners, saucers, the magic sparkle and its trail.
- [ ] Dev setting in `src/dev.ts`: `?mode=light|dark` forces a mode without saving it.
- [ ] README: controls table gets `L` (light / dark) and the icon; one line on following the
      device setting.
- [ ] Tests:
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

### Phase Summary
_(write when phase completes)_
