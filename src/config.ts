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
  ramp: 500,
  spinner: 20,
  saucer: 300,
  mover: 400,
  skillShot: 1500,
  /** Per combo step: a 3-combo pays 3 × this (issue 1d). */
  combo: 250,
  /** Missions 1 and 2 of a set (issue 3a), plus a full magic meter. */
  mission: 2000,
  /** Mission 3 (issue 3a): the set is done; it also starts the multiball. */
  missionSet: 5000,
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
/**
 * Ball saver: a ball that drains within this long of its plunger launch is served again for free
 * (once per ball). About 1.5 s of it goes on the trip up the lane.
 */
export const BALL_SAVE_MS = 10000;

export const PERF = {
  /**
   * The canvas is drawn at most at this many pixels per CSS pixel. Phones report 2.6-3.5, which
   * is up to 9x the pixels of a ratio of 1 for every frame; text and thin lines still look sharp at 2.
   */
  maxPixelRatio: 2,
  /**
   * At most this many physics steps run in one animation frame; a longer backlog is dropped and
   * the game runs slower instead of making the next frame slower still.
   */
  maxStepsPerFrame: 6,
} as const;

/** On-screen touch controls (table coordinates; y = 0 is the top of the table, below the HUD). */
export const TOUCH = {
  /** Paddle buttons sit outside each flipper, over the dead space under the guides. */
  buttonRadius: 40,
  buttonY: 850,
  leftButtonX: 85,
  rightButtonX: 2 * TABLE.centerX - 85,
  /** Tap within this distance of the sparkle spawn to aim, and again to fire. */
  shotRadius: 50,
  /** Below this, a touch left or right of the centre works a flipper (generous for thumbs). */
  flipperZoneY: 690,
  /** Below this, a touch in the plunger lane works the plunger. */
  plungerZoneY: 560,
} as const;

/** Multiball (issue 1c): 3 balls, double points, a short grace period that re-launches drains. */
export const MULTIBALL = {
  /** Balls in play during a multiball. */
  balls: 3,
  /** Extra balls leave the plunger lane one after another, at least this far apart. */
  launchGapMs: 600,
  /** Fixed launch speed of an extra ball: a strong plunger shot that goes over the dome. */
  launchSpeed: 26,
  /** For this long after the start, a drained ball is put back in the lane and re-launched for free. */
  graceMs: 8000,
  /** Score multiplier while a multiball runs (`world.setMultiplier('multiball', …)`). */
  multiplier: 2,
} as const;

/** Skill shot (issue 1d): the lit lane must be hit this soon after the launch, before any flipper touch. */
export const SKILL_SHOT = {
  windowMs: 6000,
} as const;

/**
 * Combos (issue 1d): shots of these kinds within `windowMs` of each other chain up to `maxStep`.
 * Kinds from other issues (ramps, spinners, saucers, movers) are listed by name; a kind nothing
 * reports never fires.
 */
export const COMBO = {
  kinds: ['bank', 'ramp', 'saucer', 'spinnerStart', 'mover'] as readonly string[],
  windowMs: 4000,
  maxStep: 5,
} as const;

/** End-of-ball bonus (issue 1d): base points per counted shot, and how long a drain holds the next serve. */
export const BALL_BONUS = {
  bumper: 10,
  target: 50,
  combo: 100,
  /** The count-up after a drain holds the next serve this long (a flipper press skips it). */
  holdMs: 2000,
  /** The total counts up over this long, in `ticks` steps; the card then waits for the serve. */
  countMs: 1200,
  ticks: 8,
} as const;

/** Pony specials (issue 3b): base points per award, multiplied like every other award. */
export const SPECIAL = {
  /** Catching a butterfly (Buttercup). */
  butterfly: 400,
  /** Catching the falling apple (Cider). */
  apple: 1500,
  /** A ride in the balloon (Confetti). */
  balloon: 500,
  /** Lighting the prism (Crystal); the double points it lights pay more. */
  prism: 250,
  /** One pass round the star magnet (Nova). */
  magnet: 300,
} as const;

/**
 * Win bonus (issue 3c): paid when the final star ends the game. Flat: the same on every
 * difficulty, no level multiplier, no named multiplier. Kept out of `POINTS` so it cannot be
 * passed to `award()`; it is read in `win()` in `src/game-state.ts` and nowhere else.
 */
export const WIN_BONUS = { base: 50000, perSpareBall: 25000 } as const;
