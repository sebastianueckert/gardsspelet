import { Application, Container, Graphics, Sprite, Texture } from 'pixi.js';
import { ANIMALS, CART_SECONDS, WORLD } from '../data/balance';
import { calendar } from '../core/rules';
import { placeProblem, sizeOf, thingAt, type Point } from '../core/grid';
import type { Animal, GameState, Thing } from '../core/state';
import type { Anim, Art, Pic } from './art';
import type { Farmer } from './farmer';

export const TILE = 24;
const MAX_ZOOM = 10;

interface Look { body: Sprite; shadow?: Sprite; soil?: Sprite }
interface HenLook { body: Sprite; shadow: Sprite; x: number; y: number; tx: number; ty: number; wait: number; left: boolean; act: string; t: number }
interface Fly { node: Container; x: number; y: number; t: number; life: number; rise: number; anim?: Anim }

function put(s: Sprite, p: Pic): void {
  s.texture = p.tex;
  s.pivot.set(p.ax, p.ay);
}

export class Scene {
  readonly world = new Container();
  private ground = new Sprite();
  private oldGround = new Sprite();
  private flat = new Container();
  private marks = new Graphics();
  private shadows = new Container();
  private things = new Container({ sortableChildren: true });
  private bubbles = new Container();
  private overlay = new Container();
  private fx = new Container();
  private looks = new Map<number, Look>();
  private hens = new Map<number, HenLook>();
  private bubbleOf = new Map<number, Container & { key?: string }>();
  private farmerBody = new Sprite();
  private farmerShadow = new Sprite();
  private flies: Fly[] = [];
  private bits: { body: Sprite; x: number; y: number; vx: number; vy: number; t: number; kind: string }[] = [];
  private smokeIn = 0;
  private glints: { body: Sprite; t: number }[] = [];
  private clock = 0;
  private season = '';
  /** Device pixels per art pixel. Always whole when the fingers are up, so the pixels stay square. */
  zoom = 4;
  camX = 0; camY = 0;
  ghost: { kind: string; x: number; y: number; id?: number } | null = null;
  private ghostSprite = new Sprite();
  private ghostGrid = new Graphics();

  constructor(private app: Application, private art: Art, private g: GameState, private farmer: Farmer) {
    app.stage.addChild(this.world);
    this.overlay.addChild(this.ghostGrid, this.ghostSprite);
    this.world.addChild(this.oldGround, this.ground, this.flat, this.marks, this.shadows, this.things, this.overlay, this.bubbles, this.fx);
    this.shadows.addChild(this.farmerShadow);
    this.things.addChild(this.farmerBody);
    const dpr = window.devicePixelRatio || 1;
    this.zoom = this.fit(Math.round((Math.min(innerWidth / 640, innerHeight / 400)) * dpr));
    this.camX = 17 * TILE; this.camY = 10.85 * TILE;
    this.setSeason(true);
  }

  // --- camera -------------------------------------------------------------
  private get dpr() { return this.app.renderer.resolution; }
  private minZoom() {
    return Math.max((innerWidth * this.dpr) / (WORLD.w * TILE), (innerHeight * this.dpr) / (WORLD.h * TILE));
  }
  private fit(z: number) { return Math.max(Math.ceil(this.minZoom()), Math.min(MAX_ZOOM, z)); }
  pan(dx: number, dy: number) { this.camX -= (dx * this.dpr) / this.zoom; this.camY -= (dy * this.dpr) / this.zoom; }
  /** Zooms around a point on the screen. */
  zoomBy(f: number, sx: number, sy: number) {
    const before = this.toWorld(sx, sy);
    this.zoom = Math.max(this.minZoom(), Math.min(MAX_ZOOM, this.zoom * f));
    this.placeCamera();
    const after = this.toWorld(sx, sy);
    this.camX += before.x - after.x; this.camY += before.y - after.y;
  }
  settleZoom() { this.zoom = this.fit(Math.round(this.zoom)); }
  toWorld(sx: number, sy: number): Point {
    const k = this.zoom / this.dpr;
    return { x: (sx - this.world.x) / k, y: (sy - this.world.y) / k };
  }
  toScreen(x: number, y: number): Point {
    const k = this.zoom / this.dpr;
    return { x: x * k + this.world.x, y: y * k + this.world.y };
  }
  private placeCamera() {
    const k = this.zoom / this.dpr, halfW = innerWidth / 2 / k, halfH = innerHeight / 2 / k;
    this.camX = Math.max(halfW, Math.min(WORLD.w * TILE - halfW, this.camX));
    this.camY = Math.max(halfH, Math.min(WORLD.h * TILE - halfH, this.camY));
    this.world.scale.set(k);
    const snap = (v: number) => Math.round(v * this.dpr) / this.dpr;
    this.world.position.set(snap(innerWidth / 2 - this.camX * k), snap(innerHeight / 2 - this.camY * k));
  }

