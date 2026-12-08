/**
 * The light / dark switch in the HUD's `mode` slot (issue 4a), left of the mute icon: a sun in
 * light mode, a moon in dark mode. `L` or a tap on it switches (see `src/main.ts`); the tap zone is
 * `colorMode` in `src/touch.ts`.
 */
import { TAU } from './kit';
import { HUD_SLOTS, type Drawing, type DrawHook } from './hooks';

const { x, y, w, h } = HUD_SLOTS.mode;
/** The moon's disc, the disc cut out of it, and how far apart their centres are. */
const MOON = { R: 7.5, r: 6, d: 5 };

const drawModeIcon: DrawHook = (c, { theme, kit }) => {
  // A little right of the slot's centre, to keep clear of the difficulty tag's text.
  const cx = x + w / 2 + 2;
  const cy = y + h / 2;
  c.fillStyle = theme.text;
  c.strokeStyle = theme.text;
  if (theme.mode === 'light') {
    // A sun: a disc and eight short rays.
    kit.circle(c, cx, cy, 3.6);
    c.lineWidth = 1.8;
    c.lineCap = 'round';
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * TAU) / 8;
      c.moveTo(cx + Math.cos(a) * 5.9, cy + Math.sin(a) * 5.9);
      c.lineTo(cx + Math.cos(a) * 8, cy + Math.sin(a) * 8);
    }
    c.stroke();
  } else {
    // A crescent moon: a disc of radius R with a disc of radius r, d away towards the upper
    // right (angle phi), cut out of it. The outline runs along the big disc away from the cut, then
    // back along the cut's edge, between the two points where the circles cross.
    const phi = -Math.PI / 4;
    const a1 = Math.acos((MOON.d ** 2 + MOON.R ** 2 - MOON.r ** 2) / (2 * MOON.d * MOON.R));
    const a2 = Math.PI - Math.acos((MOON.d ** 2 + MOON.r ** 2 - MOON.R ** 2) / (2 * MOON.d * MOON.r));
    c.beginPath();
    c.arc(cx, cy, MOON.R, phi + a1, phi + TAU - a1);
    c.arc(cx + Math.cos(phi) * MOON.d, cy + Math.sin(phi) * MOON.d, MOON.r, phi - a2, phi + a2, true);
    c.closePath();
    c.fill();
  }
};

export const colorModeDrawing: Drawing = { hud: drawModeIcon };
