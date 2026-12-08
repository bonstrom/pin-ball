/**
 * The shared drawing helpers (the `Kit` of `src/render/hooks.ts`), used by the core renderer and by
 * every draw hook through `frame.kit`. They depend on the canvas scale (glows and shadows ignore
 * the canvas transform), on the current level's theme, and, for `popup` and `burst`, on the
 * renderer's effect lists; `createKit` is handed all three.
 */
import { PHYSICS, TABLE } from '../config';
import { drawSymbol } from '../symbols';
import type { Point } from '../table';
import { mix, rgba, type Theme } from '../theme';
import type { CardLine, Kit } from './hooks';

export const TAU = Math.PI * 2;
export const FONT = `"Trebuchet MS", "Nunito", "Segoe UI Rounded", "Comic Sans MS", system-ui, sans-serif`;
/** The gloss of the pastel parts (walls, bumpers, the ball, sparks): the same in both modes. */
export const WHITE = '#ffffff'; // mode-independent

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  shape: 'dot' | 'sparkle' | 'heart';
  /** Falls under gravity (sparks) or floats (door magic). */
  falls: boolean;
}

export interface Popup {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  max: number;
  size: number;
}

/** The renderer's effect lists: `burst` adds particles and `popup` adds popups; the renderer moves and draws them. */
export interface Effects {
  particles: Particle[];
  popups: Popup[];
}

/**
 * `getScale`: canvas pixels per table pixel right now. `getTheme`: the current level's theme.
 * `effects`: where `burst` and `popup` put what they make.
 */
