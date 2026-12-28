import { Container, RenderTexture, Sprite, Texture, type Renderer } from 'pixi.js';
import { SpritePool } from './pool.ts';

/** One point of the light map is this many map units. The light is soft, so a small picture is enough. */
const GRAIN = 8;

/**
 * The light of the scene. A small picture starts with the colour of the sky, and each fire adds its light.
 * The scene multiplies itself by that picture, so a torch shows the real colours of the ground at night.
 */
export class LightMap {
  readonly sprite = new Sprite();
  private readonly stage = new Container();
  private readonly sky = new Sprite(Texture.WHITE);
  private readonly spots = new SpritePool();
  private readonly spot: Texture;
  private target?: RenderTexture;

  constructor(spot: Texture) {
    this.spot = spot;
    this.sprite.blendMode = 'multiply';
    this.spots.blendMode = 'add';
    this.stage.scale.set(1 / GRAIN);
    this.stage.addChild(this.sky, this.spots);
  }

  /** The area that the light covers, in map units. */
  fit(x: number, y: number, w: number, h: number): void {
    const wide = Math.ceil(w / GRAIN), high = Math.ceil(h / GRAIN);
    if (this.target?.width !== wide || this.target.height !== high) {
      this.target?.destroy(true);
      this.target = RenderTexture.create({ width: wide, height: high, resolution: 1, scaleMode: 'linear' });
      this.sprite.texture = this.target;
    }
    this.sprite.position.set(x, y);
    this.sprite.setSize(w, h);
    this.sky.position.set(x, y);
    this.sky.setSize(w, h);
    this.stage.position.set(-x / GRAIN, -y / GRAIN);
  }

  /** Adds the light of one fire. `reach` is its radius. */
  add(x: number, y: number, reach: number, color: number, power: number): void {
    if (power > 0.01) this.spots.put(this.spot, x - reach, y - reach * 0.8, reach * 2, reach * 1.6, color, Math.min(1, power));
  }

  render(renderer: Renderer, sky: number): void {
    this.sky.tint = sky;
    this.spots.finish();
    if (this.target) renderer.render({ container: this.stage, target: this.target, clear: true });
  }
}
