import { t } from '../language.ts';
import { Application, BitmapText, Container, Graphics, Sprite, TextStyle, Texture } from 'pixi.js';
import { AGES, BOSS_SKILL, BANNER_RANGE, ENEMY, LANDS, MAP, RALLY, RESOURCES, STAGES, TC, TOWER, WALL, WAVES, WONDER, type EnemyKind, type FighterKind, type Resource } from '../sim/data.ts';
import { inRally, type Game, type GameEvent, type Point } from '../sim/game.ts';
import { isDry } from './crowd.ts';
import { Life } from './life.ts';
import { LightMap } from './light.ts';
import { nodes } from './nature.ts';
import { SpritePool } from './pool.ts';
import { Units, type Looks } from './units.ts';
import { View } from './view.ts';
import { MARGIN, paintGround } from './ground.ts';
import { PIXEL, texture, toTexture, type SpriteName } from './sprites.ts';

export const FONT = 'Jersey 20';
const RESOURCE_COLOR: Record<Resource, number> = { food: 0xffc27a, wood: 0xd9b48a, gold: 0xffe066 };
const GOLD = 0xffd84d, RED = 0xff4b3a, BLUE = 0x7fb0ee, INK = 0x1b1a2e;
const FOES: Record<EnemyKind, { shadow: number; top: number; width: number; burst: number; shake: number }> = {
  raider: { shadow: 13, top: 44, width: 26, burst: 14, shake: 0 },
  outrider: { shadow: 25, top: 68, width: 36, burst: 20, shake: 0 },
  ram: { shadow: 32, top: 62, width: 54, burst: 28, shake: 7 },
  warlord: { shadow: 21, top: 82, width: 58, burst: 42, shake: 9 },
  khan: { shadow: 36, top: 116, width: 110, burst: 90, shake: 18 },
  bowrider: { shadow: 30, top: 78, width: 42, burst: 20, shake: 0 },
  berserker: { shadow: 17, top: 56, width: 30, burst: 16, shake: 0 },
  elephant: { shadow: 50, top: 130, width: 78, burst: 40, shake: 9 },
  khatun: { shadow: 36, top: 116, width: 110, burst: 90, shake: 18 },
  jarl: { shadow: 28, top: 96, width: 110, burst: 90, shake: 18 },
  sultan: { shadow: 40, top: 130, width: 110, burst: 90, shake: 18 },
  greatkhan: { shadow: 40, top: 130, width: 110, burst: 90, shake: 18 },
};

const LOOKS: Record<EnemyKind | FighterKind | 'villager', Looks> = {
  villager: { room: 8, shadow: 12 },
  soldier: { room: 11, shadow: 13, melee: true }, archer: { room: 11, shadow: 13 }, rider: { room: 17, shadow: 26, melee: true }, king: { room: 22, shadow: 26, melee: true, heavy: true, front: 58 },
  raider: { room: 11, shadow: 13, melee: true }, outrider: { room: 16, shadow: 25, melee: true }, ram: { room: 25, shadow: 32, heavy: true }, warlord: { room: 20, shadow: 21, melee: true, heavy: true },
  bowrider: { room: 16, shadow: 30 }, berserker: { room: 12, shadow: 17, melee: true }, elephant: { room: 34, shadow: 50, heavy: true, melee: true },
  khan: { room: 36, shadow: 36, melee: true, heavy: true, front: 58 }, khatun: { room: 34, shadow: 36, heavy: true, front: 58 }, jarl: { room: 32, shadow: 28, melee: true, heavy: true, front: 58 },
  sultan: { room: 42, shadow: 40, melee: true, heavy: true, front: 58 }, greatkhan: { room: 40, shadow: 40, melee: true, heavy: true, front: 58 },
};
const FIRE = 0xffa251, LAVA = 0xff6a26, NIGHT = 0x323c78;

const SKY = {
  valley: [0xffffff, 0x7681bf], steppe: [0xffedb5, 0xb47c9e], north: [0xcadfff, 0x6589c1],
  desert: [0xffdfaa, 0x957fcf], horde: [0xffb396, 0xbb667d],
};
const DAY: [number, number][] = [[0, 0xffe9cc], [0.22, 0xffffff], [0.5, 0xfff0d2], [0.68, 0xffbf8c], [0.84, 0x9a86c4], [1, 0x5c69ad]];

interface Particle extends Point { at: Point; building?: boolean; vx: number; vy: number; left: number; life: number; color: number; size: number; gravity: number }
interface Arrow { from: Point; to: Point; t: number; bolt: boolean; hostile: boolean }
interface Ripple { at: Point; radius: number; color: number; t: number }
/** A light that appears at once and fades. */
interface Flare { at: Point; color: number; reach: number; t: number; time: number }
/** A picture with some frames that plays once on the ground. */
interface Puff { name: string; x: number; y: number; angle: number; scale: number; tint: number; t: number; time: number }
interface Coin { from: Point; t: number; time: number; bend: number }
/** What is left of a building. */
interface Ruin { at: Point; left: number }
/** An arrow that stays where it falls. */
interface Stuck { x: number; y: number; angle: number; left: number }
/** Pixi makes one font texture for each style object, so the texts with the same look share one. */
const styles = new Map<string, TextStyle>();
function styleOf(fill: number, fontSize: number, width = 6): TextStyle {
  const key = `${fill} ${fontSize} ${width}`;
  let style = styles.get(key);
  if (!style) styles.set(key, style = new TextStyle({ fontFamily: FONT, fontSize, fill, stroke: { color: INK, width } }));
  return style;
}

interface Float { at: Point; offset: number; text: BitmapText; left: number; rise: number }

const mix = (a: number, b: number, k: number) => {
  const c = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * k) << s;
  return c(16) | c(8) | c(0);
};
const ease = (from: number, to: number, speed: number, dt: number) => to + (from - to) * Math.exp(-speed * dt);

function softSpot(size: number, inner: string, outer: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!, g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}

function disk(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(48, 48, 48, 0, Math.PI * 2);
  ctx.fill();
  return c;
}

/** Draws the state of the game. It never changes the rules. */
export class Scene {
  readonly root = new Container();
  /** The view without the shake, for the HTML that lies on the map. */
  readonly view = new View();
  private readonly ground = new Sprite();
  private readonly grounds = new Map<View['map'], Texture>();
  private readonly weather = new SpritePool();
  private readonly mist = new Sprite(toTexture('mist', () => softSpot(128, '#ffffff00', '#f4fcff'), true));
  private readonly halo = toTexture('halo', () => softSpot(64, '#ffffff', '#ffffff00'), true);
  private wind = 0;
  private snow = 0;
  private readonly ripples: Ripple[] = [];
  private readonly flares: Flare[] = [];
  private readonly puffs: Puff[] = [];
  private readonly coins: Coin[] = [];
  private readonly stuck: Stuck[] = [];
  private readonly ruins: Ruin[] = [];
  /** The river of the ground in motion. */
  private readonly river = new Sprite();
  private readonly flows = new Map<Texture, { frames: Texture[]; x: number; y: number }>();
  private readonly lavaAt: Point[] = [];
  private readonly light: LightMap;
  private readonly units: Units;
  private readonly life: Life;
  /** The camera goes near to a point for a moment. */
  private look?: { at: Point; zoom: number; t: number; time: number; slow: number };
  /** The system asks for less motion: the camera and the screen stay still. */
  private readonly still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private impactIn = 0;
  private game?: Game;
  /** The title shows the town from close. */
  close = true;
  preview: Point | null = null;
  /** A banner in the hand of the player, before it lands. */
  placing: { banner: number; at: Point } | null = null;
  /** The banner under the pointer, or -1. */
  hovered = -1;
  /** A building that the player is about to pay for. */
  ghost: { site: number; what: 'camp' | 'tower' } | null = null;

