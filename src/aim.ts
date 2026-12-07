import { AIM } from './config';

export interface Aim {
  active: boolean;
  /** Radians from straight up; negative is left, positive is right. */
  angle: number;
}

export function createAim(): Aim {
  return { active: false, angle: 0 };
}

/** Call on the Space key-down edge. Aim mode starts only if the meter is full right then. */
export function pressSpace(aim: Aim, meterFull: boolean): void {
  if (aim.active || !meterFull) return;
  aim.active = true;
  aim.angle = 0;
}

/** direction: -1 rotates left, +1 rotates right, 0 holds. */
export function rotateAim(aim: Aim, direction: number, dtSeconds: number): void {
  if (!aim.active) return;
  const next = aim.angle + direction * AIM.rotateSpeed * dtSeconds;
  aim.angle = Math.max(-AIM.maxAngle, Math.min(AIM.maxAngle, next));
}

/** Call when Space is no longer held. Returns the firing angle, or null if not aiming. */
export function releaseSpace(aim: Aim): number | null {
  if (!aim.active) return null;
  aim.active = false;
  return aim.angle;
}

export function aimVelocity(angle: number, speed: number): { x: number; y: number } {
  return { x: Math.sin(angle) * speed, y: -Math.cos(angle) * speed };
}
