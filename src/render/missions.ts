/**
 * Drawing for missions (issue 3a), state from `missionPlay(world)` (`src/missions-feature.ts`):
 * - hud: the mission line in `HUD_SLOTS.mission`: three pips (done, current, to come), the
 *   current mission's title and its progress; "MULTIBALL!" while the finished set waits;
 * - underBall: the shots the current mission needs, pulsing in the palette's accent colour (the
 *   lit-lane look of issue 1d): ramp mouths, saucers, spinners, moving targets, drop-target banks,
 *   bumpers and rollovers. One glow (shadow blur) per frame for all of them;
 * - overBall: a "MISSION DONE" banner at the bottom of the popup slot naming the reward. After
 *   mission 3 it waits for the multiball banner (issue 1c) to finish, so the two never overlap.
 */
import { COMBO } from '../config';
import { MISSION_BANNER_MS, missionPlay, type MissionBanner } from '../missions-feature';
import { currentMission, MISSIONS_PER_SET, type Goal } from '../missions';
import { multiballState } from '../multiball';
import { unit } from '../ramp-geometry';
import { rampsOf } from '../ramps';
import { scoringExtras } from '../scoring-extras';
import { rgba } from '../theme';
import { toysOf } from '../toys';
import type { Point } from '../table';
import type { World } from '../world';
import { BANNER_MS as MULTIBALL_BANNER_MS } from './multiball';
import { HUD_SLOTS, POPUP_SLOT, type Drawing, type DrawFrame } from './hooks';

/** One lit spot: a ring (`r`) at a point, or a bar across a ramp mouth (`to`). */
export interface LitSpot {
  at: Point;
  r?: number;
  to?: Point;
}

const fmt = (n: number) => n.toLocaleString('en-US');
/** How far in front of a ramp's mouth its lit bar is drawn (issue 1a's arrows start 22 px out). */
const RAMP_BAR_GAP = 12;

/** Every element on `world`'s table that a shot of `kind` (and `id`, if given) can come from. */
function spotsOf(world: World, kind: string, id: string | undefined): LitSpot[] {
  const want = (elementId: string) => id === undefined || id === elementId;
  const toys = toysOf(world);
  const { table } = world;
  switch (kind) {
    case 'ramp':
      // A bar just in front of the mouth: the mouth itself lies under the rail's see-through floor.
      return rampsOf(world)
        .filter((r) => want(r.spec.id))
        .map(({ spec: { entry } }) => {
          const d = unit(entry.direction);
          const back = (p: Point) => ({ x: p.x - d.x * RAMP_BAR_GAP, y: p.y - d.y * RAMP_BAR_GAP });
          return { at: back(entry.a), to: back(entry.b) };
        });
    case 'saucer':
      return toys.saucers.filter((s) => want(s.spec.id)).map((s) => ({ at: s.spec, r: s.spec.r + 7 }));
    case 'spinner':
    case 'spinnerStart':
      return toys.spinners.filter((s) => want(s.spec.id)).map((s) => ({ at: s.spec, r: s.spec.width / 2 + 7 }));
    case 'mover':
      return toys.movers.filter((m) => want(m.spec.id)).map((m) => ({ at: { ...m.body.position }, r: Math.max(m.spec.w, m.spec.h) / 2 + 6 }));
    case 'bank':
      return table.targets.filter((t) => want(String(t.bank))).map((t) => ({ at: t, r: t.w / 2 - 2 }));
    case 'bumper':
      return table.bumpers.filter((_, i) => want(String(i))).map((b) => ({ at: b, r: b.r + 6 }));
    case 'rollover':
    case 'skillShot':
      return table.rollovers.filter((_, i) => kind === 'skillShot' || want(String(i))).map((r) => ({ at: r, r: 14 }));
    case 'combo':
      // Any combo kind feeds a chain: light them all.
      return COMBO.kinds.flatMap((k) => spotsOf(world, k, undefined));
    default:
      return [];
  }
}

/** The spots `goal` lights on `world`'s table (exported for tests). */
export function litSpots(world: World, goal: Goal): LitSpot[] {
  return spotsOf(world, goal.kind, goal.id);
}

/** The lit shots of the current mission, all under one glow. */
function drawLitShots(c: CanvasRenderingContext2D, { world, theme, kit, now }: DrawFrame): void {
  const mission = currentMission(missionPlay(world).state, missionPlay(world).set);
  if (!mission || world.transition) return;
  const spots = litSpots(world, mission.goal);
  if (spots.length === 0) return;
  const pulse = 0.5 + 0.5 * Math.sin(now / 170);
  kit.glow(c, theme.accent, 6 + 8 * pulse, 0.85);
  c.strokeStyle = rgba(theme.accent, 0.55 + 0.45 * pulse);
  c.lineCap = 'round';
  // Rings in one path, ramp bars (thicker) in another: two strokes under the same glow.
  const rings = spots.filter((s) => !s.to);
  const bars = spots.filter((s) => s.to);
  if (rings.length > 0) {
    c.beginPath();
    for (const { at, r } of rings) {
      const radius = (r ?? 12) + 2 * pulse;
      c.moveTo(at.x + radius, at.y);
      c.arc(at.x, at.y, radius, 0, Math.PI * 2);
    }
    c.lineWidth = 2.5 + 1.5 * pulse;
    c.stroke();
  }
  if (bars.length > 0) {
    c.beginPath();
    for (const { at, to } of bars) {
      c.moveTo(at.x, at.y);
      c.lineTo(to!.x, to!.y);
    }
    c.lineWidth = 5 + 2 * pulse;
    c.stroke();
  }
  kit.noGlow(c);
}

