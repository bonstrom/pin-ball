/** The whole game simulation: physics plus rules. No DOM access. */
import Matter from 'matter-js';
import { aimVelocity, createAim, pressSpace, releaseSpace, rotateAim, type Aim } from './aim';
import { consume, createCharge, isFull, type Charge } from './charge';
import { BULLET, CHARGE_THRESHOLD, KICK, PHYSICS, PLUNGER, TABLE } from './config';
import { createFlipper, updateFlipper, type Flipper } from './flippers';
import { createGameState, drain, launch, restart, type GameState } from './game-state';
import { award, createTargetBank, hitTarget, resetBank, type Source, type TargetBank } from './scoring';
import { CATEGORY, createTable, type Table } from './table';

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

export type GameEvent = 'bumper' | 'slingshot' | 'target' | 'bank' | 'rollover' | 'paddle' | 'drain' | 'fire' | 'launch';

export interface Bullet {
  body: Matter.Body;
  ageMs: number;
}

const BALL_MASK = CATEGORY.TABLE | CATEGORY.BULLET | CATEGORY.PADDLE;
const HIT_COOLDOWN_MS = 100;
const BANK_RESET_MS = 600;
const FLASH_MS = 150;

export class World {
  readonly engine = Engine.create({ positionIterations: 8, velocityIterations: 6 });
  readonly table: Table = createTable();
  readonly left: Flipper = createFlipper('left');
  readonly right: Flipper = createFlipper('right');
  readonly game: GameState;
  readonly charge: Charge = createCharge(CHARGE_THRESHOLD);
  readonly aim: Aim = createAim();
  readonly bank: TargetBank = createTargetBank(this.table.targets.length);
  ball!: Matter.Body;
  bullets: Bullet[] = [];
  /** Plunger pull, 0..1. */
  plungerPower = 0;
  /** Simulated time in ms; frozen while paused. */
  time = 0;
  /** Body label -> time until which it is drawn lit. */
  readonly flashes = new Map<string, number>();

  private events: GameEvent[] = [];
  private contacts: [Matter.Body, Matter.Body][] = [];
  private cooldowns = new Map<string, number>();
  private bankResetAt: number | null = null;
  private flipperHeld = { left: false, right: false };

