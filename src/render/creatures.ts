// The big figures: elites, bosses, the king and the caravan. They all look to the right.
import { INK, Pixels, RAMP } from './pixels.ts';

const { leaf, pine, bark, stone, marble, thatch, wheat, blue, red, skin, gold, linen, hide, purple } = RAMP;
type Ramp = readonly string[];

/** `edge` is the line around the part where it covers another part. `lift` moves the whole ramp up or down. */
interface Look { edge?: string | null; lift?: number; grain?: number }

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const REACH = 9;

/** The pixels of one part. */
interface Mask { x: number; y: number; w: number; h: number; on: Uint8Array }

function bounds(list: readonly number[], step: 2 | 3): number[] {
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < list.length; i += step) {
    const half = step === 3 ? list[i + 2] / 2 : 0;
    box[0] = Math.min(box[0], list[i] - half); box[1] = Math.min(box[1], list[i + 1] - half);
    box[2] = Math.max(box[2], list[i] + half); box[3] = Math.max(box[3], list[i + 1] + half);
  }
  return box;
}

/** Paints free forms. Each new part gets an edge over the older parts, so that it stands in front of them. */
export class Brush extends Pixels {
  private left: number;
  private top: number;

  /** `left` and `top` are extra room around the drawing. They are part of the width and the height. */
  constructor(w: number, h: number, left = 0, top = 0) { super(w, h); this.left = left; this.top = top; }

  shift(dx: number, dy: number): void { this.left += dx; this.top += dy; }

  lean(frame: number, back = 2, forward = back): void {
    if (frame === WINDUP) this.shift(-back, 0);
    if (frame === STRIKE) this.shift(forward, 0);
  }

  override dot(x: number, y: number, c: string): this {
    return super.dot(Math.round(x + this.left), Math.round(y + this.top), c);
  }

  /** `box` is the area to look at: left, top, right, bottom. */
  private part(box: readonly number[], inside: (x: number, y: number) => boolean, look: Look, color: (x: number, y: number, mask: Mask) => string): this {
    const { left, top } = this, x0 = Math.max(0, Math.floor(box[0] + left)), y0 = Math.max(0, Math.floor(box[1] + top));
    const w = Math.min(this.w, Math.ceil(box[2] + left) + 1) - x0, h = Math.min(this.h, Math.ceil(box[3] + top) + 1) - y0;
    if (w <= 0 || h <= 0) return this;
    const mask: Mask = { x: x0, y: y0, w, h, on: new Uint8Array(w * h) };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inside(x + x0 - left + 0.5, y + y0 - top + 0.5)) mask.on[y * w + x] = 1;
    if (look.edge !== null) {
      const near = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && mask.on[y * w + x] === 1;
      for (let y = Math.max(-1, -y0); y <= h && y + y0 < this.h; y++) {
        for (let x = Math.max(-1, -x0); x <= w && x + x0 < this.w; x++) {
          if (this.data[(y + y0) * this.w + x + x0] && !near(x, y) && (near(x - 1, y) || near(x + 1, y) || near(x, y - 1) || near(x, y + 1))) this.dot(x + x0 - left, y + y0 - top, look.edge ?? INK);
        }
      }
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask.on[y * w + x]) this.dot(x + x0 - left, y + y0 - top, color(x + x0, y + y0, mask));
    return this;
  }

  /** The side near the light is bright and the far side is dark, for any form. */
  private lit(r: Ramp, { lift = 0, grain = 0.36 }: Look): (x: number, y: number, mask: Mask) => string {
    return (x, y, { x: x0, y: y0, w, h, on }) => {
      const run = (dx: number, dy: number) => {
        let n = 1;
        for (let i = x - x0 + dx, j = y - y0 + dy; n < REACH && i >= 0 && j >= 0 && i < w && j < h && on[j * w + i]; i += dx, j += dy) n++;
        return n;
      };
      const near = run(0, -1) * 0.55 + run(-1, 0) * 0.45, far = run(0, 1) * 0.55 + run(1, 0) * 0.45;
      const i = Math.round((far / (near + far) + lift) * r.length - 0.5 + (BAYER[((y & 3) << 2) | (x & 3)] / 16 - 0.5) * grain);
      return r[Math.max(0, Math.min(r.length - 1, i))];
    };
  }

  /** A closed form. The points are x, y pairs. */
  shape(points: readonly number[], r: Ramp, look: Look = {}): this {
    return this.part(bounds(points, 2), (x, y) => {
      let inside = false;
      for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
        const ax = points[i], ay = points[i + 1], bx = points[j], by = points[j + 1];
        if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
      }
      return inside;
    }, look, this.lit(r, look));
  }

  /** A line of joints with a width at each one: x, y, width, x, y, width... */
  limb(joints: readonly number[], r: Ramp, look: Look = {}): this {
    return this.part(bounds(joints, 3), (x, y) => {
      for (let i = 0; i + 5 < joints.length; i += 3) {
        const ax = joints[i], ay = joints[i + 1], aw = joints[i + 2], dx = joints[i + 3] - ax, dy = joints[i + 4] - ay;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
        if (Math.hypot(x - ax - dx * t, y - ay - dy * t) <= (aw + (joints[i + 5] - aw) * t) / 2) return true;
      }
      return false;
    }, look, this.lit(r, look));
  }

  orb(cx: number, cy: number, rx: number, ry: number, r: Ramp, look: Look = {}): this {
    return this.part([cx - rx, cy - ry, cx + rx, cy + ry], (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1, look, (x, y) => {
      const nx = (x - this.left + 0.5 - cx) / rx, ny = (y - this.top + 0.5 - cy) / ry;
      const light = -nx * 0.5 - ny * 0.66 + Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)) * 0.5;
      const i = Math.round((light * 0.5 + 0.42 + (look.lift ?? 0)) * (r.length - 1) + (BAYER[((y & 3) << 2) | (x & 3)] / 16 - 0.5) * (look.grain ?? 0.36));
      return r[Math.max(0, Math.min(r.length - 1, i))];
    });
  }
}

/** Moves and scales a list of points or joints. `step` is 2 for points and 3 for joints. */
const put = (ox: number, oy: number, s: number) => (list: number[], step = 2) => list.map((v, i) => (i % step === 0 ? ox + v * s : i % step === 1 ? oy + v * s : v * s));

const coal = ['#1b1a2e', '#2a2944', '#3f3f63', '#66698c', '#9a9fb8'], white = [stone[2], marble[1], marble[2], marble[3], marble[4]];
const tan = [bark[1], thatch[1], bark[3], thatch[3], thatch[4]], grey = [stone[0], stone[1], '#777d93', stone[2], stone[3]], horn = [linen[0], linen[1], linen[2]], steel = [stone[1], stone[2], stone[3], stone[4]];
const beard = [red[0], '#93401f', '#c9662b', '#eb9a45'];
export const WINDUP = 4, STRIKE = 5;
export const SWAY = [0, 1, 0, -1, 0, 0];

/** Extra room for weapons keeps the feet at the same anchor. */
export function fighter(frame: number, w: number, h: number, side: number, above = 0, left = 0, top = 0): Brush {
  if (frame < WINDUP) return new Brush(w, h, left, top);
  return new Brush(w + side * 2, h + above, left + side, top + above);
}


interface Coat { coat: Ramp; far: Ramp; mane: Ramp; hoof?: string; eye?: string; /** How far the neck stretches forward, in radians. */ stretch?: number }

