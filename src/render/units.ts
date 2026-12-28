import { Sprite, type Container, type Texture } from 'pixi.js';
import type { Point } from '../sim/game.ts';
import { spread, type Body } from './crowd.ts';
import { image, PIXEL, texture, toTexture, type SpriteName } from './sprites.ts';

/** How a kind of unit moves on the screen. */
export interface Looks {
  /** Half of the ground that it needs. */
  room: number;
  shadow: number;
  /** It hits from near, so the blow shows a sweep. */
  melee?: boolean;
  /** Too heavy to fly back or to fall on its side. */
  heavy?: boolean;
  /** How much the front of the picture order gives it. */
  front?: number;
}

/** The part of the state of a fighter that the picture needs. */
export interface Fighter {
  timer: number;
  hit: number;
  foe: boolean;
  /** The point that it hits. The scene asks only when a blow starts. */
  aim: () => Point;
  /** A boss holds the weapon high, or cannot move. */
  pose?: 'aims' | 'stunned';
}

interface Unit extends Body {
  sprite: Sprite; name: string; step: number; looks: Looks; foe: boolean;
  age: number; walking: number; facing: number; seen: number; visible: boolean;
  timer: number; hit: number;
  /** Seconds since the last blow, and since the last white flash. */
  blow: number; flash: number;
  /** The direction of the last blow. */
  dx: number; dy: number;
  /** How far the last hit pushes it back. */
  back: number;
  pose?: Fighter['pose'];
  /** A jump or a run from another point. */
  dash?: { x: number; y: number; t: number; time: number; high: number };
}
interface Fallen { sprite: Sprite; t: number; side: number; heavy: boolean; x: number; y: number; time: number }

/** Seconds with the weapon up before a blow, and with the arm out after it. */
const WIND = 0.17, REACH = 0.17;
const MOST_FALLEN = 44;