  constructor(highScore = 0) {
    this.game = createGameState(highScore);
    this.engine.gravity.y = PHYSICS.gravity;
    Composite.add(this.engine.world, [...this.table.bodies, this.left.body, this.right.body]);
    this.spawnBall();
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

  takeEvents(): GameEvent[] {
    return this.events.splice(0);
  }

  restart(): void {
    if (!restart(this.game)) return;
    this.charge.value = 0;
    this.aim.active = false;
    for (const bullet of [...this.bullets]) this.removeBullet(bullet);
    this.resetTargets();
    this.bankResetAt = null;
    this.flashes.clear();
    this.cooldowns.clear();
    this.spawnBall();
  }

  /** Advance one frame (1/60 s). */
  step(controls: Controls): void {
    if (this.game.status === 'paused') return;
    const dt = PHYSICS.stepMs / 1000;
    const over = this.game.status === 'gameOver';
    const input = over ? NO_CONTROLS : controls;

    if (input.spacePressed) pressSpace(this.aim, isFull(this.charge));
    const aiming = this.aim.active;
    if (aiming) rotateAim(this.aim, Number(input.right) - Number(input.left), dt);
    const flipLeft = !aiming && input.left;
    const flipRight = !aiming && input.right;
    if ((flipLeft && !this.flipperHeld.left) || (flipRight && !this.flipperHeld.right)) this.events.push('paddle');
    this.flipperHeld = { left: flipLeft, right: flipRight };
    if (aiming && !input.space) this.fire();
    if (!aiming) this.updatePlunger(input.down);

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

    this.updateGate();
    this.updateBullets();
    this.updateBank();
    if (!this.ball.isStatic && this.isOutOfBounds(this.ball)) this.loseBall();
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
      collisionFilter: { category: CATEGORY.BULLET, mask: CATEGORY.TABLE | CATEGORY.BALL | CATEGORY.GATE },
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
    if (this.plungerPower > 0 && this.ballOnPlunger && !this.ball.isStatic) {
      const speed = PLUNGER.minSpeed + this.plungerPower * (PLUNGER.maxSpeed - PLUNGER.minSpeed);
      Body.setVelocity(this.ball, { x: 0, y: -speed });
      launch(this.game);
      this.events.push('launch');
    }
    this.plungerPower = 0;
  }

  private spawnBall(): void {
    if (this.ball) Composite.remove(this.engine.world, this.ball);
    this.ball = Bodies.circle(TABLE.laneCenterX, PLUNGER.restY - PHYSICS.ballRadius - 1, PHYSICS.ballRadius, {
      label: 'ball',
      restitution: PHYSICS.ballRestitution,
      friction: PHYSICS.ballFriction,
      frictionAir: PHYSICS.ballFrictionAir,
      collisionFilter: { category: CATEGORY.BALL, mask: BALL_MASK },
    });
    Composite.add(this.engine.world, this.ball);
  }

  /** The gate closes behind the ball once it is in the playfield. Bullets always collide with it. */
  private updateGate(): void {
    if (!this.gateClosed && this.ball.position.x < TABLE.laneWallX - PHYSICS.ballRadius - 8) {
      this.ball.collisionFilter.mask = BALL_MASK | CATEGORY.GATE;
    }
  }

  private loseBall(): void {
    drain(this.game);
    this.events.push('drain');
    if (this.game.status === 'gameOver') {
      this.aim.active = false;
      for (const bullet of [...this.bullets]) this.removeBullet(bullet);
      // Park the ball out of sight until restart.
      Body.setStatic(this.ball, true);
      Body.setPosition(this.ball, { x: -100, y: -100 });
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
    const ctx = { game: this.game, charge: this.charge };

    if (kind === 'drain') {
      if (source === 'ball') this.loseBall();
      else this.removeBullet(this.bullets.find((x) => x.body === mover)!);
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
      // Bullets are faster than the kick; they keep their own speed.
      if (source === 'ball') kick(mover, { x: dx / len, y: dy / len }, KICK.bumperSpeed);
      award(ctx, source, 'bumper');
    } else if (kind === 'slingshot') {
      const { normal } = this.table.slingshots[index]!;
      const v = Body.getVelocity(mover);
      // Velocity is post-bounce here, so the outward component measures the impact.
      if (Math.abs(v.x * normal.x + v.y * normal.y) < KICK.slingshotMinImpact * PHYSICS.ballRestitution) return;
      const front =
        (mover.position.x - other.position.x) * normal.x + (mover.position.y - other.position.y) * normal.y > 0;
      if (!front) return;
      if (source === 'ball') kick(mover, normal, KICK.slingshotSpeed);
      award(ctx, source, 'slingshot');
    } else if (kind === 'target') {
      const result = hitTarget(ctx, this.bank, source, index);
      if (!result.scored) return;
      other.collisionFilter.mask = 0;
      if (result.completed) {
        this.bankResetAt = this.time + BANK_RESET_MS;
        this.events.push('bank');
      }
    } else {
      award(ctx, source, 'rollover');
    }

    this.cooldowns.set(key, this.time + HIT_COOLDOWN_MS);
    this.flashes.set(other.label, this.time + (kind === 'rollover' ? 600 : FLASH_MS));
    this.events.push(kind);
  }

  private updateBank(): void {
    if (this.bankResetAt === null || this.time < this.bankResetAt) return;
    // Don't raise a target into a ball or bullet.
    const movers = [this.ball, ...this.bullets.map((b) => b.body)];
    const blocked = this.table.targets.some((t) =>
      movers.some((m) => Math.hypot(m.position.x - t.x, m.position.y - t.y) < t.w / 2 + PHYSICS.ballRadius + 4),
    );
    if (blocked) return;
    this.resetTargets();
    this.bankResetAt = null;
  }

  private resetTargets(): void {
    resetBank(this.bank);
    for (const t of this.table.targets) t.body.collisionFilter.mask = 0xffffffff;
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
