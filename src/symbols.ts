/**
 * Original pony-inspired symbols drawn as vector shapes. Each is centred on (0, 0) and fits a
 * circle of radius `size` before `drawSymbol` translates it into place.
 *
 * Their colours are the pony art (butterfly wings, apples, balloons, gems, bolts, stars, clouds):
 * the same in light and dark mode, so each literal is marked `// mode-independent` (issue 4a).
 * The table dims the clouds by night through `theme.clouds`.
 */
import type { PonySymbol } from './levels';

export type SymbolKind = PonySymbol | 'flower' | 'heart' | 'sparkle' | 'cloud';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

function ellipse(c: Ctx, x: number, y: number, rx: number, ry: number, rotation = 0) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rotation, 0, TAU);
  c.fill();
}

export function heartPath(c: Ctx, s: number) {
  c.beginPath();
  c.moveTo(0, s * 0.85);
  c.bezierCurveTo(-s * 1.25, 0, -s * 0.75, -s * 0.95, 0, -s * 0.4);
  c.bezierCurveTo(s * 0.75, -s * 0.95, s * 1.25, 0, 0, s * 0.85);
  c.closePath();
}

/** A star with `points` tips; `inner` is the inner radius as a fraction of the outer. */
export function starPath(c: Ctx, s: number, points: number, inner: number, rotation = -Math.PI / 2) {
  c.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 ? s * inner : s;
    const a = rotation + (i * Math.PI) / points;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
  c.closePath();
}

/** Four-point twinkle with concave sides. */
export function sparklePath(c: Ctx, s: number) {
  c.beginPath();
  c.moveTo(0, -s);
  c.quadraticCurveTo(0, 0, s, 0);
  c.quadraticCurveTo(0, 0, 0, s);
  c.quadraticCurveTo(0, 0, -s, 0);
  c.quadraticCurveTo(0, 0, 0, -s);
  c.closePath();
}

function cloud(c: Ctx, s: number, fill: string) {
  c.fillStyle = fill;
  ellipse(c, -s * 0.45, s * 0.1, s * 0.42, s * 0.34);
  ellipse(c, s * 0.45, s * 0.12, s * 0.4, s * 0.32);
  ellipse(c, -s * 0.05, -s * 0.15, s * 0.5, s * 0.45);
  ellipse(c, 0, s * 0.22, s * 0.8, s * 0.28);
}

