/** The whole game simulation: physics plus rules. No DOM access. */
import Matter from 'matter-js';
import { aimVelocity, createAim, pressSpace, releaseSpace, rotateAim, type Aim } from './aim';
import { consume, createCharge, isFull, type Charge } from './charge';
import { BALL_SAVE_MS, BULLET, CHARGE_THRESHOLD, KICK, PHYSICS, PLUNGER, TABLE } from './config';
import type { Feature, HitHandler } from './features';
import { FEATURES } from './features/index';
import { createFlipper, updateFlipper, type Flipper } from './flippers';
import { advanceLevel, createGameState, currentTarget, drain, launch, restart, saveBall, win, type GameState, type ScoreResult } from './game-state';
import type { Difficulty } from './difficulty';
import { LAYOUTS } from './layouts';
import { FINAL_LEVEL, LEVELS } from './levels';
import {
  award,
  awardPoints,
  createTargetBank,
  hitTarget,
  resetBank,
  type ScoreContext,
  type ScoreKind,
  type Source,
  type TargetBank,
} from './scoring';
import { CATEGORY, createTable, DOOR, type Point, type Table } from './table';

const { Bodies, Body, Composite, Engine, Events } = Matter;

export interface Controls {
  left: boolean;
  right: boolean;
  /** ↓ held. */
  down: boolean;
  space: boolean;
  /** Space went down since the previous step. */
  spacePressed: boolean;
}

export const NO_CONTROLS: Controls = { left: false, right: false, down: false, space: false, spacePressed: false };

export type GameEvent =
  | 'bumper'
  | 'slingshot'
  | 'target'
  | 'bank'
  | 'rollover'
  | 'paddle'
  | 'drain'
  | 'ballSaved'
  | 'fire'
  | 'launch'
  | 'doorOpen'
  | 'levelUp'
  | 'victory'
  | 'rampEnter'
  | 'ramp'
  | 'spinner'
  | 'saucer'
  | 'mover'
  | 'multiballStart'
  | 'multiballEnd'
  | 'skillShot'
  | 'combo2'
  | 'combo3'
  | 'combo4'
  | 'combo5'
  | 'bonusTick'
  | 'bonusDone'
  | 'missionProgress'
  | 'missionDone'
  | 'missionSetDone'
  | 'butterfly'
  | 'appleDrop'
  | 'appleCatch'
  | 'balloon'
  | 'prism'
  | 'gust'
  | 'magnet'
  | 'winBonus';

/** The pause between the ball going through the door and the next table appearing. */
export interface Transition {
  toLevel: number;
  untilMs: number;
}

export interface Bullet {
  body: Matter.Body;
  ageMs: number;
}

/**
 * One ball. `state`: `live` = in play; `captured` = held in place but visible (saucer, balloon);
 * `parked` = out of sight (through the door, won, game over, waiting for a held serve).
 * `layer`: `upper` = riding a ramp rail (issue 1a); the core pulls and draws only `lower` balls.
 * Gate closed and door passable live in `body.collisionFilter.mask`, per ball.
 */
export interface Ball {
  body: Matter.Body;
  /** Has touched a flipper since it was served: only then does the door pull it and the final star count. */
  flipped: boolean;
  layer: 'lower' | 'upper';
  state: 'live' | 'captured' | 'parked';
  /** The ball saver already caught this ball once, so it gets no second saver. */
  saveUsed: boolean;
}

/** Why a ball leaves play: see `World.endBall`. */
export type BallEndReason = 'drain' | 'door' | 'star';

const BALL_MASK = CATEGORY.TABLE | CATEGORY.BULLET | CATEGORY.PADDLE;
const BULLET_MASK = CATEGORY.TABLE | CATEGORY.BALL | CATEGORY.GATE | CATEGORY.DOOR;
const HIT_COOLDOWN_MS = 100;
export const TRANSITION_MS = 2000;
const BANK_RESET_MS = 600;
const FLASH_MS = 150;

/** The part of a body label before the first `:` (`bumper:3` -> `bumper`). */
const labelKind = (label: string) => label.split(':')[0]!;