  // --- what is under the finger ---------------------------------------------
  henAt(p: Point): Animal | undefined {
    const r = 13;
    let best: Animal | undefined, d = r;
    for (const a of this.g.animals) {
      const h = this.hens.get(a.id);
      if (!h) continue;
      const q = Math.hypot(h.x - p.x, h.y - 7 - p.y);
      if (q < d) { d = q; best = a; }
    }
    return best;
  }
  /** Looks at the drawn building too, so a tap on the roof counts. */
  thingAt(p: Point): Thing | undefined {
    // The speech bubble belongs to the thing under it.
    for (const [id, b] of this.bubbleOf) if (Math.abs(p.x - b.x) < 17 && p.y > b.y - 34 && p.y < b.y + 2) return this.g.things.find((t) => t.id === id);
    const onGrid = thingAt(this.g, Math.floor(p.x / TILE), Math.floor(p.y / TILE));
    if (onGrid) return onGrid;
    const hits = this.g.things.filter((t) => {
      const l = this.looks.get(t.id);
      if (!l || t.kind === 'plot') return false;
      const x = l.body.x - l.body.pivot.x, y = l.body.y - l.body.pivot.y;
      return p.x >= x && p.y >= y && p.x < x + l.body.texture.width && p.y < y + l.body.texture.height;
    });
    return hits.sort((a, b) => b.y - a.y)[0];
  }

  // --- drawing ----------------------------------------------------------------
  private setSeason(first = false) {
    const s = calendar(this.g).season;
    if (s === this.season) return;
    this.season = s;
    this.oldGround.texture = this.ground.texture;
    if (this.art.has('ground', s)) this.ground.texture = this.art.pic('ground', s).tex;
    else { this.ground.texture = Texture.WHITE; this.ground.tint = { spring: 0x86b35c, summer: 0x79a94f, autumn: 0xa9a052, winter: 0xdfe6e8 }[s]; }
    this.ground.setSize(WORLD.w * TILE, WORLD.h * TILE);
    this.oldGround.setSize(WORLD.w * TILE, WORLD.h * TILE);
    this.ground.alpha = first ? 1 : 0;
  }

  private frame(a: Anim, seconds: number): Pic {
    return a.pics[Math.floor((seconds * 1000) / a.ms) % a.pics.length];
  }

  /** Sunlight on the lake. In winter it is frozen. */
  private glitter(dt: number) {
    const spots = this.art.spots.water ?? [];
    if (!this.art.has('glint') || !spots.length) return;
    while (this.glints.length < 7) { const body = new Sprite(); this.flat.addChild(body); this.glints.push({ body, t: -Math.random() * 2 }); }
    const a = this.art.anim('glint'), life = (a.pics.length * a.ms) / 1000;
    for (const q of this.glints) {
      if (q.t < 0 || q.t >= life) {
        if (q.t >= life) q.t = -Math.random() * 3;
        const [x, y] = spots[Math.floor(Math.random() * spots.length)];
        q.body.position.set(x, y);
      }
      q.t += dt;
      q.body.visible = this.season !== 'winter' && q.t >= 0 && q.t < life;
      if (q.body.visible) put(q.body, this.frame(a, q.t));
    }
  }

