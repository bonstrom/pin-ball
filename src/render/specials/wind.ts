/**
 * Gale's wind (issue 3b, rules in `src/specials/wind.ts`): streaks racing across the two open
 * areas either side of the funnel (the layout's `streaks` rectangles). A second before a gust a
 * few faint streaks and a pair of chevrons show which way it will blow; while it blows the
 * streaks are many and fast. Nothing is drawn in calm air. One path per area: cheap to draw.
 */
import { windOf, windPhase, WIND } from '../../specials/wind';
import { rgba } from '../../theme';
import type { DrawFrame, Drawing } from '../hooks';
import { WHITE } from '../kit';

/** Streaks per area, and how long each is (table px). */
const STREAKS = 7;
const LENGTH = 26;

function draw(c: CanvasRenderingContext2D, { world, theme }: DrawFrame): void {
  const state = windOf(world);
  if (!state) return;
  const phase = windPhase(world, state);
  if (phase === 'calm') return;
  const t = world.time - state.gustAt;
  // 0..1: rises through the warning, full while it blows, fades over its last 400 ms.
  const k = phase === 'warning' ? 0.5 * (1 + t / WIND.warnMs) : Math.min(1, (WIND.blowMs - t) / 400);
  const speed = phase === 'warning' ? 0.12 : 0.45;
  const dir = state.dir;
  c.lineCap = 'round';
  for (const [z, area] of state.spec.streaks.entries()) {
    const span = area.w + LENGTH;
    c.beginPath();
    for (let i = 0; i < STREAKS; i++) {
      // Only every other streak during the warning.
      if (phase === 'warning' && i % 2) continue;
      const y = area.y + ((i + 0.5) * area.h) / STREAKS + 4 * Math.sin(world.time / 300 + i + z);
      const run = (world.time * speed * (1 + (i % 3) * 0.25) + i * 41 + z * 17) % span;
      const head = dir > 0 ? area.x + run : area.x + area.w - run;
      const tail = head - dir * LENGTH * (phase === 'warning' ? 0.6 : 1);
      const clip = (v: number) => Math.max(area.x, Math.min(area.x + area.w, v));
      if (clip(head) === clip(tail)) continue;
      c.moveTo(clip(tail), y);
      c.lineTo(clip(head), y);
    }
    c.strokeStyle = rgba(theme.outline, 0.35 * k);
    c.lineWidth = 4.5;
    c.stroke();
    c.strokeStyle = rgba(WHITE, 0.95 * k);
    c.lineWidth = 2.2;
    c.stroke();
    if (phase === 'warning') {
      // Two chevrons in the middle of each area point the way it will blow.
      const cx = area.x + area.w / 2;
      const cy = area.y + area.h / 2;
      c.beginPath();
      for (const off of [-7, 7]) {
        c.moveTo(cx + off - dir * 5, cy - 8);
        c.lineTo(cx + off + dir * 4, cy);
        c.lineTo(cx + off - dir * 5, cy + 8);
      }
      c.strokeStyle = rgba(theme.outline, 0.5 * k + 0.2);
      c.lineWidth = 2.5;
      c.lineJoin = 'round';
      c.stroke();
    }
  }
}

export const windDrawing: Drawing = { underBall: draw };