export function createKit(getScale: () => number, getTheme: () => Theme, effects: Effects): Kit {
  /** A soft pastel glow behind whatever is drawn next. */
  const glow: Kit['glow'] = (c, color, blur = 12, alpha = 0.7) => {
    c.strokeStyle = color;
    c.fillStyle = color;
    c.shadowColor = rgba(color, alpha);
    // shadowBlur and shadow offsets ignore the canvas transform.
    c.shadowBlur = blur * getScale();
    c.shadowOffsetX = 0;
    c.shadowOffsetY = 0;
  };

  const noGlow: Kit['noGlow'] = (c) => {
    c.shadowBlur = 0;
    c.shadowOffsetX = 0;
    c.shadowOffsetY = 0;
    c.shadowColor = 'transparent';
  };

  /**
   * The next shape casts a soft shadow down and to the right: the light comes from the top-left.
   * `height` is how far the object stands off the table.
   */
  const dropShadow: Kit['dropShadow'] = (c, height, alpha = 0.3) => {
    const scale = getScale();
    c.shadowColor = rgba(getTheme().outline, alpha);
    c.shadowBlur = height * 1.4 * scale;
    c.shadowOffsetX = height * 0.6 * scale;
    c.shadowOffsetY = height * scale;
  };

  const line: Kit['line'] = (c, a, b, width) => {
    c.lineWidth = width;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(b.x, b.y);
    c.stroke();
  };

  const circle: Kit['circle'] = (c, x, y, r, fill = true) => {
    c.beginPath();
    c.arc(x, y, Math.max(0, r), 0, TAU);
    if (fill) c.fill();
    else c.stroke();
  };

  /** Text with an optional soft outline (`theme.textHalo`: white by day), so it reads on the table. */
  const text: Kit['text'] = (c, value, x, y, size, align = 'center', weight = '700', outline = 0) => {
    c.font = `${weight} ${size}px ${FONT}`;
    c.textAlign = align;
    c.textBaseline = 'middle';
    if (outline > 0) {
      const fill = c.fillStyle;
      c.lineJoin = 'round';
      c.lineWidth = outline;
      c.strokeStyle = rgba(getTheme().textHalo, 0.9);
      c.strokeText(value, x, y);
      c.fillStyle = fill;
    }
    c.fillText(value, x, y);
  };

  /**
   * A raised, rounded candy-stick wall along a polyline: cast shadow, outline, coloured body,
   * then a lit upper-left edge and a shaded lower-right edge.
   */
  const candyPath: Kit['candyPath'] = (c, points, width, color) => {
    const theme = getTheme();
    // One path per polyline, so translucent layers don't double up at the joints.
    const path = (dx = 0, dy = 0) => {
      c.beginPath();
      c.moveTo(points[0]!.x + dx, points[0]!.y + dy);
      for (const p of points.slice(1)) c.lineTo(p.x + dx, p.y + dy);
    };
    c.lineCap = 'round';
    c.lineJoin = 'round';
    path();
    dropShadow(c, width > 10 ? 6 : 4.5);
    c.strokeStyle = mix(theme.outline, color, 0.35);
    c.lineWidth = width + 3;
    c.stroke();
    noGlow(c);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
    // Bevel: both bands stay inside the body (offset + half their width < width / 2).
    const o = width * 0.16;
    path(o, o);
    c.strokeStyle = rgba(mix(color, theme.outline, 0.5), 0.45);
    c.lineWidth = width * 0.3;
    c.stroke();
    path(-o, -o);
    c.strokeStyle = 'rgba(255, 255, 255, 0.75)'; // mode-independent: the wall's own gloss
    c.lineWidth = Math.max(1.2, width * 0.26);
    c.stroke();
  };

  const bar: Kit['bar'] = (c, x, y, w, h, k, colors, pulse = 0) => {
    const theme = getTheme();
    c.fillStyle = rgba(theme.groove, 0.14);
    c.beginPath();
    c.roundRect(x, y, w, h, h / 2);
    c.fill();
    if (k > 0) {
      const g = c.createLinearGradient(x, 0, x + w, 0);
      colors.forEach((color, i) => g.addColorStop(colors.length === 1 ? 0 : i / (colors.length - 1), color));
      if (pulse > 0) glow(c, colors[colors.length - 1]!, 6 + 8 * pulse, 0.8);
      c.fillStyle = g;
      c.beginPath();
      c.roundRect(x, y, Math.max(h, w * Math.min(1, k)), h, h / 2);
      c.fill();
      noGlow(c);
      c.fillStyle = rgba(WHITE, 0.5);
      c.fillRect(x + h / 2, y + 1.5, Math.max(0, w * Math.min(1, k) - h), 1.5);
    }
    c.strokeStyle = rgba(theme.groove, 0.35);
    c.lineWidth = 1;
    c.beginPath();
    c.roundRect(x, y, w, h, h / 2);
    c.stroke();
  };

  /** A rounded card in the middle of the table. Lines are [text, size, weight, colour]. */
  const card: Kit['card'] = (c, lines: CardLine[], symbol, now, alpha = 1) => {
    const theme = getTheme();
    c.globalAlpha = alpha;
    c.fillStyle = rgba(theme.outline, 0.35);
    c.fillRect(0, 0, TABLE.width, TABLE.height);

    const cw = 420;
    const ch = 70 + lines.reduce((sum, [, size]) => sum + size * 1.6, 0) + (symbol ? 60 : 0);
    const cx = TABLE.centerX - cw / 2;
    const cy = 430 - ch / 2;
    glow(c, theme.accent, 24, 0.6);
    c.fillStyle = rgba(theme.card, 0.95);
    c.beginPath();
    c.roundRect(cx, cy, cw, ch, 22);
    c.fill();
    noGlow(c);
    const border = c.createLinearGradient(cx, 0, cx + cw, 0);
    theme.walls.forEach((w, i) => border.addColorStop(i / Math.max(1, theme.walls.length - 1), w));
    c.strokeStyle = border;
    c.lineWidth = 5;
    c.stroke();

    let y = cy + 36;
    if (symbol) {
      drawSymbol(c, symbol, TABLE.centerX, y + 16, 30, Math.sin(now / 300) * 0.1);
      y += 60;
    }
    for (const [value, size, weight, color] of lines) {
      y += size * 0.8;
      c.fillStyle = color;
      text(c, value, TABLE.centerX, y, size, 'center', weight, 0);
      y += size * 0.8;
    }
    // A few hearts around the card.
    for (let i = 0; i < 6; i++) {
      const a = now / 1200 + (i * TAU) / 6;
      c.fillStyle = rgba(theme.walls[i % theme.walls.length]!, 0.8);
      drawSymbol(c, i % 2 ? 'heart' : 'sparkle', TABLE.centerX + Math.cos(a) * (cw / 2 + 4), 430 + Math.sin(a) * (ch / 2 + 4), 7);
    }
    c.globalAlpha = 1;
  };

  const popup: Kit['popup'] = (x, y, value, color, size = 18, max = 900) => {
    effects.popups.push({ x, y, text: value, color, life: max, max, size });
  };

  const burst: Kit['burst'] = (x, y, color, count, speed) => {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const v = speed * (0.35 + Math.random() * 0.65);
      const max = 350 + Math.random() * 400;
      const roll = Math.random();
      effects.particles.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: max,
        max,
        size: 1.5 + Math.random() * 2.5,
        color: roll < 0.3 ? WHITE : color,
        shape: roll < 0.5 ? 'sparkle' : roll < 0.65 ? 'heart' : 'dot',
        falls: true,
      });
    }
  };

  const drawTrail = (c: CanvasRenderingContext2D, points: Point[], radius: number, color: string) => {
    points.forEach((p, i) => {
      const k = (i + 1) / points.length;
      c.fillStyle = rgba(color, 0.3 * k * k);
      circle(c, p.x, p.y, radius * (0.35 + 0.65 * k));
    });
  };

  /** The pearly ball with its trail. `scale` and `lift` let an upper-layer ball look raised. */
  const drawBall: Kit['drawBall'] = (c, ball, { now, trail, scale: size = 1, lift = 6 }) => {
    const theme = getTheme();
    const { x, y } = ball.body.position;
    const r = PHYSICS.ballRadius * size;
    if (trail) drawTrail(c, trail, r, theme.magic);

    // Contact shadow right under the ball, and a softer one cast down-right.
    const contact = c.createRadialGradient(x + 2, y + 4, 1, x + 2, y + 4, r * 1.1);
    contact.addColorStop(0, rgba(theme.outline, 0.4));
    contact.addColorStop(1, rgba(theme.outline, 0));
    c.fillStyle = contact;
    circle(c, x + 2, y + 4, r * 1.1);

    // Pearly ball, lit from the top-left, with the table's colour reflected underneath.
    dropShadow(c, lift, 0.35);
    const g = c.createRadialGradient(x - r * 0.35, y - r * 0.45, r * 0.1, x, y, r);
    g.addColorStop(0, WHITE);
    // mode-independent: the pearly ball looks the same in both modes.
    g.addColorStop(0.5, '#f3eefc'); // mode-independent
    g.addColorStop(0.85, '#c9c2de'); // mode-independent
    g.addColorStop(1, '#a39cbd'); // mode-independent
    c.fillStyle = g;
    circle(c, x, y, r);
    noGlow(c);
    c.strokeStyle = rgba(mix(theme.bgBottom, theme.accent, 0.3), 0.7);
    c.lineWidth = 2.5;
    c.beginPath();
    c.arc(x, y, r - 1.5, Math.PI * 0.15, Math.PI * 0.85);
    c.stroke();
    c.lineWidth = 2;
    theme.walls.slice(0, 3).forEach((w, i) => {
      const a = now / 700 + (i * TAU) / 3;
      c.strokeStyle = rgba(w, 0.55);
      c.beginPath();
      c.arc(x, y, r - 2, a, a + 0.9);
      c.stroke();
    });
    c.strokeStyle = rgba(theme.outline, 0.45);
    c.lineWidth = 1;
    circle(c, x, y, r, false);
    c.fillStyle = rgba(WHITE, 0.95);
    circle(c, x - r * 0.38, y - r * 0.42, r * 0.22);
  };

  return { glow, noGlow, dropShadow, line, circle, text, candyPath, bar, card, popup, burst, drawBall };
}
