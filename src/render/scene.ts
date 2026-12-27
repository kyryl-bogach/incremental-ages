import { t } from '../language.ts';
import { Application, BitmapText, Container, Graphics, Sprite, Texture } from 'pixi.js';
import { AGES, BANNER_RANGE, ENEMY, MAP, RALLY, SITES, TC, TOWER, WAVES, type EnemyKind, type Resource } from '../sim/data.ts';
import { inRally, TOWER_AT, type Game, type GameEvent, type Point } from '../sim/game.ts';
import { View } from './view.ts';
import { MARGIN, paintGround } from './ground.ts';
import { PIXEL, texture, toTexture, type SpriteName } from './sprites.ts';

export const FONT = 'Jersey 20';
const RESOURCE_COLOR: Record<Resource, number> = { food: 0xffc27a, wood: 0xd9b48a, gold: 0xffe066 };
const NODE: Record<Resource, SpriteName> = { food: 'crops', wood: 'tree', gold: 'rock' };
const GOLD = 0xffd84d, RED = 0xff4b3a, BLUE = 0x7fb0ee, INK = 0x1b1a2e;
const FOES: Record<EnemyKind, { shadow: number; top: number; width: number; burst: number; shake: number }> = {
  raider: { shadow: 13, top: 44, width: 26, burst: 14, shake: 0 },
  outrider: { shadow: 25, top: 68, width: 36, burst: 20, shake: 0 },
  ram: { shadow: 32, top: 62, width: 54, burst: 28, shake: 7 },
  warlord: { shadow: 21, top: 82, width: 58, burst: 42, shake: 9 },
  khan: { shadow: 36, top: 116, width: 110, burst: 90, shake: 18 },
  bowrider: { shadow: 25, top: 68, width: 36, burst: 20, shake: 0 },
  berserker: { shadow: 14, top: 48, width: 28, burst: 16, shake: 0 },
  elephant: { shadow: 38, top: 86, width: 70, burst: 40, shake: 9 },
  khatun: { shadow: 36, top: 116, width: 110, burst: 90, shake: 18 },
  jarl: { shadow: 28, top: 96, width: 110, burst: 90, shake: 18 },
  sultan: { shadow: 40, top: 130, width: 110, burst: 90, shake: 18 },
  greatkhan: { shadow: 40, top: 130, width: 110, burst: 90, shake: 18 },
};

/** The day passes with the waves, and the Khan comes at night. */
const DAY: [number, number][] = [[0, 0xffe9cc], [0.22, 0xffffff], [0.5, 0xfff0d2], [0.68, 0xffbf8c], [0.84, 0x9a86c4], [1, 0x5c69ad]];

interface Particle extends Point { at: Point; building?: boolean; vx: number; vy: number; left: number; life: number; color: number; size: number; gravity: number }
interface Arrow { from: Point; to: Point; t: number }
interface Float { at: Point; offset: number; text: BitmapText; left: number; rise: number }
interface Unit { sprite: Sprite; x: number; y: number; squash: number; age: number; walking: number; facing: number }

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

/** Reuse the quads so Pixi does not triangulate every shadow and bar on each frame. */
class SpritePool extends Container {
  private used = 0;

  put(texture: Texture, x: number, y: number, w: number, h: number, tint: number, alpha = 1): void {
    const sprite = (this.children[this.used++] as Sprite | undefined) ?? this.addChild(new Sprite());
    sprite.visible = true;
    sprite.texture = texture;
    sprite.position.set(x, y);
    sprite.setSize(w, h);
    sprite.tint = tint;
    sprite.alpha = alpha;
  }