  /** Chimney smoke, butterflies, falling leaves and snow. Only for looks. */
  private weather(dt: number) {
    const house = this.g.things.find((t) => t.kind === 'house');
    if (house && (this.smokeIn -= dt) < 0 && this.art.has('fx.smoke')) {
      this.smokeIn = 1.1;
      const s = sizeOf('house'), [dx, dy] = this.art.spots['house.smoke']?.[0] ?? [0, -100];
      const body = new Sprite();
      this.fly(body, (house.x + s.w / 2) * TILE + dx, (house.y + s.h) * TILE + dy, 3, 26, this.art.anim('fx.smoke'));
    }
    const [kind, want] = ({ spring: ['butterfly.yellow', 4], summer: ['butterfly.white', 6], autumn: ['fx.leaf', 12], winter: ['fx.snow.0', 60] } as Record<string, [string, number]>)[this.season];
    if (!this.art.has(kind)) return;
    const W = WORLD.w * TILE, H = WORLD.h * TILE, flutter = kind.startsWith('butterfly');
    this.bits = this.bits.filter((b) => { if (b.kind !== kind) b.body.destroy(); return b.kind === kind; });
    while (this.bits.length < want) {
      const body = new Sprite();
      this.fx.addChild(body);
      this.bits.push({ body, kind, x: Math.random() * W, y: Math.random() * H, vx: flutter ? 12 : 8, vy: flutter ? 0 : kind === 'fx.leaf' ? 16 : 22, t: Math.random() * 9 });
    }
    for (const [i, b] of this.bits.entries()) {
      b.t += dt;
      if (flutter && Math.random() < dt) { const a = Math.random() * 6.28; b.vx = Math.cos(a) * 18; b.vy = Math.sin(a) * 12; }
      b.x = (b.x + (b.vx + Math.sin(b.t * 2 + i) * 8) * dt + W) % W;
      b.y = (b.y + (b.vy + (flutter ? Math.sin(b.t * 5) * 10 : 0)) * dt + H) % H;
      const name = kind === 'butterfly.white' && i % 2 ? 'butterfly.blue' : kind;
      put(b.body, this.frame(this.art.anim(name), b.t));
      b.body.position.set(Math.round(b.x), Math.round(b.y));
    }
  }

  private syncThings() {
    const alive = new Set<number>();
    for (const t of this.g.things) {
      alive.add(t.id);
      let l = this.looks.get(t.id);
      if (!l) {
        l = { body: new Sprite() };
        this.things.addChild(l.body);
        if (t.kind === 'plot') { l.soil = new Sprite(); this.flat.addChild(l.soil); }
        else if (this.art.has(`${t.kind}.shadow`, this.season)) { l.shadow = new Sprite(); this.shadows.addChild(l.shadow); }
        this.looks.set(t.id, l);
      }
      const s = sizeOf(t.kind), x = (t.x + s.w / 2) * TILE, y = (t.y + s.h) * TILE;
      const lifted = this.ghost?.id === t.id;
      l.body.position.set(x, y);
      l.body.scale.x = 1;
      l.body.zIndex = y - (t.kind === 'plot' ? 10 : 1);
      l.body.alpha = lifted ? 0.25 : 1;
      if (t.kind === 'plot') {
        put(l.soil!, this.art.pic(t.crop?.watered ? 'soil.wet' : 'soil.dry', this.season));
        // Ground tiles are anchored in their top left corner.
        l.soil!.pivot.set(0); l.soil!.position.set(t.x * TILE, t.y * TILE);
        l.body.visible = !!t.crop;
        if (t.crop) {
          const c = t.crop, stage = c.left <= 0 ? 4 : Math.min(3, Math.floor((1 - c.left / c.total) * 4));
          const crop = `crop.${c.kind}.${stage}`;
          put(l.body, this.art.has(`${crop}.sway`) ? this.frame(this.art.anim(`${crop}.sway`), this.clock + t.x * 0.23) : this.art.pic(crop));
        }
      } else {
        if (t.kind === 'cart' && this.g.cart) { this.driveCart(l, x, y); continue; }
        const full = t.kind === 'cart' && !this.g.cart && Object.values(this.g.stock).some((n) => n > 0) && this.art.has('cart.full');
        const moving = { laundry: 'laundry.sway', flagpole: 'flag.wave', appletree: 'appletree.wind' }[t.kind];
        const live = moving && (t.kind !== 'appletree' || this.season === 'summer') && this.art.has(moving);
        put(l.body, live ? this.frame(this.art.anim(moving, this.season), this.clock + t.x) : this.art.pic(full ? 'cart.full' : t.kind, this.season));
        if (l.shadow) { put(l.shadow, this.art.pic(`${t.kind}.shadow`, this.season)); l.shadow.position.set(x, y); }
      }
    }
    for (const [id, l] of this.looks) if (!alive.has(id)) { l.body.destroy(); l.soil?.destroy(); l.shadow?.destroy(); this.looks.delete(id); }
  }