  private readonly under = new Graphics();
  private readonly ranges = new Graphics();
  private rangeKey = '';
  private readonly ellipse = toTexture('disk', disk);
  private readonly shadows = new SpritePool();
  private readonly effects = new SpritePool();
  private readonly entities = new Container({ sortableChildren: true });
  private readonly stamps = new SpritePool();
  private readonly birds = new Container();
  private readonly clouds = new Container();
  private readonly glows = new Container();
  private readonly fx = new Graphics();
  private readonly labels = new Container();
  private readonly vignette: Sprite;
  private readonly camps: Sprite[] = [];
  private readonly towers: Sprite[] = [];
  private readonly nodes: Sprite[][] = [];
  private readonly houses: Sprite[] = [];
  private readonly monuments: Sprite[] = [];
  private readonly lights: { sprite: Sprite; size: number; on: (g: Game) => boolean; source: Sprite; offset: number }[] = [];
  private readonly town: Sprite;
  private readonly chest: Sprite;
  private readonly wonder: Sprite;
  private readonly works: Sprite;
  private readonly cart: Sprite;
  private caravan?: { goods: Record<Resource, number>; t: number };
  private hammerIn = 0;
  private readonly flags: { sprite: Sprite; count: BitmapText }[] = [];
  private particles: Particle[] = [];
  private arrows: Arrow[] = [];
  private floats: Float[] = [];
  private pending = new Map<string, { at: Point; amount: number; resource: Resource; wait: number }>();
  private zoom = 1.75;
  private day = 0.62;
  private shake = 0;
  private townPop = 0;
  private flash = 0;
  private flashColor = 0xffffff;
  private clock = 0;
  private smokeIn = 0;
  private readonly app: Application;
  private readonly touch: boolean;

  constructor(app: Application, touch: boolean) {
    this.touch = touch;
    this.app = app;
    this.ground.scale.set(PIXEL);
    this.river.scale.set(PIXEL);
    this.glows.blendMode = 'add';
    this.light = new LightMap(this.halo);
    this.units = new Units(this.entities, (x, y, w, h) => this.shadow(x, y, w, h), (x, y, angle, size, foe) => {
      this.puff('slash', x, y, 0.2, size * 1.25, foe ? 0xffb08a : 0xffffff, angle);
      if (Math.random() < 0.4) this.puff('spark', x + Math.cos(angle) * 8, y + Math.sin(angle) * 8, 0.18, size * 1.4, 0xfff3c4);
    });
    this.life = new Life(this.entities, this.birds, (x, y, w, h) => this.shadow(x, y, w, h));
    this.root.addChild(this.ground, this.river, this.ranges, this.under, this.shadows, this.entities, this.stamps, this.birds, this.clouds, this.light.sprite, this.glows, this.fx, this.effects, this.labels);
    this.vignette = new Sprite(toTexture('vignette', () => softSpot(256, 'rgb(12 20 36 / 0)', 'rgb(12 20 36 / .62)'), true));
    app.stage.addChild(this.root, this.vignette, this.mist, this.weather);

    this.town = this.add('town-0', 0, 0);
    this.chest = this.add('chest', 0, 0);
    this.cart = this.add('chest', 0, 0);
    this.wonder = this.add('camp', 0, 0);
    this.works = this.add('camp', 0, 0);
    this.lamp(this.wonder, 96, 220, g => g.wonder.stage > 0);
    for (let i = 0; i <= AGES.length; i++) {
      const count = new BitmapText({ text: '', style: styleOf(0xffffff, 30, 7), anchor: 0.5 });
      this.labels.addChild(count);
      this.flags.push({ sprite: this.add('flag', 0, 0), count });
    }
    this.view.map.houses.forEach((_, i) => this.houses.push(this.add(`house-${i % 4}`, 0, 0)));
    this.view.map.monuments.forEach(() => this.monuments.push(this.add('monument-0', 0, 0)));
    this.view.map.place.sites.forEach((s, i) => {
      this.nodes.push(Array.from({ length: s.rich ? 7 : 3 }, () => this.add('camp', 0, 0)));
      const camp = this.add('camp', 0, 0), tower = this.add('tower-1', 0, 0);
      this.camps.push(camp);
      this.towers.push(tower);
      this.lamp(camp, 14, 120, (g) => g.sites[i].camp !== null);
      this.lamp(tower, 48, 150, (g) => g.sites[i].tower !== null);
    });
    this.lamp(this.town, 44, 420, () => true);
    this.houses.forEach(h => this.lamp(h, 12, 90, () => h.visible));
    for (let i = 0; i < 5; i++) {
      const c = new Sprite({ texture: toTexture('cloud', () => softSpot(128, 'rgb(20 34 66 / .34)', 'rgb(20 34 66 / 0)'), true), anchor: 0.5 });
      c.setSize(560 + i * 90, 260 + i * 30);
      c.position.set(-500 + i * 520, (i * 233) % 700);
      this.clouds.addChild(c);
    }
  }