const DRAW: Record<SymbolKind, (c: Ctx, s: number) => void> = {
  butterfly(c, s) {
    const wing = (side: number) => {
      c.fillStyle = '#ff9fcf'; // mode-independent
      ellipse(c, side * s * 0.45, -s * 0.3, s * 0.5, s * 0.36, side * -0.5);
      c.fillStyle = '#8fd3ff'; // mode-independent
      ellipse(c, side * s * 0.35, s * 0.35, s * 0.32, s * 0.26, side * 0.5);
      c.fillStyle = 'rgba(255,255,255,0.75)'; // mode-independent
      ellipse(c, side * s * 0.5, -s * 0.35, s * 0.16, s * 0.12, side * -0.5);
    };
    wing(-1);
    wing(1);
    c.fillStyle = '#7a5a3a'; // mode-independent
    ellipse(c, 0, 0, s * 0.09, s * 0.55);
    c.strokeStyle = '#7a5a3a'; // mode-independent
    c.lineWidth = Math.max(1, s * 0.06);
    c.beginPath();
    c.moveTo(0, -s * 0.5);
    c.quadraticCurveTo(-s * 0.1, -s * 0.85, -s * 0.3, -s * 0.9);
    c.moveTo(0, -s * 0.5);
    c.quadraticCurveTo(s * 0.1, -s * 0.85, s * 0.3, -s * 0.9);
    c.stroke();
  },
  apple(c, s) {
    c.fillStyle = '#e8434c'; // mode-independent
    ellipse(c, -s * 0.3, s * 0.1, s * 0.5, s * 0.62);
    ellipse(c, s * 0.3, s * 0.1, s * 0.5, s * 0.62);
    c.fillStyle = 'rgba(255,255,255,0.55)'; // mode-independent
    ellipse(c, -s * 0.4, -s * 0.15, s * 0.12, s * 0.2, 0.4);
    c.strokeStyle = '#6b4226'; // mode-independent
    c.lineWidth = Math.max(1, s * 0.1);
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(0, -s * 0.4);
    c.quadraticCurveTo(s * 0.05, -s * 0.7, -s * 0.05, -s * 0.85);
    c.stroke();
    c.fillStyle = '#62bc4d'; // mode-independent
    ellipse(c, s * 0.28, -s * 0.7, s * 0.28, s * 0.13, -0.5);
  },
  balloon(c, s) {
    const one = (x: number, y: number, r: number, fill: string) => {
      c.strokeStyle = 'rgba(90,90,120,0.6)'; // mode-independent
      c.lineWidth = Math.max(0.8, s * 0.04);
      c.beginPath();
      c.moveTo(x, y + r * 1.15);
      c.quadraticCurveTo(x + r * 0.3, y + r * 1.8, 0, s * 0.95);
      c.stroke();
      c.fillStyle = fill;
      ellipse(c, x, y, r * 0.85, r);
      c.fillStyle = 'rgba(255,255,255,0.6)'; // mode-independent
      ellipse(c, x - r * 0.3, y - r * 0.35, r * 0.18, r * 0.28, 0.4);
    };
    one(-s * 0.45, -s * 0.2, s * 0.38, '#4fc3f7'); // mode-independent
    one(s * 0.45, -s * 0.15, s * 0.38, '#4fc3f7'); // mode-independent
    one(0, -s * 0.45, s * 0.42, '#ffe066'); // mode-independent
  },
  diamond(c, s) {
    const top = -s * 0.55;
    const mid = -s * 0.15;
    c.fillStyle = '#7fd8f7'; // mode-independent
    c.beginPath();
    c.moveTo(-s * 0.5, top);
    c.lineTo(s * 0.5, top);
    c.lineTo(s * 0.85, mid);
    c.lineTo(0, s * 0.85);
    c.lineTo(-s * 0.85, mid);
    c.closePath();
    c.fill();
    c.fillStyle = '#c9f1ff'; // mode-independent
    c.beginPath();
    c.moveTo(-s * 0.5, top);
    c.lineTo(s * 0.5, top);
    c.lineTo(s * 0.25, mid);
    c.lineTo(-s * 0.25, mid);
    c.closePath();
    c.fill();
    c.strokeStyle = 'rgba(40,90,140,0.55)'; // mode-independent
    c.lineWidth = Math.max(0.8, s * 0.05);
    c.beginPath();
    c.moveTo(-s * 0.85, mid);
    c.lineTo(s * 0.85, mid);
    c.moveTo(-s * 0.25, mid);
    c.lineTo(0, s * 0.85);
    c.lineTo(s * 0.25, mid);
    c.stroke();
  },
  bolt(c, s) {
    cloud(c, s * 0.75, '#ffffff'); // mode-independent
    const bolt = (dx: number, color: string) => {
      c.strokeStyle = color;
      c.lineWidth = Math.max(1.2, s * 0.13);
      c.lineJoin = 'round';
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(dx - s * 0.05, s * 0.2);
      c.lineTo(dx - s * 0.25, s * 0.55);
      c.lineTo(dx + s * 0.05, s * 0.5);
      c.lineTo(dx - s * 0.15, s * 0.95);
      c.stroke();
    };
    bolt(-s * 0.12, '#ee4144'); // mode-independent
    bolt(0, '#fdd835'); // mode-independent
    bolt(s * 0.12, '#1e98d3'); // mode-independent
  },
  star(c, s) {
    c.fillStyle = '#ed4a9b'; // mode-independent
    starPath(c, s * 0.85, 6, 0.5);
    c.fill();
    c.fillStyle = '#ffffff'; // mode-independent
    starPath(c, s * 0.3, 6, 0.5);
    c.fill();
    for (const [x, y, r] of [
      [-0.75, -0.75, 0.22],
      [0.8, -0.6, 0.18],
      [0.7, 0.8, 0.2],
      [-0.8, 0.7, 0.16],
    ] as const) {
      c.save();
      c.translate(x * s, y * s);
      sparklePath(c, r * s);
      c.fill();
      c.restore();
    }
  },
  flower(c, s) {
    c.fillStyle = '#ffb8d9'; // mode-independent
    for (let i = 0; i < 5; i++) {
      const a = (i * TAU) / 5 - Math.PI / 2;
      ellipse(c, Math.cos(a) * s * 0.48, Math.sin(a) * s * 0.48, s * 0.42, s * 0.3, a);
    }
    c.fillStyle = '#ffe066'; // mode-independent
    ellipse(c, 0, 0, s * 0.3, s * 0.3);
  },
  heart(c, s) {
    heartPath(c, s);
    c.fill();
  },
  sparkle(c, s) {
    sparklePath(c, s);
    c.fill();
  },
  cloud(c, s) {
    cloud(c, s, '#ffffff'); // mode-independent
  },
};

/** Draws a symbol at (x, y). `heart` and `sparkle` use the current fillStyle; the rest bring their own colours. */
export function drawSymbol(c: Ctx, kind: SymbolKind, x: number, y: number, size: number, rotation = 0): void {
  c.save();
  c.translate(x, y);
  if (rotation) c.rotate(rotation);
  DRAW[kind](c, size);
  c.restore();
}