export class World {
  readonly engine = Engine.create({ positionIterations: 8, velocityIterations: 6 });
  /** Rebuilt on every level change; compare by reference to notice a new table. */
  table!: Table;
  readonly left: Flipper = createFlipper('left');
  readonly right: Flipper = createFlipper('right');
  readonly game: GameState;
  readonly charge: Charge = createCharge(CHARGE_THRESHOLD);
  readonly aim: Aim = createAim();
  /** One per drop-target bank of the current table. */
  banks: TargetBank[] = [];
  /** Every ball; never empty. Outside a multiball there is exactly one, also known as `ball`. */
  balls: Ball[] = [];
  bullets: Bullet[] = [];
  /** Plunger pull, 0..1. */
  plungerPower = 0;
  /** Simulated time in ms; frozen while paused. */
  time = 0;
  /** Body label -> time until which it is drawn lit. */
  readonly flashes = new Map<string, number>();
  /** Set while moving to the next level. */
  transition: Transition | null = null;
  /** The final-level star, present once the final level's target is reached. */
  finalTarget: Matter.Body | null = null;
  /**
   * Shot counts on this level, `shots[kind][id]` (e.g. `shots.bumper['2']`), written by `shot`.
   * Cleared on a level change.
   */
  shots: Record<string, Record<string, number>> = {};
  /** A multiball is running. A plain flag: issue 1c sets it; music and specials read it. */
  multiballActive = false;
  /** Named score multipliers (see `setMultiplier`); cleared on a level change and a new game. */
  readonly multipliers = new Map<string, number>();
  /** The feature modules this world calls: `FEATURES`, unless a test passes its own. */
  readonly features: readonly Feature[];
  /** The ball saver is on until this time (see `time`); 0 when off. Set by a plunger launch. */
  ballSaveUntil = 0;
  /** How many drains the ball saver has caught; the renderer watches it to celebrate a save. */
  ballSaves = 0;

  private events: GameEvent[] = [];
  private contacts: [Matter.Body, Matter.Body][] = [];
  private cooldowns = new Map<string, number>();
  /** Per bank: when to raise its targets again. */
  private bankResetAt: (number | null)[] = [];
  private flipperHeld = { left: false, right: false };
  /** Label kind -> collision handler: the world's own kinds plus every feature's `hits`. */
  private readonly hitHandlers = new Map<string, HitHandler>();
  /** Bodies added with `addBody`; removed on a level change. */
  private featureBodies: Matter.Body[] = [];
  /** Longest hold asked for with `holdServe` during the current `onBallEnd` round. */
  private serveHoldMs = 0;
  /**
   * Set by a feature's `onBallEnd` for the reason `star` (issue 3c): the winning ball's end-of-ball
   * bonus, already multiplied, handed to `win()` instead of being paid. Cleared after every ball end.
   */
  winBallBonus = 0;
  /** A held serve happens at this time; null when no serve is waiting. */
  private serveAt: number | null = null;

  constructor(highScore = 0, features: readonly Feature[] = FEATURES) {
    this.game = createGameState(highScore);
    this.features = features;
    this.registerHits();
    this.engine.gravity.y = PHYSICS.gravity;
    Composite.add(this.engine.world, [this.left.body, this.right.body]);
    this.buildLevel();
    Events.on(this.engine, 'collisionStart', (event) => {
      for (const pair of event.pairs) this.contacts.push([pair.bodyA, pair.bodyB]);
    });
  }

  /** The first ball's body (the only ball outside a multiball). */
  get ball(): Matter.Body {
    return this.balls[0]!.body;
  }

  /**
   * The first ball has touched a flipper since it was served. Only then does the door pull it and
   * does the final star count, so a plunger launch can't win on its own.
   */
  get ballFlipped(): boolean {
    return this.balls[0]!.flipped;
  }

  set ballFlipped(value: boolean) {
    this.balls[0]!.flipped = value;
  }

  /** True while the first ball is resting on, or close to, the plunger. */
  get ballOnPlunger(): boolean {
    return onPlunger(this.ball);
  }

  get gateClosed(): boolean {
    return (this.ball.collisionFilter.mask! & CATEGORY.GATE) !== 0;
  }