/** A horse that trots. Frame 0 is also the pose at rest. */
function horse(p: Brush, ox: number, oy: number, s: number, frame: number, { coat, far, mane, hoof = INK, eye = INK, stretch = 0 }: Coat): void {
  const at = put(ox, oy, s), sway = SWAY[frame], pass = frame === 2, cos = Math.cos(stretch), sin = Math.sin(stretch);
  const neck = (...list: number[]) => at(list.map((_, i) => {
    const x = list[i - (i % 2)] - 12, y = list[i - (i % 2) + 1] + 23;
    return i % 2 ? x * sin + y * cos - 23 : x * cos - y * sin + 12;
  }));
  const leg = (x: number, y: number, swing: number, lift: number, hind: boolean, r: Ramp, look: Look = {}) => {
    const fx = x + swing * 6, fy = -2.4 - lift, kx = x + swing * 3 + (hind ? -2 : 1.4) + (lift && !hind ? 3 : 0), ky = -9.5 - lift * 0.6;
    p.limb(at([x, y, hind ? 9 : 7, kx, ky, 4, fx, fy, 3.4], 3), r, look);
    p.shape(at([fx - 1.9, fy - 0.8, fx + 1.9, fy - 0.8, fx + 3.4, fy + 2.4, fx - 1.9, fy + 2.4]), [hoof, hoof], { grain: 0 });
  };
  p.limb(at([-18, -24, 4, -22.5 - sway, -20, 6, -24 - sway * 1.4, -12, 6, -23 - sway * 3, -5, 2], 3), mane);
  leg(-10, -17, sway, 0, true, far);
  leg(14, -17, -sway, pass ? 4 : 0, false, far);
  p.shape(at([-20, -20, -18, -26, -11, -28, -3, -26, 5, -26, 12, -29, 18, -23, 17, -15, 9, -11, -3, -11, -12, -13, -19, -14]), coat);
  leg(-14, -18, -sway, pass ? 3 : 0, true, coat, { edge: far[0] });
  leg(10, -17, sway, 0, false, coat, { edge: far[0] });
  p.shape(neck(7, -27, 13, -36, 19, -43, 25, -41, 25, -36, 22, -28, 19, -19, 12, -17), coat, { edge: null, lift: 0.06 });
  p.shape(neck(18, -43, 25, -44, 30, -39, 36, -33, 36, -29, 32, -28, 27, -31, 21, -34), coat, { edge: far[0], lift: 0.08 });
  p.shape(neck(19.5, -42, 20.5, -49, 24.5, -43), coat);
  p.shape(neck(4, -27, 8, -36, 14, -44, 20, -47, 23, -44, 18, -41, 15, -34, 12, -27, 8, -24), mane, { edge: far[0] });
  const [ex, ey, nx, ny] = neck(26.5, -38.5, 34, -31);
  p.dot(ex, ey, eye).dot(ex, ey + 1, eye === INK ? INK : red[2]).dot(nx, ny, far[0]);
}

function bowrider(frame: number): Pixels {
  const p = new Brush(51, 40, 2, 0), y = 39, s = SWAY[frame], coat = [leaf[0], leaf[1], leaf[2], leaf[3]];
  horse(p, 17, y, 0.59, frame, { coat: tan, far: [bark[0], bark[1], bark[2]], mane: [linen[0], linen[1], linen[2], marble[4]], stretch: 0.62 });
  p.shape([10, 24, 21, 24, 22, 30, 9, 30], red).rect(9, 29, 13, 1, gold[2]);
  // The quiver, the rider and the bow.
  p.limb([8, 15, 4, 5, 22, 4], bark).rect(5, 10, 1, 4, linen[2]).rect(7, 9, 1, 5, red[3]).rect(9, 11, 1, 3, linen[2]);
  p.shape([10, 15, 20, 14, 21, 25, 10, 25], coat).rect(10, 22, 11, 1, gold[2]);
  p.limb([16, 24, 5.4, 19, 28, 4.4, 18, 32, 3.4], [bark[0], bark[1], bark[2]]).rect(17, 32, 4, 2, INK);
  p.lean(frame, 1);
  if (frame >= WINDUP) {
    const draw = frame === WINDUP, tip = draw ? 28 : 31, nock = draw ? 19 : tip;
    p.limb([tip, 3, 2, 35, 7, 2.4, 36, 13, 2.8, 35, 19, 2.4, tip, 23, 2], [bark[1], bark[3], bark[4], thatch[4]]);
    p.line(tip, 3, nock, 13, linen[2]).line(tip, 22, nock, 13, linen[2]);
    p.limb([19, 16, 3.6, 27, 15, 3, 35, 14, 3], skin).rect(24, 14, 4, 3, leaf[2]);
    if (draw) p.line(19, 13, 41, 13, linen[2]).rect(40, 12, 3, 3, steel[3]).dot(43, 13, steel[3]);
  } else {
    p.limb([31, 4, 1.8, 34, 8, 2.4, 33, 13, 2.8, 33, 16, 2.8, 34, 20, 2.4, 31, 24, 1.8], [bark[1], bark[3], bark[4], thatch[4]]);
    p.line(30, 4, 22, 13, linen[2]).line(30, 23, 22, 14, linen[2]);
    p.limb([19, 15.5, 3, 26, 15, 2.4, 32, 15, 2.6], [skin[0], skin[1], skin[2]]).rect(23, 14, 3, 2, leaf[2]).line(22, 13, 39, 13, linen[2]).rect(38, 12, 2, 3, steel[3]).dot(40, 13, steel[3]);
  }
  p.orb(15.5, 10, 5, 5, skin).rect(17, 9, 1, 2, INK).rect(19, 9, 1, 2, INK).rect(16, 12, 4, 1, hide[0]);
  p.shape([9, 8, 11, 4, 15.5, 1, 20, 4, 22, 8], [red[0], red[1], red[2], red[3]]).limb([10, 7.6, 3, 21.5, 7.6, 3], [hide[1], hide[2], hide[3], linen[1]]).dot(15, 0, gold[3]).dot(15, 1, gold[2]);
  p.limb([10, 9, 2.6, 6 - s, 11, 2.4, 3 - s, 14 + s, 1], [red[1], red[2], red[3]]);
  if (frame === WINDUP) {
    p.limb([12, 17, 4, 6, 16, 3.6, 16, 14, 3], coat).orb(18, 14, 2, 1.6, skin);
  } else if (frame === STRIKE) {
    p.limb([13, 17, 4, 7, 16, 3.6, 3, 13, 3], coat).orb(2, 12, 1.8, 1.6, skin);
  } else {
    p.limb([12, 17, 3.6, 13, 20, 3.4, 17, 17, 3], coat).limb([18, 16, 2.6, 21, 14, 2.6], skin, { edge: null });
  }
  return p.outline();
}

