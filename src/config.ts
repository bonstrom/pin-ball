/** All tunable constants. Distances are table pixels; speeds are pixels per 1/60 s. */

export const TABLE = {
  width: 600,
  height: 900,
  hudHeight: 70,
  left: 20,
  right: 580,
  /** Inner x of the wall between playfield and plunger lane. */
  laneWallX: 540,
  /** Horizontal centre of the playfield (excludes the plunger lane). */
  centerX: 277.5,
  laneCenterX: 562.5,
} as const;

export const PHYSICS = {
  gravity: 0.9,
  stepMs: 1000 / 60,
  /** Physics substeps per frame; keeps fast bodies from tunnelling. */
  substeps: 8,
  maxSpeed: 30,
  ballRadius: 11,
  ballRestitution: 0.4,
  ballFriction: 0.005,
  ballFrictionAir: 0.002,
} as const;

export const FLIPPER = {
  length: 100,
  thickness: 16,
  pivotY: 800,
  leftPivotX: 160,
  rightPivotX: 395,
  /** Degrees below horizontal when resting. */
  restAngle: 28,
  /** Degrees above horizontal when raised. */
  activeAngle: 28,
  /** Radians per second. */
  upSpeed: 18,
  downSpeed: 12,
} as const;

export const PLUNGER = {
  minSpeed: 12,
  maxSpeed: 28,
  chargeMs: 900,
  restY: 861,
  travel: 25,
} as const;

export const KICK = {
  bumperSpeed: 11,
  slingshotSpeed: 8,
  /** Slingshots ignore gentle touches slower than this, so a ball can roll off. */
  slingshotMinImpact: 1.2,
} as const;

export const POINTS = {
  bumper: 100,
  slingshot: 10,
  target: 250,
  bankBonus: 1000,
  rollover: 50,
} as const;

export const CHARGE_THRESHOLD = 1000;

export const AIM = {
  maxAngle: (75 * Math.PI) / 180,
  /** Radians per second. */
  rotateSpeed: 1.8,
} as const;

export const BULLET = {
  radius: 6,
  speed: 24,
  density: 0.002,
  spawnX: TABLE.centerX,
  spawnY: 840,
  /** Safety net for a bullet that comes to rest somewhere. */
  maxLifeMs: 12000,
} as const;

export const BALLS_PER_GAME = 3;
export const HIGH_SCORE_KEY = 'pinball.highScore';