  /** A shot is ready: the meter is full and no sparkle is on the table. */
  get canFire(): boolean {
    return isFull(this.charge) && this.bullets.length === 0;
  }

  /** A drain right now would be caught by the ball saver. */
  get ballSaveActive(): boolean {
    return this.time < this.ballSaveUntil;
  }

  /** The first ball can pass the door (never true on the final level). */
  get doorPassable(): boolean {
    return passesDoor(this.ball);
  }

  /** A serve is being held (see `holdServe`). */
  get serveHeld(): boolean {
    return this.serveAt !== null;
  }

  takeEvents(): GameEvent[] {
    return this.events.splice(0);
  }

  // ---------- Feature API (see src/features.ts) ----------
  // Also free to read: `time`, `table`, `game`, `charge`, `bullets`, `transition`, `balls`,
  // `shots`, `multipliers`, `flashes`, `finalTarget`, `multiballActive` (issue 1c writes it).

  /** Queues a game event. Events are for sound only and carry no id. */
  emit(event: GameEvent): void {
    this.events.push(event);
  }

  /**
   * Scores a `POINTS` entry hit by `source`: base points times every multiplier, fills the meter
   * (ball only), opens the door when the level target is reached, and calls `onScore`.
   */
  score(kind: ScoreKind, source: Source = 'ball'): ScoreResult {
    const result = award(this.scoreContext(), source, kind);
    this.afterScore(result);
    return result;
  }

  /**
   * Scores a computed amount (combo steps, bonus counts) the same way as `score`: `basePoints`
   * times every multiplier. `kind` is what `onScore` is told.
   */
  scorePoints(basePoints: number, source: Source = 'ball', kind = 'points'): ScoreResult {
    const result = awardPoints(this.scoreContext(), source, basePoints, kind);
    this.afterScore(result);
    return result;
  }

  /**
   * The one way to say "this element was hit": adds 1 to `shots[kind][id]` and calls every
   * feature's `onShot`. `ball` is the ball that made the shot, or null for a bullet (or none).
   * The core reports `bumper`, `slingshot`, `rollover` (id = index), `target` (id =
   * `bank:index`) and `bank` (id = bank index), for ball and bullet hits alike.
   */
  shot(kind: string, id = '', ball: Ball | null = null): void {
    const counts = (this.shots[kind] ??= {});
    counts[id] = (counts[id] ?? 0) + 1;
    for (const f of this.features) f.onShot?.(this, kind, id, ball);
  }

  /** Lights the body with this label for `ms` (the renderer sparks the elements it knows). */
  flash(label: string, ms: number): void {
    this.flashes.set(label, this.time + ms);
  }

  /** Adds a body to the physics world; it is removed again on the next level change. */
  addBody(body: Matter.Body): void {
    Composite.add(this.engine.world, body);
    this.featureBodies.push(body);
  }

  removeBody(body: Matter.Body): void {
    Composite.remove(this.engine.world, body);
    this.featureBodies = this.featureBodies.filter((b) => b !== body);
  }

  /** Sets a named score multiplier (e.g. `'multiball'`, 2). All of them multiply together. */
  setMultiplier(name: string, value: number): void {
    this.multipliers.set(name, value);
  }

  clearMultiplier(name: string): void {
    this.multipliers.delete(name);
  }

  /** Puts an extra ball in play: live, lower layer, unflipped. It can use an open door. */
  addBall(position: Point, velocity: Point = { x: 0, y: 0 }): Ball {
    const ball = this.createBall(position.x, position.y);
    Body.setVelocity(ball.body, velocity);
    this.balls.push(ball);
    return ball;
  }

  /** Takes a ball out of play. `balls` is never empty: the last ball is parked instead. */
  removeBall(ball: Ball): void {
    if (!this.balls.includes(ball)) return;
    if (this.balls.length === 1) {
      this.hideBall(ball);
      return;
    }
    Composite.remove(this.engine.world, ball.body);
    this.balls = this.balls.filter((b) => b !== ball);
  }

  /** The ball whose body this is, if any. */
  ballOf(body: Matter.Body): Ball | undefined {
    return this.balls.find((b) => b.body === body);
  }

