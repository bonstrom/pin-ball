/** The mute icon in the HUD's `mute` slot: a music note, crossed out when all sound is muted. */
import { isMasterMuted } from '../sound';
import { rgba } from '../theme';
import { HUD_SLOTS, type Drawing, type DrawHook } from './hooks';

const { x, y, w, h } = HUD_SLOTS.mute;

const drawMuteIcon: DrawHook = (c, { theme, kit }) => {
  const muted = isMasterMuted();
  const color = muted ? rgba(theme.text, 0.45) : theme.text;
  const cx = x + w / 2;
  const cy = y + h / 2;
  c.fillStyle = color;
  c.strokeStyle = color;
  c.lineJoin = 'round';
  // A beamed pair of eighth notes.
  kit.circle(c, cx - 5, cy + 5, 3);
  kit.circle(c, cx + 5, cy + 3, 3);
  kit.line(c, { x: cx - 2.4, y: cy + 4.5 }, { x: cx - 2.4, y: cy - 6 }, 1.8);
  kit.line(c, { x: cx + 7.6, y: cy + 2.5 }, { x: cx + 7.6, y: cy - 8 }, 1.8);
  kit.line(c, { x: cx - 2.4, y: cy - 6 }, { x: cx + 7.6, y: cy - 8 }, 2.6);
  if (muted) {
    // The slash, with a halo so it reads over the notes.
    c.strokeStyle = rgba(theme.hud, 0.9);
    kit.line(c, { x: x + 1, y: y + h - 1 }, { x: x + w - 1, y: y + 1 }, 5);
    c.strokeStyle = theme.accent;
    kit.line(c, { x: x + 1, y: y + h - 1 }, { x: x + w - 1, y: y + 1 }, 2.2);
  }
};

export const muteDrawing: Drawing = { hud: drawMuteIcon };
