import { isFull } from './charge';
import { AIM, BULLET, FLIPPER, PHYSICS, PLUNGER, POINTS, TABLE } from './config';
import type { Flipper } from './flippers';
import { LEVELS } from './levels';
import { drawSymbol, starPath, type SymbolKind } from './symbols';
import { DOOR, type Point, type Table } from './table';
import { BUMPER_SYMBOL, mix, rgba, themeFor, type Theme } from './theme';
import { TRANSITION_MS, type World } from './world';

const VIEW_HEIGHT = TABLE.height + TABLE.hudHeight;
const TAU = Math.PI * 2;
const FONT = `"Trebuchet MS", "Nunito", "Segoe UI Rounded", "Comic Sans MS", system-ui, sans-serif`;
const WHITE = '#ffffff';
/** How long the door leaves take to swing open. */
const DOOR_SWING_MS = 600;

/** Calls `update` at a fixed 60 Hz and `draw` once per animation frame. */
export function startLoop(update: () => void, draw: () => void): void {
  let last = performance.now();
  let pending = 0;
  const frame = (now: number) => {
    // Cap the backlog so returning to a hidden tab doesn't fast-forward the game.
    pending += Math.min(100, now - last);
    last = now;
    while (pending >= PHYSICS.stepMs) {
      update();
      pending -= PHYSICS.stepMs;
    }
    draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

interface Particle {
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

interface Popup {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  max: number;
  size: number;
}

/** Things that can be hit, keyed by body label: where to put sparks and what they're worth. */
interface Hittable {
  x: number;
  y: number;
  color: string;
  points: number;
}

/** Cheap deterministic random numbers, so backdrop decorations don't move on resize. */
function seeded(seed: number) {
  let s = seed * 9301 + 49297;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

export function createRenderer(canvas: HTMLCanvasElement): (world: World) => void {
  const ctx = canvas.getContext('2d')!;
  // Everything that never changes on a table (playfield art, walls, HUD panel) is drawn once.
  const backdrop = document.createElement('canvas');
  let scale = 1;
  let backdropFor: Table | null = null;
  let theme: Theme = themeFor(LEVELS[0]!);

  const resize = () => {
    scale = Math.min(window.innerWidth / TABLE.width, window.innerHeight / VIEW_HEIGHT);
    const dpr = window.devicePixelRatio || 1;
    canvas.style.width = `${TABLE.width * scale}px`;
    canvas.style.height = `${VIEW_HEIGHT * scale}px`;
    canvas.width = Math.round(TABLE.width * scale * dpr);
    canvas.height = Math.round(VIEW_HEIGHT * scale * dpr);
    backdrop.width = canvas.width;
    backdrop.height = canvas.height;
    scale *= dpr;
    backdropFor = null;
  };
  window.addEventListener('resize', resize);
  resize();

  // ---------- drawing helpers (all take the context so they work on the backdrop too) ----------

  /** A soft pastel glow behind whatever is drawn next. */
  const glow = (c: CanvasRenderingContext2D, color: string, blur = 12, alpha = 0.7) => {
    c.strokeStyle = color;
    c.fillStyle = color;
    c.shadowColor = rgba(color, alpha);
    // shadowBlur ignores the canvas transform.
    c.shadowBlur = blur * scale;
  };

  const noGlow = (c: CanvasRenderingContext2D) => {
    c.shadowBlur = 0;
    c.shadowColor = 'transparent';
  };

  const line = (c: CanvasRenderingContext2D, a: Point, b: Point, width: number) => {
    c.lineWidth = width;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(b.x, b.y);
    c.stroke();
  };

  const circle = (c: CanvasRenderingContext2D, x: number, y: number, r: number, fill = true) => {
    c.beginPath();
    c.arc(x, y, Math.max(0, r), 0, TAU);
    if (fill) c.fill();
    else c.stroke();
  };

  /** Text with an optional soft white outline, so it reads on any pastel. */
  const text = (
    value: string,
    x: number,
    y: number,
    size: number,
    align: CanvasTextAlign = 'center',
    weight = '700',
    outline = 0,
  ) => {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    if (outline > 0) {
      const fill = ctx.fillStyle;
      ctx.lineJoin = 'round';
      ctx.lineWidth = outline;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.strokeText(value, x, y);
      ctx.fillStyle = fill;
    }
    ctx.fillText(value, x, y);
  };

  /** A rounded candy-stick wall along a polyline: soft outline, coloured body, white shine. */
  const candyPath = (c: CanvasRenderingContext2D, points: Point[], width: number, color: string) => {
    // One path per polyline, so translucent layers don't double up at the joints.
    c.beginPath();
    c.moveTo(points[0]!.x, points[0]!.y);
    for (const p of points.slice(1)) c.lineTo(p.x, p.y);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    glow(c, color, 8, 0.45);
    c.strokeStyle = rgba(theme.outline, 0.55);
    c.lineWidth = width + 3;
    c.stroke();
    noGlow(c);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
    c.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    c.lineWidth = Math.max(1.2, width * 0.25);
    c.stroke();
  };

  // ---------- static backdrop ----------

  const drawBackdrop = (world: World) => {
    const c = backdrop.getContext('2d')!;
    const { table } = world;
    const level = LEVELS[world.game.level]!;
    const { palette } = level;
    const rand = seeded(world.game.level + 1);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, backdrop.width, backdrop.height);
    c.setTransform(scale, 0, 0, scale, 0, 0);

    // Cabinet: the pony's coat with faint diagonal mane stripes.
    c.fillStyle = mix(palette.coat, palette.dark, 0.18);
    c.fillRect(0, 0, TABLE.width, VIEW_HEIGHT);
    c.save();
    c.lineWidth = 18;
    palette.mane.forEach((m, i) => {
      c.strokeStyle = rgba(m, 0.22);
      c.beginPath();
      for (let x = -VIEW_HEIGHT + i * 36; x < TABLE.width; x += palette.mane.length * 36) {
        c.moveTo(x, VIEW_HEIGHT);
        c.lineTo(x + VIEW_HEIGHT, 0);
      }
      c.stroke();
    });
    c.restore();

    // HUD panel.
    const hud = c.createLinearGradient(0, 0, 0, TABLE.hudHeight);
    hud.addColorStop(0, theme.hud);
    hud.addColorStop(1, mix(theme.hud, palette.coat, 0.35));
    c.fillStyle = hud;
    c.fillRect(0, 0, TABLE.width, TABLE.hudHeight);
    const edge = c.createLinearGradient(0, 0, TABLE.width, 0);
    palette.mane.forEach((m, i) => edge.addColorStop(i / Math.max(1, palette.mane.length - 1), m));
    c.fillStyle = edge;
    c.fillRect(0, TABLE.hudHeight - 3, TABLE.width, 3);

    c.translate(0, TABLE.hudHeight);

    // Playfield outline from the outer walls (the two thick polylines either side of the door).
    const outer = table.walls.filter((w) => w.width === 14);
    const field = new Path2D();
    outer.forEach((w, i) => {
      const prev = outer[i - 1];
      if (i === 0) field.moveTo(w.a.x, w.a.y);
      else if (prev!.b.x !== w.a.x || prev!.b.y !== w.a.y) field.lineTo(w.a.x, w.a.y);
      field.lineTo(w.b.x, w.b.y);
    });
    field.closePath();

    c.save();
    c.clip(field);

    const base = c.createLinearGradient(0, 0, 0, TABLE.height);
    base.addColorStop(0, theme.bgTop);
    base.addColorStop(1, theme.bgBottom);
    c.fillStyle = base;
    c.fillRect(0, 0, TABLE.width, TABLE.height);

    // Soft clouds and scattered hearts and sparkles.
    for (let i = 0; i < 7; i++) {
      c.globalAlpha = 0.55;
      drawSymbol(c, 'cloud', 40 + rand() * 480, 60 + rand() * 520, 26 + rand() * 22);
    }
    c.globalAlpha = 1;
    for (let i = 0; i < 26; i++) {
      const x = 30 + rand() * 500;
      const y = 40 + rand() * 600;
      c.fillStyle = rgba(i % 2 ? palette.accent : palette.mane[i % palette.mane.length]!, 0.16);
      drawSymbol(c, i % 3 ? 'sparkle' : 'heart', x, y, 4 + rand() * 6, rand() * 0.6 - 0.3);
    }

    // Centre art: the pony's symbol, big and faint, with her name.
    const cx = TABLE.centerX;
    const halo = c.createRadialGradient(cx, 560, 10, cx, 560, 140);
    halo.addColorStop(0, rgba(WHITE, 0.7));
    halo.addColorStop(1, rgba(WHITE, 0));
    c.fillStyle = halo;
    c.fillRect(cx - 140, 420, 280, 280);
    c.globalAlpha = 0.22;
    drawSymbol(c, level.symbol, cx, 545, 62);
    c.globalAlpha = 1;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `800 30px ${FONT}`;
    c.fillStyle = rgba(palette.dark, 0.2);
    c.fillText(level.pony, cx, 625);
    c.font = `700 12px ${FONT}`;
    c.fillStyle = rgba(palette.dark, 0.25);
    c.fillText(`P O N Y   P I N B A L L  ·  ×${level.multiplier}`, cx, 652);

    // Little arrows up the middle, towards the castle.
    c.lineWidth = 3;
    c.lineJoin = 'round';
    c.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const y = 738 - i * 22;
      c.strokeStyle = rgba(palette.accent, 0.18 + i * 0.08);
      c.beginPath();
      c.moveTo(cx - 12, y + 7);
      c.lineTo(cx, y);
      c.lineTo(cx + 12, y + 7);
      c.stroke();
    }

    // Plunger lane is a slightly deeper channel.
    c.fillStyle = rgba(palette.dark, 0.08);
    c.fillRect(TABLE.laneWallX, 255, TABLE.right - TABLE.laneWallX + 10, TABLE.height);

    // Gentle vignette.
    const vig = c.createRadialGradient(cx, 450, 300, cx, 450, 650);
    vig.addColorStop(0, rgba(palette.dark, 0));
    vig.addColorStop(1, rgba(palette.dark, 0.16));
    c.fillStyle = vig;
    c.fillRect(0, 0, TABLE.width, TABLE.height);
    c.restore();

    // Slingshot bodies (the kicker face is drawn live).
    for (const s of table.slingshots) {
      const [a, b, t] = s.corners;
      c.fillStyle = rgba(theme.sling, 0.25);
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.lineTo(b.x, b.y);
      c.lineTo(t.x, t.y);
      c.closePath();
      c.fill();
      c.fillStyle = rgba(WHITE, 0.8);
      drawSymbol(c, 'heart', (a.x + b.x + t.x) / 3, (a.y + b.y + t.y) / 3, 6);
    }

    // Walls at their physics width so the ball bounces off what you see.
    // (Slingshot side walls are in `table.walls` too.)
    const chains: { points: Point[]; width: number }[] = [];
    for (const wall of table.walls) {
      const chain = chains[chains.length - 1];
      const end = chain?.points[chain.points.length - 1];
      if (chain && end && chain.width === wall.width && end.x === wall.a.x && end.y === wall.a.y) chain.points.push(wall.b);
      else chains.push({ points: [wall.a, wall.b], width: wall.width });
    }
    chains.forEach((chain, i) => candyPath(c, chain.points, chain.width, theme.walls[i % theme.walls.length]!));

    // Lane wall studs.
    c.fillStyle = rgba(WHITE, 0.85);
    for (let y = 300; y < TABLE.height; y += 90) circle(c, TABLE.laneWallX, y, 1.8);
  };

  // ---------- effects ----------

  const particles: Particle[] = [];
  const popups: Popup[] = [];
  const seenFlash = new Map<string, number>();
  let lastFrame = performance.now();
  let shown = 0;
  let wasBankDown: boolean[] = [];
  const trail: Point[] = [];
  const bulletTrails = new Map<unknown, Point[]>();
  let hittables: Map<string, Hittable> | null = null;
  /** performance.now() when the door (or star) opened on this table; null while closed. */
  let doorOpenedAt: number | null = null;
  let wasWon = false;

  const buildHittables = (world: World) => {
    const map = new Map<string, Hittable>();
    const { table } = world;
    for (const b of table.bumpers) map.set(b.body.label, { x: b.x, y: b.y, color: theme.bumper, points: POINTS.bumper });
    for (const s of table.slingshots) {
      const [a, , t] = s.corners;
      map.set(s.body.label, { x: (a.x + t.x) / 2, y: (a.y + t.y) / 2, color: theme.sling, points: POINTS.slingshot });
    }
    for (const t of table.targets) map.set(t.body.label, { x: t.x, y: t.y, color: theme.target, points: POINTS.target });
    for (const r of table.rollovers) map.set(r.body.label, { x: r.x, y: r.y, color: theme.rollover, points: POINTS.rollover });
    return map;
  };

  const burst = (x: number, y: number, color: string, count: number, speed: number) => {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const v = speed * (0.35 + Math.random() * 0.65);
      const max = 350 + Math.random() * 400;
      const roll = Math.random();
      particles.push({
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

  /** Magic drifting into the open door (or the final star). */
  const doorMagic = (target: Point, radius: number) => {
    const a = Math.PI * (0.1 + Math.random() * 0.8);
    const d = radius * (0.4 + Math.random() * 0.6);
    const max = 900;
    const x = target.x + Math.cos(a) * d;
    const y = target.y + Math.sin(a) * d;
    particles.push({
      x,
      y,
      vx: (target.x - x) / max,
      vy: (target.y - y) / max,
      life: max,
      max,
      size: 2 + Math.random() * 2.5,
      color: Math.random() < 0.5 ? theme.magic : WHITE,
      shape: Math.random() < 0.7 ? 'sparkle' : 'heart',
      falls: false,
    });
  };

  const popup = (x: number, y: number, value: string, color: string, size = 18, max = 900) => {
    popups.push({ x, y, text: value, color, life: max, max, size });
  };

  /** Spawns sparks and score popups for every hit since the last frame. */
  const detectHits = (world: World) => {
    hittables ??= buildHittables(world);
    const multiplier = LEVELS[world.game.level]!.multiplier;
    for (const [label, until] of world.flashes) {
      if (seenFlash.get(label) === until) continue;
      seenFlash.set(label, until);
      if (until <= world.time) continue;
      const h = hittables.get(label);
      if (!h) continue;
      const big = label.startsWith('bumper');
      burst(h.x, h.y, h.color, big ? 20 : 12, big ? 0.3 : 0.2);
      popup(h.x, h.y - 18, `+${h.points * multiplier}`, mix(h.color, theme.text, 0.65));
    }
    if (world.flashes.size === 0) seenFlash.clear();

    const bankDown = world.banks.map((b) => b.down.every(Boolean));
    bankDown.forEach((down, bank) => {
      if (!down || wasBankDown[bank]) return;
      const targets = world.table.targets.filter((t) => t.bank === bank);
      const mid = targets[Math.floor(targets.length / 2)]!;
      popup(mid.x + 20, mid.y - 50, `BANK +${POINTS.bankBonus * multiplier}`, theme.text, 24, 1600);
      for (const t of targets) burst(t.x, t.y, theme.target, 16, 0.3);
    });
    wasBankDown = bankDown;

    // The door opening, and winning, get a celebration.
    const open = world.doorPassable || world.finalTarget !== null;
    if (open && doorOpenedAt === null) {
      doorOpenedAt = performance.now();
      const at = world.finalTarget?.position ?? { x: DOOR.x, y: DOOR.y + 20 };
      burst(at.x, at.y, theme.magic, 40, 0.35);
      popup(TABLE.centerX, 200, LEVELS[world.game.level]!.final ? 'THE STAR APPEARS!' : 'THE DOOR IS OPEN!', theme.text, 26, 2200);
    }
    const won = world.game.status === 'won';
    if (won && !wasWon) {
      const { x, y } = DOOR.finalTarget;
      for (let i = 0; i < 4; i++) burst(x, y, theme.walls[i % theme.walls.length]!, 30, 0.45);
    }
    wasWon = won;
  };

  const stepEffects = (world: World, dt: number) => {
    const target = world.finalTarget?.position ?? (world.doorPassable ? { x: DOOR.x, y: DOOR.y + 4 } : null);
    if (target && Math.random() < dt / 40) doorMagic(target, Math.min(160, LEVELS[world.game.level]!.pull.radius));
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]!;
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.falls) {
        p.vx *= 0.985;
        p.vy = p.vy * 0.985 + 0.0004 * dt;
      }
    }
    for (let i = popups.length - 1; i >= 0; i--) {
      const p = popups[i]!;
      p.life -= dt;
      if (p.life <= 0) popups.splice(i, 1);
      else p.y -= 0.035 * dt;
    }
  };

  const drawEffects = () => {
    noGlow(ctx);
    for (const p of particles) {
      const k = p.life / p.max;
      const alpha = p.falls ? k : Math.min(1, (1 - k) * 4) * Math.min(1, k * 3);
      ctx.fillStyle = rgba(p.color, alpha);
      const size = p.size * (p.falls ? 0.5 + k : 1);
      if (p.shape === 'dot') circle(ctx, p.x, p.y, size);
      else drawSymbol(ctx, p.shape, p.x, p.y, size * 1.6);
    }
    for (const p of popups) {
      const k = p.life / p.max;
      const grow = 1 + 0.25 * Math.max(0, (k - 0.85) / 0.15);
      ctx.globalAlpha = Math.min(1, k * 2.5);
      ctx.fillStyle = p.color;
      text(p.text, p.x, p.y, p.size * grow, 'center', '800', 4);
      ctx.globalAlpha = 1;
    }
  };

  // ---------- live table pieces ----------

  const drawGate = (world: World) => {
    const { a, b, width } = world.table.gate.line;
    if (world.gateClosed) {
      ctx.strokeStyle = rgba(theme.outline, 0.5);
      line(ctx, a, b, width + 3);
      ctx.strokeStyle = theme.walls[0]!;
      line(ctx, a, b, width);
      ctx.strokeStyle = rgba(WHITE, 0.6);
      line(ctx, a, b, 2);
    } else {
      ctx.strokeStyle = rgba(theme.outline, 0.35);
      ctx.setLineDash([5, 6]);
      line(ctx, a, b, 2);
      ctx.setLineDash([]);
    }
  };

  /** The castle around the door gap at the top of the dome. */
  const drawCastle = (world: World, now: number) => {
    const level = LEVELS[world.game.level]!;
    const { palette } = level;
    const x = DOOR.x;
    const sill = DOOR.y + 7;
    const archHalf = DOOR.opening / 2 + 2;
    const archTop = 4;
    const stone = mix(palette.coat, WHITE, 0.55);
    const stoneEdge = mix(palette.dark, WHITE, 0.25);

    // Towers with pointed roofs and pennants.
    for (const side of [-1, 1]) {
      const tx = x + side * (archHalf + 16);
      ctx.fillStyle = stone;
      ctx.strokeStyle = stoneEdge;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(tx - 11, -2, 22, sill + 10, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = rgba(palette.dark, 0.25);
      ctx.beginPath();
      ctx.roundRect(tx - 3, 10, 6, 10, [3, 3, 0, 0]);
      ctx.fill();
      ctx.fillStyle = mix(palette.mane[0]!, palette.dark, 0.1);
      ctx.beginPath();
      ctx.moveTo(tx - 14, -1);
      ctx.lineTo(tx, -16);
      ctx.lineTo(tx + 14, -1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      const wave = Math.sin(now / 250 + side) * 2;
      ctx.fillStyle = palette.accent;
      ctx.beginPath();
      ctx.moveTo(tx, -16);
      ctx.lineTo(tx + side * 10, -19 + wave);
      ctx.lineTo(tx, -22);
      ctx.closePath();
      ctx.fill();
    }

    // Wall with the arch.
    const arch = new Path2D();
    arch.moveTo(x - archHalf, sill);
    arch.lineTo(x - archHalf, archTop + archHalf);
    arch.arc(x, archTop + archHalf, archHalf, Math.PI, 0);
    arch.lineTo(x + archHalf, sill);
    arch.closePath();
    ctx.fillStyle = stone;
    ctx.beginPath();
    ctx.roundRect(x - archHalf - 8, -3, archHalf * 2 + 16, sill + 3, 4);
    ctx.fill();
    ctx.strokeStyle = stoneEdge;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const open = !level.final && world.doorPassable;
    const swing = open && doorOpenedAt !== null ? Math.min(1, (now - doorOpenedAt) / DOOR_SWING_MS) : 0;

    // Inside the arch: dark when closed, glowing magic when open.
    ctx.save();
    ctx.clip(arch);
    const inside = ctx.createRadialGradient(x, sill - 6, 2, x, sill - 6, archHalf * 1.6);
    inside.addColorStop(0, open ? WHITE : mix(palette.dark, WHITE, 0.2));
    inside.addColorStop(1, open ? theme.magic : palette.dark);
    ctx.fillStyle = inside;
    ctx.fill(arch);

    // Two door leaves that swing open (drawn narrowing towards the hinges).
    const leafW = archHalf * (1 - 0.85 * swing);
    const wood = mix(palette.coat, '#8a5a3a', 0.45);
    for (const side of [-1, 1]) {
      const hinge = x + side * archHalf;
      ctx.fillStyle = wood;
      ctx.fillRect(Math.min(hinge, hinge - side * leafW), archTop - 2, leafW, sill - archTop + 2);
      ctx.strokeStyle = rgba(palette.dark, 0.4);
      ctx.lineWidth = 1;
      for (let i = 1; i < 3; i++) {
        const px = hinge - side * (leafW * i) / 3;
        line(ctx, { x: px, y: archTop }, { x: px, y: sill }, 1);
      }
    }
    ctx.restore();
    ctx.strokeStyle = stoneEdge;
    ctx.lineWidth = 2;
    ctx.stroke(arch);

    // The lock: a heart (a star on the final level) that fades as the doors open.
    if (swing < 1) {
      ctx.globalAlpha = 1 - swing;
      ctx.fillStyle = level.final ? '#ffd54f' : palette.accent;
      if (level.final) {
        ctx.save();
        ctx.translate(x, sill - 8);
        starPath(ctx, 6, 5, 0.45);
        ctx.fill();
        ctx.restore();
      } else drawSymbol(ctx, 'heart', x, sill - 8, 5);
      ctx.globalAlpha = 1;
    }
    if (open) {
      glow(ctx, theme.magic, 18 + 8 * Math.sin(now / 160));
      ctx.strokeStyle = rgba(theme.magic, 0.9);
      ctx.lineWidth = 2;
      ctx.stroke(arch);
      noGlow(ctx);
    }
  };

  /** The final level's star: a faint outline until summoned, then a glowing spinning star. */
  const drawFinalStar = (world: World, now: number) => {
    const level = LEVELS[world.game.level]!;
    if (!level.final) return;
    const { x, y, r } = DOOR.finalTarget;
    if (!world.finalTarget) {
      ctx.save();
      ctx.translate(x, y);
      ctx.strokeStyle = rgba(theme.text, 0.35);
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 4]);
      starPath(ctx, r, 5, 0.45);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      ctx.fillStyle = rgba(theme.text, 0.55);
      text(`Reach ${level.target.toLocaleString('en-US')} to summon the star`, x, y + r + 14, 11, 'center', '700', 3);
      return;
    }
    if (world.game.status === 'won') return;
    const pulse = 0.5 + 0.5 * Math.sin(now / 140);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(now / 900);
    glow(ctx, '#ffd54f', 18 + 14 * pulse, 0.9);
    const g = ctx.createRadialGradient(-3, -3, 1, 0, 0, r + 4);
    g.addColorStop(0, WHITE);
    g.addColorStop(0.45, '#ffe680');
    g.addColorStop(1, '#ffb300');
    ctx.fillStyle = g;
    starPath(ctx, r + 4 * pulse, 5, 0.48);
    ctx.fill();
    noGlow(ctx);
    ctx.strokeStyle = rgba(WHITE, 0.9);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  };

  const drawRollovers = (world: World, lit: (label: string) => number) => {
    for (const r of world.table.rollovers) {
      const k = lit(r.body.label);
      ctx.fillStyle = rgba(WHITE, 0.75);
      circle(ctx, r.x, r.y, 10);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = rgba(theme.outline, 0.4);
      circle(ctx, r.x, r.y, 10, false);
      if (k > 0) glow(ctx, theme.rollover, 18 * k, 0.9);
      ctx.fillStyle = k > 0 ? theme.rollover : rgba(theme.rollover, 0.45);
      drawSymbol(ctx, 'heart', r.x, r.y + 0.5, 6 + 2 * k);
      noGlow(ctx);
    }
  };

  const drawBumpers = (world: World, lit: (label: string) => number, now: number) => {
    const symbol: SymbolKind = BUMPER_SYMBOL[world.table.bumperStyle];
    world.table.bumpers.forEach((b, i) => {
      const k = lit(b.body.label);
      const { x, y, r } = b;
      // Soft shadow.
      ctx.fillStyle = rgba(theme.outline, 0.18);
      circle(ctx, x + 3, y + 5, r + 1);

      // Outer ring.
      glow(ctx, theme.bumper, 10 + 18 * k, 0.6 + 0.3 * k);
      const ring = ctx.createRadialGradient(x, y - r * 0.3, r * 0.2, x, y, r);
      ring.addColorStop(0, mix(theme.bumperRing, WHITE, 0.5));
      ring.addColorStop(1, theme.bumperRing);
      ctx.fillStyle = ring;
      circle(ctx, x, y, r);
      noGlow(ctx);
      ctx.strokeStyle = rgba(theme.outline, 0.5);
      ctx.lineWidth = 1.5;
      circle(ctx, x, y, r, false);

      // Twinkling dots around the rim.
      ctx.fillStyle = rgba(WHITE, 0.85);
      const spin = now / (900 + i * 130) * (i % 2 ? -1 : 1);
      for (let d = 0; d < 8; d++) {
        const a = spin + (d * TAU) / 8;
        circle(ctx, x + Math.cos(a) * (r - 4), y + Math.sin(a) * (r - 4), 1.4 + k);
      }

      // Cap with the table's symbol.
      const capR = r - 8 + 3 * k;
      const cap = ctx.createRadialGradient(x - capR * 0.35, y - capR * 0.4, 1, x, y, capR);
      cap.addColorStop(0, WHITE);
      // Rainbow Dash's white clouds need a sky to show against.
      const capBase = world.table.bumperStyle === 'cloud' ? '#7ccbf2' : theme.bumper;
      cap.addColorStop(1, k > 0 ? mix(capBase, WHITE, 0.4) : mix(capBase, WHITE, world.table.bumperStyle === 'cloud' ? 0.3 : 0.7));
      ctx.fillStyle = cap;
      circle(ctx, x, y, capR);
      drawSymbol(ctx, symbol, x, y, capR * 0.78, Math.sin(now / 600 + i) * 0.12);

      // Ripple ring while lit.
      if (k > 0) {
        ctx.strokeStyle = rgba(theme.bumper, k * 0.8);
        ctx.lineWidth = 3 * k;
        circle(ctx, x, y, r + (1 - k) * 18, false);
      }
    });
  };

  const drawSlingshots = (world: World, lit: (label: string) => number) => {
    for (const s of world.table.slingshots) {
      const [top, , tip] = s.corners;
      const k = lit(s.body.label);
      // The rubber bows outward when kicked.
      const mid = {
        x: (top.x + tip.x) / 2 + s.normal.x * 6 * k,
        y: (top.y + tip.y) / 2 + s.normal.y * 6 * k,
      };
      const path = () => {
        ctx.beginPath();
        ctx.moveTo(top.x, top.y);
        ctx.quadraticCurveTo(mid.x, mid.y, tip.x, tip.y);
      };
      ctx.lineCap = 'round';
      glow(ctx, theme.sling, 6 + 16 * k);
      ctx.strokeStyle = rgba(theme.outline, 0.5);
      ctx.lineWidth = 11 + 2 * k;
      path();
      ctx.stroke();
      noGlow(ctx);
      ctx.strokeStyle = k > 0 ? mix(theme.sling, WHITE, 0.4) : theme.sling;
      ctx.lineWidth = 8 + 2 * k;
      ctx.stroke();
      ctx.strokeStyle = rgba(WHITE, 0.7);
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  };

  const drawTargets = (world: World) => {
    const gem = world.table.bumperStyle === 'gem';
    world.table.targets.forEach((t) => {
      const down = world.banks[t.bank]!.down[t.index];
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.angle);
      if (down) {
        ctx.fillStyle = rgba(theme.outline, 0.25);
        ctx.beginPath();
        ctx.roundRect(-t.w / 2, -2, t.w, 4, 2);
        ctx.fill();
      } else {
        glow(ctx, theme.target, 8, 0.5);
        const g = ctx.createLinearGradient(0, -t.h / 2, 0, t.h / 2);
        g.addColorStop(0, mix(theme.target, WHITE, 0.6));
        g.addColorStop(1, theme.target);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.roundRect(-t.w / 2, -t.h / 2, t.w, t.h, gem ? 2 : 5);
        ctx.fill();
        noGlow(ctx);
        ctx.strokeStyle = rgba(theme.outline, 0.55);
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = rgba(WHITE, 0.95);
        if (gem) drawSymbol(ctx, 'sparkle', 0, 0, 4.5);
        else drawSymbol(ctx, 'heart', 0, 0.5, 3.8);
      }
      ctx.restore();
    });
    noGlow(ctx);
  };

  const drawFlipper = (f: Flipper) => {
    // The body is length + thickness/2 long, centred at length/2, so it spans
    // [-thickness/4, length + thickness/4] along its axis. Inset the stroke so the round caps match.
    const inset = FLIPPER.thickness / 4;
    const at = (d: number, side = 0) => ({
      x: f.pivot.x + Math.cos(f.angle) * d - Math.sin(f.angle) * side,
      y: f.pivot.y + Math.sin(f.angle) * d + Math.cos(f.angle) * side,
    });
    const a = at(inset);
    const b = at(FLIPPER.length - inset);

    ctx.strokeStyle = rgba(theme.outline, 0.2);
    line(ctx, { x: a.x + 3, y: a.y + 5 }, { x: b.x + 3, y: b.y + 5 }, FLIPPER.thickness);
    ctx.strokeStyle = rgba(theme.outline, 0.7);
    line(ctx, a, b, FLIPPER.thickness);
    ctx.strokeStyle = theme.paddle;
    line(ctx, a, b, FLIPPER.thickness - 3);
    ctx.strokeStyle = theme.walls[0]!;
    line(ctx, at(inset + 6, 1.5), at(FLIPPER.length - inset - 8, 1.5), 3);
    ctx.strokeStyle = rgba(WHITE, 0.85);
    line(ctx, at(inset + 4, -3), at(FLIPPER.length - inset - 6, -3), 2);

    // Pivot cap: a little heart.
    ctx.fillStyle = WHITE;
    circle(ctx, f.pivot.x, f.pivot.y, 5);
    ctx.fillStyle = theme.accent;
    drawSymbol(ctx, 'heart', f.pivot.x, f.pivot.y + 0.5, 3.5);
  };

  const drawPlunger = (world: World) => {
    const power = world.plungerPower;
    const top = PLUNGER.restY + power * PLUNGER.travel;
    const x = TABLE.laneCenterX;
    const bottom = TABLE.height - 2;
    const hot = power > 0;

    // Spring.
    ctx.strokeStyle = hot ? theme.accent : rgba(theme.outline, 0.55);
    ctx.lineWidth = 2;
    ctx.beginPath();
    const coils = 7;
    const from = top + 6;
    for (let i = 0; i <= coils * 2; i++) {
      const y = from + ((bottom - from) * i) / (coils * 2);
      const dx = i % 2 ? 8 : -8;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x + dx, y);
    }
    ctx.stroke();

    // Knob: a candy bar in mane stripes.
    glow(ctx, theme.accent, hot ? 6 + power * 16 : 0);
    ctx.fillStyle = theme.walls[0]!;
    ctx.beginPath();
    ctx.roundRect(x - 12, top - 1, 24, 7, 3);
    ctx.fill();
    noGlow(ctx);
    ctx.strokeStyle = rgba(theme.outline, 0.6);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = rgba(WHITE, 0.75);
    ctx.fillRect(x - 9, top, 18, 1.5);

    // Power gauge in the lane.
    if (hot) {
      const h = 120;
      const y0 = top - 20;
      ctx.fillStyle = rgba(theme.outline, 0.12);
      ctx.fillRect(x - 2, y0 - h, 4, h);
      const g = ctx.createLinearGradient(0, y0, 0, y0 - h);
      theme.walls.forEach((w, i) => g.addColorStop(i / Math.max(1, theme.walls.length - 1), w));
      ctx.fillStyle = g;
      ctx.fillRect(x - 2, y0 - h * power, 4, h * power);
    }
  };

  const drawAim = (world: World) => {
    if (!world.aim.active) return;
    const { spawnX: x, spawnY: y } = BULLET;
    const dir = (angle: number) => ({ x: Math.sin(angle), y: -Math.cos(angle) });
    const at = (angle: number, length: number) => ({ x: x + dir(angle).x * length, y: y + dir(angle).y * length });

    // Range fan.
    const fan = ctx.createRadialGradient(x, y, 10, x, y, 110);
    fan.addColorStop(0, rgba(theme.magic, 0.3));
    fan.addColorStop(1, rgba(theme.magic, 0));
    ctx.fillStyle = fan;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, 110, -Math.PI / 2 - AIM.maxAngle, -Math.PI / 2 + AIM.maxAngle);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgba(theme.accent, 0.4);
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 6]);
    ctx.stroke();

    // Sight line of little sparkles.
    const a = world.aim.angle;
    ctx.setLineDash([]);
    const offset = (performance.now() / 8) % 30;
    ctx.fillStyle = rgba(theme.accent, 0.6);
    for (let d = 100 + offset; d < 420; d += 30) {
      const p = at(a, d);
      drawSymbol(ctx, 'sparkle', p.x, p.y, 4);
    }

    const tip = at(a, 92);
    glow(ctx, theme.accent, 12);
    ctx.strokeStyle = theme.accent;
    line(ctx, { x, y }, tip, 4);
    const head = (side: number) => ({
      x: tip.x - Math.sin(a + side * 0.5) * 16,
      y: tip.y + Math.cos(a + side * 0.5) * 16,
    });
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(head(1).x, head(1).y);
    ctx.lineTo(tip.x, tip.y);
    ctx.lineTo(head(-1).x, head(-1).y);
    ctx.stroke();
    noGlow(ctx);
    ctx.fillStyle = WHITE;
    circle(ctx, x, y, 5);
  };

  const drawTrail = (points: Point[], radius: number, color: string) => {
    points.forEach((p, i) => {
      const k = (i + 1) / points.length;
      ctx.fillStyle = rgba(color, 0.3 * k * k);
      circle(ctx, p.x, p.y, radius * (0.35 + 0.65 * k));
    });
  };

  const drawBall = (world: World, now: number) => {
    const { x, y } = world.ball.position;
    const last = trail[trail.length - 1];
    // A big jump means a new ball was served; don't streak across the table.
    if (last && Math.hypot(last.x - x, last.y - y) > 80) trail.length = 0;
    if (world.game.status !== 'paused') {
      trail.push({ x, y });
      if (trail.length > 14) trail.shift();
    }
    drawTrail(trail, PHYSICS.ballRadius, theme.magic);

    const r = PHYSICS.ballRadius;
    ctx.fillStyle = rgba(theme.outline, 0.22);
    circle(ctx, x + 3, y + 5, r);

    // Pearly ball with a slowly turning pastel sheen.
    glow(ctx, WHITE, 10, 0.9);
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.45, r * 0.1, x, y, r);
    g.addColorStop(0, WHITE);
    g.addColorStop(0.55, '#f3eefc');
    g.addColorStop(1, '#c9c2de');
    ctx.fillStyle = g;
    circle(ctx, x, y, r);
    noGlow(ctx);
    ctx.lineWidth = 2;
    theme.walls.slice(0, 3).forEach((w, i) => {
      const a = now / 700 + (i * TAU) / 3;
      ctx.strokeStyle = rgba(w, 0.55);
      ctx.beginPath();
      ctx.arc(x, y, r - 2, a, a + 0.9);
      ctx.stroke();
    });
    ctx.strokeStyle = rgba(theme.outline, 0.45);
    ctx.lineWidth = 1;
    circle(ctx, x, y, r, false);
    ctx.fillStyle = rgba(WHITE, 0.95);
    circle(ctx, x - r * 0.38, y - r * 0.42, r * 0.22);
  };

  const drawBullets = (world: World, now: number) => {
    const alive = new Set<unknown>();
    for (const b of world.bullets) {
      alive.add(b.body);
      let t = bulletTrails.get(b.body);
      if (!t) bulletTrails.set(b.body, (t = []));
      if (world.game.status !== 'paused') {
        t.push({ x: b.body.position.x, y: b.body.position.y });
        if (t.length > 18) t.shift();
      }
      // Twinkling trail of sparkles.
      t.forEach((p, i) => {
        if (i % 3) return;
        const k = (i + 1) / t.length;
        ctx.fillStyle = rgba(i % 2 ? WHITE : theme.accent, 0.7 * k);
        drawSymbol(ctx, 'sparkle', p.x, p.y, 2 + 4 * k, now / 200 + i);
      });
      const { x, y } = b.body.position;
      glow(ctx, theme.accent, 16, 0.9);
      ctx.fillStyle = theme.accent;
      drawSymbol(ctx, 'sparkle', x, y, BULLET.radius * 2, now / 150);
      noGlow(ctx);
      ctx.fillStyle = WHITE;
      drawSymbol(ctx, 'sparkle', x, y, BULLET.radius, -now / 150);
    }
    for (const key of bulletTrails.keys()) if (!alive.has(key)) bulletTrails.delete(key);
  };

  // ---------- HUD and overlays ----------

  const bar = (x: number, y: number, w: number, h: number, k: number, colors: string[], pulse = 0) => {
    ctx.fillStyle = rgba(theme.outline, 0.14);
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, h / 2);
    ctx.fill();
    if (k > 0) {
      const g = ctx.createLinearGradient(x, 0, x + w, 0);
      colors.forEach((c, i) => g.addColorStop(colors.length === 1 ? 0 : i / (colors.length - 1), c));
      if (pulse > 0) glow(ctx, colors[colors.length - 1]!, 6 + 8 * pulse, 0.8);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.roundRect(x, y, Math.max(h, w * Math.min(1, k)), h, h / 2);
      ctx.fill();
      noGlow(ctx);
      ctx.fillStyle = rgba(WHITE, 0.5);
      ctx.fillRect(x + h / 2, y + 1.5, Math.max(0, w * Math.min(1, k) - h), 1.5);
    }
    ctx.strokeStyle = rgba(theme.outline, 0.35);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, h / 2);
    ctx.stroke();
  };

  const drawHud = (world: World, now: number) => {
    const { game, charge } = world;
    const level = LEVELS[game.level]!;
    shown += (game.score - shown) * 0.18;
    if (Math.abs(game.score - shown) < 1) shown = game.score;

    // Left: level, pony and total score.
    ctx.fillStyle = rgba(theme.text, 0.75);
    text(`LEVEL ${game.level + 1} · ${level.pony.toUpperCase()}`, 14, 14, 11, 'left', '800');
    drawSymbol(ctx, level.symbol, 24, 43, 11);
    ctx.fillStyle = theme.text;
    text(Math.round(shown).toLocaleString('en-US'), 40, 43, 26, 'left', '800');

    // Centre: progress to the door, then the magic (charge) meter.
    const x = 200;
    const w = 200;
    const progress = game.levelScore / level.target;
    const goal = level.final ? 'STAR' : 'DOOR';
    ctx.fillStyle = rgba(theme.text, 0.75);
    if (game.doorOpen) {
      ctx.globalAlpha = 0.65 + 0.35 * Math.sin(now / 160);
      text(level.final ? 'THE STAR IS OUT — HIT IT!' : 'DOOR OPEN — GO!', x + w / 2, 12, 11, 'center', '800');
      ctx.globalAlpha = 1;
    } else {
      text(
        `${goal} ${Math.min(game.levelScore, level.target).toLocaleString('en-US')} / ${level.target.toLocaleString('en-US')}`,
        x + w / 2,
        12,
        11,
        'center',
        '800',
      );
    }
    bar(x, 20, w, 10, progress, level.palette.mane as string[], game.doorOpen ? 0.5 + 0.5 * Math.sin(now / 160) : 0);
    ctx.fillStyle = theme.accent;
    drawSymbol(ctx, 'heart', x + w + 9, 25, 6);

    // Right: best score, balls left, and the magic (charge) meter below them.
    const right = TABLE.width - 14;
    ctx.fillStyle = rgba(theme.text, 0.75);
    text('BEST', right - 70, 14, 10, 'right', '800');
    ctx.fillStyle = theme.text;
    text(game.highScore.toLocaleString('en-US'), right, 14, 14, 'right', '800');

    const full = isFull(charge);
    const pulse = full ? 0.5 + 0.5 * Math.sin(now / 120) : 0;
    ctx.fillStyle = full ? theme.accent : rgba(theme.text, 0.75);
    if (full) ctx.globalAlpha = 0.6 + 0.4 * pulse;
    text(full ? 'MAGIC! HOLD SPACE' : 'MAGIC', right, 44, 10, 'right', '800');
    ctx.globalAlpha = 1;
    bar(right - 150, 52, 150, 8, charge.value / charge.threshold, [mix(theme.accent, WHITE, 0.5), theme.accent], pulse);

    for (let i = 0; i < Math.max(0, game.ballsLeft); i++) {
      const bx = right - 70 - 8 - i * 17;
      const by = 44;
      const g = ctx.createRadialGradient(bx - 2, by - 2, 0.5, bx, by, 6);
      g.addColorStop(0, WHITE);
      g.addColorStop(1, '#c9c2de');
      ctx.fillStyle = g;
      circle(ctx, bx, by, 6);
      ctx.strokeStyle = rgba(theme.outline, 0.5);
      ctx.lineWidth = 1;
      circle(ctx, bx, by, 6, false);
    }
  };

  /** A rounded card in the middle of the table. Lines are [text, size, weight, colour]. */
  const card = (lines: [string, number, string, string][], symbol: SymbolKind | null, now: number, alpha = 1) => {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = rgba(theme.outline, 0.35);
    ctx.fillRect(0, 0, TABLE.width, TABLE.height);

    const cw = 420;
    const ch = 70 + lines.reduce((sum, [, size]) => sum + size * 1.6, 0) + (symbol ? 60 : 0);
    const cx = TABLE.centerX - cw / 2;
    const cy = 430 - ch / 2;
    glow(ctx, theme.accent, 24, 0.6);
    ctx.fillStyle = rgba(WHITE, 0.95);
    ctx.beginPath();
    ctx.roundRect(cx, cy, cw, ch, 22);
    ctx.fill();
    noGlow(ctx);
    const border = ctx.createLinearGradient(cx, 0, cx + cw, 0);
    theme.walls.forEach((w, i) => border.addColorStop(i / Math.max(1, theme.walls.length - 1), w));
    ctx.strokeStyle = border;
    ctx.lineWidth = 5;
    ctx.stroke();

    let y = cy + 36;
    if (symbol) {
      drawSymbol(ctx, symbol, TABLE.centerX, y + 16, 30, Math.sin(now / 300) * 0.1);
      y += 60;
    }
    for (const [value, size, weight, color] of lines) {
      y += size * 0.8;
      ctx.fillStyle = color;
      text(value, TABLE.centerX, y, size, 'center', weight);
      y += size * 0.8;
    }
    // A few hearts around the card.
    for (let i = 0; i < 6; i++) {
      const a = now / 1200 + (i * TAU) / 6;
      ctx.fillStyle = rgba(theme.walls[i % theme.walls.length]!, 0.8);
      drawSymbol(ctx, i % 2 ? 'heart' : 'sparkle', TABLE.centerX + Math.cos(a) * (cw / 2 + 4), 430 + Math.sin(a) * (ch / 2 + 4), 7);
    }
    ctx.globalAlpha = 1;
  };

  const blink = (now: number) => mix(theme.text, WHITE, 0.25 + 0.25 * Math.sin(now / 300));

  const drawOverlays = (world: World, now: number) => {
    const { game, transition } = world;
    const score = game.score.toLocaleString('en-US');
    const best = game.highScore.toLocaleString('en-US');
    const newBest = game.score > game.bestBefore;

    if (transition && game.status !== 'paused') {
      const next = LEVELS[transition.toLevel]!;
      const k = 1 - (transition.untilMs - world.time) / TRANSITION_MS;
      card(
        [
          [`LEVEL ${transition.toLevel + 1}`, 16, '800', rgba(theme.text, 0.7)],
          [next.pony, 40, '900', next.palette.dark],
          [`Every point ×${next.multiplier}!`, 18, '700', theme.text],
        ],
        next.symbol,
        now,
        Math.min(1, k * 4),
      );
    } else if (game.status === 'won') {
      card(
        [
          ['Congratulations!', 38, '900', theme.text],
          ['You made it through all six levels!', 15, '700', rgba(theme.text, 0.75)],
          [`Total score ${score}`, 22, '800', theme.text],
          [newBest ? '★ New high score! ★' : `Best ${best}`, 17, '800', newBest ? '#e0408f' : rgba(theme.text, 0.75)],
          ['Press Enter to play again', 15, '700', blink(now)],
        ],
        'star',
        now,
      );
    } else if (game.status === 'gameOver') {
      card(
        [
          ['Game Over', 40, '900', theme.text],
          [`Total score ${score}  ·  reached level ${game.level + 1}`, 16, '700', rgba(theme.text, 0.8)],
          [newBest ? '★ New high score! ★' : `Best ${best}`, 17, '800', newBest ? '#e0408f' : rgba(theme.text, 0.75)],
          ['Press Enter to play again', 15, '700', blink(now)],
        ],
        null,
        now,
      );
    } else if (game.status === 'paused') {
      card(
        [
          ['Paused', 40, '900', theme.text],
          ['Press P to resume', 16, '700', blink(now)],
        ],
        null,
        now,
      );
    } else if (
      (game.status === 'ready' || game.status === 'playing') &&
      world.ballOnPlunger &&
      Math.hypot(world.ball.velocity.x, world.ball.velocity.y) < 0.5
    ) {
      // Also after a weak launch that rolled back onto the plunger.
      ctx.globalAlpha = 0.65 + 0.35 * Math.sin(now / 250);
      ctx.fillStyle = theme.text;
      text('hold ↓ and release to launch', TABLE.centerX, 690, 16, 'center', '700', 4);
      ctx.globalAlpha = 1;
    }
  };

  // ---------- frame ----------

  return (world: World) => {
    const now = performance.now();
    const dt = Math.min(50, now - lastFrame);
    lastFrame = now;
    if (backdropFor !== world.table) {
      theme = themeFor(LEVELS[world.game.level]!);
      drawBackdrop(world);
      backdropFor = world.table;
      hittables = null;
      wasBankDown = [];
      doorOpenedAt = null;
      particles.length = 0;
      popups.length = 0;
      trail.length = 0;
    }

    const { status } = world.game;
    detectHits(world);
    if (status !== 'paused') stepEffects(world, dt);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(backdrop, 0, 0);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawHud(world, now);

    ctx.translate(0, TABLE.hudHeight);
    // 0..1 brightness of a flashing element, fading out over its flash.
    const lit = (label: string) => {
      const left = (world.flashes.get(label) ?? 0) - world.time;
      return left > 0 ? Math.min(1, left / 150) : 0;
    };
    drawCastle(world, now);
    drawGate(world);
    drawRollovers(world, lit);
    drawTargets(world);
    drawSlingshots(world, lit);
    drawBumpers(world, lit, now);
    drawFinalStar(world, now);
    drawPlunger(world);
    drawFlipper(world.left);
    drawFlipper(world.right);
    drawAim(world);
    drawBullets(world, now);
    if (!world.ball.isStatic) drawBall(world, now);
    drawEffects();
    drawOverlays(world, now);
  };
}