function berserker(frame: number): Pixels {
  const p = fighter(frame, 36, 29, 16, 12), s = SWAY[frame], fur = [hide[0], hide[1], hide[2], hide[3]], boot = [bark[0], bark[1], bark[2]];
  const axe = (hx: number, hy: number, tx: number, ty: number, side: number) => {
    p.limb([hx, hy, 1.8, tx, ty, 1.8], [bark[1], bark[3], bark[4]]);
    p.shape([tx - side, ty + 1, tx + side * 3, ty - 3, tx + side * 6, ty, tx + side * 6, ty + 4, tx + side * 3, ty + 7, tx - side, ty + 4], steel).line(tx + side * 5.4 - 0.5, ty + 1, tx + side * 5.4 - 0.5, ty + 4, steel[3]);
  };
  // The bear skin hangs behind.
  p.shape([12, 10, 24, 10, 27, 18, 27, 25 + s, 24, 23, 21, 26, 18, 23, 15, 26, 12, 23, 9, 25 - s, 9, 18], [hide[0], hide[0], hide[1], hide[2]]);
  p.limb([15.5, 22, 4.4, 14 - s * 2, 26.4, 3.4], boot).limb([20.5, 22, 4.4, 22 + s * 2, 26.4, 3.4], boot);
  p.lean(frame, 1, 2);
  p.shape([12, 15, 24, 15, 23, 23, 13, 23], skin).rect(13, 21, 10, 2, bark[1]).rect(13, 21, 10, 1, bark[3]).rect(17, 21, 2, 2, gold[2]);
  p.line(20, 17, 22, 19, red[2]).line(14, 17, 16, 19, red[2]);
  if (frame === WINDUP) {
    axe(8, 15, 1, -2, -1);
    axe(28, 14, 34, -4, 1);
    p.limb([13, 17, 4.4, 7, 16, 4, 6, 11, 4], skin).limb([23, 17, 4.4, 30, 15, 4, 30, 9, 4], skin);
    p.rect(5, 12, 3, 1, bark[1]).rect(28, 10, 4, 1, bark[1]);
  } else if (frame === STRIKE) {
    axe(11, 24, 1, 11, -1);
    p.limb([13, 17, 4.4, 12, 22, 4.2, 8, 20, 3.8], skin).rect(9, 19, 2, 3, bark[1]);
    p.limb([25, 13, 2, 42, 18, 2], bark).shape([35, 17, 41, 16, 45, 20, 43, 24, 36, 23, 33, 20], steel).line(36, 22, 42, 23, steel[3]);
    p.limb([23, 17, 4.4, 27, 16, 4, 31, 15, 4], skin).rect(28, 14, 1, 4, bark[1]);
  } else {
    axe(6, 21, 7.5, 5 + s, -1);
    axe(30, 21, 28.5, 5 - s, 1);
    p.limb([13, 17, 4.4, 9, 20, 4.2, 6.5, 16 + s, 3.8], skin).limb([23, 17, 4.4, 27, 20, 4.2, 29.5, 16 - s, 3.8], skin).rect(5, 17 + s, 3, 1, bark[1]).rect(28, 17 - s, 3, 1, bark[1]);
  }
  // The face looks out of the mouth of the bear.
  p.orb(12.5, 4, 2.2, 2.2, fur).orb(23.5, 4, 2.2, 2.2, fur).dot(12, 4, hide[0]).dot(23, 4, hide[0]);
  p.shape([11, 7, 14, 3, 18, 1, 22, 3, 25, 7, 26, 13, 24, 17, 12, 17, 10, 13], fur);
  p.shape([13, 9, 24, 9, 24, 14, 21, 16, 15, 16, 13, 14], [skin[0], skin[0], skin[1]], { edge: hide[0] });
  p.shape([13, 13.6, 16, 14, 21, 14, 24, 13.6, 23, 17, 19, 21, 14.5, 18], beard, { edge: null }).rect(16, 15, 5, 1, INK).dot(17, 15, linen[2]).dot(19, 15, linen[2]);
  for (const x of [13, 16, 20, 23]) p.rect(x, 8, 1, 2, linen[2]);
  p.rect(13, 12, 11, 1, red[2]).rect(15, 11, 2, 2, '#fff2bd').rect(20, 11, 2, 2, '#fff2bd').dot(16, 12, INK).dot(20, 12, INK).line(14, 10, 16, 10, INK).line(20, 10, 22, 10, INK).dot(14, 14, red[2]).dot(22, 14, red[2]);
  p.dot(15, 5, INK).dot(21, 5, INK).shape([16, 6, 20, 6, 21, 8, 15, 8], [hide[2], hide[3], linen[0]], { edge: null }).rect(17, 6, 2, 1, INK);
  return p.outline();
}

interface Trim { skin: Ramp; far: Ramp; plate: Ramp; cloth: Ramp; hem: string; gem: string; rings?: boolean }

/** A war elephant. The back is at 37 units above the ground, for the tower or the canopy. */
function warElephant(p: Brush, ox: number, oy: number, s: number, frame: number, { skin: hideOf, far, plate, cloth, hem, gem, rings }: Trim): void {
  const at = put(ox, oy, s), sway = SWAY[frame], ivory = [linen[0], linen[1], linen[2], marble[4]];
  const leg = (x: number, swing: number, lift: number, r: Ramp) => {
    const [fx, fy] = [x + swing * 3.4, -3.6 - lift];
    p.limb(at([x, -18, 11, x + swing * 1.4, -10 - lift / 2, 8.4, fx, fy, 8], 3), r, { edge: far[0] });
    if (rings) p.limb(at([fx - 2.4 + swing * -0.4, -8 - lift, 3, fx + 2.4 - swing * 0.4, -8 - lift, 3], 3), plate, { edge: null });
    const [hx, hy] = at([fx - 3.4, fy + 1.6]);
    for (let i = 0; i < 3; i++) p.rect(hx + i * 2.6 * s, hy, Math.round(1.6 * s), Math.round(1.6 * s), linen[1]);
  };
  p.limb(at([-23, -28, 2.4, -27 - sway, -20, 1.8, -26 - sway * 2, -11, 1.6, -27 - sway * 2, -8, 3], 3), far);
  leg(-9, sway, 0, far);
  leg(12, -sway, frame === WINDUP ? 7 : frame === 2 ? 2 : 0, far);
  p.shape(at([-25, -17, -25, -27, -20, -35, -9, -39, 4, -38, 13, -34, 17, -26, 15, -14, 6, -9, -14, -9, -22, -11]), hideOf);
  leg(-17, -sway, frame === 2 ? 2 : 0, hideOf);
  leg(5, sway, 0, hideOf);
  // The cloth on the back, with a hem and tassels.
  p.shape(at([-17, -38, -8, -40, 3, -39, 5, -30, 5.5, -17, -17.5, -17, -18.5, -28]), cloth, { grain: 0 });
  const [cx, cy, cw] = [Math.round(ox - 17.5 * s), Math.round(oy - 19 * s), Math.round(23 * s)];
  p.rect(cx, cy, cw, 1, hem).rect(cx, cy + 2, cw, 1, hem);
  for (let i = 0; i < cw; i += 3) p.rect(cx + i, cy + 3, 1, 2, hem);
  // The trunk, the head, the tusks and the ear.
  const dx = frame === WINDUP ? -1 : frame === STRIKE ? 2 : 0;
  const dy = frame === WINDUP ? -3 : frame === STRIKE ? 2 : 0;
  p.shift(dx, dy);
  if (frame === WINDUP) {
    p.limb(at([26, -30, 10, 35, -29, 8, 41, -33, 6, 44, -40, 5, 42, -47, 4, 38, -49, 3.4], 3), hideOf);
  } else if (frame === STRIKE) {
    p.limb(at([26, -30, 10, 33, -24, 8, 39, -15, 6, 48, -11, 5, 54, -12, 4, 58, -16, 3.4], 3), hideOf);
  } else p.limb(at([26, -30, 10, 30, -22, 7.4, 30 + sway, -13, 5.4, 32 + sway * 2, -7, 4.4, 37 + sway * 2, -7 - sway, 3.4], 3), hideOf);
  p.orb(...(at([20, -33]) as [number, number]), 10.5 * s, 11 * s, hideOf, { lift: 0.04 });
  p.shape(at([16, -45, 24, -45, 29, -37, 30, -27, 26, -25, 22, -34]), plate);
  const [gx, gy, ex, ey] = at([25, -37, 25, -29.5]).map(Math.round);
  p.rect(gx - 1, gy, 3, 3, gem).dot(gx - 1, gy, '#fff2bd').rect(ex - 1, ey, 2, 2, INK).dot(ex - 1, ey, '#fff2bd');
  if (frame === WINDUP) {
    p.limb(at([24, -22, 4, 32, -19, 3.4, 39, -21, 2.8, 43, -26, 1.6], 3), ivory).limb(at([32, -19, 4.4, 34, -20, 4.4], 3), plate);
  } else if (frame === STRIKE) {
    p.limb(at([24, -22, 4, 33, -18, 3.4, 42, -19, 2.8, 47, -23, 1.6], 3), ivory).limb(at([33, -18, 4.4, 35, -18, 4.4], 3), plate);
  } else p.limb(at([24, -22, 4, 30, -17, 3.4, 37, -17, 2.8, 41, -21, 1.6], 3), ivory).limb(at([31.4, -16.6, 4.4, 33, -16.6, 4.4], 3), plate);
  p.shape(at([15, -42, 7, -42, 2 - sway, -36, 2 - sway, -26, 6 - sway * 2, -18, 12 - sway, -17, 17, -24, 19, -33]), hideOf, { edge: far[0], lift: -0.04 });
  p.shape(at([13, -37, 8, -37, 6 - sway, -32, 6.4 - sway, -26, 10 - sway, -22, 14, -27]), [skin[0], '#c98a72'], { edge: null, grain: 0.8 });
  p.shift(-dx, -dy);
}