  /** Call from `onBallEnd`: after a drain, wait `ms` before serving the next ball. */
  holdServe(ms: number): void {
    this.serveHoldMs = Math.max(this.serveHoldMs, ms);
  }

  /** Ends a held serve now (a flipper press skips the bonus count-up). */
  skipHold(): void {
    if (this.serveAt === null) return;
    this.serveAt = null;
    this.spawnBall();
  }

  /**
   * The one path for a ball leaving play, in order:
   * 1. `drain` with other balls still on the table: the ball is removed and `onBallRemoved` is
   *    called. Nothing else: no ball saver, no ball lost.
   * 2. `drain` with the ball saver on: the ball is saved and served again. No hooks.
   * 3. Every feature's `onBallEnd` (points scored there count; it may `holdServe`).
   * 4. `door` / `star`: every other ball is removed, then the level transition starts or the game
   *    is won. `drain`: a ball is lost, then game over or the next serve.
   */
  endBall(ball: Ball, reason: BallEndReason): void {
    if (!this.balls.includes(ball)) return;
    if (reason === 'drain' && this.balls.some((b) => b !== ball && b.state !== 'parked')) {
      this.removeBall(ball);
      for (const f of this.features) f.onBallRemoved?.(this, ball);
      return;
    }
    if (reason === 'drain' && this.ballSaveActive && this.game.status === 'playing') {
      saveBall(this.game);
      this.ballSaves += 1;
      this.emit('ballSaved');
      this.spawnBall(true);
      return;
    }
    this.serveHoldMs = 0;
    this.winBallBonus = 0;
    for (const f of this.features) f.onBallEnd?.(this, ball, reason);
    const hold = this.serveHoldMs;
    this.serveHoldMs = 0;

    if (reason !== 'drain') {
      for (const other of [...this.balls]) if (other !== ball) this.removeBall(other);
      if (reason === 'door') {
        this.transition = { toLevel: this.game.level + 1, untilMs: this.time + TRANSITION_MS };
        this.parkBall();
        this.emit('levelUp');
      } else {
        win(this.game, this.winBallBonus);
        this.winBallBonus = 0;
        this.emit('winBonus');
        this.flash('final-target', 1000);
        this.parkBall();
        this.emit('victory');
      }
      return;
    }
    drain(this.game);
    this.emit('drain');
    if (this.game.status === 'gameOver') {
      // Out of sight until restart.
      this.parkBall();
    } else if (hold > 0) {
      this.hideBall(ball);
      this.serveAt = this.time + hold;
    } else {
      this.spawnBall();
    }
  }

  // ---------- game flow ----------

  /** A new game after game over or a win; a new difficulty comes with its table's best score (issue 2b). */
  restart(difficulty?: Difficulty, highScore?: number): void {
    if (!restart(this.game, difficulty, highScore)) return;
    this.buildLevel();
  }

  /** Dev shortcut: start the current game on level `index` (0-based) with no level points. */
  jumpToLevel(index: number): void {
    this.game.level = Math.max(0, Math.min(FINAL_LEVEL, index));
    this.game.levelScore = 0;
    this.game.doorOpen = false;
    this.game.status = 'ready';
    this.buildLevel();
  }

  /** Dev/test shortcut: reach the current level's target right away. */
  forceDoorOpen(): void {
    if (this.game.doorOpen) return;
    this.game.levelScore = Math.max(this.game.levelScore, currentTarget(this.game));
    this.game.doorOpen = true;
    this.openDoor();
  }

  /** Replaces the table with the current level's layout and serves a ball. Keeps flippers, score and charge. */
  private buildLevel(): void {
    if (this.table) Composite.remove(this.engine.world, this.table.bodies);
    for (const body of this.featureBodies) Composite.remove(this.engine.world, body);
    this.featureBodies = [];
    this.removeFinalTarget();
    this.table = createTable(LAYOUTS[this.game.level]!);
    Composite.add(this.engine.world, this.table.bodies);
    this.banks = this.table.bankSizes.map(createTargetBank);
    // Every level starts without a shot.
    this.charge.value = 0;
    this.bankResetAt = this.banks.map(() => null);
    this.aim.active = false;
    for (const bullet of [...this.bullets]) this.removeBullet(bullet);
    this.flashes.clear();
    this.cooldowns.clear();
    this.contacts.length = 0;
    this.transition = null;
    this.plungerPower = 0;
    this.shots = {};
    this.multipliers.clear();
    this.serveAt = null;
    for (const f of this.features) f.onBuildLevel?.(this);
    this.spawnBall();
    if (this.game.doorOpen) this.openDoor();
  }

