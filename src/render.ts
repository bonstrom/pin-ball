import { isFull } from './charge';
import { AIM, BULLET, FLIPPER, PHYSICS, PLUNGER, POINTS, TABLE } from './config';
import type { Flipper } from './flippers';
import { LEVELS } from './levels';
import { DOOR, type Point, type Table } from './table';
import { TRANSITION_MS, type World } from './world';

const COLOR = {
  bg: '#04050d',
  wall: '#3d7bff',
  wallCore: '#d4e3ff',
  paddle: '#ff3df2',
  ball: '#e8f6ff',
  bullet: '#ffe14d',
  bumper: '#00f0c8',
  sling: '#ff7a2f',
  target: '#b36bff',
  rollover: '#52ff6a',
  text: '#d6e4ff',
  dim: '#3a4466',
} as const;

const VIEW_HEIGHT = TABLE.height + TABLE.hudHeight;
const TAU = Math.PI * 2;
const FONT = `"Segoe UI", "Helvetica Neue", system-ui, sans-serif`;
const MONO = `ui-monospace, "Cascadia Mono", "SF Mono", Menlo, monospace`;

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

const rgba = (hex: string, alpha: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
};

export function createRenderer(canvas: HTMLCanvasElement): (world: World) => void {
  const ctx = canvas.getContext('2d')!;
  // Everything that never changes (playfield art, walls, HUD frame) is drawn once per resize.
  const backdrop = document.createElement('canvas');
  let scale = 1;
  let backdropFor: Table | null = null;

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

  const glow = (c: CanvasRenderingContext2D, color: string, blur = 12) => {
    c.strokeStyle = color;
    c.fillStyle = color;
    c.shadowColor = color;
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

  const text = (
    value: string,
    x: number,
    y: number,
    size: number,
    align: CanvasTextAlign = 'center',
    font = FONT,
    weight = '700',
  ) => {
    ctx.font = `${weight} ${size}px ${font}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(value, x, y);
  };

  /** A neon tube along a polyline: soft outer bloom, coloured body, hot white core. */
  const tubePath = (c: CanvasRenderingContext2D, points: Point[], width: number, color: string, bloom = 14) => {
    // One path per polyline, so translucent layers don't double up at the joints.
    c.beginPath();
    c.moveTo(points[0]!.x, points[0]!.y);
    for (const p of points.slice(1)) c.lineTo(p.x, p.y);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    glow(c, color, bloom);
    c.strokeStyle = rgba(color, 0.35);
    c.lineWidth = width + 6;
    c.stroke();
    glow(c, color, bloom * 0.5);
    c.lineWidth = width;
    c.stroke();
    noGlow(c);
    c.strokeStyle = rgba(COLOR.wallCore, 0.85);
    c.lineWidth = Math.max(1.5, width * 0.28);
    c.stroke();
  };

  const tube = (c: CanvasRenderingContext2D, a: Point, b: Point, width: number, color: string, bloom = 14) =>
    tubePath(c, [a, b], width, color, bloom);

  // ---------- static backdrop ----------

  const drawBackdrop = (world: World) => {
    const c = backdrop.getContext('2d')!;
    const { table } = world;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, backdrop.width, backdrop.height);
    c.setTransform(scale, 0, 0, scale, 0, 0);

    c.fillStyle = COLOR.bg;
    c.fillRect(0, 0, TABLE.width, VIEW_HEIGHT);

    // HUD panel.
    const hud = c.createLinearGradient(0, 0, 0, TABLE.hudHeight);
    hud.addColorStop(0, '#0c1030');
    hud.addColorStop(1, '#070918');
    c.fillStyle = hud;
    c.fillRect(0, 0, TABLE.width, TABLE.hudHeight);
    const edge = c.createLinearGradient(0, 0, TABLE.width, 0);
    edge.addColorStop(0, rgba(COLOR.paddle, 0));
    edge.addColorStop(0.5, COLOR.paddle);
    edge.addColorStop(1, rgba(COLOR.paddle, 0));
    c.fillStyle = edge;
    glow(c, COLOR.paddle, 10);
    c.fillStyle = edge;
    c.fillRect(0, TABLE.hudHeight - 2, TABLE.width, 2);
    noGlow(c);

    c.translate(0, TABLE.hudHeight);

    // Playfield outline from the outer wall (the thick polyline that starts the wall list).
    const outer = table.walls.filter((w) => w.width === 14);
    const field = new Path2D();
    field.moveTo(outer[0]!.a.x, outer[0]!.a.y);
    for (const w of outer) field.lineTo(w.b.x, w.b.y);
    field.closePath();

    c.save();
    c.clip(field);

    const base = c.createRadialGradient(TABLE.centerX, 380, 40, TABLE.centerX, 450, 620);
    base.addColorStop(0, '#1b1f52');
    base.addColorStop(0.45, '#0f1236');
    base.addColorStop(1, '#05061a');
    c.fillStyle = base;
    c.fillRect(0, 0, TABLE.width, TABLE.height);

    // Fine perspective-free grid.
    c.strokeStyle = 'rgba(110, 140, 255, 0.055)';
    c.lineWidth = 1;
    c.beginPath();
    for (let x = 0; x <= TABLE.width; x += 30) {
      c.moveTo(x, 0);
      c.lineTo(x, TABLE.height);
    }
    for (let y = 0; y <= TABLE.height; y += 30) {
      c.moveTo(0, y);
      c.lineTo(TABLE.width, y);
    }
    c.stroke();

    // Halo behind the bumper cluster.
    const cx = TABLE.centerX;
    const halo = c.createRadialGradient(cx, 290, 10, cx, 290, 190);
    halo.addColorStop(0, rgba(COLOR.bumper, 0.16));
    halo.addColorStop(1, rgba(COLOR.bumper, 0));
    c.fillStyle = halo;
    c.fillRect(0, 0, TABLE.width, TABLE.height);
    c.strokeStyle = rgba(COLOR.bumper, 0.12);
    c.setLineDash([3, 7]);
    for (const r of [120, 150]) circle(c, cx, 290, r, false);
    c.setLineDash([]);

    // Centre art: faint logo and a column of chevrons pointing up the table.
    c.save();
    c.translate(cx, 560);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `900 58px ${FONT}`;
    c.lineWidth = 1.5;
    c.strokeStyle = rgba(COLOR.paddle, 0.22);
    glow(c, COLOR.paddle, 18);
    c.strokeStyle = rgba(COLOR.paddle, 0.22);
    c.strokeText('NEON', 0, 0);
    noGlow(c);
    c.font = `600 13px ${FONT}`;
    c.fillStyle = rgba(COLOR.text, 0.18);
    c.fillText('P I N B A L L', 0, 40);
    c.restore();

    c.lineWidth = 3;
    c.lineJoin = 'round';
    for (let i = 0; i < 3; i++) {
      const y = 738 - i * 22;
      c.strokeStyle = rgba(COLOR.bullet, 0.1 + i * 0.05);
      c.beginPath();
      c.moveTo(cx - 14, y + 8);
      c.lineTo(cx, y);
      c.lineTo(cx + 14, y + 8);
      c.stroke();
    }

    // Glow pools under the slingshots, targets and flippers.
    const pool = (x: number, y: number, r: number, color: string, a: number) => {
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, rgba(color, a));
      g.addColorStop(1, rgba(color, 0));
      c.fillStyle = g;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    };
    for (const s of table.slingshots) {
      const [a, b, t] = s.corners;
      pool((a.x + b.x + t.x) / 3, (a.y + b.y + t.y) / 3, 70, COLOR.sling, 0.14);
    }
    for (const t of table.targets) pool(t.x, t.y, 50, COLOR.target, 0.12);
    pool(TABLE.centerX, FLIPPER.pivotY + 10, 170, COLOR.paddle, 0.1);
    pool(TABLE.centerX, 142, 90, COLOR.rollover, 0.08);

    // Plunger lane is a darker channel.
    c.fillStyle = 'rgba(0, 0, 0, 0.45)';
    c.fillRect(TABLE.laneWallX, 255, TABLE.right - TABLE.laneWallX + 10, TABLE.height);

    // Vignette.
    const vig = c.createRadialGradient(cx, 450, 250, cx, 450, 650);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.55)');
    c.fillStyle = vig;
    c.fillRect(0, 0, TABLE.width, TABLE.height);
    c.restore();

    // Slingshot bodies (the kicker face is drawn live).
    for (const s of table.slingshots) {
      const [a, b, t] = s.corners;
      const g = c.createLinearGradient(a.x, a.y, t.x, t.y);
      g.addColorStop(0, rgba(COLOR.sling, 0.28));
      g.addColorStop(1, rgba(COLOR.sling, 0.08));
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.lineTo(b.x, b.y);
      c.lineTo(t.x, t.y);
      c.closePath();
      c.fill();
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
    for (const chain of chains) tubePath(c, chain.points, chain.width, COLOR.wall, 12);

    // Lane wall rivets.
    c.fillStyle = rgba(COLOR.wallCore, 0.6);
    for (let y = 300; y < TABLE.height; y += 90) circle(c, TABLE.laneWallX, y, 1.6);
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

  const buildHittables = (world: World) => {
    const map = new Map<string, Hittable>();
    const { table } = world;
    for (const b of table.bumpers) map.set(b.body.label, { x: b.x, y: b.y, color: COLOR.bumper, points: POINTS.bumper });
    for (const s of table.slingshots) {
      const [a, , t] = s.corners;
      map.set(s.body.label, { x: (a.x + t.x) / 2, y: (a.y + t.y) / 2, color: COLOR.sling, points: POINTS.slingshot });
    }
    for (const t of table.targets) map.set(t.body.label, { x: t.x, y: t.y, color: COLOR.target, points: POINTS.target });
    for (const r of table.rollovers) map.set(r.body.label, { x: r.x, y: r.y, color: COLOR.rollover, points: POINTS.rollover });
    return map;
  };

  const burst = (x: number, y: number, color: string, count: number, speed: number) => {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const v = speed * (0.35 + Math.random() * 0.65);
      const max = 300 + Math.random() * 350;
      particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: max, max, size: 1 + Math.random() * 2.2, color });
    }
  };

  const popup = (x: number, y: number, value: string, color: string, size = 18, max = 900) => {
    popups.push({ x, y, text: value, color, life: max, max, size });
  };

  /** Spawns sparks and score popups for every hit since the last frame. */
  const detectHits = (world: World) => {
    hittables ??= buildHittables(world);
    for (const [label, until] of world.flashes) {
      if (seenFlash.get(label) === until) continue;
      seenFlash.set(label, until);
      if (until <= world.time) continue;
      const h = hittables.get(label);
      if (!h) continue;
      burst(h.x, h.y, h.color, label.startsWith('bumper') ? 22 : 12, label.startsWith('bumper') ? 0.32 : 0.2);
      popup(h.x, h.y - 18, `+${h.points * LEVELS[world.game.level]!.multiplier}`, h.color);
    }
    if (world.flashes.size === 0) seenFlash.clear();

    const bankDown = world.banks.map((b) => b.down.every(Boolean));
    bankDown.forEach((down, bank) => {
      if (!down || wasBankDown[bank]) return;
      const targets = world.table.targets.filter((t) => t.bank === bank);
      const mid = targets[Math.floor(targets.length / 2)]!;
      const bonus = POINTS.bankBonus * LEVELS[world.game.level]!.multiplier;
      popup(mid.x + 20, mid.y - 50, `BANK +${bonus}`, COLOR.bullet, 26, 1600);
      for (const t of targets) burst(t.x, t.y, COLOR.target, 18, 0.3);
    });
    wasBankDown = bankDown;
  };

  const stepEffects = (dt: number) => {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]!;
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.985;
      p.vy = p.vy * 0.985 + 0.0004 * dt;
    }
    for (let i = popups.length - 1; i >= 0; i--) {
      const p = popups[i]!;
      p.life -= dt;
      if (p.life <= 0) popups.splice(i, 1);
      else p.y -= 0.035 * dt;
    }
  };

  const drawEffects = () => {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    noGlow(ctx);
    for (const p of particles) {
      const k = p.life / p.max;
      ctx.fillStyle = rgba(p.color, k);
      circle(ctx, p.x, p.y, p.size * (0.5 + k));
    }
    ctx.restore();
    for (const p of popups) {
      const k = p.life / p.max;
      const grow = 1 + 0.25 * Math.max(0, (k - 0.85) / 0.15);
      ctx.globalAlpha = Math.min(1, k * 2.5);
      glow(ctx, p.color, 12);
      text(p.text, p.x, p.y, p.size * grow, 'center', FONT, '800');
      ctx.globalAlpha = 1;
    }
    noGlow(ctx);
  };

  // ---------- live table pieces ----------

  const drawGate = (world: World) => {
    const { a, b, width } = world.table.gate.line;
    if (world.gateClosed) tube(ctx, a, b, width, COLOR.wall, 12);
    else {
      noGlow(ctx);
      ctx.strokeStyle = rgba(COLOR.dim, 0.8);
      ctx.setLineDash([6, 6]);
      line(ctx, a, b, 3);
      ctx.setLineDash([]);
    }
  };

  /** Placeholder door and final target; Phase 4 draws the castle door. */
  const drawDoor = (world: World, now: number) => {
    const { a, b, width } = world.table.door.line;
    if (!world.doorPassable) tube(ctx, a, b, width, world.game.doorOpen ? COLOR.bullet : COLOR.wall, 12);
    else {
      const pulse = 0.6 + 0.4 * Math.sin(now / 150);
      glow(ctx, COLOR.bullet, 20 * pulse);
      ctx.strokeStyle = rgba(COLOR.bullet, pulse);
      ctx.setLineDash([5, 5]);
      line(ctx, a, b, 3);
      ctx.setLineDash([]);
      noGlow(ctx);
      text('OPEN', DOOR.x, DOOR.y + 30, 14, 'center', FONT, '800');
    }
    if (world.finalTarget) {
      const { x, y, r } = DOOR.finalTarget;
      glow(ctx, COLOR.bullet, 24);
      ctx.fillStyle = COLOR.bullet;
      circle(ctx, x, y, r * (0.9 + 0.1 * Math.sin(now / 120)));
      noGlow(ctx);
    }
  };

  const drawRollovers = (world: World, lit: (label: string) => number) => {
    for (const r of world.table.rollovers) {
      const k = lit(r.body.label);
      noGlow(ctx);
      ctx.fillStyle = '#0a0d22';
      circle(ctx, r.x, r.y, 10);
      ctx.lineWidth = 2;
      ctx.strokeStyle = rgba(COLOR.rollover, 0.35 + 0.65 * k);
      circle(ctx, r.x, r.y, 10, false);
      if (k > 0) {
        glow(ctx, COLOR.rollover, 24 * k);
        const g = ctx.createRadialGradient(r.x - 2, r.y - 2, 0, r.x, r.y, 9);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.4, COLOR.rollover);
        g.addColorStop(1, rgba(COLOR.rollover, 0.2));
        ctx.fillStyle = g;
        ctx.globalAlpha = k;
        circle(ctx, r.x, r.y, 8);
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = rgba(COLOR.rollover, 0.18);
        circle(ctx, r.x, r.y, 5);
      }
    }
    noGlow(ctx);
  };

  const drawBumpers = (world: World, lit: (label: string) => number, now: number) => {
    world.table.bumpers.forEach((b, i) => {
      const k = lit(b.body.label);
      const { x, y, r } = b;
      // Drop shadow.
      noGlow(ctx);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      circle(ctx, x + 4, y + 6, r + 1);

      // Outer skirt ring.
      glow(ctx, k > 0 ? '#ffffff' : COLOR.bumper, 14 + 22 * k);
      ctx.lineWidth = 4;
      circle(ctx, x, y, r - 2, false);
      noGlow(ctx);

      const skirt = ctx.createRadialGradient(x, y, r * 0.5, x, y, r - 3);
      skirt.addColorStop(0, '#062a2a');
      skirt.addColorStop(1, '#0d4f4a');
      ctx.fillStyle = skirt;
      circle(ctx, x, y, r - 4);

      // Spinning dashed ring.
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(now / (700 + i * 120) * (i % 2 ? -1 : 1));
      ctx.strokeStyle = rgba(COLOR.bumper, 0.55 + 0.45 * k);
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 6]);
      circle(ctx, 0, 0, r - 9, false);
      ctx.setLineDash([]);
      ctx.restore();

      // Domed cap.
      const capR = r - 14 + 4 * k;
      const cap = ctx.createRadialGradient(x - capR * 0.35, y - capR * 0.4, 1, x, y, capR);
      cap.addColorStop(0, '#ffffff');
      cap.addColorStop(0.35, k > 0 ? '#ffffff' : '#8ffff0');
      cap.addColorStop(1, k > 0 ? COLOR.bumper : '#089c86');
      glow(ctx, COLOR.bumper, 10 + 20 * k);
      ctx.fillStyle = cap;
      circle(ctx, x, y, capR);
      noGlow(ctx);

      // Shockwave ring while lit.
      if (k > 0) {
        ctx.strokeStyle = rgba('#ffffff', k * 0.8);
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
      glow(ctx, k > 0 ? '#ffffff' : COLOR.sling, 12 + 20 * k);
      ctx.lineWidth = 8 + 2 * k;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.quadraticCurveTo(mid.x, mid.y, tip.x, tip.y);
      ctx.stroke();
      noGlow(ctx);
      ctx.strokeStyle = rgba('#fff4e0', 0.6 + 0.4 * k);
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  };

  const drawTargets = (world: World) => {
    world.table.targets.forEach((t) => {
      const down = world.banks[t.bank]!.down[t.index];
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.angle);
      if (down) {
        noGlow(ctx);
        ctx.fillStyle = '#1a1433';
        ctx.fillRect(-t.w / 2, -2, t.w, 4);
        ctx.fillStyle = rgba(COLOR.target, 0.35);
        ctx.fillRect(-t.w / 2 + 3, -0.5, t.w - 6, 1);
      } else {
        glow(ctx, COLOR.target, 14);
        const g = ctx.createLinearGradient(0, -t.h / 2, 0, t.h / 2);
        g.addColorStop(0, '#e6ccff');
        g.addColorStop(0.45, COLOR.target);
        g.addColorStop(1, '#4e1f8a');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.roundRect(-t.w / 2, -t.h / 2, t.w, t.h, 3);
        ctx.fill();
        noGlow(ctx);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.fillRect(-t.w / 2 + 4, -t.h / 2 + 1.5, t.w - 8, 1.5);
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

    noGlow(ctx);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
    line(ctx, { x: a.x + 4, y: a.y + 6 }, { x: b.x + 4, y: b.y + 6 }, FLIPPER.thickness);

    glow(ctx, COLOR.paddle, 18);
    line(ctx, a, b, FLIPPER.thickness);
    noGlow(ctx);
    // Tapered inner body.
    ctx.strokeStyle = '#ff9cf8';
    line(ctx, a, b, FLIPPER.thickness - 7);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    line(ctx, at(inset + 4, -2.5), at(FLIPPER.length - inset - 6, -2.5), 2);

    // Chrome pivot cap.
    const p = f.pivot;
    const g = ctx.createRadialGradient(p.x - 1.5, p.y - 1.5, 0.5, p.x, p.y, 5);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(1, '#5a4a70');
    ctx.fillStyle = g;
    circle(ctx, p.x, p.y, 4.5);
  };

  const drawPlunger = (world: World) => {
    const power = world.plungerPower;
    const top = PLUNGER.restY + power * PLUNGER.travel;
    const x = TABLE.laneCenterX;
    const bottom = TABLE.height - 2;
    const hot = power > 0;

    // Spring.
    noGlow(ctx);
    ctx.strokeStyle = hot ? rgba(COLOR.bullet, 0.5 + power * 0.5) : 'rgba(180, 190, 220, 0.55)';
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

    // Knob.
    const color = hot ? COLOR.bullet : COLOR.sling;
    glow(ctx, color, 10 + power * 20);
    ctx.beginPath();
    ctx.roundRect(x - 12, top - 1, 24, 7, 3);
    ctx.fill();
    noGlow(ctx);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.fillRect(x - 9, top, 18, 1.5);

    // Power gauge in the lane.
    if (hot) {
      const h = 120;
      const y0 = top - 20;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fillRect(x - 2, y0 - h, 4, h);
      const g = ctx.createLinearGradient(0, y0, 0, y0 - h);
      g.addColorStop(0, COLOR.bumper);
      g.addColorStop(1, COLOR.bullet);
      glow(ctx, COLOR.bullet, 10);
      ctx.fillStyle = g;
      ctx.fillRect(x - 2, y0 - h * power, 4, h * power);
      noGlow(ctx);
    }
  };

  const drawAim = (world: World) => {
    if (!world.aim.active) return;
    const { spawnX: x, spawnY: y } = BULLET;
    const dir = (angle: number) => ({ x: Math.sin(angle), y: -Math.cos(angle) });
    const at = (angle: number, length: number) => ({ x: x + dir(angle).x * length, y: y + dir(angle).y * length });

    // Range fan.
    noGlow(ctx);
    const fan = ctx.createRadialGradient(x, y, 10, x, y, 110);
    fan.addColorStop(0, rgba(COLOR.bullet, 0.18));
    fan.addColorStop(1, rgba(COLOR.bullet, 0));
    ctx.fillStyle = fan;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, 110, -Math.PI / 2 - AIM.maxAngle, -Math.PI / 2 + AIM.maxAngle);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgba(COLOR.bullet, 0.25);
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 6]);
    ctx.stroke();

    // Sight line.
    const a = world.aim.angle;
    ctx.lineDashOffset = -performance.now() / 30;
    ctx.strokeStyle = rgba(COLOR.bullet, 0.45);
    ctx.setLineDash([2, 10]);
    line(ctx, at(a, 100), at(a, 420), 3);
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;

    const tip = at(a, 92);
    glow(ctx, COLOR.bullet, 18);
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
    ctx.fillStyle = '#fff6c4';
    circle(ctx, x, y, 5);
  };

  const drawTrail = (points: Point[], radius: number, color: string) => {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    noGlow(ctx);
    points.forEach((p, i) => {
      const k = (i + 1) / points.length;
      ctx.fillStyle = rgba(color, 0.22 * k * k);
      circle(ctx, p.x, p.y, radius * (0.35 + 0.65 * k));
    });
    ctx.restore();
  };

  const drawBall = (world: World) => {
    const { x, y } = world.ball.position;
    const last = trail[trail.length - 1];
    // A big jump means a new ball was served; don't streak across the table.
    if (last && Math.hypot(last.x - x, last.y - y) > 80) trail.length = 0;
    if (world.game.status !== 'paused') {
      trail.push({ x, y });
      if (trail.length > 14) trail.shift();
    }
    drawTrail(trail, PHYSICS.ballRadius, '#9fc3ff');

    const r = PHYSICS.ballRadius;
    noGlow(ctx);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    circle(ctx, x + 4, y + 6, r);

    glow(ctx, '#bfe0ff', 14);
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.45, r * 0.1, x, y, r);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.3, '#e4ecf8');
    g.addColorStop(0.75, '#7d8aa6');
    g.addColorStop(1, '#2a3146');
    ctx.fillStyle = g;
    circle(ctx, x, y, r);
    noGlow(ctx);
    // Reflected neon from the table.
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = rgba(COLOR.paddle, 0.55);
    ctx.beginPath();
    ctx.arc(x, y, r - 1.5, Math.PI * 0.15, Math.PI * 0.75);
    ctx.stroke();
    ctx.strokeStyle = rgba(COLOR.bumper, 0.5);
    ctx.beginPath();
    ctx.arc(x, y, r - 1.5, Math.PI * 1.1, Math.PI * 1.4);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    circle(ctx, x - r * 0.38, y - r * 0.42, r * 0.2);
  };

  const drawBullets = (world: World) => {
    const alive = new Set<unknown>();
    for (const b of world.bullets) {
      alive.add(b.body);
      let t = bulletTrails.get(b.body);
      if (!t) bulletTrails.set(b.body, (t = []));
      if (world.game.status !== 'paused') {
        t.push({ x: b.body.position.x, y: b.body.position.y });
        if (t.length > 18) t.shift();
      }
      drawTrail(t, BULLET.radius * 1.4, COLOR.bullet);
      const { x, y } = b.body.position;
      glow(ctx, COLOR.bullet, 22);
      circle(ctx, x, y, BULLET.radius);
      noGlow(ctx);
      ctx.fillStyle = '#fffbe0';
      circle(ctx, x, y, BULLET.radius * 0.55);
    }
    for (const key of bulletTrails.keys()) if (!alive.has(key)) bulletTrails.delete(key);
  };

  // ---------- HUD and overlays ----------

  const drawHud = (world: World, now: number) => {
    const { game, charge } = world;
    shown += (game.score - shown) * 0.18;
    if (Math.abs(game.score - shown) < 1) shown = game.score;

    noGlow(ctx);
    ctx.fillStyle = rgba(COLOR.text, 0.5);
    text('SCORE', 16, 15, 10, 'left', FONT, '700');
    glow(ctx, COLOR.text, 8);
    ctx.fillStyle = '#ffffff';
    text(Math.round(shown).toLocaleString('en-US'), 16, 35, 26, 'left', MONO, '800');

    noGlow(ctx);
    ctx.fillStyle = rgba(COLOR.text, 0.5);
    text('HIGH', TABLE.width - 16, 15, 10, 'right');
    ctx.fillStyle = rgba(COLOR.bullet, 0.9);
    text(game.highScore.toLocaleString('en-US'), TABLE.width - 16, 31, 16, 'right', MONO, '700');

    // Balls left as little chrome balls.
    for (let i = 0; i < Math.max(0, game.ballsLeft); i++) {
      const bx = TABLE.width - 22 - i * 18;
      const by = 52;
      const g = ctx.createRadialGradient(bx - 2, by - 2, 0.5, bx, by, 6);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(1, '#5c6884');
      ctx.fillStyle = g;
      circle(ctx, bx, by, 6);
    }

    // Segmented charge meter.
    const full = isFull(charge);
    const x = 200;
    const y = 18;
    const w = 220;
    const h = 14;
    const segments = 20;
    const fill = (charge.value / charge.threshold) * segments;
    const pulse = full ? 0.5 + 0.5 * Math.sin(now / 120) : 0;
    ctx.fillStyle = rgba(COLOR.text, 0.5);
    text('CHARGE', x, y - 8 + 1, 10, 'left');
    for (let i = 0; i < segments; i++) {
      const sx = x + (i * w) / segments;
      const sw = w / segments - 2;
      const k = Math.max(0, Math.min(1, fill - i));
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.fillRect(sx, y + 2, sw, h);
      if (k <= 0) continue;
      const t = i / (segments - 1);
      const color = full ? COLOR.bullet : t < 0.5 ? COLOR.bumper : t < 0.85 ? '#7cf7a0' : COLOR.bullet;
      glow(ctx, color, full ? 8 + 10 * pulse : 6);
      ctx.globalAlpha = 0.35 + 0.65 * k;
      ctx.fillRect(sx, y + 2, sw, h);
      ctx.globalAlpha = 1;
      noGlow(ctx);
    }
    if (full) {
      glow(ctx, COLOR.bullet, 6 + 10 * pulse);
      ctx.globalAlpha = 0.7 + 0.3 * pulse;
      text('READY — HOLD SPACE', x + w / 2, y + 34, 12, 'center', FONT, '800');
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = rgba(COLOR.text, 0.35);
      text(`${Math.floor(charge.value)} / ${charge.threshold}`, x + w / 2, y + 34, 11, 'center', MONO, '600');
    }
    noGlow(ctx);
  };

  const overlay = (title: string, subtitle: string, color: string, now: number) => {
    noGlow(ctx);
    ctx.fillStyle = 'rgba(4, 5, 13, 0.72)';
    ctx.fillRect(0, 0, TABLE.width, TABLE.height);

    const cw = 400;
    const ch = 170;
    const cx = TABLE.centerX - cw / 2;
    const cy = 450;
    const panel = ctx.createLinearGradient(0, cy, 0, cy + ch);
    panel.addColorStop(0, 'rgba(26, 20, 64, 0.95)');
    panel.addColorStop(1, 'rgba(10, 10, 30, 0.95)');
    ctx.fillStyle = panel;
    ctx.beginPath();
    ctx.roundRect(cx, cy, cw, ch, 16);
    ctx.fill();
    glow(ctx, color, 18);
    ctx.lineWidth = 2;
    ctx.stroke();

    const grad = ctx.createLinearGradient(cx, 0, cx + cw, 0);
    grad.addColorStop(0, COLOR.bumper);
    grad.addColorStop(0.5, color);
    grad.addColorStop(1, COLOR.bullet);
    glow(ctx, color, 20);
    ctx.fillStyle = grad;
    text(title, TABLE.centerX, cy + 68, 50, 'center', FONT, '900');
    noGlow(ctx);
    ctx.fillStyle = rgba(COLOR.text, 0.65 + 0.35 * Math.sin(now / 300));
    text(subtitle, TABLE.centerX, cy + 124, 17, 'center', FONT, '600');
  };

  // ---------- frame ----------

  return (world: World) => {
    const now = performance.now();
    const dt = Math.min(50, now - lastFrame);
    lastFrame = now;
    if (backdropFor !== world.table) {
      drawBackdrop(world);
      backdropFor = world.table;
      hittables = null;
      wasBankDown = [];
    }

    const { status } = world.game;
    detectHits(world);
    if (status !== 'paused') stepEffects(dt);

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
    drawGate(world);
    drawDoor(world, now);
    drawRollovers(world, lit);
    drawTargets(world);
    drawSlingshots(world, lit);
    drawBumpers(world, lit, now);
    drawPlunger(world);
    drawFlipper(world.left);
    drawFlipper(world.right);
    drawAim(world);
    drawBullets(world);
    drawBall(world);
    drawEffects();

    const { transition } = world;
    if (transition && status !== 'paused') {
      const next = LEVELS[transition.toLevel]!;
      const k = 1 - (transition.untilMs - world.time) / TRANSITION_MS;
      ctx.globalAlpha = Math.min(1, k * 3);
      overlay(`LEVEL ${transition.toLevel + 1}`, `${next.pony} ×${next.multiplier}`, COLOR.bullet, now);
      ctx.globalAlpha = 1;
    } else if (status === 'won')
      overlay(
        'YOU WIN!',
        `score ${world.game.score.toLocaleString('en-US')} · best ${world.game.highScore.toLocaleString('en-US')} — Enter`,
        COLOR.bullet,
        now,
      );
    else if (status === 'paused') overlay('PAUSED', 'press P to resume', COLOR.bumper, now);
    else if (status === 'gameOver')
      overlay('GAME OVER', `score ${world.game.score.toLocaleString('en-US')} — press Enter`, COLOR.paddle, now);
    else if (status === 'ready' && world.ballOnPlunger) {
      ctx.globalAlpha = 0.6 + 0.4 * Math.sin(now / 250);
      glow(ctx, COLOR.text, 8);
      text('hold ↓ and release to launch', TABLE.centerX, 650, 17, 'center', FONT, '600');
      ctx.globalAlpha = 1;
      noGlow(ctx);
    }
  };
}