  /** The cart rolls down the road out of the picture and comes back. */
  private driveCart(l: Look, x: number, y: number) {
    const left = this.g.cart!.left, away = left > CART_SECONDS / 2;
    const k = Math.min(1, (away ? CART_SECONDS - left : left) / (CART_SECONDS / 2 - 0.4));
    const e = k * k;
    put(l.body, this.frame(this.art.anim('cart.horse.walk', this.season), this.clock));
    l.body.scale.x = away ? 1 : -1;
    l.body.position.set(Math.round(x + e * 110), Math.round(y + e * 190));
    l.body.zIndex = l.body.y;
    if (l.shadow) { put(l.shadow, this.art.pic('cart.horse.shadow', this.season)); l.shadow.position.copyFrom(l.body.position); }
  }

  private syncHens(dt: number) {
    for (const a of this.g.animals) {
      const kind = ANIMALS[a.kind];
      const home = this.g.things.find((t) => t.kind === kind?.home);
      if (!home) continue;
      const s = sizeOf(home.kind);
      let h = this.hens.get(a.id);
      if (!h) {
        const x = (home.x + s.w / 2) * TILE, y = (home.y + s.h) * TILE + 8;
        h = { body: new Sprite(), shadow: new Sprite(), x, y, tx: x, ty: y, wait: 0, left: false, act: 'idle', t: 0 };
        put(h.shadow, this.art.pic('hen.shadow'));
        this.shadows.addChild(h.shadow);
        this.things.addChild(h.body);
        this.hens.set(a.id, h);
      }
      h.t += dt;
      const dx = h.tx - h.x, dy = h.ty - h.y, d = Math.hypot(dx, dy);
      if (d > 1) {
        const v = Math.min(d, (d > 120 ? 90 : 16) * dt);
        h.x += (dx / d) * v; h.y += (dy / d) * v;
        if (Math.abs(dx) > 1) h.left = dx < 0;
        h.act = 'walk';
      } else if (h.wait > 0) h.wait -= dt;
      else {
        h.act = Math.random() < 0.55 ? 'peck' : 'idle';
        h.wait = 1.5 + Math.random() * 3;
        if (Math.random() < 0.6) {
          // Hens keep to the yard in front of their house.
          const px = home.x - 1 + Math.random() * (s.w + 3), py = home.y + s.h + 0.3 + Math.random() * 3;
          const on = thingAt(this.g, Math.floor(px), Math.floor(py));
          if (!on) { h.tx = px * TILE; h.ty = py * TILE; }
        }
      }
      const anim = this.art.anim(`hen.${a.colour}.${h.act}`);
      put(h.body, this.frame(anim, h.t));
      h.body.scale.x = h.left ? -1 : 1;
      h.body.position.set(Math.round(h.x), Math.round(h.y));
      h.shadow.position.copyFrom(h.body.position);
      h.body.zIndex = h.y;
    }
    for (const [id, h] of this.hens) if (!this.g.animals.some((a) => a.id === id)) { h.body.destroy(); h.shadow.destroy(); this.hens.delete(id); }
  }

