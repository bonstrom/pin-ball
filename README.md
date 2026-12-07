# Neon Pinball

A 2D browser pinball game with a charged, aimable bullet. Vite + TypeScript + Matter.js.

## Run

```sh
npm install
npm run dev      # then open the printed http://localhost:5173
```

Other scripts: `npm test` (rules and headless physics checks), `npm run build` (static site in `dist/`),
`npx vite preview` (serve that build).

## Controls

| Key   | Action                                                   |
| ----- | -------------------------------------------------------- |
| ← / → | Left / right paddle                                      |
| ↓     | Hold to pull the plunger, release to launch              |
| Space | With a full meter: hold to aim (← / →), release to fire  |
| P     | Pause / resume                                           |
| Enter | New game after game over                                 |

## Rules

- 3 balls per game. The high score is kept in your browser.
- Bumper 100, slingshot 10, drop target 250, whole bank 1000, rollover lane 50.
- Points scored **by the ball** fill the charge meter (full at 1000).
- A bullet scores like the ball and can knock the ball around. It passes through the paddles.

Tune points, speeds and forces in `src/config.ts`; table geometry is in `src/table.ts`.