/** The mission line: pips, title and progress, in the HUD slot under the door bar. */
function drawMissionLine(c: CanvasRenderingContext2D, { world, theme, kit, now }: DrawFrame): void {
  const play = missionPlay(world);
  const { x, y, w, h } = HUD_SLOTS.mission;
  const cy = y + h / 2;
  const { index, progress } = play.state;
  const pulse = 0.5 + 0.5 * Math.sin(now / 200);

  for (let i = 0; i < MISSIONS_PER_SET; i++) {
    const px = x + 5 + i * 9;
    if (i < index) {
      c.fillStyle = theme.accent;
      kit.circle(c, px, cy, 3.5);
    } else if (i === index) {
      c.fillStyle = rgba(theme.accent, 0.35 + 0.4 * pulse);
      kit.circle(c, px, cy, 3.5);
      c.strokeStyle = theme.accent;
      c.lineWidth = 1.2;
      kit.circle(c, px, cy, 3.5, false);
    } else {
      c.strokeStyle = rgba(theme.text, 0.4);
      c.lineWidth = 1.2;
      kit.circle(c, px, cy, 3.5, false);
    }
  }

  const textX = x + 32;
  const mission = currentMission(play.state, play.set);
  if (!mission) {
    // The set is done: its multiball is running, or owed until it can start.
    c.fillStyle = theme.accent;
    c.globalAlpha = 0.7 + 0.3 * pulse;
    kit.text(c, play.multiballOwed ? 'ALL DONE · MULTIBALL NEXT' : 'ALL DONE · MULTIBALL!', textX, cy, 10, 'left', '900');
    c.globalAlpha = 1;
    return;
  }
  c.fillStyle = rgba(theme.text, 0.85);
  kit.text(c, mission.title.toUpperCase(), textX, cy, 10, 'left', '800');
  c.fillStyle = theme.accent;
  kit.text(c, `${progress}/${mission.goal.count}`, x + w, cy, 10, 'right', '900');
}

/** When `banner` shows: after mission 3, once the multiball banner that started with it is gone. */
export function bannerStart(banner: MissionBanner, multiballStartedAt: number): number {
  if (banner.kind === 'set' && multiballStartedAt >= banner.at) return Math.max(banner.at, multiballStartedAt + MULTIBALL_BANNER_MS);
  return banner.at;
}

/** Per world: the banner already celebrated with a burst. */
const burstFor = new WeakMap<World, MissionBanner>();

/** "<TITLE> DONE!" and its reward, in a pill at the bottom of the popup slot. */
function drawBanner(c: CanvasRenderingContext2D, { world, theme, kit }: DrawFrame): void {
  const play = missionPlay(world);
  const banner = play.banner;
  if (!banner || world.transition || scoringExtras(world).count) return;
  const age = world.time - bannerStart(banner, multiballState(world).startedAt);
  if (age < 0 || age > MISSION_BANNER_MS) return;
  const alpha = Math.min(1, age / 120, (MISSION_BANNER_MS - age) / 300);
  if (alpha <= 0) return;

  const cx = POPUP_SLOT.x + POPUP_SLOT.w / 2;
  const h = 44;
  const cy = POPUP_SLOT.y + POPUP_SLOT.h - h / 2 - 2;
  if (burstFor.get(world) !== banner) {
    burstFor.set(world, banner);
    kit.burst(cx, cy, theme.accent, banner.kind === 'set' ? 26 : 16, 4);
  }
  const reward = banner.kind === 'set' ? 'MULTIBALL!' : 'MAGIC FULL';
  const title = `${banner.title.toUpperCase()} DONE!`;
  // Roughly the text width of the rounded font (no measureText: it is per frame).
  const w = Math.min(POPUP_SLOT.w - 8, Math.max(15 * 0.66 * title.length, 160) + 36);
  const pop = 1 + 0.2 * Math.max(0, 1 - age / 200);

  c.globalAlpha = alpha;
  c.translate(cx, cy);
  c.scale(pop, pop);
  kit.glow(c, theme.accent, 14, 0.6);
  c.fillStyle = rgba(theme.hud, 0.95);
  c.beginPath();
  c.roundRect(-w / 2, -h / 2, w, h, h / 2);
  c.fill();
  kit.noGlow(c);
  c.strokeStyle = theme.accent;
  c.lineWidth = 2.5;
  c.stroke();
  c.fillStyle = theme.text;
  kit.text(c, title, 0, -7, 15, 'center', '900');
  c.fillStyle = theme.accent;
  kit.text(c, `+${fmt(banner.points)} · ${reward}`, 0, 11, 11, 'center', '900');
}

export const missionsDrawing: Drawing = { underBall: drawLitShots, overBall: drawBanner, hud: drawMissionLine };