  private layout(): void {
    const map = this.view.map, margin = map.project(MARGIN);
    let ground = this.grounds.get(map);
    if (!ground) {
      // Ground textures have a short life. Keep them out of both global texture caches.
      if (this.grounds.size === 2) {
        const oldest = this.grounds.keys().next().value!;
        const old = this.grounds.get(oldest)!;
        this.flows.get(old)?.frames.forEach((f) => f.destroy(true));
        this.flows.delete(old);
        old.destroy(true);
        this.grounds.delete(oldest);
      }
      const sharp = (c: HTMLCanvasElement) => { const it = Texture.from(c, true); it.source.scaleMode = 'nearest'; return it; };
      const { canvas, flow } = paintGround(map);
      ground = sharp(canvas);
      if (flow) this.flows.set(ground, { frames: flow.frames.map(sharp), x: flow.x, y: flow.y });
    }
    this.grounds.delete(map);
    this.grounds.set(map, ground);
    this.ground.texture = ground;
    this.rangeKey = '';
    this.ground.position.set(-margin.x, -margin.y);
    const flow = this.flows.get(ground);
    this.river.visible = !!flow;
    if (flow) this.river.position.set(flow.x * PIXEL - margin.x, flow.y * PIXEL - margin.y);
    this.light.fit(-margin.x, -margin.y, this.ground.width, this.ground.height);
    this.lavaAt.length = 0;
    if (LANDS[map.land].id === 'horde') {
      const river = LANDS[map.land].terrain!.river!;
      river.slice(1).forEach((b, i) => { const a = river[i], n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 70)); for (let k = 0; k < n; k++) this.lavaAt.push(map.project({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n })); });
    }
    const place = (sprite: Sprite, at: Point, dx = 0, dy = 0) => {
      sprite.position.set(at.x + dx, at.y + dy);
      sprite.zIndex = sprite.y;
    };
    place(this.town, map.town, 0, 44);
    this.town.zIndex = map.town.y - 30;
    place(this.wonder, map.gate);
    place(this.works, map.gate);
    this.works.zIndex++;
    this.houses.forEach((h, i) => place(h, map.houses[i]));
    this.monuments.forEach((m, i) => place(m, map.monuments[i]));
    map.place.sites.forEach((s, i) => {
      const spots = s.rich
        ? [[-30, -20], [0, -26], [30, -20], [-36, 6], [36, 6], [-16, 14], [16, 16]]
        : [[-16, -14], [16, -16], [0, 8]];
      const id = LANDS[map.land].id, name = nodes[id][s.resource];
      spots.forEach(([x, y], j) => {
        const node = this.nodes[i][j];
        node.texture = texture(`${name}-${j % 4}`);
        place(node, map.sites[i], x, y + 14);
      });
      place(this.camps[i], map.camps[i], 0, 14);
      place(this.towers[i], map.towers[i], 0, 18);
    });
    for (const l of this.lights) l.sprite.position.set(l.source.x, l.source.y - l.offset);
  }

  /** Clears everything that belongs to one run. */
  reset(): void {
    this.units.clear();
    for (const f of this.floats) f.text.destroy();
    this.floats = [];
    this.particles = [];
    this.arrows = [];
    this.pending.clear();
    this.ripples.length = this.flares.length = this.puffs.length = this.coins.length = this.stuck.length = this.ruins.length = 0;
    this.look = undefined;
    this.caravan = undefined;
    this.game = undefined;
    this.snow = this.hammerIn = this.impactIn = this.townPop = 0;
    this.shake = this.flash = 0;
  }

  toMap(clientX: number, clientY: number): Point {
    const box = this.app.canvas.getBoundingClientRect();
    return this.view.toMap(clientX - box.left, clientY - box.top);
  }

  handle(e: GameEvent): void {
    switch (e.type) {
      case 'deliver': {
        // Many villagers deliver at once late in a run, so their numbers join.
        const key = `${e.resource}${Math.round(e.x / 200)},${Math.round(e.y / 200)}`;
        const p = this.pending.get(key);
        if (p) p.amount += e.amount;
        else this.pending.set(key, { at: { x: e.x, y: e.y }, amount: e.amount, resource: e.resource, wait: 0.55 });
        break;
      }
      case 'loot':
        if (this.floats.length < 10) this.float(e, `+${Math.round(e.amount)}`, RESOURCE_COLOR[e.resource], e.amount > 25 ? 38 : 26);
        this.mint(e, Math.min(4, 1 + Math.floor(e.amount / 12)));
        break;
      case 'arrow':
      case 'bolt': {
        const bolt = e.type === 'bolt';
        // Arrow events only give the origin, fourteen units above the rider.
        const hostile = !bolt && !!this.game?.enemies.some(u => (u.kind === 'bowrider' || u.kind === 'khatun') && Math.abs(u.x - e.x) < 3 && Math.abs(u.y - e.y - 14) < 3);
        this.arrows.push({ from: e, to: { x: e.tx, y: e.ty }, t: 0, bolt, hostile });
        break;
      }
      case 'wonder':
        this.hammerIn = 0;
        if (e.what === 'done') {
          this.burst(this.view.map.place.wonder, GOLD, 84, 310);
          this.burst(this.view.map.place.wonder, 0xfff6d6, 32, 220);
          this.ripple(this.view.map.place.wonder, GOLD, 190);
          this.flashWith(0xffe6a3, 0.46);
          this.shake = 15;
          if (e.legacy > 0) this.float(this.view.map.place.town, t(`+${e.legacy} Legado`, `+${e.legacy} Legacy`), GOLD, 48, 1.9, 130);
        }
        break;
      case 'caravan': this.caravan = { goods: e.goods, t: 0 }; break;
      case 'boss':
      case 'bossCalls':
      case 'bossRises':
      case 'answer': {
        const at = e.type === 'answer' ? this.view.map.place.wonder : e;
        this.ripple(at, RED, e.type === 'boss' ? 460 : 260);
        this.burst(at, RED, 34, 240);
        this.flare(at, RED, 420, 1.2);
        this.shake = Math.max(this.shake, e.type === 'boss' ? 24 : 10);
        if (e.type === 'boss') this.look = { at: e, zoom: 1.7, t: 0, time: 2.3, slow: 0.1 };
        if (e.type === 'bossRises') { this.flashWith(RED, 0.4); this.look = { at: e, zoom: 1.5, t: 0, time: 1.5, slow: 0.2 }; }
        break;
      }
      case 'bossAims': this.ripple(e, RED, 130); break;
      case 'bossStrikes': this.strike(e); break;
      case 'bossBroken':
        this.ripple(e, GOLD, 230);
        this.burst(e, GOLD, 40, 300);
        this.flare(e, GOLD, 420, 0.9);
        this.shake = Math.max(this.shake, 14);
        this.flashWith(GOLD, 0.24);
        this.look = { at: e, zoom: 1.3, t: 0, time: 0.9, slow: 0.35 };
        this.float(e, t('¡Ataque roto!', 'Broken!'), GOLD, 46, 1.6, 120);
        break;
      case 'risen': this.puff('spark', this.view.map.project(e).x, this.view.map.project(e).y - 20, 0.4, 3.4, GOLD); this.flare(e, GOLD, 90, 0.5); break;
      case 'union': {
        const { town } = this.view.map.place;
        this.burst(town, GOLD, 90, 340);
        this.burst(town, 0xb98ad0, 60, 260);
        this.ripple(town, GOLD, 420);
        this.flare(town, GOLD, 700, 1.6);
        this.flashWith(GOLD, 0.4);
        break;
      }
      case 'glory':
        if (e.n > 0) this.float(this.view.map.place.town, t(`Gloria ×${e.n}`, `Glory ×${e.n}`), 0xffb347, 40, 1.6, 180);
        break;
      case 'storm': if (e.on) this.flashWith(0xe4f6ff, 0.22); break;
      case 'hit': this.burst(e, 0xb9875a, 5, 90, true); break;
      case 'death': {
        const foe = e.who in ENEMY ? FOES[e.who as EnemyKind] : null;
        const big = foe && foe.shake > 0, at = this.view.map.project(e);
        this.puff('dust', at.x, at.y - 2, 0.4, big ? 5 : 2.4, 0xe8dcc8);
        if (big) {
          this.burst(e, FIRE, foe.burst, 270);
          this.flare(e, FIRE, 260, 0.6);
        } else this.burst(e, foe ? RED : BLUE, 4, 100);
        if (foe && ENEMY[e.who as EnemyKind].boss) this.triumph(e);
        if (foe) this.shake = Math.max(this.shake, foe.shake);
        break;
      }
      case 'built': this.burst(e, 0xe8d6a6, 26, 150, true); this.burst(e, GOLD, 8, 190, true); break;
      case 'destroyed': this.ruins.push({ at: this.view.building(e), left: 9 }); this.flare(e, FIRE, 240, 0.8); this.burst(e, 0x7a5a3a, 34, 210, true); this.burst(e, 0x8289a0, 14, 160, true); this.shake = Math.max(this.shake, 10); break;
      case 'trained': this.townPop = 1; this.burst({ x: e.x, y: e.y }, 0xf6f1e2, 6, 80); break;
      case 'rally': this.burst(e, GOLD, 28, 210); this.ripple(e, GOLD, RALLY.radius); this.flare(e, GOLD, 300, 0.7); break;
      case 'tcHit': this.shake = Math.max(this.shake, 8); this.burst({ x: this.view.map.place.town.x, y: this.view.map.place.town.y + 20 }, 0xadb3c2, 9, 140); break;
      case 'decree': this.burst(this.view.map.place.town, GOLD, 18, 135); break;
      case 'upgrade': this.burst(this.view.map.place.town, GOLD, 26, 200); this.townPop = 1; break;
      case 'age': this.burst(this.view.map.place.town, GOLD, 110, 360); this.townPop = 1.8; this.flashWith(GOLD, 0.55); break;
      case 'frenzy': this.flashWith(0xff8a3a, 0.42); break;
      case 'phoenix': this.burst(this.view.map.place.town, 0xff8a3a, 130, 430); this.flashWith(0xff8a3a, 0.8); this.shake = 20; break;
      case 'over': this.shake = 24; break;
      case 'cleared': this.float(this.view.map.place.town, t(`+${e.legacy} Legado`, `+${e.legacy} Legacy`), GOLD, 48, 1.9, 130); break;
    }
  }

  draw(g: Game, dt: number, real: number): void {
    this.clock += real;
    this.game = g;
    this.frame(real, g.land);
    const { project, town } = this.view.map;
    const moving = g.over || g.stopped ? 0 : dt;
    this.shadow(town.x + 16, town.y + 40, 112, 26);

    const { land } = this.view.map, { units } = this;
    this.impactIn -= moving;
    units.begin();
    for (const v of g.villagers) {
      const at = project(v);
      units.put(v.id, v.site < 0 ? 'villager-none' : `villager-${g.map[v.site].resource}`, at, moving, !v.hidden, LOOKS.villager);
      if (v.carry > 0 && !v.hidden) this.shadows.put(this.ellipse, at.x - 11, at.y - 6, 22, 22, RESOURCE_COLOR[v.resource], 0.28);
    }
    // Who a unit hits: the nearest enemy, or the building in front of it.
    const target = (from: Point, list: readonly Point[], other: () => Point) => () => {
      let best: Point | null = null, least = 190 ** 2;
      for (const it of list) { const d = (it.x - from.x) ** 2 + (it.y - from.y) ** 2; if (d < least) { least = d; best = it; } }
      return project(best ?? other());
    };
    for (const it of g.troops) {
      const name = it.kind === 'king' ? 'king' : `${it.kind}-${g.age}`;
      units.put(it.id, name, project(it), moving, true, LOOKS[it.kind], { timer: it.timer, hit: it.hit, foe: false, aim: target(it, g.enemies, () => it) });
    }
    for (const e of g.enemies) {
      const p = project(e), boss = ENEMY[e.kind].boss;
      const pose = e.stun > 0 ? 'stunned' : boss && g.strike ? 'aims' : undefined;
      units.put(e.id, e.kind, p, moving, true, LOOKS[e.kind], { timer: e.timer, hit: e.hit, foe: true, pose, aim: target(e, g.troops, () => (e.target < 0 ? g.town : g.map[e.target])) });
    }
    units.finish(moving, (x, y) => isDry(land, project({ x, y })));
    for (const e of g.enemies) if (ENEMY[e.kind].boss) {
      const u = units.at(e.id)!.sprite;
      this.shadows.put(this.halo, u.x - 150, u.y - 222, 300, 300, RED, 0.84);
    }
    if (moving > 0 && this.impactIn <= 0) {
      if (g.mods.splash || g.mods.arrowSplash || g.mods.king) this.drawSplash(g.enemies, GOLD);
      if (g.enemies.some(e => ENEMY[e.kind].splash)) this.drawSplash(g.troops, RED);
    }
    this.townPop = Math.max(0, this.townPop - real * 5);
    this.town.texture = texture(`town-${g.age}`);
    this.town.scale.set(PIXEL * (1 + this.townPop * 0.05), PIXEL * (1 + this.townPop * 0.07));
    this.town.tint = g.tc.hp / g.tc.maxHp < 0.3 && Math.sin(this.clock * 12) > 0 ? 0xffa08a : 0xffffff;
    this.houses.forEach((h, i) => {
      const show = g.villagers.length >= 4 + i * 3 || this.close;
      if (show && !h.visible && !this.close) this.burst(project({ x: h.x, y: h.y }), 0xe8d6a6, 14, 110);
      h.visible = show;
      h.texture = texture(`home-${g.age}-${i % 4}`);
      if (show) this.shadow(h.x + 7, h.y - 3, 32, 10);
    });
    this.monuments.forEach((m, i) => {
      const pick = g.landmarks[i];
      m.visible = pick !== undefined;
      if (pick === undefined) return;
      m.texture = texture(`monument-${i * 2 + pick}`);
      this.shadow(m.x + 12, m.y - 4, 58, 15);
    });
    this.drawSites(g);
    this.drawWorks(g, moving);
    this.drawCart(moving);
    this.life.draw(this.view.map, this.close ? [] : [...g.troops, ...g.enemies], real);
    this.shadows.finish();
    this.drawUnder(g);
    this.drawLight(g, real);
    this.drawFx(g, g.over ? real : dt, real);
    this.effects.finish();
    this.stamps.finish();
  }

  /** How fast the clock runs now. It slows down for the great moments. */
  get pace(): number { return this.look && !this.game?.over ? this.look.slow + (1 - this.look.slow) * Math.max(0, (this.look.t / this.look.time) * 3 - 2) : 1; }

  /** The camera looks at the end of a boss. */
  private triumph(at: Point): void {
    this.look = { at, zoom: 1.7, t: 0, time: 3.2, slow: 1 };
    this.flashWith(0xffffff, 0.75);
    this.ripple(at, GOLD, 520);
    this.ripple(at, 0xffffff, 330);
    this.flare(at, GOLD, 900, 2.6);
    this.burst(at, GOLD, 120, 420);
    this.mint(at, 26);
  }

  private strike(e: Extract<GameEvent, { type: 'bossStrikes' }>): void {
    const { project } = this.view.map, boss = this.game?.enemies.find((it) => ENEMY[it.kind].boss);
    if (boss && (e.skill === 'leap' || e.skill === 'stampede')) this.units.dash(boss.id, project(e), e.skill === 'leap' ? 0.42 : 0.5, e.skill === 'leap' ? 150 : 0);
    const color = e.skill === 'volley' ? 0xffd9a0 : FIRE;
    for (const z of e.zones) {
      const mid = { x: (z.x + z.tx) / 2, y: (z.y + z.ty) / 2 };
      this.ripple(mid, RED, z.r * 1.5);
      this.flare(mid, color, z.r * 3, 0.7);
      // Dust rises along the whole ground of the attack.
      for (let i = 0; i < 10; i++) {
        const k = i / 9, a = i * 2.4, at = project({ x: z.x + (z.tx - z.x) * k + Math.cos(a) * z.r * 0.7, y: z.y + (z.ty - z.y) * k + Math.sin(a) * z.r * 0.7 });
        this.puff('dust', at.x, at.y, 0.45 + k * 0.25, 4, 0xe8d6bc);
        if (e.skill === 'volley') this.arrows.push({ from: { x: mid.x + 120, y: mid.y - 560 }, to: this.view.map.project(at), t: -k * 0.7, bolt: false, hostile: true });
      }
      this.burst(mid, color, 20, 260);
    }
    this.shake = Math.max(this.shake, 20);
  }

  private flare(at: Point, color: number, reach: number, time: number): void {
    if (this.flares.length > 20) this.flares.shift();
    this.flares.push({ at, color, reach, t: 0, time });
  }

  private puff(name: string, x: number, y: number, time: number, scale: number, tint: number, angle = 0): void {
    if (this.puffs.length < 90) this.puffs.push({ name, x, y, angle, scale, tint, t: 0, time });
  }

  /** Coins jump out and fly to the castle. */
  private mint(at: Point, count: number): void {
    for (let i = 0; i < count && this.coins.length < 70; i++) this.coins.push({ from: { x: at.x + (Math.random() - 0.5) * 30, y: at.y + (Math.random() - 0.5) * 20 }, t: -i * 0.04, time: 0.75 + Math.random() * 0.35, bend: (Math.random() - 0.5) * 120 });
  }

  private frame(dt: number, land: number): void {
    const { width, height } = this.app.screen;
    if (this.touch) {
      // Touch targets must line up with the field as soon as the controls appear.
      this.zoom = this.close ? 1.75 : 1;
    } else this.zoom = ease(this.zoom, this.close ? 1.75 : 1, 3.4, dt);
    const previous = this.view.map;
    this.view.fit(width, height, this.touch, this.zoom, land);
    if (this.ground.texture === Texture.EMPTY || previous !== this.view.map) {
      this.layout();
      this.units.move((p) => this.view.map.project(previous.project(p)));
    }
    this.focus(dt);
    const { k } = this.view;
    this.shake = this.still ? 0 : Math.max(0, this.shake - dt * (this.shake * 5 + 4));
    this.root.scale.set(k);
    this.root.position.set(this.view.x + (Math.random() - 0.5) * this.shake, this.view.y + (Math.random() - 0.5) * this.shake);
    this.vignette.setSize(width * 1.5, height * 1.5);
    this.vignette.position.set(-width * 0.25, -height * 0.25);
  }

  /** Moves the view to the point of the great moment, and back. */
  private focus(dt: number): void {
    const { look, view } = this;
    if (!look) return;
    look.t += dt;
    if (look.t >= look.time) { this.look = undefined; return; }
    if (this.still) return;
    const rise = Math.min(1, look.t / 0.35), rest = Math.min(1, (look.time - look.t) / 0.45), smooth = (v: number) => v * v * (3 - 2 * v), f = smooth(Math.min(rise, rest));
    const at = view.map.project(look.at), k = view.k * (1 + (look.zoom - 1) * f);
    view.x += (view.width / 2 - at.x * k - view.x) * f + (1 - f) * at.x * (view.k - k);
    view.y += (view.height * 0.56 - at.y * k - view.y) * f + (1 - f) * at.y * (view.k - k);
    view.k = k;
  }

  private drawSites(g: Game): void {
    g.map.forEach((site, i) => {
      const s = g.sites[i];
      const camp = this.camps[i], tower = this.towers[i], n = g.workers(i);
      const ghost = this.ghost?.site === i ? this.ghost.what : null;
      camp.visible = s.camp !== null || ghost === 'camp';
      tower.visible = s.tower !== null || ghost === 'tower';
      camp.alpha = s.camp ? 1 : 0.6;
      // The stock beside the camp grows with the people who work there.
      if (camp.visible) camp.texture = texture(`depot-${site.resource}-${g.age}-${s.camp ? (n === 0 ? 0 : n < 4 ? 1 : n < 8 ? 2 : 3) : 0}`);
      tower.alpha = s.tower ? 1 : 0.6;
      if (ghost === 'tower' && !s.tower) tower.texture = texture('tower-1');
      if (s.camp) this.shadow(camp.x + 8, camp.y - 3, 34, 9);
      if (s.tower) { tower.texture = texture(`tower-${s.tower.level}`); this.shadow(tower.x + 12, tower.y - 3, 30, 9); }
      const rallied = n > 0 && (g.rallied(site) || g.frenzy > 0);
      this.nodes[i].forEach((n, j) => {
        const sway = site.resource === 'gold' ? 0 : Math.sin(this.clock * 1.6 + j * 1.3 + i) * 0.025;
        n.skew.x = sway + (rallied ? Math.sin(this.clock * 24 + j) * 0.09 : 0);
        this.shadow(n.x + 6, n.y - 3, site.resource === 'wood' ? 28 : 30, 9);
      });
      if (site.resource === 'gold' && Math.random() < 0.012) this.spark({ x: site.x + (Math.random() - 0.5) * 80, y: site.y + (Math.random() - 0.5) * 34 }, 0xfff6c9);
    });
    this.chest.visible = g.chest !== null;
    if (g.chest) {
      const chest = this.touch ? this.view.chest(g.chest) : g.chest;
      const hop = Math.abs(Math.sin(this.clock * 5)) * 12;
      this.chest.texture = texture(g.chest.kind === 'frenzy' ? 'frenzy' : 'chest');
      this.chest.position.set(chest.x, chest.y + 16 - hop);
      this.chest.zIndex = 5000;
      this.chest.alpha = g.chest.left < 2 && Math.sin(this.clock * 20) > 0 ? 0.4 : 1;
      this.shadow(chest.x, chest.y + 16, 24 - hop * 0.6, 8 - hop * 0.2);
    }
    this.flags.forEach(({ sprite, count }, i) => {
      const held = this.placing?.banner === i, point = this.bannerPoint(g, i), size = g.squadSize(i);
      sprite.visible = count.visible = !this.close && point !== undefined;
      if (!point) return;
      const at = this.view.map.project(point);
      sprite.position.set(at.x + 18, at.y + 4);
      sprite.zIndex = held ? 6000 : at.y;
      sprite.alpha = held ? 0.8 : 1;
      sprite.tint = held || this.hovered === i ? 0xfff0a8 : 0xffffff;
      sprite.skew.x = Math.sin(this.clock * 2.4 + i) * 0.03;
      count.position.set(at.x + 20, at.y - 78);
      // The number is grey until the squad arrives. A shield tells that the wall stands.
      const ready = g.walled(i) && g.troops.some((it) => g.walls(it) && it.squad === i);
      if (ready && !held) this.effects.stamp(texture('shield'), at.x + 44, at.y - 62, 2);
      const label = String(this.touch ? i + 1 : size);
      if (count.text !== label) count.text = label;
      if (this.touch) count.scale.set(Math.max(1, 16 / (30 * this.view.k)));
      count.tint = size > 0 && (g.held[i] >= WALL.after || g.troops.some((it) => it.squad === i && Math.hypot(it.x - point.x, it.y - point.y) < 90)) ? 0xffffff : 0xadb3c2;
    });
  }

  private bannerPoint(g: Game, i: number): Point | undefined { return this.placing?.banner === i ? this.placing.at : g.banners[i]; }

  private drawRanges(g: Game): void {
    const { town, place, project, w } = this.view.map;
    const range = TC.range * (g.mods.keep ? 1.3 : 1);
    const key = [w, range, ...g.sites.map(s => !!s.tower)].join();
    if (key === this.rangeKey) return;
    this.rangeKey = key;
    // A pale line does not show on the snow.
    const o = this.ranges.clear(), line = g.place.id === 'north' ? 0x3d6cb8 : 0xcfe2ff;
    o.circle(town.x, town.y, range).fill({ color: BLUE, alpha: 0.07 });
    const stakes = 72;
    for (let i = 0; i < stakes; i++) {
      const a = (i / stakes) * Math.PI * 2, b = a + 0.045;
      o.moveTo(town.x + Math.cos(a) * range, town.y + Math.sin(a) * range).lineTo(town.x + Math.cos(b) * range, town.y + Math.sin(b) * range);
    }
    o.stroke({ width: 4, color: line, alpha: 0.75 });

    g.sites.forEach((s, i) => {
      // Tower art can move to clear a site. Its range still starts at the simulation position.
      const at = project(place.towers[i]);
      if (s.tower) o.circle(at.x, at.y, TOWER.range).fill({ color: BLUE, alpha: 0.05 }).stroke({ width: 2, color: line, alpha: 0.4 });
    });
  }

  private drawUnder(g: Game): void {
    const o = this.under.clear();
    this.fx.clear();
    this.ranges.visible = !this.close;
    if (this.close) return;
    this.drawRanges(g);
    const { town, sites, project } = this.view.map;
    this.drawStrike(g);
    for (const t of g.troops) if (t.kind === 'king') {
      const p = this.units.at(t.id)?.sprite ?? project(t);
      o.ellipse(p.x, p.y + 8, 41, 17).fill({ color: GOLD, alpha: 0.32 }).stroke({ color: INK, width: 7 });
      o.ellipse(p.x, p.y + 8, 41, 17).stroke({ color: GOLD, width: 4 });
    }
    for (const e of g.enemies) if (ENEMY[e.kind].boss) {
      const p = this.units.at(e.id)?.sprite ?? project(e), pulse = 72 + Math.sin(this.clock * 6) * 7;
      o.ellipse(p.x, p.y, pulse, pulse * 0.43).fill({ color: RED, alpha: 0.38 }).stroke({ color: RED, width: 6 });
      o.ellipse(p.x, p.y, pulse + 10, pulse * 0.43 + 6).stroke({ color: 0xff894c, width: 3 });
    }
    // The ground that a squad defends shows only for the banner in use, so four rings do not cover the map.
    const active = this.placing?.banner ?? this.hovered;
    if (active >= 0) {
      const point = this.bannerPoint(g, active);
      const at = point && project(point);
      if (at) o.circle(at.x, at.y, BANNER_RANGE).fill({ color: 0x4479cf, alpha: 0.18 }).stroke({ width: 4, color: BLUE });
    }

    // The route of the next raid, as arrowheads that march to the target.
    if (g.final || g.over) return;
    const near = Math.max(0, 1 - g.next.eta / WAVES.interval);
    for (const group of g.next.groups) {
      const to = group.target >= 0 ? sites[group.target] : town;
      const road = g.road(group).map(project);
      // The arrowheads go around the terrain, like the raid.
      let left = ((this.clock * 42) % 30) + 30;
      for (let i = 1; i < road.length; i++) {
        const from = road[i - 1], end = road[i], d = Math.hypot(end.x - from.x, end.y - from.y), ux = (end.x - from.x) / d, uy = (end.y - from.y) / d;
        const stop = i === road.length - 1 ? d - 62 : d;
        for (; left < stop; left += 30) {
          const x = from.x + ux * left, y = from.y + uy * left;
          o.poly([x + ux * 11, y + uy * 11, x - ux * 6 - uy * 9, y - uy * 6 + ux * 9, x - ux * 2, y - uy * 2, x - ux * 6 + uy * 9, y - uy * 6 - ux * 9]);
        }
        left -= d;
      }
      o.fill({ color: RED, alpha: 0.5 + near * 0.5 });
      const r = 66 + Math.sin(this.clock * (4 + near * 8)) * 5;
      o.ellipse(to.x, to.y, r, r * 0.76).fill({ color: RED, alpha: 0.08 + near * 0.14 }).stroke({ width: 5, color: RED, alpha: 0.55 + near * 0.45 });
    }
  }

  /** The red ground of a great attack. It fills up, and the blow lands when it is full. */
  private drawStrike(g: Game): void {
    const { strike } = g;
    if (!strike) return;
    const { project } = this.view.map, k = 1 - strike.left / strike.total, o = this.under, blink = 0.75 + Math.sin(this.clock * (10 + k * 24)) * 0.25;
    for (const z of strike.zones) {
      const a = project(z), b = project({ x: z.tx, y: z.ty }), long = Math.hypot(b.x - a.x, b.y - a.y);
      const shape = (r: number) => { if (long < 1) o.circle(a.x, a.y, r); else o.moveTo(a.x, a.y).lineTo(b.x, b.y); return o; };
      if (long < 1) {
        shape(z.r).fill({ color: 0x5b1626, alpha: 0.4 });
        shape(z.r * k).fill({ color: RED, alpha: 0.5 });
      } else {
        shape(z.r).stroke({ width: z.r * 2, color: 0x5b1626, alpha: 0.4, cap: 'round' });
        o.moveTo(a.x, a.y).lineTo(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k).stroke({ width: z.r * 2, color: RED, alpha: 0.5, cap: 'round' });
      }
      // The broken edge stays bright at night, because it lies over the light.
      const f = this.fx, teeth = 18;
      if (long < 1) for (let i = 0; i < teeth; i++) {
        const angle = (i / teeth) * Math.PI * 2 + this.clock * 0.5;
        f.arc(a.x, a.y, z.r, angle, angle + 0.2).stroke({ width: 6, color: RED, alpha: blink });
      } else {
        const ux = (b.x - a.x) / long, uy = (b.y - a.y) / long;
        for (let d = (this.clock * 90) % 40; d < long + z.r; d += 40) {
          const x = a.x + ux * d, y = a.y + uy * d;
          f.moveTo(x - uy * 26 - ux * 14, y + ux * 26 - uy * 14).lineTo(x + ux * 8, y + uy * 8).lineTo(x + uy * 26 - ux * 14, y - ux * 26 - uy * 14).stroke({ width: 6, color: RED, alpha: blink });
        }
      }
    }
    // The horn over the boss tells that a Rally on him breaks the attack.
    const boss = g.enemies.find((e) => ENEMY[e.kind].boss), u = boss && this.units.at(boss.id)?.sprite;
    if (!u || g.rally.cooldown > 0) return;
    const y = u.y - u.texture.height * PIXEL - 44 + Math.sin(this.clock * 9) * 6;
    this.effects.stamp(this.halo, u.x, y, 2.4, 0, GOLD, 0.8);
    this.effects.stamp(texture('horn'), u.x, y, 5);
  }

  private drawRally(g: Game, at: Point): void {
    const { project, sites } = this.view.map;
    const o = this.under, f = this.fx, { x, y } = project(at), r = RALLY.radius, active = g.rally.left > 0;
    const pulse = Math.sin(this.clock * 4);
    o.circle(x, y, r).fill({ color: GOLD, alpha: active ? 0.18 + pulse * 0.04 : 0.09 });
    f.circle(x, y, r).stroke({ width: active ? 4 : 3, color: GOLD, alpha: active ? 0.95 : 0.55 });
    g.map.forEach((s, i) => {
      if (inRally(at, s) && g.working(i)) o.ellipse(sites[i].x, sites[i].y, s.rich ? 78 : 54, 37).fill({ color: GOLD, alpha: 0.24 }).stroke({ width: 3, color: 0xffef99 });
    });
    for (const t of g.troops) {
      if (!inRally(at, t)) continue;
      const p = this.units.at(t.id)!.sprite, top = p.y - 10 - (t.kind === 'king' ? 112 : t.kind === 'rider' ? 82 : 58);
      f.poly([p.x - 7, top + 3, p.x, top - 4, p.x + 7, top + 3, p.x + 7, top + 9, p.x, top + 3, p.x - 7, top + 9])
        .fill(GOLD).stroke({ width: 2, color: INK });
    }
    if (!active) return;
    f.circle(x, y, r - 7).stroke({ width: 2, color: 0xfff4b0, alpha: 0.7 });
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4, k = (this.clock * 0.7 + i * 0.37) % 1;
      const d = r - 15 - (i * 43) % 96;
      this.effects.put(Texture.WHITE, x + Math.cos(a) * d, y + Math.sin(a) * d - k * 22, 5, 5, 0xfff2ab, Math.sin(k * Math.PI));
    }
  }

  // The simulation records damage on units. Nearby simultaneous hits share one impact.
  private drawSplash(units: (Point & { hit: number })[], color: number): void {
    let first;
    for (const u of units) {
      if (u.hit <= 0) continue;
      if (first && Math.abs(first.hit - u.hit) < 0.02 && (u.x - first.x) ** 2 + (u.y - first.y) ** 2 < 90 ** 2) {
        const at = { x: (first.x + u.x) / 2, y: (first.y + u.y) / 2 };
        this.ripple(at, color, 56);
        this.burst(at, color, 8, 110);
        this.impactIn = 0.18;
        return;
      }
      first = u;
    }
  }

  private ripple(at: Point, color: number, radius: number): void {
    if (this.ripples.length >= 12) this.ripples.shift();
    this.ripples.push({ at, color, radius, t: 0 });
  }

  private drawWorks(g: Game, dt: number): void {
    const { stage, left } = g.wonder;
    this.wonder.visible = g.age >= WONDER.age;
    this.works.visible = this.wonder.visible && left > 0;
    if (!this.wonder.visible) return;
    const { id } = g.place;
    this.wonder.texture = texture(`wonder-${id}-${stage}`);
    this.shadow(this.wonder.x, this.wonder.y - 4, 90, 18);
    if (!this.works.visible) return;
    const next = texture(`wonder-${id}-${stage + 1}`);
    // Crop from the base. The sprite shares the art source but owns its frame.
    if (this.works.texture.source !== next.source) {
      if (this.works.texture.dynamic) this.works.texture.destroy();
      this.works.texture = new Texture({ source: next.source, frame: next.frame, dynamic: true });
    }
    const crop = this.works.texture, height = Math.max(1, Math.round(next.height * (1 - left / WONDER.time)));
    if (crop.height !== height) {
      crop.frame.y = next.height - height;
      crop.frame.height = height;
      crop.update();
    }
    if (dt > 0 && (this.hammerIn -= dt) <= 0) {
      this.hammerIn = 0.45;
      this.burst(this.view.map.place.wonder, 0xd6c5a3, 6, 70);
      this.burst(this.view.map.place.wonder, GOLD, 4, 120, false, 46);
    }
  }

  private drawCart(dt: number): void {
    const trip = this.caravan, { town } = this.view.map;
    this.cart.visible = !!trip;
    if (!trip) return;
    const k = trip.t = Math.min(1, trip.t + dt / 2.8);
    this.cart.texture = texture(`cart-${Math.floor(k * 32) % 4}`);
    this.cart.position.set((town.x + 60) * k - 60, town.y + 38 + 32 * Math.sin(k * Math.PI));
    this.cart.zIndex = this.cart.y;
    this.shadow(this.cart.x, this.cart.y - 2, 44, 9);
    if (k === 1) {
      RESOURCES.forEach((r, i) => this.float(this.view.map.place.town, `+${trip.goods[r]}`, RESOURCE_COLOR[r], 34, 1.65, i * 40));
      this.burst(this.view.map.place.town, GOLD, 18, 110);
      this.caravan = undefined;
    }
  }

  private drawWeather(g: Game, dt: number): void {
    const { width, height } = this.view, id = g.place.id;
    this.snow = ease(this.snow, g.storm > 0 ? 1 : 0, 3, dt);
    this.wind += dt * (1 + this.snow * 9);
    this.mist.visible = this.snow > 0.01;
    if (this.mist.visible) {
      this.mist.alpha = this.snow * 0.34;
      this.mist.setSize(width, height);
    }
    const snow = id === 'north', sparks = id === 'horde';
    const count = snow ? 48 + Math.floor(this.snow * 72) : id === 'valley' ? 0 : 32;
    const color = snow ? 0xffffff : sparks ? 0xff9337 : 0xffe6a8;
    for (let i = 0; i < count; i++) {
      const size = i % 3 + 1, speed = 16 + size * 9;
      const x = (width * (i * 0.618 % 1) + this.wind * speed) % width;
      const fall = this.clock * speed * (snow ? 1.25 : sparks ? 0.95 : 0.16);
      const y = (height * (i * i * 0.237 % 1) + fall) % height;
      this.weather.put(Texture.WHITE, x, sparks ? height - y : y, size + this.snow * speed * 0.22, size, color, snow ? 0.9 : 0.54);
    }
    this.weather.finish();
  }

  private drawLight(g: Game, dt: number): void {
    const left = g.final ? 0 : Math.max(0, g.next.eta / WAVES.interval);
    const raid = Math.max(0, g.next.n - Math.min(1, left));
    const target = this.close ? 0.64 : g.final ? 1 : 0.62 * raid / (raid + 6) + 0.32 * g.wonder.stage / STAGES.length;
    this.day = ease(this.day, target, 1.2, dt);
    let color = DAY[0][1];
    for (let i = 1; i < DAY.length; i++) {
      const [a, from] = DAY[i - 1], [b, to] = DAY[i];
      if (this.day >= a) color = mix(from, to, Math.min(1, (this.day - a) / (b - a)));
    }
    const sky = SKY[g.place.id];
    const tint = mix(color, g.final ? sky[1] : sky[0], g.final ? 0.8 : 0.38);
    this.drawWeather(g, dt);
    const night = Math.min(1, Math.max(0, (this.day - 0.5) / 0.34));
    this.lights.forEach((l, i) => {
      l.sprite.visible = night > 0.01 && l.on(g);
      const flicker = Math.sin(this.clock * 7 + i * 2.1) * 0.05;
      l.sprite.alpha = night * (0.24 + flicker);
      if (l.sprite.visible) this.light.add(l.sprite.x, l.sprite.y, l.size * 0.85, 0xffd0a0, night * (0.9 + flicker));
    });
    this.drawLamps(g, night, dt);
    // The fires bring the colours back, so the night itself can be darker than before.
    this.light.render(this.app.renderer, mix(tint, NIGHT, night * 0.3));
    for (const c of this.clouds.children) { c.x += dt * 9; if (c.x > this.view.map.w + 700) c.x = -700; }
    this.clouds.alpha = 1 - night;

    this.smokeIn -= dt;
    if (this.smokeIn <= 0) {
      this.smokeIn = 0.22;
      const h = this.houses.filter((it) => it.visible);
      const from = h.length > 0 ? h[Math.floor(Math.random() * h.length)] : null;
      if (from) this.particles.push({ at: this.view.map.project({ x: from.x, y: from.y }), x: 14, y: -54, vx: 6 + Math.random() * 8, vy: -20, left: 2, life: 2, color: 0xe8e6ea, size: 5, gravity: -4 });
      if (night > 0.4 && g.place.id === 'valley') this.particles.push({ at: { x: Math.random() * MAP.w, y: Math.random() * MAP.h }, x: 0, y: 0, vx: (Math.random() - 0.5) * 24, vy: -8, left: 2.4, life: 2.4, color: 0xe9ff9a, size: 3, gravity: 0 });
    }
  }

  /** The lights that move: torches, lava, the boss, the Rally, and the flashes of the fight. */
  private drawLamps(g: Game, night: number, dt: number): void {
    const { light, units, clock } = this, { project } = this.view.map;
    this.lavaAt.forEach((p, i) => light.add(p.x, p.y, 150, LAVA, 0.62 + Math.sin(clock * 1.7 + i * 1.9) * 0.16));
    for (const v of g.villagers) if (!v.hidden && v.id % 2 === 0) { const p = project(v); light.add(p.x, p.y - 10, 58, FIRE, night * 0.45); }
    for (const it of g.troops) if (it.id % 4 === 0 || it.kind === 'king') { const u = units.at(it.id)!.sprite; light.add(u.x, u.y - 14, it.kind === 'king' ? 190 : 78, it.kind === 'king' ? 0xffdf9a : 0xffc890, night * 0.6); }
    for (const e of g.enemies) {
      const u = units.at(e.id)!.sprite;
      if (ENEMY[e.kind].boss) light.add(u.x, u.y - 50, 270, 0xff6a50, 0.5 + night * 0.3);
      else if (e.id % 3 === 0) {
        light.add(u.x, u.y - 24, 104, FIRE, night * (0.75 + Math.sin(clock * 13 + e.id) * 0.1));
        if (night > 0.2) this.stamps.stamp(texture(`torch-${Math.floor(clock * 9 + e.id) % 4}`), u.x - u.scale.x * 6, u.y - 44, PIXEL, 0, 0xffffff, Math.min(1, night * 2));
      }
    }
    if (g.rally.left > 0) { const p = project(g.rally); light.add(p.x, p.y, RALLY.radius * 1.5, 0xffd97a, 0.7); }
    if (g.chest) light.add(this.chest.x, this.chest.y - 16, 90, 0xffe08a, night * 0.8);
    for (const z of g.strike?.zones ?? []) { const p = project({ x: (z.x + z.tx) / 2, y: (z.y + z.ty) / 2 }); light.add(p.x, p.y, z.r * 2 + Math.hypot(z.tx - z.x, z.ty - z.y) / 2, RED, 0.55); }
    for (let i = this.flares.length - 1; i >= 0; i--) {
      const f = this.flares[i], p = project(f.at);
      f.t += dt;
      if (f.t >= f.time) { this.flares.splice(i, 1); continue; }
      const k = (1 - f.t / f.time) ** 2;
      light.add(p.x, p.y - 10, f.reach, f.color, k);
      this.effects.put(this.halo, p.x - f.reach * 0.4, p.y - 10 - f.reach * 0.35, f.reach * 0.8, f.reach * 0.7, f.color, k * 0.4);
    }
    const flow = this.flows.get(this.ground.texture);
    if (flow) this.river.texture = flow.frames[Math.floor(clock * (g.place.id === 'horde' ? 5 : 8)) % flow.frames.length];
  }

  /** The short pictures of the fight, the arrows on the ground and the coins. */
  private drawPuffs(g: Game, dt: number, real: number): void {
    const { project } = this.view.map;
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i];
      p.t += dt;
      if (p.t >= p.time) { this.puffs.splice(i, 1); continue; }
      const k = p.t / p.time;
      this.stamps.stamp(texture(`${p.name}-${Math.floor(k * 4)}`), p.x, p.y, p.scale, p.angle, p.tint, 1 - k * k * 0.7, Math.abs(p.angle) > Math.PI / 2 ? -1 : 1);
    }
    for (let i = this.ruins.length - 1; i >= 0; i--) {
      const r = this.ruins[i];
      r.left -= dt;
      if (r.left <= 0) { this.ruins.splice(i, 1); continue; }
      this.shadows.stamp(texture(`rubble-${i % 2}`), r.at.x, r.at.y + 6, PIXEL, 0, 0xffffff, Math.min(1, r.left));
      this.light.add(r.at.x, r.at.y, 90, FIRE, Math.min(0.7, r.left * 0.12));
    }
    for (let i = this.stuck.length - 1; i >= 0; i--) {
      const it = this.stuck[i];
      it.left -= dt;
      if (it.left <= 0) { this.stuck.splice(i, 1); continue; }
      this.shadows.stamp(texture('arrow'), it.x, it.y, PIXEL * 0.8, it.angle, 0xd8cfc8, Math.min(1, it.left));
    }
    const home = project(g.town);
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i], from = project(c.from);
      c.t += real;
      if (c.t < 0) continue;
      const k = Math.min(1, c.t / c.time);
      if (k === 1) { this.coins.splice(i, 1); this.puff('spark', home.x + c.bend * 0.3, home.y - 30, 0.16, 1.6, GOLD); continue; }
      // First a jump, and then a run to the castle that gets faster.
      const run = k * k * k, side = Math.sin(k * Math.PI) * c.bend;
      this.effects.stamp(texture('coin'), from.x + (home.x + c.bend * 0.3 - from.x) * run + side * 0.4, from.y + (home.y - 30 - from.y) * run - Math.sin(Math.min(1, k * 1.6) * Math.PI) * 46, 1.5 * (0.6 + 0.4 * Math.abs(Math.cos(k * 9))));
    }
  }

  private drawFx(g: Game, dt: number, real: number): void {
    const { project, town, camps, towers } = this.view.map;
    const f = this.fx;
    this.drawPuffs(g, dt, real);
    const at = g.rally.left > 0 ? g.rally : this.preview;
    if (at) this.drawRally(g, at);
    const bar = (x: number, y: number, w: number, k: number, color: number, h = 4) => {
      const left = x - w / 2, fill = w * Math.max(0, k);
      this.effects.put(Texture.WHITE, left - 2, y - 2, w + 4, h + 4, INK);
      this.effects.put(Texture.WHITE, left, y, fill, h, color);
      if (h > 3) this.effects.put(Texture.WHITE, left, y, fill, 1.5, 0xffffff, 0.4);
    };
    const health = (k: number) => (k < 0.35 ? RED : 0x7fd05a);
    g.sites.forEach((s, i) => {
      if (s.camp && s.camp.hp < s.camp.maxHp) bar(camps[i].x, camps[i].y - 48, 48, s.camp.hp / s.camp.maxHp, health(s.camp.hp / s.camp.maxHp));
      if (s.tower && s.tower.hp < s.tower.maxHp) bar(towers[i].x, towers[i].y - 104, 48, s.tower.hp / s.tower.maxHp, health(s.tower.hp / s.tower.maxHp));
    });
    if (!this.close) {
      const k = g.tc.hp / g.tc.maxHp;
      const lift = this.wonder.visible && !this.view.map.tall ? 84 : 152;
      bar(town.x, town.y - lift, 150, k, health(k), 10);
    }
    if (this.works.visible) {
      const { x, y } = this.view.map.wonder, angle = Math.sin(this.hammerIn * Math.PI / 0.45) * 1.5;
      const headX = x + 64 - Math.cos(angle) * 18, headY = y - 18 - Math.sin(angle) * 18;
      f.moveTo(x + 64, y - 18).lineTo(headX, headY).stroke({ width: 7, color: INK });
      f.moveTo(x + 64, y - 18).lineTo(headX, headY).stroke({ width: 3, color: 0xcda06a });
      f.rect(headX - 6, headY - 9, 12, 18).fill(0xcfd6df).stroke({ width: 3, color: INK });
      bar(x, y + 16, 112, 1 - g.wonder.left / WONDER.time, GOLD, 7);
    }
    // Only the troops in trouble show a bar, so a crowd stays clear.
    for (const t of g.troops) if (t.hp < t.maxHp * 0.6 || t.kind === 'king') {
      const { x, y } = this.units.at(t.id)!.sprite, p = { x, y: y - 10 };
      if (t.kind === 'king') bar(p.x, p.y - 100, 74, t.hp / t.maxHp, GOLD, 7);
      else bar(p.x, p.y - (t.kind === 'rider' ? 72 : 48), 26, t.hp / t.maxHp, 0x7fd05a, 3);
    }
    for (const e of g.enemies) {
      const boss = ENEMY[e.kind].boss;
      if (!boss && e.hp === e.maxHp && e.kind !== 'warlord') continue;
      const { x: ux, y: uy } = this.units.at(e.id)!.sprite, p = { x: ux, y: uy - 10 }, foe = FOES[e.kind];
      if (boss) {
        // The panel at the top has his health. Here the bar tells how long the attack takes, or how long he cannot move.
        const left = g.strike ? g.strike.left / g.strike.total : e.stun / BOSS_SKILL.stun;
        if (left > 0) bar(Math.max(92, Math.min(this.view.map.w - 92, p.x)), Math.max(12, p.y - texture(`${e.kind}-0`).height * PIXEL - 10), 150, left, g.strike ? RED : GOLD, 9);
      }
      else if (e.stun > 0) this.effects.stamp(texture('spark-1'), p.x + Math.cos(this.clock * 8) * 14, p.y - foe.top - 8, 1.6, 0, GOLD);
      else bar(p.x, p.y - foe.top, foe.width, e.hp / e.maxHp, RED, e.kind === 'warlord' ? 6 : 3);
    }

    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const wave = this.ripples[i], { x, y } = project(wave.at);
      wave.t += real * (wave.radius > 100 ? 1.35 : 4);
      if (wave.t >= 1) { this.ripples.splice(i, 1); continue; }
      const a = 1 - wave.t, radius = wave.radius * (1 - a * a);
      f.circle(x, y, radius).stroke({ width: 14 * a, color: wave.color, alpha: a });
      f.circle(x, y, radius * 0.83).stroke({ width: 4 * a, color: wave.color, alpha: a });
    }
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const a = this.arrows[i], to = project(a.to);
      const from = a.bolt ? this.wonder : this.view.arrowOrigin(a.from);
      const y = from.y - (a.bolt ? 79 * this.wonder.scale.y : 0);
      a.t = Math.min(1, a.t + dt * (a.bolt ? 3.2 : 4.4));
      if (a.t < 0) continue;
      const k = Math.max(0, a.t - (a.bolt ? 0.28 : 0.14)), arc = a.bolt ? 12 : 30;
      const x0 = from.x + (to.x - from.x) * k, x1 = from.x + (to.x - from.x) * a.t;
      const y0 = y + (to.y - 14 - y) * k - Math.sin(Math.PI * k) * arc;
      const y1 = y + (to.y - 14 - y) * a.t - Math.sin(Math.PI * a.t) * arc;
      if (a.bolt) {
        f.moveTo(x0, y0).lineTo(x1, y1).stroke({ width: 20, color: 0xff7626, alpha: 0.55 });
        f.moveTo(x0, y0).lineTo(x1, y1).stroke({ width: 10, color: GOLD });
        f.moveTo(x0, y0).lineTo(x1, y1).stroke({ width: 4, color: 0xfffce4 });
        this.effects.put(this.halo, x1 - 34, y1 - 34, 68, 68, 0xfff1a3);
        if (a.t === 1) {
          this.burst(a.to, GOLD, 22, 185);
          this.ripple(a.to, GOLD, 80);
          this.shake = Math.max(this.shake, 6);
        }
              } else {
        const angle = Math.atan2(y1 - y0, x1 - x0) || 0, burns = !a.hostile && (g.mods.arrowSplash > 0 || g.mods.archerSplash > 0);
        this.effects.stamp(texture('arrow'), x1, y1, PIXEL, angle, a.hostile ? 0xffb0a0 : 0xffffff);
        if (burns) { this.effects.stamp(this.halo, x1, y1, 0.5, 0, FIRE, 0.9); }
        if (a.t === 1) {
          this.puff(burns ? 'dust' : 'spark', x1, y1, burns ? 0.3 : 0.14, burns ? 3 : 1.4, burns ? FIRE : 0xffffff);
          if (this.stuck.length < 40 && Math.random() < 0.4) this.stuck.push({ x: to.x + (Math.random() - 0.5) * 34, y: to.y + (Math.random() - 0.3) * 18, angle: angle * 0.4 + (Math.cos(angle) < 0 ? -1 : 1) * 1.1, left: 2.6 });
        }
      }
      if (a.t === 1) this.arrows.splice(i, 1);
    }

    let alive = 0;
    for (const p of this.particles) {
      p.left -= real;
      if (p.left <= 0) continue;
      this.particles[alive++] = p;
      p.vy += p.gravity * real;
      p.x += p.vx * real;
      p.y += p.vy * real;
      const size = p.size * Math.min(1, (p.left / p.life) * 1.6);
      const origin = p.building ? this.view.building(p.at) : project(p.at);
      const x = Math.round((origin.x + p.x - size / 2) / PIXEL) * PIXEL;
      const y = Math.round((origin.y + p.y - size / 2) / PIXEL) * PIXEL;
      this.effects.put(Texture.WHITE, x, y, Math.max(PIXEL, size), Math.max(PIXEL, size), p.color, Math.min(1, (p.left / p.life) * 1.5));
    }
    this.particles.length = alive;

    const cover = (color: number, alpha: number) => this.effects.put(Texture.WHITE, this.ground.x, this.ground.y, this.ground.width, this.ground.height, color, alpha);
    if (this.flash > 0) { this.flash = Math.max(0, this.flash - real * 1.4); cover(this.flashColor, this.flash); }
    if (g.frenzy > 0) cover(0xff8a3a, 0.09 + Math.sin(this.clock * 14) * 0.04);

    for (const [key, p] of this.pending) {
      p.wait -= dt;
      if (p.wait > 0) continue;
      this.float(p.at, `+${Math.round(p.amount)}`, RESOURCE_COLOR[p.resource], 24, 0.95, 22);
      this.pending.delete(key);
    }
    alive = 0;
    for (const it of this.floats) {
      it.left -= real;
      if (it.left <= 0) { it.text.destroy(); continue; }
      this.floats[alive++] = it;
      const pos = project(it.at);
      it.offset += it.rise * real;
      it.text.position.set(pos.x, pos.y - it.offset);
      it.text.alpha = Math.min(1, it.left * 2.4);
      it.text.scale.set(ease(it.text.scale.x, 1, 14, real));
    }
    this.floats.length = alive;
  }

  private shadow(x: number, y: number, w: number, h: number): void {
    this.shadows.put(this.ellipse, x - w, y - h, w * 2, h * 2, 0x102230, 0.27);
  }

  private add(name: SpriteName, x: number, y: number): Sprite {
    const s = new Sprite({ texture: texture(name), anchor: { x: 0.5, y: 1 }, scale: PIXEL });
    s.position.set(x, y);
    s.zIndex = y;
    this.entities.addChild(s);
    return s;
  }

  private lamp(source: Sprite, offset: number, size: number, on: (g: Game) => boolean): void {
    const sprite = new Sprite({ texture: toTexture('glow', () => softSpot(128, 'rgb(255 176 86 / .85)', 'rgb(255 120 40 / 0)'), true), anchor: 0.5 });
    sprite.setSize(size, size * 0.8);
    this.glows.addChild(sprite);
    this.lights.push({ sprite, size, on, source, offset });
  }

  private spark(at: Point, color: number): void {
    this.particles.push({ at, x: 0, y: 0, vx: 0, vy: -14, left: 0.6, life: 0.6, color, size: 6, gravity: 0 });
  }

  private burst(at: Point, color: number, count: number, speed: number, building = false, offset = 0): void {
    count = Math.min(count, 240 - this.particles.length);
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random() * 0.7), life = 0.35 + Math.random() * 0.45;
      this.particles.push({ at, building, x: offset, y: -12, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 70, left: life, life, color, size: 4 + Math.random() * 5, gravity: 360 });
    }
  }

  private float(at: Point, content: string, color: number, size: number, time = 0.95, lift = 0): void {
    if (this.floats.length > 70) return;
    const text = new BitmapText({ text: content, style: styleOf(color, size), anchor: 0.5, scale: 1.7 });
    const pos = this.view.map.project(at);
    const origin = this.view.map.project({ x: pos.x + (Math.random() - 0.5) * 14, y: pos.y });
    this.labels.addChild(text);
    this.floats.push({ at: origin, offset: lift + 26, text, left: time, rise: size > 40 ? 22 : 44 });
  }

  private flashWith(color: number, alpha: number): void { this.flashColor = color; this.flash = alpha; }
}
