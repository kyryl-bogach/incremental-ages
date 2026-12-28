import { Sprite, type Container } from 'pixi.js';
import { LANDS, MAP } from '../sim/data.ts';
import type { Point } from '../sim/game.ts';
import { isDry } from './crowd.ts';
import type { View } from './view.ts';
import { PIXEL, texture } from './sprites.ts';

// The animals of each land. They change nothing in the rules: they make the land alive, and they run away from people.

interface Kind { name: string; count: number; speed: number; /** Frames per second. */ beat: number }
const ANIMALS: Record<string, { sky: string; ground: Kind[] }> = {
  valley: { sky: 'bird', ground: [{ name: 'sheep', count: 4, speed: 12, beat: 4 }, { name: 'rabbit', count: 3, speed: 60, beat: 10 }, { name: 'butterfly', count: 5, speed: 26, beat: 9 }] },
  steppe: { sky: 'vulture', ground: [{ name: 'sheep', count: 5, speed: 12, beat: 4 }, { name: 'rabbit', count: 2, speed: 60, beat: 10 }] },
  north: { sky: 'gull', ground: [{ name: 'fox', count: 3, speed: 46, beat: 9 }] },
  desert: { sky: 'vulture', ground: [{ name: 'lizard', count: 4, speed: 64, beat: 12 }] },
  horde: { sky: 'crow', ground: [] },
};
const FEAR = 74, FLOCK_EVERY = 13;

interface Animal extends Point { sprite: Sprite; kind: Kind; to: Point; wait: number; age: number; afraid: number }
interface Bird { sprite: Sprite; x: number; y: number; vx: number; vy: number; age: number; high: number }

export class Life {
  private animals: Animal[] = [];
  private birds: Bird[] = [];
  private flockIn = 3;
  private view?: View['map'];
  private readonly ground: Container;
  private readonly sky: Container;
  private readonly shadow: (x: number, y: number, w: number, h: number) => void;

  constructor(ground: Container, sky: Container, shadow: Life['shadow']) {
    this.ground = ground;
    this.sky = sky;
    this.shadow = shadow;
  }

  private add(layer: Container, name: string): Sprite {
    return layer.addChild(new Sprite({ texture: texture(`${name}-0`), anchor: { x: 0.5, y: 1 }, scale: PIXEL }));
  }

  /** A free point of the land, away from the work and from the castle. */
  private meadow(land: number, near?: Point): Point {
    const { town, sites } = LANDS[land];
    let p = { x: 0, y: 0 };
    for (let i = 0; i < 30; i++) {
      p = near ? { x: near.x + (Math.random() - 0.5) * 190, y: near.y + (Math.random() - 0.5) * 120 } : { x: 60 + Math.random() * (MAP.w - 120), y: 60 + Math.random() * (MAP.h - 120) };
      const free = p.x > 40 && p.y > 40 && p.x < MAP.w - 40 && p.y < MAP.h - 40 && isDry(land, p);
      if (free && Math.hypot(p.x - town.x, p.y - town.y) > 200 && sites.every((s) => Math.hypot(p.x - s.x, p.y - s.y) > 110)) return p;
    }
    return near ?? p;
  }

  private settle(map: View['map']): void {
    this.clear();
    this.view = map;
    for (const kind of ANIMALS[LANDS[map.land].id].ground) {
      let herd = this.meadow(map.land);
      for (let i = 0; i < kind.count; i++) {
        // Sheep keep together. The others live alone.
        if (kind.name !== 'sheep') herd = this.meadow(map.land);
        const at = kind.name === 'sheep' ? { x: herd.x + (i % 3) * 34 - 34, y: herd.y + Math.floor(i / 3) * 26 } : herd;
        this.animals.push({ ...at, sprite: this.add(this.ground, kind.name), kind, to: at, wait: Math.random() * 5, age: Math.random() * 9, afraid: 0 });
      }
    }
  }

  /** `people` are the points that an animal runs away from, on the map of the simulation. */
  draw(map: View['map'], people: readonly Point[], dt: number): void {
    if (this.view !== map) this.settle(map);
    for (const a of this.animals) this.walk(a, map, people, dt);
    this.fly(map, dt);
  }