  /** Advance one frame (1/60 s). */
  step(controls: Controls): void {
    if (this.game.status === 'paused') return;
    const dt = PHYSICS.stepMs / 1000;
    const over = this.game.status === 'gameOver' || this.game.status === 'won';
    const input = over || this.transition ? NO_CONTROLS : controls;

    // One shot at a time: a full meter and no sparkle already on the table.
    if (input.spacePressed) pressSpace(this.aim, this.canFire);
    if (this.aim.active) {
      // The game stands still while aiming; only the arrow turns. Releasing Space fires and resumes.
      if (input.space) {
        rotateAim(this.aim, Number(input.right) - Number(input.left), dt);
        return;
      }
      this.fire();
    }
    const flipLeft = input.left;
    const flipRight = input.right;
    if ((flipLeft && !this.flipperHeld.left) || (flipRight && !this.flipperHeld.right)) this.emit('paddle');
    this.flipperHeld = { left: flipLeft, right: flipRight };
    this.updatePlunger(input.down);

    const subMs = PHYSICS.stepMs / PHYSICS.substeps;
    for (let i = 0; i < PHYSICS.substeps; i++) {
      updateFlipper(this.left, flipLeft, subMs / 1000);
      updateFlipper(this.right, flipRight, subMs / 1000);
      for (const f of this.features) f.onSubstep?.(this, subMs);
      Engine.update(this.engine, subMs);
      this.time += subMs;
      this.handleContacts();
      for (const ball of this.balls) this.clampSpeed(ball.body);
      for (const bullet of this.bullets) this.clampSpeed(bullet.body);
    }

    this.applyDoorPull();
    this.updateGate();
    this.updateBullets();
    this.updateBanks();
    for (const f of this.features) f.onStep?.(this, PHYSICS.stepMs);
    for (const ball of [...this.balls]) {
      if (ball.state === 'live' && this.balls.includes(ball) && this.isOutOfBounds(ball.body)) this.endBall(ball, 'drain');
    }
    if (this.serveAt !== null && this.time >= this.serveAt) {
      this.serveAt = null;
      this.spawnBall();
    }
    if (this.transition && this.time >= this.transition.untilMs) {
      advanceLevel(this.game);
      this.buildLevel();
    }
  }

  private fire(): void {
    const angle = releaseSpace(this.aim);
    if (angle === null || !consume(this.charge)) return;
    const body = Bodies.circle(BULLET.spawnX, BULLET.spawnY, BULLET.radius, {
      label: 'bullet',
      density: BULLET.density,
      restitution: 0.7,
      friction: 0,
      frictionAir: 0,
      collisionFilter: { category: CATEGORY.BULLET, mask: BULLET_MASK },
    });
    Body.setVelocity(body, aimVelocity(angle, BULLET.speed));
    Composite.add(this.engine.world, body);
    this.bullets.push({ body, ageMs: 0 });
    this.emit('fire');
  }

  private updatePlunger(held: boolean): void {
    if (held) {
      this.plungerPower = Math.min(1, this.plungerPower + PHYSICS.stepMs / PLUNGER.chargeMs);
      return;
    }
    const ball = this.balls.find((b) => b.state === 'live' && onPlunger(b.body));
    if (this.plungerPower > 0 && ball && !this.transition) {
      const speed = PLUNGER.minSpeed + this.plungerPower * (PLUNGER.maxSpeed - PLUNGER.minSpeed);
      Body.setVelocity(ball.body, { x: 0, y: -speed });
      launch(this.game);
      if (!ball.saveUsed) this.ballSaveUntil = this.time + BALL_SAVE_MS;
      this.emit('launch');
    }
    this.plungerPower = 0;
  }