  finish(): void {
    for (let i = this.used; i < this.children.length && this.children[i].visible; i++) this.children[i].visible = false;
    this.used = 0;
  }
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
  private readonly clouds = new Container();
  private readonly grade = new Sprite(Texture.WHITE);
  private readonly glows = new Container();
  private readonly fx = new Graphics();
  private readonly labels = new Container();
  private readonly vignette: Sprite;
  private readonly units = new Map<number, Unit>();
  private readonly camps: Sprite[] = [];
  private readonly towers: Sprite[] = [];
  private readonly nodes: Sprite[][] = [];
  private readonly houses: Sprite[] = [];
  private readonly monuments: Sprite[] = [];
  private readonly lights: { sprite: Sprite; on: (g: Game) => boolean; source: Sprite; offset: number }[] = [];
  private readonly town: Sprite;
  private readonly chest: Sprite;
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
    this.grade.blendMode = 'multiply';
    this.glows.blendMode = 'add';
    this.root.addChild(this.ground, this.ranges, this.under, this.shadows, this.entities, this.clouds, this.grade, this.glows, this.fx, this.effects, this.labels);
    this.vignette = new Sprite(toTexture('vignette', () => softSpot(256, 'rgb(12 20 36 / 0)', 'rgb(12 20 36 / .62)'), true));
    app.stage.addChild(this.root, this.vignette);