  private syncFarmer() {
    const f = this.farmer, look = this.g.farmer.look;
    const side = f.facing === 'left' || f.facing === 'right';
    const names = [`farmer.${look}.${f.action}.${f.facing}`, ...(side ? [`farmer.${look}.${f.action}.right`] : []), `farmer.${look}.${f.action}`, `farmer.${look}.idle.${f.facing}`, `farmer.${look}.idle.right`, `farmer.${look}.idle.down`];
    const name = names.find((n) => this.art.has(n, this.season)) ?? `farmer.${look}.idle.down`;
    const anim = this.art.anim(name, this.season);
    put(this.farmerBody, this.frame(anim, this.clock));
    this.farmerBody.scale.x = f.facing === 'left' && !name.endsWith('.left') ? -1 : 1;
    const x = (f.x + 0.5) * TILE, y = (f.y + 0.8) * TILE;
    this.farmerBody.position.set(Math.round(x), Math.round(y));
    // A crop is one tall picture, so inside a field the farmer is drawn on top of it.
    const field = thingAt(this.g, Math.floor(f.x + 0.5), Math.floor(f.y + 0.8));
    this.farmerBody.zIndex = field?.kind === 'plot' ? Math.max(y, (field.y + 2) * TILE) : y;
    put(this.farmerShadow, this.art.pic('farmer.shadow'));
    this.farmerShadow.position.set(Math.round(x), Math.round(y));
  }

  private bubble(id: number, icon: string | null, x: number, y: number) {
    let b = this.bubbleOf.get(id);
    if (b && b.key !== icon) { b.destroy({ children: true }); this.bubbleOf.delete(id); b = undefined; }
    if (!icon) return;
    if (!b) {
      b = new Container() as Container & { key?: string };
      b.key = icon;
      const back = new Graphics().roundRect(-15, -31, 30, 28, 4).fill(0x3b2430).roundRect(-14, -30, 28, 26, 3).fill(0xfbf0d9).poly([-4, -4, 4, -4, 0, 1]).fill(0xfbf0d9);
      const s = new Sprite(this.art.pic(icon).tex);
      s.position.set(-Math.round(s.width / 2), -17 - Math.round(s.height / 2));
      b.addChild(back, s);
      this.bubbles.addChild(b);
      this.bubbleOf.set(id, b);
    }
    b.position.set(x, y + Math.round(Math.sin(this.clock * 3) * 1.5));
  }

  private syncBubbles() {
    for (const t of this.g.things) {
      if (t.kind !== 'henhouse') continue;
      const mine = this.g.animals.filter((a) => ANIMALS[a.kind]?.home === t.kind);
      const egg = mine.some((a) => a.left === 0), hungry = mine.some((a) => a.left === null);
      const s = sizeOf(t.kind), l = this.looks.get(t.id);
      this.bubble(t.id, egg ? 'icon.egg' : hungry ? 'icon.wheat' : null, (t.x + s.w / 2) * TILE, (l ? l.body.y - l.body.pivot.y : t.y * TILE) + 6);
    }
  }