function elephant(frame: number): Pixels {
  const p = fighter(frame, 66, 66, 20), s = SWAY[frame];
  warElephant(p, 26, 65, 0.92, frame, { skin: grey, far: [stone[0], '#4c5169', stone[1]], plate: steel, cloth: red, hem: gold[2], gem: red[2] });
  // The tower with two raiders.
  p.limb([13, 14, 1.4, 13, 4, 1.4], bark).shape([12, 2, 4 - s, 3 + s, 1 - s, 5 + s, 5, 7, 12, 8], red);
  for (const [x, c] of [[17, 0], [25, 1]]) {
    p.shape([x - 3, 16, x + 4, 16, x + 5, 24, x - 4, 24], [hide[0], hide[1], hide[2]]).orb(x + 0.5, 12, 4.2, 4.2, skin);
    p.rect(x + 1, 12, 1, 2, INK).rect(x + 3, 12, 1, 2, INK).orb(x, 9.5, 4.6, 3.2, c ? [linen[0], linen[1], linen[2], marble[4]] : [red[0], red[1], red[2], red[3]]).rect(x - 3, 11, 7, 1, c ? red[2] : gold[2]);
  }
  if (frame === STRIKE) p.limb([29, 21, 1.6, 48, 13, 1.6], bark).shape([46, 12, 53, 11, 48, 15, 45, 15], steel);
  else p.limb([31, 25, 1.4, 38, 6, 1.4], [bark[1], bark[3]]).shape([37, 7, 38, 1, 41, 6, 39, 8], steel);
  p.shape([9, 21, 33, 21, 31, 33, 11, 33], bark).rect(9, 21, 24, 2, bark[4]).rect(10, 29, 22, 1, bark[1]);
  for (let x = 13; x < 31; x += 4) p.rect(x, 23, 1, 10, bark[1]);
  for (let x = 9; x < 33; x += 5) p.rect(x, 18, 3, 3, x > 24 ? bark[2] : bark[3]).rect(x, 18, 3, 1, bark[4]);
  p.orb(21, 27, 4, 4, red).orb(21, 27, 1.8, 1.8, gold);
  return p.outline();
}

/** The blade points along the local x axis. Turn the guard and the fuller with it. */
function blade(p: Brush, x: number, y: number, angle: number, length: number, kind: 'sword' | 'sabre' | 'inlaid' = 'sabre'): void {
  const cos = Math.cos(angle), sin = Math.sin(angle), scale = length / 30;
  const at = (u: number, v: number): [number, number] => [x + (u * cos - v * sin) * scale, y + (u * sin + v * cos) * scale];
  if (kind === 'sword') {
    p.shape([...at(3, -2), ...at(25, -2), ...at(30, 0), ...at(25, 2), ...at(3, 2)], steel).line(...at(5, 0), ...at(27, 0), steel[3]);
  } else {
    p.shape([...at(3, -2.6), ...at(18, -3), ...at(30, -5), ...at(25, 0), ...at(16, 2.6), ...at(3, 2.6)], steel);
    p.line(...at(5, -2), ...at(18, -2), steel[3]).line(...at(18, -2), ...at(27, -4), steel[3]);
    if (kind === 'inlaid') p.line(...at(6, 0), ...at(19, 0), red[2]);
  }
  p.limb([...at(3, -4), 2.6, ...at(3, 4), 2.6], gold);
}

function sultan(frame: number): Pixels {
  const p = fighter(frame, 86, 93, 20, 0, 0, 5), s = SWAY[frame], silk = [linen[0], linen[2], marble[3], marble[4]];
  warElephant(p, 34, 87, 1.1, frame, { skin: ['#4a4560', '#6f6a86', '#9893a8', '#c2bdc8', '#e6e1df'], far: ['#3a3550', '#544f6b', '#6f6a86'], plate: gold, cloth: purple, hem: gold[2], gem: red[2], rings: true });
  p.orb(24, 62, 4.6, 4.6, gold).orb(24, 62, 2, 2, red);
  // The posts at the back, the sultan and the canopy.
  p.limb([15, 44, 2, 15, 13, 2], gold).limb([39, 44, 2, 39, 13, 2], gold);
  p.shape([6, 12, 12, 4, 20, 0, 27, -1, 34, 0, 42, 4, 48, 12], red).shape([16, 12, 19, 4, 24, -0.6, 30, -0.6, 35, 4, 38, 12], silk, { edge: null }).shape([23, 12, 25, 3, 27, -1, 29, 3, 31, 12], red, { edge: null });
  p.rect(6, 11, 42, 2, gold[2]).rect(6, 11, 24, 1, gold[3]);
  for (let x = 7; x < 48; x += 4) p.rect(x, 13, 2, 2 + ((x >> 2) + (s ? 1 : 0)) % 2, x % 8 > 3 ? gold[2] : red[2]);
  p.orb(27, -1.6, 2.4, 2.4, gold).rect(26, -5, 2, 2, gold[3]);
  p.shape([14, 30, 22, 28, 22, 44, 14, 44], red);
  p.shape([21, 31, 33, 31, 36, 45, 19, 45], silk).shape([26, 31, 29, 31, 30, 45, 26, 45], blue, { edge: null }).rect(21, 39, 13, 2, gold[2]).rect(27, 39, 3, 2, red[2]);
  p.orb(28, 26, 5.4, 5.4, skin).rect(29, 25, 1, 2, INK).rect(32, 25, 1, 2, INK).rect(28, 23, 2, 1, INK).rect(32, 23, 2, 1, INK);
  p.shape([24, 27, 30, 29, 34, 27, 33, 32, 30, 35, 26, 31], coal, { edge: null }).rect(30, 29, 3, 1, skin[0]);
  p.orb(27.5, 19.5, 7, 4.6, silk).limb([21, 22, 3, 33, 22, 3], silk, { edge: linen[0] }).line(23, 20, 31, 17, linen[1]).orb(30, 19, 2, 2, red).limb([30, 15, 1.6, 31, 11, 2.4], gold);
  if (frame === WINDUP) {
    p.limb([33, 34, 5, 41, 32, 4, 45, 28, 4], silk);
    blade(p, 45, 28, -1.11, 27);
    p.orb(45, 28, 2.4, 2.4, skin);
  } else if (frame === STRIKE) {
    p.limb([33, 34, 5, 47, 33, 4], silk);
    blade(p, 48, 33, 0.1, 27);
    p.orb(48, 33, 2.4, 2.4, skin);
  } else {
    p.limb([33, 34, 5, 41, 36, 4], silk).rect(41, 34, 3, 3, skin[1]).shape([42, 35, 47, 27, 54, 20, 62, 17, 59, 22, 53, 28, 46, 37], steel).rect(41, 33, 2, 6, gold[2]).rect(42, 37, 3, 1, gold[3]);
  }
  p.shape([10, 43, 42, 43, 40, 50, 12, 50], gold).rect(12, 46, 28, 1, gold[0]);
  for (let x = 14; x < 40; x += 5) p.rect(x, 44, 2, 2, x % 2 ? blue[2] : red[2]);
  return p.outline();
}

