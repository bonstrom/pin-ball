import Matter from 'matter-js';
import { FLIPPER } from './config';
import { CATEGORY } from './table';

const { Bodies, Body } = Matter;

// Matter 0.20 accepts `updateVelocity`, which @types/matter-js does not declare yet.
const move = Body.setPosition as (body: Matter.Body, position: Matter.Vector, updateVelocity: boolean) => void;
const turn = Body.setAngle as (body: Matter.Body, angle: number, updateVelocity: boolean) => void;

/**
 * Kinematic flipper: a static body we rotate about its pivot every substep.
 * Passing `updateVelocity` to Matter lets the motion transfer to the ball.
 */
export interface Flipper {
  body: Matter.Body;
  pivot: { x: number; y: number };
  /** Current angle in radians (canvas convention: positive is clockwise). */
  angle: number;
  rest: number;
  active: number;
}

const rad = (deg: number) => (deg * Math.PI) / 180;

function centre(f: Pick<Flipper, 'pivot' | 'angle'>) {
  return {
    x: f.pivot.x + (Math.cos(f.angle) * FLIPPER.length) / 2,
    y: f.pivot.y + (Math.sin(f.angle) * FLIPPER.length) / 2,
  };
}

export function createFlipper(side: 'left' | 'right'): Flipper {
  const left = side === 'left';
  const pivot = { x: left ? FLIPPER.leftPivotX : FLIPPER.rightPivotX, y: FLIPPER.pivotY };
  const rest = left ? rad(FLIPPER.restAngle) : Math.PI - rad(FLIPPER.restAngle);
  const active = left ? -rad(FLIPPER.activeAngle) : Math.PI + rad(FLIPPER.activeAngle);
  const c = centre({ pivot, angle: rest });
  const body = Bodies.rectangle(c.x, c.y, FLIPPER.length + FLIPPER.thickness / 2, FLIPPER.thickness, {
    isStatic: true,
    chamfer: { radius: FLIPPER.thickness / 2 - 0.5 },
    label: `paddle:${side}`,
    collisionFilter: { category: CATEGORY.PADDLE, mask: CATEGORY.BALL },
  });
  Body.setAngle(body, rest);
  return { body, pivot, angle: rest, rest, active };
}

export function updateFlipper(f: Flipper, pressed: boolean, dtSeconds: number): void {
  const goal = pressed ? f.active : f.rest;
  const maxStep = (pressed ? FLIPPER.upSpeed : FLIPPER.downSpeed) * dtSeconds;
  f.angle += Math.max(-maxStep, Math.min(maxStep, goal - f.angle));
  move(f.body, centre(f), true);
  turn(f.body, f.angle, true);
}