  /** A new ball body at (x, y), added to the physics world: live, lower layer, unflipped; passes an open door. */
  private createBall(x: number, y: number): Ball {
    const body = Bodies.circle(x, y, PHYSICS.ballRadius, {
      label: 'ball',
      restitution: PHYSICS.ballRestitution,
      friction: PHYSICS.ballFriction,
      frictionAir: PHYSICS.ballFrictionAir,
      collisionFilter: { category: CATEGORY.BALL, mask: BALL_MASK | CATEGORY.DOOR },
    });
    Composite.add(this.engine.world, body);
    if (this.game.doorOpen && !LEVELS[this.game.level]!.final) body.collisionFilter.mask! &= ~CATEGORY.DOOR;
    return { body, flipped: false, layer: 'lower', state: 'live', saveUsed: false };
  }

  /**
   * Puts a ball on the plunger in place of every ball (one ball in play again). `saved` re-serves
   * the same ball after the ball saver caught it.
   */
  private spawnBall(saved = false): void {
    this.ballSaveUntil = 0;
    for (const ball of this.balls) Composite.remove(this.engine.world, ball.body);
    const ball = this.createBall(TABLE.laneCenterX, PLUNGER.restY - PHYSICS.ballRadius - 1);
    ball.saveUsed = saved;
    this.balls = [ball];
    for (const f of this.features) f.onBallServed?.(this, ball, saved);
  }

  /** The level target was reached: open the door, or on the final level summon the final target. */
  private openDoor(): void {
    if (LEVELS[this.game.level]!.final) {
      if (this.finalTarget) return;
      const { x, y, r } = DOOR.finalTarget;
      this.finalTarget = Bodies.circle(x, y, r, { isStatic: true, label: 'final-target' }, 24);
      Composite.add(this.engine.world, this.finalTarget);
    } else {
      for (const ball of this.balls) ball.body.collisionFilter.mask! &= ~CATEGORY.DOOR;
    }
  }

  private removeFinalTarget(): void {
    if (!this.finalTarget) return;
    Composite.remove(this.engine.world, this.finalTarget);
    this.finalTarget = null;
  }

  /** Draws each flipped lower-layer ball towards the open door or the final star. */
  private applyDoorPull(): void {
    if (this.transition) return;
    if (this.game.status !== 'playing' && this.game.status !== 'ready') return;
    for (const ball of this.balls) {
      if (!ball.flipped || ball.state !== 'live' || ball.layer !== 'lower') continue;
      const { body } = ball;
      const target = this.finalTarget?.position ?? (passesDoor(body) ? { x: DOOR.x, y: DOOR.y } : null);
      if (!target) continue;
      const { radius, strength } = LEVELS[this.game.level]!.pull;
      const dx = target.x - body.position.x;
      const dy = target.y - body.position.y;
      const d = Math.hypot(dx, dy);
      if (d > radius || dy > 0 || d < 1) continue;
      // Stronger closer in, so a ball that gets near is not left hovering.
      const a = strength * (0.5 + 0.5 * (1 - d / radius));
      const v = body.velocity;
      Body.setVelocity(body, { x: v.x + (dx / d) * a, y: v.y + (dy / d) * a });
    }
  }

  /** The context for an award made now. The meter doesn't fill while a sparkle is in flight. */
  private scoreContext(): ScoreContext {
    return {
      game: this.game,
      charge: this.charge,
      chargeLocked: this.bullets.length > 0,
      multipliers: this.multipliers,
      onAward: (kind, points) => {
        for (const f of this.features) f.onScore?.(this, kind, points);
      },
    };
  }

  /** Opens the door if the award reached the level target. */
  private afterScore(result: Pick<ScoreResult, 'doorOpened'>): void {
    if (!result.doorOpened) return;
    this.openDoor();
    this.emit('doorOpen');
  }

  /** Hides every ball and clears bullets: the ball went through the door, or the game is won or over. */
  private parkBall(): void {
    this.aim.active = false;
    for (const bullet of [...this.bullets]) this.removeBullet(bullet);
    for (const ball of this.balls) this.hideBall(ball);
  }

  /** Takes one ball out of sight and out of the physics (`state: 'parked'`). */
  private hideBall(ball: Ball): void {
    ball.state = 'parked';
    Body.setStatic(ball.body, true);
    Body.setPosition(ball.body, { x: -100, y: -100 });
  }

