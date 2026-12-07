/** The whole game simulation: physics plus rules. No DOM access. */
import Matter from 'matter-js';
import { aimVelocity, createAim, pressSpace, releaseSpace, rotateAim, type Aim } from './aim';
import { consume, createCharge, isFull, type Charge } from './charge';
import { BALL_SAVE_MS, BULLET, CHARGE_THRESHOLD, KICK, PHYSICS, PLUNGER, TABLE } from './config';
import { createFlipper, updateFlipper, type Flipper } from './flippers';
import { advanceLevel, createGameState, drain, launch, restart, saveBall, win, type GameState, type ScoreResult } from './game-state';
import { LAYOUTS } from './layouts';
import { FINAL_LEVEL, LEVELS } from './levels';
import { award, createTargetBank, hitTarget, resetBank, type Source, type TargetBank } from './scoring';
import { CATEGORY, createTable, DOOR, type Table } from './table';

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
  | 'victory';

/** The pause between the ball going through the door and the next table appearing. */
export interface Transition {
  toLevel: number;
  untilMs: number;
}

export interface Bullet {
  body: Matter.Body;
  ageMs: number;
}

const BALL_MASK = CATEGORY.TABLE | CATEGORY.BULLET | CATEGORY.PADDLE;
const BULLET_MASK = CATEGORY.TABLE | CATEGORY.BALL | CATEGORY.GATE | CATEGORY.DOOR;
const HIT_COOLDOWN_MS = 100;
export const TRANSITION_MS = 2000;
const BANK_RESET_MS = 600;
const FLASH_MS = 150;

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
  ball!: Matter.Body;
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

  private events: GameEvent[] = [];
  private contacts: [Matter.Body, Matter.Body][] = [];
  private cooldowns = new Map<string, number>();
  /** Per bank: when to raise its targets again. */
  private bankResetAt: (number | null)[] = [];
  private flipperHeld = { left: false, right: false };
  /**
   * The current ball has touched a flipper since it was served. Only then does the door pull it
   * and does the final star count, so a plunger launch can't win on its own.
   */
  ballFlipped = false;
  /** The ball saver is on until this time (see `time`); 0 when off. Set by a plunger launch. */
  ballSaveUntil = 0;
  /** How many drains the ball saver has caught; the renderer watches it to celebrate a save. */
  ballSaves = 0;
  /** The current ball has already been saved once, so it gets no second saver. */
  private ballSaveUsed = false;

  constructor(highScore = 0) {
    this.game = createGameState(highScore);
    this.engine.gravity.y = PHYSICS.gravity;
    Composite.add(this.engine.world, [this.left.body, this.right.body]);
    this.buildLevel();
    Events.on(this.engine, 'collisionStart', (event) => {
      for (const pair of event.pairs) this.contacts.push([pair.bodyA, pair.bodyB]);
    });
  }

  /** True while the ball is resting on, or close to, the plunger. */
  get ballOnPlunger(): boolean {
    const { x, y } = this.ball.position;
    return x > TABLE.laneWallX && y > PLUNGER.restY - PHYSICS.ballRadius - 20;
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

  /** The ball can pass the door (never true on the final level). */
  get doorPassable(): boolean {
    return (this.ball.collisionFilter.mask! & CATEGORY.DOOR) === 0;
  }

  takeEvents(): GameEvent[] {
    return this.events.splice(0);
  }

  restart(): void {
    if (!restart(this.game)) return;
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
    this.game.levelScore = Math.max(this.game.levelScore, LEVELS[this.game.level]!.target);
    this.game.doorOpen = true;
    this.openDoor();
  }

  /** Replaces the table with the current level's layout and serves a ball. Keeps flippers, score and charge. */
  private buildLevel(): void {
    if (this.table) Composite.remove(this.engine.world, this.table.bodies);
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
    if ((flipLeft && !this.flipperHeld.left) || (flipRight && !this.flipperHeld.right)) this.events.push('paddle');
    this.flipperHeld = { left: flipLeft, right: flipRight };
    this.updatePlunger(input.down);

    const subMs = PHYSICS.stepMs / PHYSICS.substeps;
    for (let i = 0; i < PHYSICS.substeps; i++) {
      updateFlipper(this.left, flipLeft, subMs / 1000);
      updateFlipper(this.right, flipRight, subMs / 1000);
      Engine.update(this.engine, subMs);
      this.time += subMs;
      this.handleContacts();
      this.clampSpeed(this.ball);
      for (const bullet of this.bullets) this.clampSpeed(bullet.body);
    }

    this.applyDoorPull();
    this.updateGate();
    this.updateBullets();
    this.updateBanks();
    if (!this.ball.isStatic && this.isOutOfBounds(this.ball)) this.loseBall();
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
    this.events.push('fire');
  }

  private updatePlunger(held: boolean): void {
    if (held) {
      this.plungerPower = Math.min(1, this.plungerPower + PHYSICS.stepMs / PLUNGER.chargeMs);
      return;
    }
    if (this.plungerPower > 0 && this.ballOnPlunger && !this.ball.isStatic && !this.transition) {
      const speed = PLUNGER.minSpeed + this.plungerPower * (PLUNGER.maxSpeed - PLUNGER.minSpeed);
      Body.setVelocity(this.ball, { x: 0, y: -speed });
      launch(this.game);
      if (!this.ballSaveUsed) this.ballSaveUntil = this.time + BALL_SAVE_MS;
      this.events.push('launch');
    }
    this.plungerPower = 0;
  }

  /** Puts a ball on the plunger. `saved` re-serves the same ball after the ball saver caught it. */
  private spawnBall(saved = false): void {
    this.ballSaveUntil = 0;
    this.ballSaveUsed = saved;
    if (this.ball) Composite.remove(this.engine.world, this.ball);
    this.ball = Bodies.circle(TABLE.laneCenterX, PLUNGER.restY - PHYSICS.ballRadius - 1, PHYSICS.ballRadius, {
      label: 'ball',
      restitution: PHYSICS.ballRestitution,
      friction: PHYSICS.ballFriction,
      frictionAir: PHYSICS.ballFrictionAir,
      collisionFilter: { category: CATEGORY.BALL, mask: BALL_MASK | CATEGORY.DOOR },
    });
    Composite.add(this.engine.world, this.ball);
    this.ballFlipped = false;
    if (this.game.doorOpen && !LEVELS[this.game.level]!.final) this.ball.collisionFilter.mask! &= ~CATEGORY.DOOR;
  }

  /** The level target was reached: open the door, or on the final level summon the final target. */
  private openDoor(): void {
    if (LEVELS[this.game.level]!.final) {
      if (this.finalTarget) return;
      const { x, y, r } = DOOR.finalTarget;
      this.finalTarget = Bodies.circle(x, y, r, { isStatic: true, label: 'final-target' }, 24);
      Composite.add(this.engine.world, this.finalTarget);
    } else {
      this.ball.collisionFilter.mask! &= ~CATEGORY.DOOR;
    }
  }

  private removeFinalTarget(): void {
    if (!this.finalTarget) return;
    Composite.remove(this.engine.world, this.finalTarget);
    this.finalTarget = null;
  }

  /** Draws a flipped ball towards the open door or the final star. */
  private applyDoorPull(): void {
    if (!this.ballFlipped || this.ball.isStatic || this.transition) return;
    if (this.game.status !== 'playing' && this.game.status !== 'ready') return;
    const target = this.finalTarget?.position ?? (this.doorPassable ? { x: DOOR.x, y: DOOR.y } : null);
    if (!target) return;
    const { radius, strength } = LEVELS[this.game.level]!.pull;
    const dx = target.x - this.ball.position.x;
    const dy = target.y - this.ball.position.y;
    const d = Math.hypot(dx, dy);
    if (d > radius || dy > 0 || d < 1) return;
    // Stronger closer in, so a ball that gets near is not left hovering.
    const a = strength * (0.5 + 0.5 * (1 - d / radius));
    const v = this.ball.velocity;
    Body.setVelocity(this.ball, { x: v.x + (dx / d) * a, y: v.y + (dy / d) * a });
  }

  private onScore(result: Pick<ScoreResult, 'doorOpened'>): void {
    if (!result.doorOpened) return;
    this.openDoor();
    this.events.push('doorOpen');
  }

  /** Hides the ball and clears bullets: used when the ball leaves through the door or the game is won. */
  private parkBall(): void {
    this.aim.active = false;
    for (const bullet of [...this.bullets]) this.removeBullet(bullet);
    Body.setStatic(this.ball, true);
    Body.setPosition(this.ball, { x: -100, y: -100 });
  }

  /** The gate closes behind the ball once it is in the playfield. Bullets always collide with it. */
  private updateGate(): void {
    if (!this.gateClosed && this.ball.position.x < TABLE.laneWallX - PHYSICS.ballRadius - 8) {
      this.ball.collisionFilter.mask! |= CATEGORY.GATE;
    }
  }

  private loseBall(): void {
    if (this.ballSaveActive && this.game.status === 'playing') {
      saveBall(this.game);
      this.ballSaves += 1;
      this.events.push('ballSaved');
      this.spawnBall(true);
      return;
    }
    drain(this.game);
    this.events.push('drain');
    if (this.game.status === 'gameOver') {
      // Out of sight until restart.
      this.parkBall();
    } else {
      this.spawnBall();
    }
  }

  private handleContacts(): void {
    for (const [a, b] of this.contacts.splice(0)) {
      const mover = isMover(a) ? a : isMover(b) ? b : null;
      if (!mover) continue;
      const other = mover === a ? b : a;
      // A body removed earlier in this batch must not score again.
      if (mover.label === 'ball' ? mover !== this.ball : !this.bullets.some((x) => x.body === mover)) continue;
      this.handleHit(mover, other);
    }
  }

  private handleHit(mover: Matter.Body, other: Matter.Body): void {
    const source: Source = mover.label === 'ball' ? 'ball' : 'bullet';
    const [kind, id] = other.label.split(':');
    const index = Number(id);
    // The meter doesn't fill while a sparkle is in flight.
    const ctx = { game: this.game, charge: this.charge, chargeLocked: this.bullets.length > 0 };

    if (kind === 'paddle') {
      if (source === 'ball') this.ballFlipped = true;
      return;
    }
    if (kind === 'drain') {
      if (source === 'ball') this.loseBall();
      else this.removeBullet(this.bullets.find((x) => x.body === mover)!);
      return;
    }
    if (kind === 'door-sensor') {
      if (source === 'ball' && this.doorPassable && !this.transition) {
        this.transition = { toLevel: this.game.level + 1, untilMs: this.time + TRANSITION_MS };
        this.parkBall();
        this.events.push('levelUp');
      }
      return;
    }
    if (kind === 'final-target') {
      // A ball straight off the plunger just bounces off: it has to be played with a flipper first.
      if (source === 'ball' && this.ballFlipped && this.game.status !== 'won') {
        win(this.game);
        this.flashes.set(other.label, this.time + 1000);
        this.parkBall();
        this.events.push('victory');
      }
      return;
    }
    if (kind !== 'bumper' && kind !== 'slingshot' && kind !== 'target' && kind !== 'rollover') return;

    const key = `${mover.id}:${other.label}`;
    if ((this.cooldowns.get(key) ?? 0) > this.time) return;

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
      this.onScore(award(ctx, source, 'bumper'));
    } else if (kind === 'slingshot') {
      const { normal } = this.table.slingshots[index]!;
      const v = Body.getVelocity(mover);
      // Velocity is post-bounce here, so the outward component measures the impact.
      if (Math.abs(v.x * normal.x + v.y * normal.y) < KICK.slingshotMinImpact * PHYSICS.ballRestitution) return;
      const front =
        (mover.position.x - other.position.x) * normal.x + (mover.position.y - other.position.y) * normal.y > 0;
      if (!front) return;
      if (source === 'ball') kick(mover, normal, KICK.slingshotSpeed);
      this.onScore(award(ctx, source, 'slingshot'));
    } else if (kind === 'target') {
      const bank = index;
      const result = hitTarget(ctx, this.banks[bank]!, source, Number(other.label.split(':')[2]));
      if (!result.scored) return;
      other.collisionFilter.mask = 0;
      if (result.completed) {
        this.bankResetAt[bank] = this.time + BANK_RESET_MS;
        this.events.push('bank');
      }
      this.onScore(result);
    } else {
      this.onScore(award(ctx, source, 'rollover'));
    }

    this.cooldowns.set(key, this.time + HIT_COOLDOWN_MS);
    this.flashes.set(other.label, this.time + (kind === 'rollover' ? 600 : FLASH_MS));
    this.events.push(kind);
  }

  private updateBanks(): void {
    this.bankResetAt.forEach((at, bank) => {
      if (at === null || this.time < at) return;
      const targets = this.table.targets.filter((t) => t.bank === bank);
      // Don't raise a target into a ball or bullet.
      const movers = [this.ball, ...this.bullets.map((b) => b.body)];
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

/** Sets the outward speed along `normal`, keeping the sideways motion. */
function kick(body: Matter.Body, normal: { x: number; y: number }, speed: number): void {
  const v = Body.getVelocity(body);
  const along = v.x * normal.x + v.y * normal.y;
  const boost = Math.max(speed, along) - along;
  Body.setVelocity(body, { x: v.x + normal.x * boost, y: v.y + normal.y * boost });
}