function khan(frame: number): Pixels {
  const p = fighter(frame, 72, 69, 20, 8, 3, 5), s = SWAY[frame], coat = [hide[0], hide[1], hide[2], hide[3]];
  // The banner behind the rider.
  p.limb([13, 46, 2, 13, 2, 2], [bark[1], bark[3]]).shape([12, 4, 2, 5 + s, 0, 12 + s, 3, 13, 0, 20 - s, 12, 19], red, { grain: 0 }).orb(7.5, 11.5, 3, 3, gold).dot(7, 11, red[0]).orb(13, 2, 2, 2, gold);
  horse(p, 27, 63, 0.95, frame, { coat, far: ['#241b2b', hide[0], hide[1]], mane: coal, stretch: 0.12 });
  p.shape([14, 38, 36, 38, 37, 52, 33, 50, 29, 53, 24, 50, 19, 53, 13, 50], red, { grain: 0 }).line(14, 39, 35, 39, gold[2]).line(13, 48, 18, 51, gold[2]).line(24, 48, 28, 51, gold[2]).line(33, 48, 36, 50, gold[2]);
  p.limb([46, 34, 2, 53, 26, 2], gold, { edge: null });
  p.limb([28, 39, 8, 33, 45, 6.4, 31, 52, 5], [bark[0], bark[1], bark[2]]).rect(29, 52, 7, 3, INK).rect(29, 52, 7, 1, gold[1]);
  p.lean(frame);
  p.shape([19, 23, 34, 23, 36, 40, 17, 40], red).rect(18, 34, 17, 3, gold[1]).rect(18, 34, 11, 1, gold[3]).rect(25, 33, 4, 5, gold[2]).rect(26, 24, 1, 9, gold[2]);
  for (let y = 26; y < 33; y += 3) for (let x = 20 + (y % 2); x < 33; x += 4) p.dot(x, y, gold[2]);
  p.orb(27, 15, 7.4, 7, skin).rect(29, 14, 1, 3, INK).rect(33, 14, 1, 3, INK).line(27, 12, 30, 13, INK).line(35, 12, 33, 13, INK);
  p.shape([21, 16, 25, 19, 30, 18, 35, 18, 34, 23, 29, 28, 23, 24], coal, { edge: null }).rect(29, 20, 4, 1, skin[0]).limb([29, 18.6, 1.6, 26, 21, 1.2], coal, { edge: null });
  p.shape([18, 11, 20, 5, 27, 1, 34, 5, 36, 11], gold).limb([18, 11, 4.6, 36, 11, 4.6], [hide[1], hide[2], hide[3], linen[1]]).shape([26, 2, 24, -4, 19 - s, -3, 22, 2], red).rect(26, 5, 3, 3, red[2]).dot(26, 5, red[3]);
  p.orb(18.5, 26, 5, 4, steel).orb(35, 26, 5, 4, steel).rect(15, 28, 8, 1, gold[2]).rect(32, 28, 7, 1, gold[2]);
  if (frame === WINDUP) {
    p.limb([36, 27, 5.4, 45, 25, 5, 47, 17, 4.4], red);
    blade(p, 47, 17, -1.72, 27);
    p.orb(47, 17, 2.6, 2.6, skin);
  } else if (frame === STRIKE) {
    p.limb([36, 27, 5.4, 43, 23, 5, 51, 19, 4.4], red);
    blade(p, 51, 19, 0.18, 28);
    p.orb(51, 19, 2.6, 2.6, skin);
  } else {
    p.limb([36, 28, 5, 42, 32, 4.4], red).orb(44, 32, 2.6, 2.6, skin);
    p.shape([44, 31, 47, 22, 53, 13, 61, 7, 60, 13, 55, 21, 48, 32], steel).line(48, 24, 54, 15, steel[3]).rect(42, 29, 6, 2, gold[2]).rect(43, 29, 3, 1, gold[3]);
  }
  return p.outline();
}

function khatun(frame: number): Pixels {
  const p = new Brush(82, 83, 2, 5), s = SWAY[frame], silk = [purple[0], purple[1], purple[2], purple[3]];
  // The veil flies behind the queen.
  p.shape([26, 24, 14, 27 + s, 5, 36 + s * 2, 1, 48 + s * 2, 8, 46 - s, 9, 55, 16, 49 + s, 19, 58, 27, 48], silk, { grain: 0 });
  horse(p, 31, 77, 1.06, frame, { coat: white, far: [stone[1], stone[2], stone[3]], mane: [linen[1], '#e9d9a8', marble[3], marble[4]], hoof: gold[1], stretch: 0.1 });
  p.shape([13, 48, 42, 48, 43, 58, 41, 65, 37, 62, 33, 66, 28, 62, 23, 66, 18, 62, 13, 64], silk, { grain: 0 }).rect(13, 49, 29, 2, gold[2]).rect(13, 49, 15, 1, gold[3]);
  for (const x of [15, 20, 25, 30, 35, 40]) p.shape([x, 55, x + 1.5, 53, x + 3, 55, x + 1.5, 57], [gold[2], gold[3]], { edge: null });
  p.limb([49, 40, 3, 56, 33, 3], gold, { edge: null }).limb([62, 28, 2, 67, 34, 2], gold, { edge: null }).shape([58, 23, 62, 23, 65, 28, 62, 31], gold).dot(62, 26, red[2]);
  // The robe falls over the saddle.
  p.shape([24, 32, 37, 31, 40, 46, 45, 60, 38, 63, 29, 60, 22, 48], silk).shape([33, 34, 37, 34, 41, 47, 44, 60, 40, 61, 36, 48], [purple[1], '#c8a5d8', linen[2]], { edge: purple[0] }).rect(23, 44, 17, 2, gold[2]).rect(23, 44, 9, 1, gold[3]).rect(35, 44, 3, 3, red[2]);
  p.limb([40, 62, 4, 44, 63, 4], gold);
  p.lean(frame, 2, 1);
  // The great recurved bow.
  if (frame >= WINDUP) {
    const draw = frame === WINDUP, tip = draw ? 50 : 55, nock = draw ? 35 : tip;
    p.limb([tip + 2, 1, 2, tip, 5, 2, 60, 12, 3, 62, 24, 4, 60, 35, 3, tip, 42, 2, tip + 2, 46, 2], [bark[1], thatch[1], thatch[3], thatch[4]]);
    p.line(tip, 5, nock, 24, linen[2]).line(tip, 42, nock, 24, linen[2]);
    p.limb([37, 32, 5, 48, 28, 4, 60, 25, 3.6], silk).rect(56, 23, 6, 4, skin[1]).rect(56, 23, 5, 1, skin[2]).rect(53, 24, 3, 5, gold[2]);
    p.rect(60, 20, 4, 1, gold[3]).rect(60, 27, 4, 1, gold[3]);
    if (draw) p.line(33, 24, 67, 24, linen[2]).shape([66, 21, 73, 24.5, 66, 28], steel).rect(36, 23, 4, 1, red[2]).rect(36, 25, 4, 1, red[2]);
  } else {
    p.limb([54, 3, 2, 52, 6, 2, 57, 13, 3, 56, 22, 3.6, 56, 28, 3.6, 57, 37, 3, 52, 44, 2, 54, 47, 2], [bark[1], thatch[1], thatch[3], thatch[4]]).rect(54, 21, 4, 1, gold[3]).rect(54, 28, 4, 1, gold[3]);
    p.line(53, 5, 37, 24, linen[2]).line(53, 45, 37, 26, linen[2]);
    p.limb([37, 32, 5, 45, 28, 4, 53, 25.6, 3.4], silk).rect(50, 24, 5, 4, skin[1]).rect(50, 24, 5, 1, skin[2]).rect(48, 25, 2, 4, gold[2]);
    p.line(36, 25, 66, 25, linen[2]).shape([64, 22, 71, 25.5, 64, 29], steel).rect(36, 24, 3, 1, red[2]).rect(36, 26, 3, 1, red[2]);
  }
  p.orb(30, 21, 7, 7, [skin[0], skin[1], skin[2], '#ffe0bd']);
  p.shape([23, 17, 30, 14, 36, 16, 32, 18, 28, 20, 26, 29, 21, 35, 19, 26], coal, { edge: null });
  p.rect(32, 20, 2, 3, INK).rect(36, 20, 1, 3, INK).dot(32, 20, '#fffaf0').rect(31, 19, 3, 1, INK).rect(33, 25, 2, 1, red[2]).dot(30, 24, '#ee9a7a').rect(27, 25, 1, 3, gold[2]).dot(27, 28, red[2]);
  if (frame === WINDUP) {
    p.limb([26, 34, 5, 15, 31, 4.6, 32, 26, 4], silk).orb(35, 25, 2, 2, skin).rect(29, 25, 2, 4, gold[2]);
  } else if (frame === STRIKE) {
    p.limb([26, 34, 5, 15, 30, 4.6, 9, 23, 3.8], silk).orb(8, 22, 2.4, 2, skin).line(8, 26, 11, 23, gold[2]);
  } else {
    p.limb([26, 34, 5, 28, 40, 4.4, 36, 32, 3.6, 37, 26, 3], silk).orb(37, 26, 2, 2, skin);
  }
  // The tall headdress.
  p.shape([22, 16, 26, 12, 34, 11, 38, 16, 30, 18], gold).shape([26, 13, 27, 3, 24, -1, 36, -1, 33, 4, 34, 12], [purple[0], purple[1], purple[2], purple[3]]).rect(26, 8, 8, 1, gold[2]).rect(24, -2, 12, 3, gold[2]).rect(24, -2, 7, 1, gold[3]).rect(29, 3, 3, 4, gold[2]).dot(30, 4, red[2]).rect(29, 12, 3, 3, red[2]).dot(29, 12, red[3]);
  p.dot(24, 15, '#fffaf0').dot(27, 14, '#fffaf0').dot(34, 14, '#fffaf0').limb([25, -2, 2, 19 - s, 0, 1.4, 15 - s, 5 + s, 1], [red[1], red[2], red[3]]);
  return p.outline();
}