  /** The gate closes behind each ball once it is in the playfield. Bullets always collide with it. */
  private updateGate(): void {
    for (const { body } of this.balls) {
      const closed = (body.collisionFilter.mask! & CATEGORY.GATE) !== 0;
      if (!closed && body.position.x < TABLE.laneWallX - PHYSICS.ballRadius - 8) body.collisionFilter.mask! |= CATEGORY.GATE;
    }
  }

  private handleContacts(): void {
    for (const [a, b] of this.contacts.splice(0)) {
      const mover = isMover(a) ? a : isMover(b) ? b : null;
      if (!mover) continue;
      const other = mover === a ? b : a;
      // A body removed earlier in this batch must not score again.
      if (mover.label === 'ball' ? !this.ballOf(mover) : !this.bullets.some((x) => x.body === mover)) continue;
      this.hitHandlers.get(labelKind(other.label))?.(this, mover, other);
    }
  }

  /** Registers the world's own collision kinds, then every feature's `hits`. Each kind is handled once. */
  private registerHits(): void {
    const own: Record<string, HitHandler> = {
      paddle: (_, mover) => {
        const ball = this.ballOf(mover);
        if (ball) ball.flipped = true;
      },
      drain: (_, mover) => {
        const ball = this.ballOf(mover);
        if (ball) this.endBall(ball, 'drain');
        else this.removeBullet(this.bullets.find((x) => x.body === mover)!);
      },
      'door-sensor': (_, mover) => {
        const ball = this.ballOf(mover);
        if (ball && passesDoor(mover) && !this.transition) this.endBall(ball, 'door');
      },
      'final-target': (_, mover) => {
        const ball = this.ballOf(mover);
        // A ball straight off the plunger just bounces off: it has to be played with a flipper first.
        if (ball?.flipped && this.game.status !== 'won') this.endBall(ball, 'star');
      },
      bumper: (_, mover, other) => this.hitElement(mover, other),
      slingshot: (_, mover, other) => this.hitElement(mover, other),
      target: (_, mover, other) => this.hitElement(mover, other),
      rollover: (_, mover, other) => this.hitElement(mover, other),
    };
    const add = (kind: string, handler: HitHandler) => {
      if (this.hitHandlers.has(kind)) throw new Error(`Two handlers for hits on '${kind}'`);
      this.hitHandlers.set(kind, handler);
    };
    for (const [kind, handler] of Object.entries(own)) add(kind, handler);
    for (const f of this.features) for (const [kind, handler] of Object.entries(f.hits ?? {})) add(kind, handler);
  }

  /** A ball or bullet hit a scoring element of the table: bumper, slingshot, drop target or rollover. */
  private hitElement(mover: Matter.Body, other: Matter.Body): void {
    const source: Source = mover.label === 'ball' ? 'ball' : 'bullet';
    const [kind, id] = other.label.split(':') as [GameEvent, string];
    const index = Number(id);

    const key = `${mover.id}:${other.label}`;
    if ((this.cooldowns.get(key) ?? 0) > this.time) return;

    let shotId = id;
    let bankDone = false;
    if (kind === 'bumper') {
      const bumper = this.table.bumpers[index]!;
      const dx = mover.position.x - bumper.x;
      const dy = mover.position.y - bumper.y;
      const len = Math.hypot(dx, dy) || 1;
      // Never kick straight up: a ball dead centre over a bumper would bounce on it forever.
      const nx = Math.abs(dx / len) < 0.1 ? (dx < 0 ? -0.1 : 0.1) : dx / len;
      const ny = Math.sign(dy) * Math.sqrt(1 - nx * nx) || dy / len;
      // Bullets are faster than the kick; they keep their own speed.
      if (source === 'ball') kick(mover, { x: nx, y: ny }, KICK.bumperSpeed);
      this.score('bumper', source);
    } else if (kind === 'slingshot') {
      const { normal } = this.table.slingshots[index]!;
      const v = Body.getVelocity(mover);
      // Velocity is post-bounce here, so the outward component measures the impact.
      if (Math.abs(v.x * normal.x + v.y * normal.y) < KICK.slingshotMinImpact * PHYSICS.ballRestitution) return;
      const front =
        (mover.position.x - other.position.x) * normal.x + (mover.position.y - other.position.y) * normal.y > 0;
      if (!front) return;
      if (source === 'ball') kick(mover, normal, KICK.slingshotSpeed);
      this.score('slingshot', source);
    } else if (kind === 'target') {
      const bank = index;
      const target = Number(other.label.split(':')[2]);
      const result = hitTarget(this.scoreContext(), this.banks[bank]!, source, target);
      if (!result.scored) return;
      other.collisionFilter.mask = 0;
      shotId = `${bank}:${target}`;
      if (result.completed) {
        bankDone = true;
        this.bankResetAt[bank] = this.time + BANK_RESET_MS;
        this.emit('bank');
      }
      this.afterScore(result);
    } else {
      this.score('rollover', source);
    }

    this.cooldowns.set(key, this.time + HIT_COOLDOWN_MS);
    this.flash(other.label, kind === 'rollover' ? 600 : FLASH_MS);
    this.emit(kind);
    const ball = this.ballOf(mover) ?? null;
    this.shot(kind, shotId, ball);
    if (bankDone) this.shot('bank', id, ball);
  }