    this.town = this.add('town-0', 0, 0);
    this.chest = this.add('chest', 0, 0);
    for (let i = 0; i <= AGES.length; i++) {
      const count = new BitmapText({ text: '', style: { fontFamily: FONT, fontSize: 30, fill: 0xffffff, stroke: { color: INK, width: 7 } }, anchor: 0.5 });
      this.labels.addChild(count);
      this.flags.push({ sprite: this.add('flag', 0, 0), count });
    }
    this.view.map.houses.forEach((_, i) => this.houses.push(this.add(`house-${i % 4}`, 0, 0)));
    this.view.map.monuments.forEach(() => this.monuments.push(this.add('monument-0', 0, 0)));
    SITES.forEach((s, i) => {
      this.nodes.push(Array.from({ length: s.rich ? 7 : 3 }, (_, n) => this.add(`${NODE[s.resource]}-${n % 4}`, 0, 0)));
      const camp = this.add('camp', 0, 0), tower = this.add('tower-1', 0, 0);
      this.camps.push(camp);
      this.towers.push(tower);
      this.light(camp, 14, 120, (g) => g.sites[i].camp !== null);
      this.light(tower, 48, 150, (g) => g.sites[i].tower !== null);
    });
    this.light(this.town, 44, 420, () => true);
    this.houses.forEach(h => this.light(h, 12, 90, () => h.visible));
    for (let i = 0; i < 5; i++) {
      const c = new Sprite({ texture: toTexture('cloud', () => softSpot(128, 'rgb(20 34 66 / .34)', 'rgb(20 34 66 / 0)'), true), anchor: 0.5 });
      c.setSize(560 + i * 90, 260 + i * 30);
      c.position.set(-500 + i * 520, (i * 233) % 700);
      this.clouds.addChild(c);
    }
  }

  private layout(): void {
    const map = this.view.map, margin = map.project(MARGIN);
    this.ground.texture = toTexture(`ground-${map.w}`, () => paintGround(map));
    this.ground.position.set(-margin.x, -margin.y);
    this.grade.position.copyFrom(this.ground.position);
    this.grade.setSize(this.ground.width, this.ground.height);
    const place = (sprite: Sprite, at: Point, dx = 0, dy = 0) => {
      sprite.position.set(at.x + dx, at.y + dy);
      sprite.zIndex = sprite.y;
    };
    place(this.town, map.town, 0, 44);
    this.town.zIndex = map.town.y - 30;
    this.houses.forEach((h, i) => place(h, map.houses[i]));
    this.monuments.forEach((m, i) => place(m, map.monuments[i]));
    SITES.forEach((s, i) => {
      const spots = s.rich
        ? [[-34, -20], [0, -30], [34, -20], [-46, 6], [46, 6], [-18, 14], [20, 16]]
        : [[-24, -14], [22, -16], [0, 8]];
      spots.forEach(([x, y], j) => place(this.nodes[i][j], map.sites[i], x, y + 14));
      place(this.camps[i], map.camps[i], 0, 14);
      place(this.towers[i], map.towers[i], 0, 18);
    });
    for (const l of this.lights) l.sprite.position.set(l.source.x, l.source.y - l.offset);
  }

  /** Clears everything that belongs to one run. */
  reset(): void {
    for (const u of this.units.values()) u.sprite.destroy();
    this.units.clear();
    for (const f of this.floats) f.text.destroy();
    this.floats = [];
    this.particles = [];
    this.arrows = [];
    this.pending.clear();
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
        const key = `${e.resource}${Math.round(e.x / 80)}${Math.round(e.y / 80)}`;
        const p = this.pending.get(key);
        if (p) p.amount += e.amount;
        else this.pending.set(key, { at: { x: e.x, y: e.y }, amount: e.amount, resource: e.resource, wait: 0.25 });
        break;
      }
      case 'loot':
        this.float(e, `+${Math.round(e.amount)}`, RESOURCE_COLOR[e.resource], e.amount > 25 ? 38 : 26);
        this.burst(e, RESOURCE_COLOR[e.resource], 8, 100);
        break;
      case 'arrow': this.arrows.push({ from: { x: e.x, y: e.y }, to: { x: e.tx, y: e.ty }, t: 0 }); break;
      case 'hit': this.burst(e, 0xb9875a, 5, 90); break;
      case 'death': {
        const foe = e.who in ENEMY ? FOES[e.who as EnemyKind] : null;
        this.burst(e, foe ? RED : BLUE, foe?.burst ?? 14, e.who === 'khan' ? 320 : 150);
        this.burst(e, INK, 6, 80);
        if (foe) this.shake = Math.max(this.shake, foe.shake);
        break;
      }
      case 'built': this.burst(e, 0xe8d6a6, 26, 150, true); this.burst(e, GOLD, 8, 190, true); break;
      case 'destroyed': this.burst(e, 0x7a5a3a, 34, 210, true); this.burst(e, 0x8289a0, 14, 160, true); this.shake = Math.max(this.shake, 10); break;
      case 'trained': this.townPop = 1; this.burst({ x: e.x, y: e.y }, 0xf6f1e2, 6, 80); break;
      case 'rally': this.burst(e, GOLD, 28, 210); break;
      case 'tcHit': this.shake = Math.max(this.shake, 8); this.burst({ x: TC.x, y: TC.y + 20 }, 0xadb3c2, 9, 140); break;
      case 'decree': this.burst(TC, GOLD, 18, 135); break;
      case 'upgrade': this.burst(TC, GOLD, 26, 200); this.townPop = 1; break;
      case 'age': this.burst(TC, GOLD, 110, 360); this.townPop = 1.8; this.flashWith(GOLD, 0.55); break;
      case 'frenzy': this.flashWith(0xff8a3a, 0.42); break;
      case 'phoenix': this.burst(TC, 0xff8a3a, 130, 430); this.flashWith(0xff8a3a, 0.8); this.shake = 20; break;
      case 'over': this.shake = 24; break;
      case 'cleared': this.float(TC, t(`+${e.legacy} Legado`, `+${e.legacy} Legacy`), GOLD, 48, 1.9, 130); break;
    }
  }

  draw(g: Game, dt: number, real: number): void {
    this.clock += real;
    this.frame(real);
    const { project, town } = this.view.map;
    const moving = g.over || g.stopped ? 0 : dt;
    this.shadow(town.x + 16, town.y + 40, 112, 26);

    const seen = new Set<number>();
    for (const v of g.villagers) {
      const at = project(v);
      seen.add(v.id);
      this.unit(v.id, v.site < 0 ? 'villager-none' : `villager-${SITES[v.site].resource}`, at, moving, 0, !v.hidden, 12);
      if (v.carry > 0 && !v.hidden) this.shadows.put(this.ellipse, at.x - 11, at.y - 6, 22, 22, RESOURCE_COLOR[v.resource], 0.28);
    }
    for (const t of g.troops) { seen.add(t.id); this.unit(t.id, `${t.kind}-${g.age}`, project(t), moving, t.hit, true, t.kind === 'rider' ? 26 : 13); }
    for (const e of g.enemies) { seen.add(e.id); this.unit(e.id, e.kind, project(e), moving, e.hit, true, FOES[e.kind].shadow); }
    for (const [id, u] of this.units) if (!seen.has(id)) { u.sprite.destroy(); this.units.delete(id); }

    this.townPop = Math.max(0, this.townPop - real * 5);
    this.town.texture = texture(`town-${g.age}`);
    this.town.scale.set(PIXEL * (1 + this.townPop * 0.05), PIXEL * (1 + this.townPop * 0.07));
    this.town.tint = g.tc.hp / g.tc.maxHp < 0.3 && Math.sin(this.clock * 12) > 0 ? 0xffa08a : 0xffffff;
    this.houses.forEach((h, i) => {
      const show = g.villagers.length >= 4 + i * 3 || this.close;
      if (show && !h.visible && !this.close) this.burst(project({ x: h.x, y: h.y }), 0xe8d6a6, 14, 110);
      h.visible = show;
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
    this.shadows.finish();
    this.drawUnder(g);
    this.drawLight(g, real);
    this.drawFx(g, dt, real);
    this.effects.finish();
  }

  private frame(dt: number): void {
    const { width, height } = this.app.screen;
    if (this.touch) {
      // Touch targets must line up with the field as soon as the controls appear.
      this.zoom = this.close ? 1.75 : 1;
    } else this.zoom = ease(this.zoom, this.close ? 1.75 : 1, 3.4, dt);
    const previous = this.view.map;
    this.view.fit(width, height, this.touch, this.zoom);
    if (this.ground.texture === Texture.EMPTY || previous !== this.view.map) {
      this.layout();
      for (const u of this.units.values()) {
        const at = this.view.map.project(previous.project(u));
        u.x = at.x;
        u.y = at.y;
      }
    }
    const { k } = this.view;
    this.shake = Math.max(0, this.shake - dt * (this.shake * 5 + 4));
    this.root.scale.set(k);
    this.root.position.set(this.view.x + (Math.random() - 0.5) * this.shake, this.view.y + (Math.random() - 0.5) * this.shake);
    this.vignette.setSize(width * 1.5, height * 1.5);
    this.vignette.position.set(-width * 0.25, -height * 0.25);
  }

  private drawSites(g: Game): void {
    SITES.forEach((site, i) => {
      const s = g.sites[i], busy = g.workers(i) > 0;
      const camp = this.camps[i], tower = this.towers[i];
      const ghost = this.ghost?.site === i ? this.ghost.what : null;
      camp.visible = s.camp !== null || ghost === 'camp';
      tower.visible = s.tower !== null || ghost === 'tower';
      camp.alpha = s.camp ? 1 : 0.6;
      tower.alpha = s.tower ? 1 : 0.6;
      if (ghost === 'tower' && !s.tower) tower.texture = texture('tower-1');
      if (s.camp) this.shadow(camp.x + 8, camp.y - 3, 34, 9);
      if (s.tower) { tower.texture = texture(`tower-${s.tower.level}`); this.shadow(tower.x + 12, tower.y - 3, 30, 9); }
      const rallied = busy && (g.rallied(site) || g.frenzy > 0);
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
      const label = String(this.touch ? i + 1 : size);
      if (count.text !== label) count.text = label;
      if (this.touch) count.scale.set(Math.max(1, 16 / (30 * this.view.k)));
      count.tint = this.touch || size > 0 ? 0xffffff : 0xadb3c2;
    });
  }

  private bannerPoint(g: Game, i: number): Point | undefined { return this.placing?.banner === i ? this.placing.at : g.banners[i]; }

  private drawRanges(g: Game): void {
    const { town, project, w } = this.view.map;
    const range = TC.range * (g.mods.keep ? 1.3 : 1);
    const key = [w, range, ...g.sites.map(s => !!s.tower)].join();
    if (key === this.rangeKey) return;
    this.rangeKey = key;
    const o = this.ranges.clear();
    o.circle(town.x, town.y, range).fill({ color: BLUE, alpha: 0.07 });
    const stakes = 72;
    for (let i = 0; i < stakes; i++) {
      const a = (i / stakes) * Math.PI * 2, b = a + 0.045;
      o.moveTo(town.x + Math.cos(a) * range, town.y + Math.sin(a) * range).lineTo(town.x + Math.cos(b) * range, town.y + Math.sin(b) * range);
    }
    o.stroke({ width: 4, color: 0xcfe2ff, alpha: 0.75 });

    g.sites.forEach((s, i) => {
      const at = project(TOWER_AT[i]);
      if (s.tower) o.circle(at.x, at.y, TOWER.range).fill({ color: BLUE, alpha: 0.05 }).stroke({ width: 2, color: 0xcfe2ff, alpha: 0.4 });
    });
  }

  private drawUnder(g: Game): void {
    const o = this.under.clear();
    this.ranges.visible = !this.close;
    if (this.close) return;
    this.drawRanges(g);
    const { town, sites, project } = this.view.map;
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
      const from = project(group), to = group.target >= 0 ? sites[group.target] : town;
      const d = Math.hypot(to.x - from.x, to.y - from.y), ux = (to.x - from.x) / d, uy = (to.y - from.y) / d;
      for (let k = ((this.clock * 42) % 30) + 30; k < d - 62; k += 30) {
        const x = from.x + ux * k, y = from.y + uy * k;
        o.poly([x + ux * 11, y + uy * 11, x - ux * 6 - uy * 9, y - uy * 6 + ux * 9, x - ux * 2, y - uy * 2, x - ux * 6 + uy * 9, y - uy * 6 - ux * 9]);
      }
      o.fill({ color: RED, alpha: 0.5 + near * 0.5 });
      const r = 66 + Math.sin(this.clock * (4 + near * 8)) * 5;
      o.ellipse(to.x, to.y, r, r * 0.76).fill({ color: RED, alpha: 0.08 + near * 0.14 }).stroke({ width: 5, color: RED, alpha: 0.55 + near * 0.45 });
    }
  }

  private drawRally(g: Game, at: Point): void {
    const { project, sites } = this.view.map;
    const o = this.under, f = this.fx, { x, y } = project(at), r = RALLY.radius, active = g.rally.left > 0;
    const pulse = Math.sin(this.clock * 4);
    o.circle(x, y, r).fill({ color: GOLD, alpha: active ? 0.18 + pulse * 0.04 : 0.09 });
    f.circle(x, y, r).stroke({ width: active ? 4 : 3, color: GOLD, alpha: active ? 0.95 : 0.55 });
    SITES.forEach((s, i) => {
      if (inRally(at, s) && g.working(i)) o.ellipse(sites[i].x, sites[i].y, s.rich ? 78 : 54, 37).fill({ color: GOLD, alpha: 0.24 }).stroke({ width: 3, color: 0xffef99 });
    });
    for (const t of g.troops) {
      if (!inRally(at, t)) continue;
      const p = project(t), top = p.y - (t.kind === 'rider' ? 82 : 58);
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

  private drawLight(g: Game, dt: number): void {
    const left = g.final ? 0 : Math.max(0, g.next.eta / WAVES.interval);
    const target = this.close ? 0.64 : Math.min(1, Math.max(0, (g.next.n - Math.min(1, left)) / 15));
    this.day = ease(this.day, target, 1.2, dt);
    let color = DAY[0][1];
    for (let i = 1; i < DAY.length; i++) {
      const [a, from] = DAY[i - 1], [b, to] = DAY[i];
      if (this.day >= a) color = mix(from, to, Math.min(1, (this.day - a) / (b - a)));
    }
    this.grade.tint = color;
    const night = Math.min(1, Math.max(0, (this.day - 0.56) / 0.3));
    this.lights.forEach((l, i) => {
      l.sprite.visible = night > 0.01 && l.on(g);
      l.sprite.alpha = night * (0.72 + Math.sin(this.clock * 7 + i * 2.1) * 0.05);
    });
    for (const c of this.clouds.children) { c.x += dt * 9; if (c.x > this.view.map.w + 700) c.x = -700; }
    this.clouds.alpha = 1 - night;

    this.smokeIn -= dt;
    if (this.smokeIn <= 0) {
      this.smokeIn = 0.22;
      const h = this.houses.filter((it) => it.visible);
      const from = h.length > 0 ? h[Math.floor(Math.random() * h.length)] : null;
      if (from) this.particles.push({ at: this.view.map.project({ x: from.x, y: from.y }), x: 14, y: -54, vx: 6 + Math.random() * 8, vy: -20, left: 2, life: 2, color: 0xe8e6ea, size: 5, gravity: -4 });
      if (night > 0.4) this.particles.push({ at: { x: Math.random() * MAP.w, y: Math.random() * MAP.h }, x: 0, y: 0, vx: (Math.random() - 0.5) * 24, vy: -8, left: 2.4, life: 2.4, color: 0xe9ff9a, size: 3, gravity: 0 });
    }
  }

  private drawFx(g: Game, dt: number, real: number): void {
    const { project, town, camps, towers } = this.view.map;
    const f = this.fx.clear();
    const at = g.rally.left > 0 ? g.rally : this.preview;
    if (at) this.drawRally(g, at);
    const bar = (x: number, y: number, w: number, k: number, color: number, h = 4) => {
      const left = x - w / 2, fill = w * Math.max(0, k);
      this.effects.put(Texture.WHITE, left - 2, y - 2, w + 4, h + 4, INK);
      this.effects.put(Texture.WHITE, left, y, fill, h, color);
      this.effects.put(Texture.WHITE, left, y, fill, 1.5, 0xffffff, 0.4);
    };
    const health = (k: number) => (k < 0.35 ? RED : 0x7fd05a);
    g.sites.forEach((s, i) => {
      if (s.camp && s.camp.hp < s.camp.maxHp) bar(camps[i].x, camps[i].y - 48, 48, s.camp.hp / s.camp.maxHp, health(s.camp.hp / s.camp.maxHp));
      if (s.tower && s.tower.hp < s.tower.maxHp) bar(towers[i].x, towers[i].y - 104, 48, s.tower.hp / s.tower.maxHp, health(s.tower.hp / s.tower.maxHp));
    });
    if (!this.close) {
      const k = g.tc.hp / g.tc.maxHp;
      bar(town.x, town.y - 152, 150, k, health(k), 10);
    }
    for (const t of g.troops) if (t.hp < t.maxHp) {
      const p = project(t);
      bar(p.x, p.y - (t.kind === 'rider' ? 72 : 48), 26, t.hp / t.maxHp, 0x7fd05a, 3);
    }
    for (const e of g.enemies) if (e.hp < e.maxHp || e.kind === 'khan' || e.kind === 'warlord') {
      const p = project(e), foe = FOES[e.kind];
      bar(p.x, p.y - foe.top, foe.width, e.hp / e.maxHp, RED, e.kind === 'khan' ? 8 : e.kind === 'warlord' ? 6 : 3);
    }

    for (const a of this.arrows) {
      a.t += dt * 6;
      const from = this.view.arrowOrigin(a.from), to = project(a.to);
      const at = (k: number) => ({ x: from.x + (to.x - from.x) * k, y: from.y + (to.y - 14 - from.y) * k - Math.sin(Math.PI * k) * 30 });
      const tip = at(Math.min(1, a.t)), tail = at(Math.max(0, a.t - 0.14));
      f.moveTo(tail.x, tail.y).lineTo(tip.x, tip.y).stroke({ width: 5, color: INK }).moveTo(tail.x, tail.y).lineTo(tip.x, tip.y).stroke({ width: 2.5, color: 0xfff6d6 });
    }
    this.arrows = this.arrows.filter((a) => a.t < 1);

    for (const p of this.particles) {
      p.left -= real;
      p.vy += p.gravity * real;
      p.x += p.vx * real;
      p.y += p.vy * real;
      const size = p.size * Math.min(1, (p.left / p.life) * 1.6);
      const origin = p.building ? this.view.building(p.at) : project(p.at);
      const x = Math.round((origin.x + p.x - size / 2) / PIXEL) * PIXEL;
      const y = Math.round((origin.y + p.y - size / 2) / PIXEL) * PIXEL;
      this.effects.put(Texture.WHITE, x, y, Math.max(PIXEL, size), Math.max(PIXEL, size), p.color, Math.min(1, (p.left / p.life) * 1.5));
    }
    this.particles = this.particles.filter((p) => p.left > 0);

    const cover = (color: number, alpha: number) => this.effects.put(Texture.WHITE, this.ground.x, this.ground.y, this.ground.width, this.ground.height, color, alpha);
    if (this.flash > 0) { this.flash = Math.max(0, this.flash - real * 1.4); cover(this.flashColor, this.flash); }
    if (g.frenzy > 0) cover(0xff8a3a, 0.09 + Math.sin(this.clock * 14) * 0.04);

    for (const [key, p] of this.pending) {
      p.wait -= dt;
      if (p.wait > 0) continue;
      this.float(p.at, `+${Math.round(p.amount)}`, RESOURCE_COLOR[p.resource], 24, 0.95, 22);
      this.pending.delete(key);
    }
    for (const it of this.floats) {
      it.left -= real;
      const pos = project(it.at);
      it.offset += it.rise * real;
      it.text.position.set(pos.x, pos.y - it.offset);
      it.text.alpha = Math.min(1, it.left * 2.4);
      it.text.scale.set(ease(it.text.scale.x, 1, 14, real));
      if (it.left <= 0) it.text.destroy();
    }
    this.floats = this.floats.filter((it) => it.left > 0);
  }

  private shadow(x: number, y: number, w: number, h: number): void {
    this.shadows.put(this.ellipse, x - w, y - h, w * 2, h * 2, 0x102230, 0.27);
  }

  private unit(id: number, name: SpriteName, at: Point, dt: number, hit: number, visible: boolean, wide: number): void {
    let u = this.units.get(id);
    if (!u) { u = { sprite: this.add(`${name}-0`, at.x, at.y), x: at.x, y: at.y, squash: 1, age: 0, walking: 0, facing: 1 }; this.units.set(id, u); }
    const dx = at.x - u.x, moved = Math.hypot(dx, at.y - u.y) > 0.05;
    if (Math.abs(dx) > 0.05) u.facing = Math.sign(dx);
    u.x = at.x;
    u.y = at.y;
    u.age += dt;
    u.squash = Math.max(0, u.squash - dt * 5);
    // A render frame can fall between two simulation steps.
    u.walking = moved ? 0.05 : u.walking - dt;
    const step = u.walking > 0 ? Math.floor(u.age * 9 + id) % 4 : 0;
    u.sprite.texture = texture(`${name}-${step}`);
    u.sprite.visible = visible;
    u.sprite.alpha = Math.min(1, 0.2 + u.age * 2.5);
    u.sprite.position.set(at.x, at.y + 10 - (step % 2) * PIXEL);
    u.sprite.zIndex = at.y + 10;
    u.sprite.scale.set(u.facing * PIXEL * (1 + u.squash * 0.35), PIXEL * (1 - u.squash * 0.25));
    u.sprite.tint = hit > 0 ? 0xff8f7a : 0xffffff;
    if (visible) this.shadow(at.x + 4, at.y + 9, wide, wide * 0.36);
  }

  private add(name: SpriteName, x: number, y: number): Sprite {
    const s = new Sprite({ texture: texture(name), anchor: { x: 0.5, y: 1 }, scale: PIXEL });
    s.position.set(x, y);
    s.zIndex = y;
    this.entities.addChild(s);
    return s;
  }

  private light(source: Sprite, offset: number, size: number, on: (g: Game) => boolean): void {
    const sprite = new Sprite({ texture: toTexture('glow', () => softSpot(128, 'rgb(255 176 86 / .85)', 'rgb(255 120 40 / 0)'), true), anchor: 0.5 });
    sprite.setSize(size, size * 0.8);
    this.glows.addChild(sprite);
    this.lights.push({ sprite, on, source, offset });
  }

  private spark(at: Point, color: number): void {
    this.particles.push({ at, x: 0, y: 0, vx: 0, vy: -14, left: 0.6, life: 0.6, color, size: 6, gravity: 0 });
  }

  private burst(at: Point, color: number, count: number, speed: number, building = false): void {
    if (this.particles.length > 600) return;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random() * 0.7), life = 0.35 + Math.random() * 0.45;
      this.particles.push({ at, building, x: 0, y: -12, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 70, left: life, life, color, size: 4 + Math.random() * 5, gravity: 360 });
    }
  }

  private float(at: Point, content: string, color: number, size: number, time = 0.95, lift = 0): void {
    if (this.floats.length > 70) return;
    const text = new BitmapText({ text: content, style: { fontFamily: FONT, fontSize: size, fill: color, stroke: { color: INK, width: 6 } }, anchor: 0.5, scale: 1.7 });
    const pos = this.view.map.project(at);
    const origin = this.view.map.project({ x: pos.x + (Math.random() - 0.5) * 14, y: pos.y });
    this.labels.addChild(text);
    this.floats.push({ at: origin, offset: lift + 26, text, left: time, rise: size > 40 ? 22 : 44 });
  }

  private flashWith(color: number, alpha: number): void { this.flashColor = color; this.flash = alpha; }
}