  private drawMarks() {
    this.marks.clear();
    for (const id of this.farmer.queue) {
      const t = this.g.things.find((q) => q.id === id);
      if (!t) continue;
      const s = sizeOf(t.kind), x = t.x * TILE, y = t.y * TILE, w = s.w * TILE, h = s.h * TILE;
      for (const [cx, cy, dx, dy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]])
        this.marks.rect(dx > 0 ? cx : cx - 8, dy > 0 ? cy : cy - 2, 8, 2).rect(dx > 0 ? cx : cx - 2, dy > 0 ? cy : cy - 8, 2, 8);
    }
    this.marks.fill({ color: 0xfff6dc, alpha: 0.95 });
  }

  private drawGhost() {
    const q = this.ghost;
    this.overlay.visible = !!q;
    if (!q) return;
    const s = sizeOf(q.kind), ok = placeProblem(this.g, q.kind, q.x, q.y, q.id) === null;
    const g = this.ghostGrid.clear();
    for (let y = q.y - 2; y < q.y + s.h + 2; y++) for (let x = q.x - 2; x < q.x + s.w + 2; x++) g.rect(x * TILE + 0.5, y * TILE + 0.5, TILE - 1, TILE - 1);
    g.stroke({ width: 1, color: 0xffffff, alpha: 0.35 });
    g.rect(q.x * TILE, q.y * TILE, s.w * TILE, s.h * TILE).fill({ color: ok ? 0x7be05a : 0xe0402e, alpha: 0.5 });
    put(this.ghostSprite, this.art.pic(q.kind === 'plot' ? 'soil.dry' : q.kind, this.season));
    if (q.kind === 'plot') { this.ghostSprite.pivot.set(0); this.ghostSprite.position.set(q.x * TILE, q.y * TILE); }
    else this.ghostSprite.position.set((q.x + s.w / 2) * TILE, (q.y + s.h) * TILE);
    this.ghostSprite.alpha = 0.85;
    this.ghostSprite.tint = ok ? 0xffffff : 0xff9c90;
  }

  // --- small effects --------------------------------------------------------------
  /** Icons that rise from a thing, for example harvested wheat. */
  burst(icon: string, count: number, x: number, y: number) {
    for (let i = 0; i < Math.min(count, 6); i++) {
      const s = new Sprite(this.art.pic(icon).tex);
      s.anchor.set(0.5); s.scale.set(0.8);
      this.fly(s, x + (i - (Math.min(count, 6) - 1) / 2) * 12, y, 0.9 + i * 0.08, 34);
    }
  }
  drops(x: number, y: number, colour: number) {
    for (let i = 0; i < 10; i++) this.fly(new Graphics().rect(0, 0, 2, 3).fill(colour), x + (Math.random() - 0.5) * 40, y - 24 + Math.random() * 10, 0.3 + Math.random() * 0.3, -18);
  }
  private fly(node: Container, x: number, y: number, life: number, rise: number, anim?: Anim) {
    this.fx.addChild(node); node.position.set(x, y);
    this.flies.push({ node, x, y, t: 0, life, rise, anim });
  }
  center(id: number): Point {
    const t = this.g.things.find((q) => q.id === id);
    if (!t) return { x: 0, y: 0 };
    const s = sizeOf(t.kind);
    return { x: (t.x + s.w / 2) * TILE, y: (t.y + s.h / 2) * TILE };
  }

  update(dt: number) {
    this.clock += dt;
    this.setSeason();
    if (this.ground.alpha < 1) this.ground.alpha = Math.min(1, this.ground.alpha + dt / 2);
    this.placeCamera();
    this.glitter(dt);
    this.weather(dt);
    this.syncThings();
    this.syncHens(dt);
    this.syncFarmer();
    this.syncBubbles();
    this.drawMarks();
    this.drawGhost();
    this.flies = this.flies.filter((f) => {
      f.t += dt;
      const k = f.t / f.life;
      if (k >= 1) { f.node.destroy(); return false; }
      if (f.anim) put(f.node as Sprite, f.anim.pics[Math.min(f.anim.pics.length - 1, Math.floor(k * f.anim.pics.length))]);
      f.node.y = f.y - f.rise * k; f.node.alpha = Math.min(1, (1 - k) * 2.5);
      return true;
    });
  }
}