  private walk(a: Animal, map: View['map'], people: readonly Point[], dt: number): void {
    a.age += dt;
    a.afraid = Math.max(0, a.afraid - dt);
    if (a.afraid === 0) {
      const fright = people.find((p) => Math.abs(p.x - a.x) < FEAR && Math.abs(p.y - a.y) < FEAR);
      if (fright) {
        const d = Math.hypot(a.x - fright.x, a.y - fright.y) || 1, away = { x: a.x + ((a.x - fright.x) / d) * 130, y: a.y + ((a.y - fright.y) / d) * 130 };
        a.to = isDry(map.land, away) ? away : this.meadow(map.land, a);
        a.afraid = 1.2;
        a.wait = 0;
      }
    }
    const dx = a.to.x - a.x, dy = a.to.y - a.y, d = Math.hypot(dx, dy);
    const flies = a.kind.name === 'butterfly', moves = d > 3 && a.wait <= 0;
    if (moves) {
      const step = Math.min(d, a.kind.speed * (a.afraid > 0 ? 2.4 : 1) * dt);
      a.x += (dx / d) * step;
      a.y += (dy / d) * step;
    } else if ((a.wait -= dt) <= 0) {
      a.to = this.meadow(map.land, a);
      a.wait = flies ? 0.4 : 2 + Math.random() * 5;
    }
    const at = map.project(a), inside = a.x > 0 && a.y > 0 && a.x < MAP.w && a.y < MAP.h, go = map.project({ x: a.x + dx, y: a.y + dy }).x - at.x;
    a.sprite.visible = inside;
    a.sprite.texture = texture(`${a.kind.name}-${moves || flies ? Math.floor(a.age * a.kind.beat * (a.afraid > 0 ? 1.6 : 1)) % 4 : 0}`);
    if (moves && Math.abs(go) > 2) a.sprite.scale.x = Math.sign(go) * PIXEL;
    a.sprite.position.set(at.x, at.y - (flies ? 16 + Math.sin(a.age * 5) * 5 : 0));
    a.sprite.zIndex = at.y;
    if (inside) this.shadow(at.x + 2, at.y - 1, flies ? 5 : 12, flies ? 2 : 4);
  }

  private fly(map: View['map'], dt: number): void {
    if ((this.flockIn -= dt) <= 0) {
      this.flockIn = FLOCK_EVERY * (0.7 + Math.random());
      const name = ANIMALS[LANDS[map.land].id].sky, side = Math.random() < 0.5 ? 1 : -1, y = map.h * (0.1 + Math.random() * 0.7), count = name === 'vulture' ? 2 : 4 + Math.floor(Math.random() * 4);
      for (let i = 0; i < count; i++) {
        // The birds fly in the form of an arrow.
        const row = Math.ceil(i / 2), sprite = this.add(this.sky, name);
        sprite.scale.x = side * PIXEL;
        this.birds.push({ sprite, x: (side > 0 ? -60 : map.w + 60) - side * row * 26, y: y + (i % 2 ? 1 : -1) * row * 16, vx: side * (name === 'vulture' ? 52 : 96), vy: -8 + Math.random() * 6, age: i * 0.19, high: 74 });
      }
    }
    for (let i = this.birds.length - 1; i >= 0; i--) {
      const b = this.birds[i];
      b.age += dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x < -320 || b.x > map.w + 320) { b.sprite.destroy(); this.birds.splice(i, 1); continue; }
      b.sprite.texture = texture(`${ANIMALS[LANDS[map.land].id].sky}-${Math.floor(b.age * 8) % 4}`);
      b.sprite.position.set(b.x, b.y - b.high + Math.sin(b.age * 2) * 4);
      this.shadow(b.x, b.y + 20, 8, 3);
    }
  }

  clear(): void {
    for (const { sprite } of [...this.animals, ...this.birds]) sprite.destroy();
    this.animals = [];
    this.birds = [];
    this.view = undefined;
  }
}