function greatAxe(p: Brush, x: number, y: number, angle: number): void {
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const at = (u: number, v: number): [number, number] => [x + u * cos + v * sin, y + u * sin - v * cos];
  p.limb([...at(0, -31), 3, ...at(0, 36), 3], [bark[1], bark[2], bark[4]]);
  for (const d of [1, -1]) {
    p.shape([...at(d, 30), ...at(6 * d, 37), ...at(11 * d, 32), ...at(12 * d, 24), ...at(11 * d, 16), ...at(6 * d, 11), ...at(d, 18)], steel, { grain: 0.1 });
    const edge = d === 1 ? 10 : -11, notch = d === 1 ? 4 : -5;
    p.line(...at(edge, 31), ...at(edge + d, 25), steel[3]).line(...at(edge + d, 24), ...at(edge, 17), steel[3]);
    p.line(...at(notch, 27), ...at(notch + 3 * d, 28), stone[1]).line(...at(notch, 21), ...at(notch + 3 * d, 20), stone[1]);
  }
  if (!angle) p.rect(x - 2, y - 32, 4, 16, gold[2]).rect(x - 2, y - 32, 1, 16, gold[3]).rect(x + 1, y - 32, 1, 16, gold[1]).rect(x - 1, y - 26, 2, 4, red[2]);
  else p.limb([...at(0, 17), 4, ...at(0, 31), 4], gold).orb(...at(0, 24), 1.6, 2, red);
  p.shape([...at(-2, 34), ...at(0, 43), ...at(2, 34)], steel);
}

function jarl(frame: number): Pixels {
  const p = fighter(frame, 76, 77, 36, 36, 0, 5), s = SWAY[frame], fur = ['#343a52', stone[1], '#7a8097', stone[3], '#cfd3dc'], mail = [stone[0], stone[1], stone[2], stone[3]];
  // The cloak of wolf skins.
  p.shape([16, 28, 46, 28, 53, 44, 55, 64 + s, 50, 61, 47, 67 + s, 42, 62, 24, 62, 18, 67 - s, 14, 61, 8, 65 - s, 8, 46], [INK, '#2a2f45', '#343a52', stone[1]]);
  p.limb([25, 53, 11, 23 - s * 3, 66, 8], [bark[0], bark[1], bark[2]]).limb([39, 53, 11, 41 + s * 3, 66, 8], [bark[0], bark[1], bark[2]]);
  for (const x of [23 - s * 3, 41 + s * 3]) p.shape([x - 5, 63, x + 5, 63, x + 8, 71, x - 5, 71], [hide[0], hide[1], hide[2]]).rect(x - 5, 60, 10, 3, fur[3]).rect(x - 5, 62, 10, 1, fur[1]);
  p.shape([17, 32, 46, 32, 45, 46, 47, 60, 32, 63, 17, 60, 18, 46], mail);
  for (let y = 38; y < 58; y += 3) for (let x = 20 + (y % 2) * 2; x < 45; x += 4) p.rect(x, y, 2, 1, stone[0]);
  p.shape([26, 48, 38, 48, 39, 63, 32, 67, 25, 63], [pine[0], pine[1], pine[2], pine[3]], { grain: 0 }).line(32, 54, 28, 58, gold[2]).line(32, 54, 36, 58, gold[2]).line(28, 58, 32, 62, gold[2]).line(36, 58, 32, 62, gold[2]).rect(31, 57, 2, 2, gold[3]);
  p.limb([19, 48, 5, 45, 48, 5], [bark[0], bark[1], bark[3]]).orb(32, 48, 4.4, 4.4, gold).orb(32, 48, 1.8, 1.8, red);
  p.lean(frame);
  if (frame === WINDUP) {
    greatAxe(p, 54, 2, -0.47);
    p.limb([46, 36, 9, 59, 31, 8, 60, 17, 7], skin).limb([59, 28, 9, 60, 23, 8], bark).orb(60, 16, 4, 4, skin);
  } else if (frame === STRIKE) {
    greatAxe(p, 67, 41, 1.86);
    p.limb([46, 36, 9, 55, 39, 8, 64, 40, 7], skin).limb([53, 38, 9, 57, 39, 8], bark).orb(64, 40, 4, 4, skin);
  } else {
    greatAxe(p, 61, 40, 0);
    p.limb([46, 36, 9, 53, 45, 8, 60, 42, 6.6], skin).limb([51.6, 43.4, 8, 55, 44.4, 8], [bark[0], bark[1], bark[3]]).orb(61.5, 40, 4, 4, skin).rect(59, 40, 5, 1, skin[0]);
  }
  p.limb([17, 37, 9, 11, 45, 8, 13, 53, 7], skin).limb([10.8, 45, 9, 12, 49, 8], [bark[0], bark[1], bark[3]]).orb(14, 55, 4, 4, skin);
  // The fur on the shoulders, with the head of the wolf.
  p.shape([13, 33, 17, 27, 25, 25, 40, 25, 48, 28, 52, 35, 49, 40, 46, 36, 43, 41, 39, 36, 35, 40, 27, 40, 24, 36, 20, 41, 17, 37, 11, 42], fur, { grain: 0.7 });
  p.shape([1, 38, 2, 34, 7, 31, 7, 24, 11, 27, 15, 23, 18, 28, 20, 35, 16, 41, 9, 43, 3, 42], fur, { lift: 0.08 }).shape([1, 38, 3, 35, 7, 35, 8, 39, 4, 40], [fur[3], fur[4]], { edge: null }).rect(1, 36, 2, 2, INK).line(3, 41, 10, 40, INK).dot(4, 42, linen[2]).dot(7, 42, linen[2]).rect(8, 33, 2, 2, '#ffd76a').dot(9, 34, INK).line(7, 31, 10, 32, INK).dot(10, 27, INK).dot(14, 26, INK);
  // The head: beard, face, helm and horns.
  p.orb(32, 21, 9, 9, skin);
  p.shape([22, 21, 27, 24, 32, 23, 37, 24, 42, 21, 42, 31, 38, 38, 33, 45, 29, 41, 24, 36], beard).line(28, 30, 30, 40, beard[1]).line(33, 30, 33, 42, beard[1]).line(37, 29, 36, 36, beard[1]).rect(31, 38, 4, 2, gold[2]).rect(29, 27, 7, 1, INK);
  p.rect(27, 20, 4, 3, INK).rect(34, 20, 4, 3, INK).rect(28, 20, 2, 2, '#bfe3ff').rect(35, 20, 2, 2, '#bfe3ff');
  p.limb([23, 13, 6, 15, 12, 5.4, 10, 6, 4, 11, -1, 1.4], horn).limb([41, 13, 6, 49, 12, 5.4, 53, 5, 4, 50, -2, 1.4], horn, { edge: INK });
  p.shape([22, 19, 22, 12, 26, 6, 32, 4, 38, 6, 42, 12, 42, 19], steel).rect(22, 17, 20, 3, gold[2]).rect(22, 17, 12, 1, gold[3]).rect(22, 19, 20, 1, gold[1]).rect(31, 5, 3, 13, gold[2]).rect(31, 5, 1, 13, gold[3]).shape([30, 18, 35, 18, 34, 26, 31, 26], steel).orb(23, 14, 2.6, 3, gold).orb(41, 14, 2.6, 3, gold);
  return p.outline();
}

