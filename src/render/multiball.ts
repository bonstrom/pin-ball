/**
 * Multiball drawing (issue 1c): a "MULTIBALL ×2" banner in the popup slot when one starts, and a
 * small "×2" badge right of the score while it runs. The balls themselves are drawn by the core.
 */
import { MULTIBALL } from '../config';
import { multiballState } from '../multiball';
import { rgba } from '../theme';
import { HUD_SLOTS, POPUP_SLOT, type Drawing, type DrawHook } from './hooks';
import { WHITE } from './kit';

/** How long the banner shows, in game time (it waits while the game is paused). */
export const BANNER_MS = 2600;
const POP_MS = 220;
const FADE_MS = 500;

/** 0..1 opacity and the pop-in scale of the banner `age` ms after the start; null when not shown. */
export function bannerLook(age: number): { alpha: number; scale: number } | null {
  if (age < 0 || age >= BANNER_MS) return null;
  const alpha = Math.min(1, age / 120, (BANNER_MS - age) / FADE_MS);
  const t = Math.min(1, age / POP_MS);
  // Overshoots a little, then settles at 1.
  const scale = 0.6 + 0.4 * t + 0.12 * Math.sin(t * Math.PI);
  return { alpha, scale };
}

/**
 * The popup slot shows one banner at a time, and the multiball banner goes first: another banner
 * shown from `at` for `ms` (skill shot, combo) that would meet the multiball banner started at
 * `multiballStartedAt` starts when that one is gone. Returns its (possibly later) start time.
 */
export function afterMultiballBanner(at: number, ms: number, multiballStartedAt: number): number {
  const end = multiballStartedAt + BANNER_MS;
  return at < end && at + ms > multiballStartedAt ? end : at;
}

const banner: DrawHook = (c, { world, theme, kit, now }) => {
  const state = multiballState(world);
  if (!state.active) return;
  const look = bannerLook(world.time - state.startedAt);
  if (!look) return;
  const { x, y, w, h } = POPUP_SLOT;
  const cx = x + w / 2;
  const cy = y + h / 2;
  c.globalAlpha = look.alpha;
  c.translate(cx, cy);
  c.scale(look.scale, look.scale);

  // Narrower than the slot, so it stays clear of the drop targets on its right.
  const bw = 262;
  const bh = 92;
  kit.glow(c, theme.magic, 20, 0.8);
  c.fillStyle = rgba(theme.card, 0.92);
  c.beginPath();
  c.roundRect(-bw / 2, -bh / 2, bw, bh, 26);
  c.fill();
  kit.noGlow(c);
  c.strokeStyle = theme.accent;
  c.lineWidth = 4;
  c.stroke();

  const wobble = Math.sin(now / 90) * 0.04;
  c.save();
  c.rotate(wobble);
  c.fillStyle = theme.text;
  kit.text(c, 'MULTIBALL', 0, -12, 38, 'center', '900', 6);
  c.restore();
  c.fillStyle = theme.accent;
  kit.text(c, `×${MULTIBALL.multiplier} POINTS`, 0, 28, 18, 'center', '900', 4);
};

const badge: DrawHook = (c, { world, theme, kit, now }) => {
  if (!multiballState(world).active) return;
  const { x, y, w, h } = HUD_SLOTS.badge;
  c.globalAlpha = 0.8 + 0.2 * Math.sin(now / 160);
  c.fillStyle = theme.accent;
  c.beginPath();
  c.roundRect(x, y, w, h, h / 2);
  c.fill();
  c.fillStyle = WHITE; // on the accent badge, both modes
  kit.text(c, `×${MULTIBALL.multiplier}`, x + w / 2, y + h / 2 + 0.5, 11, 'center', '900');
};

export const multiballDrawing: Drawing = { overBall: banner, hud: badge };