  private updateBanks(): void {
    this.bankResetAt.forEach((at, bank) => {
      if (at === null || this.time < at) return;
      const targets = this.table.targets.filter((t) => t.bank === bank);
      // Don't raise a target into a ball or bullet.
      const movers = [...this.balls.map((b) => b.body), ...this.bullets.map((b) => b.body)];
      const blocked = targets.some((t) =>
        movers.some((m) => Math.hypot(m.position.x - t.x, m.position.y - t.y) < t.w / 2 + PHYSICS.ballRadius + 4),
      );
      if (blocked) return;
      resetBank(this.banks[bank]!);
      for (const t of targets) t.body.collisionFilter.mask = 0xffffffff;
      this.bankResetAt[bank] = null;
    });
  }

  private updateBullets(): void {
    for (const bullet of [...this.bullets]) {
      bullet.ageMs += PHYSICS.stepMs;
      if (bullet.ageMs > BULLET.maxLifeMs || this.isOutOfBounds(bullet.body)) this.removeBullet(bullet);
    }
  }

  private removeBullet(bullet: Bullet): void {
    Composite.remove(this.engine.world, bullet.body);
    this.bullets = this.bullets.filter((b) => b !== bullet);
  }

  private isOutOfBounds(body: Matter.Body): boolean {
    const { x, y } = body.position;
    return x < 0 || x > TABLE.width || y < -20 || y > TABLE.height + 40;
  }

  private clampSpeed(body: Matter.Body): void {
    if (body.isStatic) return;
    const max = body.label === 'bullet' ? Math.max(PHYSICS.maxSpeed, BULLET.speed) : PHYSICS.maxSpeed;
    const v = Body.getVelocity(body);
    const speed = Math.hypot(v.x, v.y);
    if (speed > max) Body.setVelocity(body, { x: (v.x / speed) * max, y: (v.y / speed) * max });
  }
}

function isMover(body: Matter.Body): boolean {
  return body.label === 'ball' || body.label === 'bullet';
}

/** True while a ball body rests on, or close to, the plunger. */
function onPlunger(body: Matter.Body): boolean {
  const { x, y } = body.position;
  return x > TABLE.laneWallX && y > PLUNGER.restY - PHYSICS.ballRadius - 20;
}

/** The ball body can pass the door: its mask no longer includes the door blocker. */
function passesDoor(body: Matter.Body): boolean {
  return (body.collisionFilter.mask! & CATEGORY.DOOR) === 0;
}

/** Sets the outward speed along `normal`, keeping the sideways motion. */
function kick(body: Matter.Body, normal: { x: number; y: number }, speed: number): void {
  const v = Body.getVelocity(body);
  const along = v.x * normal.x + v.y * normal.y;
  const boost = Math.max(speed, along) - along;
  Body.setVelocity(body, { x: v.x + normal.x * boost, y: v.y + normal.y * boost });
}