function greatkhan(frame: number): Pixels {
  const p = fighter(frame, 98, 96, 32, 20, 5, 4), s = SWAY[frame], black = ['#15142a', '#262544', '#3a3a5e', '#5d6186'], blood = [red[0], '#7a1c2b', red[1], red[2]];
  // The banner of horse tails.
  p.limb([15, 72, 2.4, 15, 4, 2.4], [bark[0], bark[1], bark[3]]).shape([13, 8, 15, -2, 18, 8], gold).limb([7, 12, 2.4, 23, 12, 2.4], gold);
  for (const [x, l] of [[7, 0], [15, 4], [23, 1]]) p.limb([x, 13, 4, x - s, 22, 5.6, x - 2 - s * 2, 33 + l, 1.6], coal).rect(x - 2, 14, 4, 2, red[2]);
  // The cape.
  p.shape([36, 36, 24, 40 + s, 13, 50 + s, 5, 62 + s * 2, 10, 63, 7, 72 - s, 15, 69, 16, 78 + s, 25, 70, 38, 60], blood, { grain: 0 });
  horse(p, 37, 91, 1.22, frame, { coat: black, far: ['#121124', '#1c1b34', '#2a2944'], mane: [red[0], red[1], red[2], '#ef7b2f'], hoof: '#3a3a5e', eye: '#ffd76a', stretch: 0.06 });
  p.shape([18, 57, 48, 57, 50, 68, 47, 76, 42, 72, 38, 78, 33, 73, 28, 78, 23, 73, 17, 75], blood, { grain: 0 }).rect(17, 58, 32, 2, gold[2]).rect(17, 58, 17, 1, gold[3]).rect(18, 62, 31, 1, gold[1]);
  // The armour of the horse.
  p.shape([62, 34, 68, 34, 77, 45, 80, 51, 74, 52, 67, 45], gold).rect(69, 42, 3, 3, INK).rect(70, 42, 2, 2, '#ffe88a').dot(71, 43, red[2]).shape([64, 35, 68, 25, 68, 36], gold);
  p.shape([53, 58, 60, 48, 66, 54, 63, 64, 57, 72, 52, 67], black).line(56, 58, 64, 56, gold[2]).line(54, 64, 62, 62, gold[2]);
  // The rider.
  p.limb([39, 60, 11, 46, 69, 9, 44, 80, 7], black).orb(46, 68, 4, 4, gold).shape([41, 80, 48, 80, 52, 85, 41, 85], coal);
  p.lean(frame);
  p.shape([28, 36, 47, 36, 50, 60, 26, 60], black);
  for (let y = 41; y < 58; y += 4) p.rect(28, y, 20, 1, y % 8 === 1 ? gold[1] : '#15142a');
  p.shape([33, 38, 42, 38, 40, 47, 37.5, 50, 35, 47], gold).rect(36, 41, 3, 3, red[2]).dot(36, 41, red[3]).rect(27, 53, 22, 3, gold[2]).rect(27, 53, 12, 1, gold[3]).rect(35, 52, 6, 5, gold[3]).rect(37, 53, 2, 3, red[1]);
  if (frame === WINDUP) {
    p.limb([49, 42, 7, 64, 37, 6, 68, 26, 5], black);
    blade(p, 68, 26, -1.72, 46, 'inlaid');
    p.orb(68, 26, 3.6, 3.6, black);
  } else if (frame === STRIKE) {
    p.limb([49, 42, 7, 60, 34, 6, 72, 31, 5], black);
    blade(p, 72, 31, 0.22, 46, 'inlaid');
    p.orb(72, 31, 3.6, 3.6, black);
  } else {
    p.limb([49, 42, 7, 56, 50, 6, 61, 46, 5], black);
    // The sword.
    p.shape([60, 45, 66, 30, 75, 17, 88, 6, 86, 16, 78, 27, 65, 46], [stone[0], stone[2], stone[3], marble[4]]).line(66, 38, 78, 21, red[2]).line(67, 34, 79, 18, stone[1]).limb([57, 42, 3, 66, 47, 3], gold).orb(60.5, 47, 3, 3, black);
  }
  p.shape([20, 42, 22, 35, 29, 32, 35, 36, 33, 45, 27, 47, 20, 48], black).line(21, 42, 33, 41, gold[2]).line(21, 46, 31, 45, gold[1]).shape([21, 36, 18, 28, 26, 33], gold);
  p.shape([42, 36, 48, 32, 55, 35, 58, 43, 50, 47, 44, 44], black).line(44, 41, 56, 41, gold[2]).line(46, 45, 55, 44, gold[1]).shape([49, 33, 57, 27, 55, 36], gold);
  // The mask, with fire in the eyes, and the crested helm.
  p.shape([27, 20, 24, 30, 27, 40, 34, 37, 33, 24], coal);
  p.shape([30, 19, 47, 19, 48, 27, 45, 34, 40, 38, 35, 35, 30, 29], gold, { grain: 0.2 });
  p.shape([33, 24, 39, 26, 39, 29, 34, 28], [INK, INK]).shape([47, 24, 42, 26, 42, 29, 46, 28], [INK, INK]).rect(34, 25, 5, 3, red[2]).rect(35, 26, 3, 1, '#ffe88a').rect(42, 25, 4, 3, red[2]).rect(43, 26, 2, 1, '#ffe88a').line(33, 23, 38, 25, INK).line(47, 23, 42, 25, INK).rect(37, 32, 7, 1, INK).dot(36, 31, INK).dot(44, 31, INK).line(40, 26, 40, 30, gold[0]);
  p.shape([26, 21, 27, 13, 32, 8, 38, 6, 44, 8, 49, 13, 51, 21, 38, 19], black).limb([26, 20.6, 3, 38, 18, 3.4, 50.5, 20.6, 3], gold).orb(38.5, 14, 2.8, 2.8, red);
  p.limb([28, 14, 5, 22, 10, 4, 21, 3, 1.4], horn).limb([49, 14, 5, 55, 10, 4, 56, 3, 1.4], horn);
  p.shape([36, 8, 36, 2, 41, 2, 41, 8], gold).limb([38, 2, 4, 32, 0.5, 4.4, 26 - s, 4, 3, 24 - s * 2, 9 + s, 1], [red[0], red[1], red[2], red[3]]);
  return p.outline();
}

