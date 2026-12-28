import { Container, Sprite, type Texture } from 'pixi.js';

/** Reuses the quads, so Pixi does not triangulate every shadow and bar on each frame. */
export class SpritePool extends Container {
  private used = 0;

  private take(texture: Texture, tint: number, alpha: number): Sprite {
    const sprite = (this.children[this.used++] as Sprite | undefined) ?? this.addChild(new Sprite());
    sprite.visible = true;
    if (sprite.texture !== texture) sprite.texture = texture;
    sprite.tint = tint;
    sprite.alpha = alpha;
    return sprite;
  }

  /** Fills a box. The point is its upper left corner. */
  put(texture: Texture, x: number, y: number, w: number, h: number, tint: number, alpha = 1): void {
    const sprite = this.take(texture, tint, alpha);
    sprite.anchor.set(0);
    sprite.rotation = 0;
    sprite.position.set(x, y);
    sprite.scale.set(w / texture.width, h / texture.height);
  }

  /** Puts a picture around its middle. */
  stamp(texture: Texture, x: number, y: number, scale: number, rotation = 0, tint = 0xffffff, alpha = 1, flip = 1): void {
    const sprite = this.take(texture, tint, alpha);
    sprite.anchor.set(0.5);
    sprite.rotation = rotation;
    sprite.position.set(x, y);
    sprite.scale.set(scale, scale * flip);
  }

  finish(): void {
    for (let i = this.used; i < this.children.length && this.children[i].visible; i++) this.children[i].visible = false;
    this.used = 0;
  }
}