/** The same picture, all white. It shows for a moment when a unit takes a hit. */
const white = (name: SpriteName): Texture => toTexture(`white:${name}`, () => {
  const from = image(name), c = document.createElement('canvas'), ctx = c.getContext('2d')!;
  c.width = from.width;
  c.height = from.height;
  ctx.drawImage(from, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  return c;
});

/** Draws every unit: the walk, the blows, the hits and the falls. */
export class Units {
  private readonly all = new Map<number, Unit>();
  private readonly fallen: Fallen[] = [];
  private readonly bodies: Body[] = [];
  private frame = 0;
  private waited = 0;
  private readonly layer: Container;
  private readonly shadow: (x: number, y: number, w: number, h: number) => void;
  /** Tells the scene that a blow lands, for the sweeps, the sparks and the dust. */
  private readonly onBlow: (x: number, y: number, angle: number, size: number, foe: boolean) => void;

  constructor(layer: Container, shadow: Units['shadow'], onBlow: Units['onBlow']) {
    this.layer = layer;
    this.shadow = shadow;
    this.onBlow = onBlow;
  }

  begin(): void { this.frame++; this.bodies.length = 0; }

  put(id: number, name: SpriteName, at: Point, dt: number, visible: boolean, looks: Looks, fight?: Fighter): void {
    let u = this.all.get(id);
    if (!u) {
      const sprite = new Sprite({ texture: texture(`${name}-0`), anchor: { x: 0.5, y: 1 }, scale: PIXEL });
      this.layer.addChild(sprite);
      u = { id, sprite, name, looks, foe: false, step: 0, x: at.x, y: at.y, ox: 0, oy: 0, room: looks.room, age: 0, walking: 0, facing: 1, seen: 0, visible, timer: fight?.timer ?? 0, hit: 0, blow: 9, flash: 9, dx: 1, dy: 0, back: 0 };
      this.all.set(id, u);
    }
    u.seen = this.frame;
    u.visible = visible;
    const dx = at.x - u.x, dy = at.y - u.y, moved = dx * dx + dy * dy > 0.0025;
    if (Math.abs(dx) > 0.05) u.facing = Math.sign(dx);
    u.x = at.x;
    u.y = at.y;
    u.age += dt;
    u.blow += dt;
    u.flash += dt;
    u.back = Math.max(0, u.back - dt * 34);
    // A frame of the screen can fall between two steps of the simulation.
    u.walking = moved ? 0.05 : u.walking - dt;
    u.name = name;
    if (fight) this.fight(u, fight);
    if (visible && fight) this.bodies.push(u);
  }

  private fight(u: Unit, f: Fighter): void {
    u.foe = f.foe;
    u.pose = f.pose;
    // The simulation sets the timer again when the unit hits.
    if (f.timer > u.timer + 0.05) {
      const to = f.aim(), dx = to.x - u.x - u.ox, dy = to.y - u.y - u.oy, d = Math.hypot(dx, dy) || 1;
      u.blow = 0;
      u.dx = dx / d;
      u.dy = dy / d;
      if (Math.abs(dx) > 2) u.facing = Math.sign(dx);
      if (u.looks.melee) this.onBlow(u.x + u.ox + u.dx * u.room * 1.7, u.y + u.oy - u.room * 1.1 + u.dy * u.room, Math.atan2(u.dy, u.dx), u.room / 11, u.foe);
    }
    u.timer = f.timer;
    if (f.hit > u.hit) {
      if (u.flash > 0.3) u.flash = 0;
      if (!u.looks.heavy) u.back = 5;
    }
    u.hit = f.hit;
  }

  /** Moves the crowd apart and then the pictures to their places. */
  finish(dt: number, dry: (x: number, y: number) => boolean): void {
    // Two frames share one step of the crowd. The eye does not see it, and a phone does half of the work.
    this.waited += dt;
    if (this.frame % 2 === 0) { spread(this.bodies, this.waited, dry); this.waited = 0; }
    for (const [id, u] of this.all) {
      if (u.seen !== this.frame) { this.all.delete(id); this.fall(u); continue; }
      this.show(u, dt);
    }
    this.drawFallen(dt);
  }

  private show(u: Unit, dt: number): void {
    const { sprite, looks } = u, walking = u.walking > 0;
    const wind = !walking && u.timer > 0 && u.timer < WIND && u.blow < 2;
    const step = u.pose === 'aims' || wind ? 4 : u.pose === 'stunned' ? 0 : u.blow < REACH ? 5 : walking ? Math.floor(u.age * 9 + u.id) % 4 : 0;
    u.step = step;
    const name = `${u.name}-${step}`;
    // A white boss would light up the whole screen, so he only changes colour.
    const lit = u.flash < 0.06;
    sprite.texture = lit && !looks.heavy ? white(name) : texture(name);
    sprite.visible = u.visible;
    sprite.alpha = looks.heavy ? 1 : Math.min(1, 0.2 + u.age * 2.5);
    // The body goes with the blow and comes back.
    const lunge = u.blow < 0.24 ? (1 - u.blow / 0.24) * u.room * 0.6 : wind ? -2.5 : 0;
    let x = u.x + u.ox + u.dx * lunge - u.facing * u.back, y = u.y + u.oy + u.dy * lunge * 0.7, high = 0;
    if (u.dash) {
      const k = Math.min(1, (u.dash.t += dt) / u.dash.time);
      x = u.dash.x + (x - u.dash.x) * k;
      y = u.dash.y + (y - u.dash.y) * k;
      high = Math.sin(k * Math.PI) * u.dash.high;
      if (k === 1) u.dash = undefined;
    }
    if (u.pose === 'aims') x += Math.sin(u.age * 46) * 1.6;
    sprite.position.set(x, y + 10 - high - (step < 4 ? (step % 2) * PIXEL : 0));
    sprite.zIndex = y + 10 + (looks.front ?? 0) + high;
    sprite.rotation = u.pose === 'stunned' ? Math.sin(u.age * 9) * 0.07 : 0;
    // A new unit lands with a small bounce.
    const squash = Math.max(0, 1 - u.age * 5);
    sprite.scale.set(u.facing * PIXEL * (1 + squash * 0.35), PIXEL * (1 - squash * 0.25));
    sprite.tint = u.hit > 0 && (looks.heavy ? lit : !lit) ? 0xffb3a3 : 0xffffff;
    if (u.visible) this.shadow(x + 4, y + 9, looks.shadow, looks.shadow * 0.36);
  }

  private fall(u: Unit): void {
    if (!u.visible) { u.sprite.destroy(); return; }
    if (this.fallen.length >= MOST_FALLEN) this.fallen.shift()!.sprite.destroy();
    u.sprite.texture = texture(`${u.name}-0`);
    this.fallen.push({ sprite: u.sprite, t: 0, side: -u.facing, heavy: !!u.looks.heavy, x: u.x + u.ox, y: u.y + u.oy + 10, time: u.looks.heavy ? 3.4 : 2.4 });
  }

  private drawFallen(dt: number): void {
    for (let i = this.fallen.length - 1; i >= 0; i--) {
      const f = this.fallen[i], { sprite } = f;
      f.t += dt;
      if (f.t >= f.time) { sprite.destroy(); this.fallen.splice(i, 1); continue; }
      const k = Math.min(1, f.t / (f.heavy ? 0.5 : 0.28)), high = Math.sin(k * Math.PI);
      const { width: w, height: h } = sprite.texture;
      sprite.tint = k < 1 ? 0xffffff : 0xb9aeb8;
      sprite.alpha = Math.min(1, (f.time - f.t) * 1.6);
      if (f.heavy) {
        sprite.scale.y = PIXEL * (1 - 0.5 * k * k);
        sprite.rotation = f.side * 0.16 * k;
        sprite.position.set(f.x, f.y);
        continue;
      }
      // It flies back and lands on its side.
      sprite.rotation = f.side * (Math.PI / 2) * k;
      sprite.position.set(f.x + f.side * (10 * k - (h * PIXEL * k) / 2 + 6), f.y - high * 12 - (w * PIXEL * k) / 5);
      sprite.zIndex = f.y - 26;
    }
  }

  /** Where the picture of a unit stands now. */
  at(id: number): Unit | undefined { return this.all.get(id); }
  /** Moves a unit to its new place in a jump, with no walk between. */
  dash(id: number, from: Point, time: number, high: number): void {
    const u = this.all.get(id);
    if (u) u.dash = { x: from.x, y: from.y, t: 0, time, high };
  }

  /** The phone turned, so each unit has a new place on the screen. */
  move(change: (p: Point) => Point): void {
    for (const u of this.all.values()) {
      const to = change(u);
      u.x = to.x;
      u.y = to.y;
      [u.ox, u.oy] = [0, 0];
    }
    this.sweep();
  }

  private sweep(): void { for (const f of this.fallen.splice(0)) f.sprite.destroy(); }
  clear(): void {
    for (const u of this.all.values()) u.sprite.destroy();
    this.all.clear();
    this.sweep();
  }
}