function king(frame: number): Pixels {
  const p = fighter(frame, 50, 49, 28, 16, 3, 2), s = SWAY[frame], royal = [blue[0], blue[1], blue[2], blue[3]], plate = [stone[2], marble[1], marble[2], marble[4]];
  const lift = frame === STRIKE ? 5 : s;
  p.shape([13, 17, 27, 17, 30, 40, 21, 42 + s, 15, 41, 9, 43 - lift, 4, 40 - lift, -2, 41 - lift * 2, 0, 33 - lift, 5, 25], royal, { grain: 0 }).line(-1, 39 - lift * 2, 4, 38 - lift, gold[2]).line(4, 38 - lift, 9, 41 - lift, gold[2]).line(9, 41 - lift, 15, 39, gold[2]);
  p.limb([17, 34, 6, 15 - s * 2.4, 43, 4.6], plate).limb([24, 34, 6, 26 + s * 2.4, 43, 4.6], plate);
  for (const x of [15 - s * 2.4, 26 + s * 2.4]) p.shape([x - 3, 42, x + 3, 42, x + 5, 46, x - 3, 46], gold);
  p.lean(frame);
  p.shape([13, 20, 28, 20, 27, 29, 29, 37, 12, 37, 14, 29], plate).shape([17, 20, 25, 20, 26, 39, 21, 41, 16, 39], royal, { grain: 0 });
  p.rect(20, 23, 2, 5, gold[2]).rect(18, 24, 6, 2, gold[2]).dot(20, 23, gold[3]).rect(13, 30, 15, 2, gold[2]).rect(13, 30, 8, 1, gold[3]).rect(19, 30, 4, 3, red[2]).dot(19, 30, red[3]);
  if (frame === WINDUP) {
    p.limb([27, 23, 5, 35, 20, 4.4, 36, 13, 4.4], plate);
    blade(p, 36, 13, -1.75, 28, 'sword');
    p.orb(36, 13, 2.4, 2.4, gold);
  } else if (frame === STRIKE) {
    p.limb([27, 23, 5, 34, 22, 4.4, 41, 23, 4.4], plate);
    blade(p, 41, 23, 0.14, 28, 'sword');
    p.orb(41, 23, 2.4, 2.4, gold);
  } else {
    // The long sword, held high.
    p.shape([34, 25, 39, 6, 42, 1, 42, 7, 37, 26], steel).line(36, 23, 41, 4, steel[3]).limb([32, 24, 2.6, 39.4, 26, 2.6], gold).limb([35, 26, 2, 34, 30, 2.4], [bark[1], bark[2]]);
    p.limb([27, 23, 5, 31, 29, 4.4, 34, 28, 4.4], plate).orb(34.5, 28, 2.4, 2.4, gold);
  }
  p.limb([14, 23, 5, 9.6, 28, 4.6, 12, 32, 4], plate).orb(12.6, 32.6, 2.4, 2.4, gold);
  p.orb(13.4, 21.4, 4, 3.4, gold).orb(27.6, 21.4, 4, 3.4, gold);
  p.orb(21, 13, 7, 7, skin);
  p.shape([13.6, 9, 17, 9, 17, 14, 21, 16, 28, 15, 27.6, 19, 24, 23, 19, 23, 15, 19], [bark[0], bark[1], bark[2], bark[3]], { edge: null }).rect(21, 18, 5, 1, skin[0]);
  p.rect(21, 12, 2, 3, INK).rect(26, 12, 1, 3, INK).dot(21, 12, '#fffaf0').rect(20, 10, 3, 1, bark[1]).rect(25, 10, 3, 1, bark[1]).rect(20, 16, 7, 1, bark[2]);
  p.shape([12.6, 10, 12, 1, 16, 5, 18, 0, 21, 4.6, 24, 0, 26, 5, 30, 1, 29, 10], gold).rect(13, 8, 16, 2, gold[1]).rect(13, 8, 9, 1, gold[2]).rect(20, 6, 3, 3, red[2]).dot(20, 6, red[3]).rect(15, 6, 2, 2, blue[2]).rect(25, 6, 2, 2, blue[2]);
  return p.outline();
}

function cart(frame: number): Pixels {
  const p = new Brush(68, 43), s = SWAY[frame], ox = [linen[0], '#c9b294', linen[1], linen[2]], dark = [bark[1], bark[2], linen[0]];
  // The ox.
  const leg = (x: number, swing: number, r: Ramp) => p.limb([x, 32, 4.6, x + swing * 1.4, 36, 3, x + swing * 2.6, 40, 2.8], r, { edge: linen[0] }).rect(x + swing * 2.6 - 1.5, 40, 4, 2, INK);
  p.limb([41, 26, 1.6, 40 - s, 34, 2], dark);
  leg(46, -s, dark); leg(56, s, dark);
  p.shape([41, 25, 45, 22, 53, 22, 57, 20, 61, 23, 61, 31, 56, 35, 45, 34, 41, 31], ox);
  leg(43.5, s, ox); leg(57.5, -s, ox);
  p.shape([44, 23, 50, 22, 50, 29, 47, 31, 44, 29], [bark[1], bark[2]], { edge: null });
  p.shape([57, 19, 62, 17, 66, 20, 67.6, 27, 65, 30, 61, 28, 57, 26], ox).shape([64, 26, 67.6, 26, 67, 30, 64, 30], [skin[0], skin[1]], { edge: null }).rect(63, 21, 1, 2, INK).dot(66, 28, INK).limb([58, 21, 2.4, 55, 22, 1.6], ox);
  p.limb([59, 18, 3, 56, 15, 2.4, 57, 11, 1], horn).limb([64, 18.6, 2.4, 66.4, 16, 2, 66, 12, 1], horn).limb([56, 20, 3, 59, 29, 3], [red[1], red[2]]).orb(59.6, 31, 1.8, 2, gold);
  p.limb([34, 31, 2, 57, 27, 2], [bark[1], bark[3]]);
  // The goods: carpets, a jar, sacks and a chest of gold.
  p.limb([10, 12, 5, 10, 24, 5], purple).orb(10, 10.5, 2.5, 1.5, [purple[2], gold[2]], { edge: null }).limb([15, 9, 5, 15, 24, 5], blue).orb(15, 7.6, 2.5, 1.5, [blue[2], gold[3]], { edge: null });
  p.shape([19, 24, 18, 17, 21, 13, 20, 10, 25, 10, 24, 13, 27, 17, 26, 24], [red[1], '#c9662b', '#eb9a45', thatch[4]]).rect(19, 17, 7, 1, blue[1]).rect(19, 19, 7, 1, linen[2]);
  p.orb(7, 22, 4.6, 4.6, linen).rect(6, 17, 3, 2, linen[1]).orb(13, 23, 4.4, 4, wheat).orb(20, 24, 4, 3.6, [red[1], red[2], red[3]]);
  p.shape([23, 20, 33, 20, 33, 27, 23, 27], bark).orb(28, 19.4, 5, 2.6, gold).rect(26, 18, 1, 1, '#fffbe0').rect(30, 18, 1, 1, gold[3]).rect(27, 22, 3, 3, gold[2]).dot(28, 23, INK);
  // The driver.
  p.shape([30, 17, 36, 17, 38, 27, 30, 27], leaf).limb([35, 20, 3, 40, 23, 2.4], leaf).rect(39, 22, 3, 2, skin[1]).line(42, 22, 57, 23, bark[1]);
  p.orb(33.6, 13, 3.8, 3.8, skin).rect(35, 12, 1, 2, INK).shape([27, 11, 31, 10, 32, 6, 36, 6, 37, 10, 41, 11, 40, 12.6, 28, 12.6], thatch).rect(31, 9, 7, 1, red[2]);
  p.shape([2, 25, 39, 25, 37, 34, 5, 34], bark).rect(2, 25, 37, 2, bark[4]).rect(5, 30, 32, 1, bark[1]);
  for (let x = 8; x < 36; x += 6) p.rect(x, 27, 1, 7, bark[1]);
  for (let x = 4; x < 38; x += 4) p.shape([x, 27, x + 4, 27, x + 2, 31], [x % 8 ? red[2] : gold[2], x % 8 ? red[3] : gold[3]], { edge: null });
  for (const x of [11.5, 29.5]) {
    p.orb(x, 34.5, 7.4, 7.4, [bark[0], bark[1], bark[3], bark[4]]).orb(x, 34.5, 5, 5, ['#3a2638', '#3a2638'], { edge: null });
    for (let i = 0; i < 3; i++) { const a = ((i + frame / 4) * Math.PI) / 3, [dx, dy] = [Math.cos(a) * 5, Math.sin(a) * 5]; p.line(x - 0.5 - dx, 34 - dy, x - 0.5 + dx, 34 + dy, bark[4]); }
    p.orb(x, 34.5, 2, 2, gold, { edge: null });
  }
  return p.outline();
}

export const CREATURES: Record<string, (frame: number) => Pixels> = { bowrider, berserker, elephant, khan, khatun, jarl, sultan, greatkhan, king, cart };
