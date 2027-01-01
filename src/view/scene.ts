import { Application, Container, Graphics, Sprite, Texture } from 'pixi.js';
import { ANIMALS, APPLES, bearsApples, DECOR, GOODS, GRAZING, MILL, OVEN, SPRINKLER, SPRINKLER_SEEN, WORLD, homeOf, isPet, isWild, onPath } from '../data/balance';
import { applesReady, foxAt, calendar, has, nibbled, storming, fieldsRest, thirsty, withered, foldCalls, grazerOf, hasFeeder, hasMilker, hearts, homeCalls, houseStep, isShorn, mealsLeft, millCalls, oneRound, ovenCalls, room, roundsLeft, sownNext, specialDays, stallCalls, troughCalls, troughOf, wishReady } from '../core/rules';
import { cutOff, inYard, placeProblem, sizeOf, thingAt, type Point } from '../core/grid';
import type { Animal, GameState, Thing } from '../core/state';
import { ageOf, animalPicture, decorPicture, pictureOf, shadowOf, type Anim, type Art, type Pic } from './art';
import { Birds } from './birds';
import { Bond, type Friend } from './bond';
import type { Crew } from './farmer';
import { Fox } from './fox';
import { BALES, Harvester } from './harvester';
import { Neighbours, type Visitor } from './neighbours';
import { Outfit, parkSpot, type Pose } from './outfit';

export const TILE = 24;
const MAX_ZOOM = 10;
/** When a wish is handed over: the part of the work in which it goes from one basket to the other. */
const HANDS = [0.3, 0.6];
/** Pictures of the trough, by the rounds of food that are left. */
const TROUGH = ['trough', 'trough.1', 'trough.2', 'trough.3', 'trough.full'], WITH_FEEDER = TROUGH.map((n) => n.replace('trough', 'feeder'));
/** Seconds that a hen stands at the trough. */
const EATS = 6;
/** Where the storm makes a hole: parts of the width and the height of the picture. */
const HOLE: Record<string, [number, number]> = { henhouse: [0.3, 0.3], sheepfold: [0.3, 0.3], cowshed: [0.3, 0.3], stall: [0.4, 0.2], mill: [0.5, 0.2], bakery: [0.35, 0.35], 'henhouse.3': [0.3, 0.5], 'sheepfold.3': [0.25, 0.4], 'cowshed.3': [0.43, 0.42] };
/** Where the fox works a board loose, seen from the middle of the front of the henhouse, for each step. */
const BOARD: [number, number][] = [[15, -1], [7, -1], [9, -1]];
/** Seconds until one can see that a plant is thirsty. */
const DROOPS = 4;
/** Where the hens stand, seen from the middle of the front of the trough. Those on the left half look to the right. */
const AT_TROUGH = [[-29, -2], [29, -2], [-13, 6], [13, 6], [-24, 7], [24, 7], [-10, -14], [10, -14], [-24, -13], [24, -13]];
/** With the feeder there is no room behind the middle. */
const BESIDE_FEEDER: Record<number, [number, number]> = { 6: [-34, -9], 7: [34, -9] };

/** What the bubble over the sheepfold or the cowshed asks for. */
const foldIcon = (g: GameState, t: Thing) => { const call = foldCalls(g, t), k = grazerOf(t); return call && GOODS[call === 'goods' ? k.good : k.feed].icon; };
/** Those who walk on the meadow and eat grass. The others stay in the yard. */
const onMeadow = (kind: string) => kind === 'ram' || !!ANIMALS[kind]?.grazes;
/** The names of the small ones in BODY. */
const SMALL: Record<string, string> = { hen: 'chick', sheep: 'lamb', cow: 'calf' };
const WORDS: Record<string, string> = { hen: 'cluck', cow: 'moo', cat: 'meow', dog: 'woof', horse: 'neigh' };
/** How long the cows jump for joy when they come out in spring, in seconds. */
const JOY = 9;
/** Where a finger finds an animal: the middle of its body above its feet, and how far around it. Its head is so high up. */
const BODY: Record<string, { up: number; reach: number; head: number }> = {
  hen: { up: 7, reach: 13, head: 14 }, chick: { up: 4, reach: 13, head: 10 }, cock: { up: 12, reach: 13, head: 20 },
  sheep: { up: 13, reach: 18, head: 26 }, lamb: { up: 9, reach: 13, head: 18 }, ram: { up: 14, reach: 19, head: 28 },
  cow: { up: 18, reach: 26, head: 38 }, calf: { up: 13, reach: 15, head: 26 },
  cat: { up: 9, reach: 14, head: 21 }, dog: { up: 11, reach: 15, head: 26 },
};
/** Sheep walk so far from their house to find grass, in squares, and stay so near in winter. */
const PASTURE = 6.5, WINTER_YARD = 3;

interface Look { body: Sprite; /** The hole in the roof and what lies on the ground after a storm. */ damage?: Sprite[]; /** The board that the fox has worked loose. */ board?: Sprite; shadow?: Sprite; soil?: Sprite; /** Goods on the stall, and its box. Or the sails and the sacks of the mill, or the fire, the flour and what is ready at the bakehouse, or the manger. */ wares?: Sprite[]; /** Seconds until the next smoke of the bakehouse. */ smokeIn?: number; /** How far the sails have turned, in pictures, and how fast. */ sails?: { at: number; speed: number } }
interface HenLook { body: Sprite; shadow: Sprite; x: number; y: number; tx: number; ty: number; wait: number; left: boolean; act: string; t: number; young: boolean; kind: string; shorn: boolean; /** Where she was a moment ago, for fingers that come a little late. */ was: Point; /** Seconds she goes on eating from the trough, and her place there. */ eats?: { left: number; place: number }; /** Seconds she still jumps for joy. */ joy?: number }
interface Fly { node: Container; x: number; y: number; t: number; life: number; rise: number; along: number; anim?: Anim }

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
  /** Dark clouds over the farm. */
  private clouds = new Graphics();
  private overlay = new Container();
  private fx = new Container();
  private looks = new Map<number, Look>();
  private hens = new Map<number, HenLook>();
  /** One for each hen that sits on eggs: the straw behind her and in front of her. */
  private nests = new Map<number, { back: Sprite; front: Sprite }>();
  /** Sold animals that walk home with the neighbour. */
  private leaving = new Map<number, { look: HenLook; picture: string }>();
  private bubbleOf = new Map<number, Container & { key?: string }>();
  /** Bales of straw on the meadow at the harvest market. Only for looks: the farmer walks past and it moves out of the way. */
  private decor = { body: new Sprite(), shadow: new Sprite() };
  private girls: { body: Sprite; shadow: Sprite }[];
  private fox = { body: new Sprite(), shadow: new Sprite(), t: 0, act: '' };
  readonly reynard: Fox;
  readonly harvester: Harvester;
  private machine = { body: new Sprite(), shadow: new Sprite(), chaffIn: 0 };
  private birds = new Birds();
  private birdPics = new Map<number, Sprite>();
  private flies: Fly[] = [];
  private bits: { body: Sprite; x: number; y: number; vx: number; vy: number; t: number; kind: string }[] = [];
  readonly outfit: Outfit;
  readonly neighbours: Neighbours;
  /** What goes from one basket to the other when a wish is handed over. */
  private gift = new Sprite();
  readonly bond: Bond;
  /** Called once each time a hen clucks at a girl, with her place in the world. */
  cluck: ((kind: string, x: number, y: number) => void) | null = null;
  private visitors: { body: Sprite; shadow: Sprite; bike: Sprite; bikeShadow: Sprite }[] = [];
  /** The girls are loading the cart, so the horse may come. */
  loading = false;
  private horse = { body: new Sprite(), shadow: new Sprite(), hay: new Sprite(), driver: new Sprite(), reins: new Graphics() };
  private dustIn = 0;
  private smokeIn = 0;
  private chipsIn = 0;
  private glints: { body: Sprite; t: number }[] = [];
  private clock = 0;
  /** How much wheat the picture of the trough shows. */
  private grainShown = 0;
  private season = '';
  /** Device pixels per art pixel. Always whole when the fingers are up, so the pixels stay square. */
  zoom = 4;
  camX = 0; camY = 0;
  ghost: { kind: string; level?: number; x: number; y: number; id?: number } | null = null;
  /** The thing whose sign is open. */
  picked: number | null = null;
  /** Pictures of the seeds on the fields that are going to be sown. */
  private seedPics: Sprite[] = [];
  private ghostSprite = new Sprite();
  private ghostGrid = new Graphics();

  constructor(private app: Application, private art: Art, private g: GameState, private crew: Crew) {
    app.stage.addChild(this.world);
    this.overlay.addChild(this.ghostGrid, this.ghostSprite);
    this.world.addChild(this.oldGround, this.ground, this.flat, this.marks, this.shadows, this.things, this.clouds, this.overlay, this.bubbles, this.fx);
    this.girls = crew.girls.map(() => ({ body: new Sprite(), shadow: new Sprite() }));
    for (const q of [...this.girls, this.fox, this.machine]) { this.shadows.addChild(q.shadow); this.things.addChild(q.body); }
    this.shadows.addChild(this.decor.shadow);
    this.things.addChild(this.decor.body);
    this.outfit = new Outfit(g);
    this.outfit.greets = (close, left) => {
      const { x, y } = this.outfit.horse;
      this.speak({ kind: 'horse', x, y, left }, 4, 46);
      if (close) this.burst('icon.heart', 1, x, y - 46);
    };
    this.neighbours = new Neighbours(g);
    crew.host = {
      meet: (t) => { const v = this.neighbours.invite(t); return v && { at: v.beside, facing: v.way[0].x > v.beside.x ? 'right' : 'left' }; },
      arrived: (id) => this.neighbours.arrived(id),
      thank: (id) => { const v = this.neighbours.thank(id); if (v) this.burst('icon.heart', 2, (v.x + 0.5) * TILE, (v.y + 0.8) * TILE - 46); },
    };
    this.gift.anchor.set(0.5);
    this.bubbles.addChild(this.gift);
    this.reynard = new Fox(g);
    this.harvester = new Harvester(g);
    this.bond = new Bond(g, (p) => !this.thingAt({ x: (p.x + 0.5) * TILE, y: (p.y + 0.5) * TILE }), (id) => this.says(id), (id) => { const h = this.hens.get(id)!; this.burst('icon.heart', 1, h.x, h.y - this.bodyOf(h).head); });
    this.shadows.addChild(this.horse.shadow);
    this.things.addChild(this.horse.hay, this.horse.body, this.horse.driver, this.horse.reins);
    const dpr = window.devicePixelRatio || 1;
    this.zoom = this.fit(Math.round((Math.min(innerWidth / 640, innerHeight / 400)) * dpr));
    this.camX = 17 * TILE; this.camY = 10.85 * TILE;
    this.clouds.rect(0, 0, WORLD.w * TILE, WORLD.h * TILE).fill(0x1b2338);
    this.clouds.alpha = 0;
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

  private bodyOf(h: HenLook) { return BODY[h.young ? SMALL[h.kind] ?? h.kind : h.kind]; }

  // --- what is under the finger ---------------------------------------------
  henAt(p: Point): Animal | undefined {
    // The speech bubble belongs to the hen under it.
    for (const a of this.g.animals) { const b = this.bubbleOf.get(a.id); if (b && this.inBubble(b, p)) return a; }
    let best: Animal | undefined, d = 1;
    for (const a of this.g.animals) {
      const h = this.hens.get(a.id);
      if (!h) continue;
      const { up: high, reach } = this.bodyOf(h), up = p.y + high;
      const q = Math.min(Math.hypot(h.x - p.x, h.y - up), this.bond.busy(a.id) || isPet(a.kind) ? Math.hypot(h.was.x - p.x, h.was.y - up) : Infinity) / reach;
      if (q < d) { d = q; best = a; }
    }
    return best ?? (this.onHorse(p) ? this.g.horse : undefined);
  }
  /** The horse is large, so what has a job comes first: the cart, a field behind her and the speech bubbles. */
  private onHorse(p: Point): boolean {
    const { mode, horse: h } = this.outfit;
    if ((mode !== 'free' && mode !== 'coming') || ((h.x - p.x) / 36) ** 2 + ((h.y - 24 - p.y) / 30) ** 2 > 1) return false;
    const t = this.thingAt(p);
    return !t || (!!DECOR[t.kind] && (t.y + sizeOf(t.kind, t.level).h) * TILE < h.y);
  }
  /** The trough itself or the speech bubble over it. */
  troughAt(p: Point): boolean {
    const t = troughOf(this.g), b = t && this.bubbleOf.get(t.id);
    return !!t && ((b && this.inBubble(b, p)) || thingAt(this.g, Math.floor(p.x / TILE), Math.floor(p.y / TILE)) === t);
  }
  private placeAt(i: number) { return (hasFeeder(this.g) && BESIDE_FEEDER[i]) || AT_TROUGH[i]; }
  /** These hens walk to the trough and eat. Those who sit or are with the girls have had their share anyway. */
  eat(ids: number[]) {
    const t = troughOf(this.g);
    if (!t || !inYard(this.g, t.x, t.y)) return;
    ids.forEach((id, i) => { const h = this.hens.get(id); if (h) h.eats = { left: EATS, place: i % AT_TROUGH.length }; });
  }
  private inBubble(b: Container, p: Point) { return Math.abs(p.x - b.x) < 17 && p.y > b.y - 34 && p.y < b.y + 2; }
  /** Looks at the drawn building too, so a tap on the roof counts. */
  thingAt(p: Point): Thing | undefined {
    // The speech bubble belongs to the thing under it.
    for (const [id, b] of this.bubbleOf) if (this.inBubble(b, p)) return this.g.things.find((t) => t.id === id);
    const onGrid = thingAt(this.g, Math.floor(p.x / TILE), Math.floor(p.y / TILE));
    if (onGrid) return onGrid;
    const hits = this.g.things.filter((t) => {
      const l = this.looks.get(t.id);
      if (!l || t.kind === 'plot' || t.away) return false;
      const x = l.body.x - l.body.pivot.x, y = l.body.y - l.body.pivot.y;
      return p.x >= x && p.y >= y && p.x < x + l.body.texture.width && p.y < y + l.body.texture.height;
    });
    // A tall decoration in front of a house does not take its taps.
    return hits.sort((a, b) => Number(!!DECOR[a.kind]) - Number(!!DECOR[b.kind]) || b.y - a.y)[0];
  }

  /** The part of the screen that a thing takes, with its roof. */
  boxOf(id: number): { x0: number; y0: number; x1: number; y1: number } {
    const t = this.g.things.find((q) => q.id === id)!, s = sizeOf(t.kind, t.level), l = this.looks.get(id);
    const a = { x: t.x * TILE, y: t.y * TILE }, b = { x: (t.x + s.w) * TILE, y: (t.y + s.h) * TILE };
    if (l && t.kind !== 'plot') a.y = Math.min(a.y, l.body.y - l.body.pivot.y);
    const p = this.toScreen(a.x, a.y), q = this.toScreen(b.x, b.y);
    return { x0: p.x, y0: p.y, x1: q.x, y1: q.y };
  }

  // --- drawing ----------------------------------------------------------------
  private setSeason(first = false) {
    const s = calendar(this.g).season;
    if (s === this.season) return;
    this.season = s;
    this.oldGround.texture = this.ground.texture;
    // The cows have longed for the grass all winter.
    if (!first && s === 'spring') for (const h of this.hens.values()) if (h.kind === 'cow') { h.joy = JOY + Math.random() * 3; h.wait = Math.random(); }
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
    const storm = storming(this.g);
    this.clouds.alpha = Math.max(0, Math.min(0.42, this.clouds.alpha + (storm ? dt : -dt) * 0.2));
    const [kind, want] = storm ? ['fx.rain', 260] as const : ({ spring: ['butterfly.yellow', 4], summer: ['butterfly.white', 6], autumn: ['fx.leaf', 12], winter: ['fx.snow.0', 60] } as Record<string, [string, number]>)[this.season];
    if (!this.art.has(kind)) return;
    const rain = kind === 'fx.rain';
    const W = WORLD.w * TILE, H = WORLD.h * TILE, flutter = kind.startsWith('butterfly');
    this.bits = this.bits.filter((b) => { if (b.kind !== kind) b.body.destroy(); return b.kind === kind; });
    while (this.bits.length < want) {
      const body = new Sprite();
      this.fx.addChild(body);
      this.bits.push({ body, kind, x: Math.random() * W, y: Math.random() * H, vx: rain ? -110 : flutter ? 12 : 8, vy: rain ? 420 : flutter ? 0 : kind === 'fx.leaf' ? 16 : 22, t: Math.random() * 9 });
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

  /** The grain sinks when the hens have eaten, not when they are still on their way. */
  private grain(dt: number) {
    const feed = troughOf(this.g)?.feed ?? 0;
    this.grainShown = Math.max(feed, this.grainShown - (dt * oneRound(this.g)) / EATS);
  }

  /** Where the fences stand, to see which pieces join. The one that is being moved is left out. */
  private fences = new Set<string>();

  private syncThings(dt: number) {
    this.fences.clear();
    for (const t of this.g.things) if (DECOR[t.kind]?.joins && t.id !== this.ghost?.id) this.fences.add(`${t.kind} ${t.x} ${t.y}`);
    const alive = new Set<number>();
    for (const t of this.g.things) {
      alive.add(t.id);
      let l = this.looks.get(t.id);
      if (!l) {
        l = { body: new Sprite() };
        this.things.addChild(l.body);
        if (t.kind === 'plot') { l.soil = new Sprite(); this.flat.addChild(l.soil); }
        else if (this.art.has(`${t.mill || t.oven ? `${t.kind}.body` : t.kind}.shadow`, this.season)) { l.shadow = new Sprite(); this.shadows.addChild(l.shadow); }
        this.looks.set(t.id, l);
      }
      const s = sizeOf(t.kind, t.level), x = (t.x + s.w / 2) * TILE, y = (t.y + s.h) * TILE;
      const lifted = this.ghost?.id === t.id;
      l.body.position.set(x, y);
      l.body.scale.x = 1;
      l.body.zIndex = y - (t.kind === 'plot' ? 10 : 1);
      l.body.alpha = lifted ? 0.25 : 1;
      if (t.kind === 'plot') {
        const own = this.drawSprinkler(l, t, dt), dry = !!t.crop?.dry && t.crop.dry > DROOPS;
        put(l.soil!, this.art.pic(t.crop?.watered || own ? 'soil.wet' : dry ? 'soil.cracked' : 'soil.dry', this.season));
        // Ground tiles are anchored in their top left corner.
        l.soil!.pivot.set(0); l.soil!.position.set(t.x * TILE, t.y * TILE);
        l.body.visible = !!t.crop;
        if (t.crop) {
          const c = t.crop, stage = c.left <= 0 ? 4 : Math.min(3, Math.floor((1 - c.left / c.total) * 4));
          const crop = `crop.${c.kind}.${stage}`;
          const poor = dry ? `${crop}.${withered(c) ? 'withered' : 'thirsty'}` : nibbled(c) ? `${crop}.nibbled` : '';
          if (poor && this.art.has(poor)) put(l.body, this.art.pic(poor));
          else put(l.body, this.art.has(`${crop}.sway`) ? this.frame(this.art.anim(`${crop}.sway`), this.clock + t.x * 0.23) : this.art.pic(crop));
        }
      } else {
        if (t.kind === 'cart') { this.drawCart(l, t); continue; }
        if (DECOR[t.kind]) { this.drawDecor(l, t); continue; }
        const bare = t.kind === 'appletree' && this.season === APPLES.season && !applesReady(this.g, t);
        const moving = { laundry: 'laundry.sway', flagpole: 'flag.wave', appletree: 'appletree.wind' }[t.kind];
        const live = moving && (t.kind !== 'appletree' || this.season === 'summer') && this.art.has(moving);
        put(l.body, live ? this.frame(this.art.anim(moving, this.season), this.clock + t.x) : this.art.pic(bare ? 'appletree.picked' : (t.kind === 'trough' ? (hasFeeder(this.g) ? WITH_FEEDER : TROUGH)[roundsLeft(this.g, this.grainShown)] : pictureOf(t.kind, t.level, !!t.building)) + (t.shop && !t.building ? '.empty' : t.mill || t.oven || (t.manger && !t.building) ? '.body' : ''), this.season));
        if (t.shop) this.drawWares(l, t);
        if (t.mill) this.drawMill(l, t, dt);
        if (t.oven) this.drawBakery(l, t, dt);
        if (t.manger) this.drawManger(l, t);
        this.drawDamage(l, t); this.drawBoard(l, t);
        if (l.shadow) { put(l.shadow, this.art.pic(`${t.mill || t.oven ? `${t.kind}.body` : t.kind === 'trough' && hasFeeder(this.g) ? 'feeder' : pictureOf(t.kind, t.level)}.shadow`, this.season)); l.shadow.position.set(x, y); }
      }
    }
    for (const [id, l] of this.looks) if (!alive.has(id)) { l.body.destroy(); l.soil?.destroy(); l.shadow?.destroy(); l.wares?.forEach((w) => w.destroy()); l.damage?.forEach((w) => w.destroy()); l.board?.destroy(); this.looks.delete(id); }
  }

  /** Some pictures are only made for the winter. */
  private decorSeason(picture: string) { return this.art.has(picture, this.season) ? this.season : 'winter'; }

  private drawDecor(l: Look, t: Thing) {
    const name = decorPicture(t.kind, t.id), season = this.decorSeason(DECOR[t.kind].joins ? `${name}.h` : name), { x, y } = l.body;
    l.body.visible = !t.away;
    if (!l.shadow) this.shadows.addChild(l.shadow = new Sprite());
    l.shadow.visible = !t.away;
    l.shadow.position.set(x, y);
    if (!DECOR[t.kind].joins) {
      // Trees sway while they have their summer leaves.
      const moving = this.art.has(`${name}.twinkle`) ? `${name}.twinkle` : season === 'summer' && this.art.has(`${name}.wind`) ? `${name}.wind` : '';
      const bare = bearsApples(t.kind) && season === APPLES.season && !applesReady(this.g, t);
      put(l.body, moving ? this.frame(this.art.anim(moving), this.clock + t.x) : this.art.pic(t.kind === 'swing' ? 'swing.frame' : bare ? `${name}.picked` : name, season));
      const shadow = [`${name}.${season}.shadow`, `${name}.shadow`, `${name}.frame.shadow`].find((s) => this.art.has(s));
      if (shadow) put(l.shadow, this.art.pic(shadow)); else l.shadow.visible = false;
      if (t.kind === 'swing') this.drawSwing(l, t);
      return;
    }
    // A fence reaches out to the pieces beside it. A post stands at ends and corners, and a piece alone lies from left to right.
    const lifted = this.ghost?.id === t.id, beside = (dx: number, dy: number) => this.fences.has(`${t.kind} ${t.x + dx} ${t.y + dy}`);
    const [w, e, n, s] = lifted ? [false, false, false, false] : [beside(-1, 0), beside(1, 0), beside(0, -1), beside(0, 1)];
    const parts = !(w || e || n || s) || (w && e && !n && !s) ? ['h'] : n && s && !w && !e ? ['v'] : [n && 'n', w && 'w', e && 'e', s && 's', this.art.has(`${name}.post`) ? 'post' : 'end'].filter((p): p is string => !!p);
    l.wares ??= [];
    while (l.wares.length < 4) { const q = new Sprite(); this.things.addChild(q); l.wares.push(q); }
    [l.body, ...l.wares].forEach((q, i) => {
      q.visible = i < parts.length;
      if (!q.visible) return;
      put(q, this.art.pic(`${name}.${parts[i]}`, season));
      q.position.set(x, y);
      // It stands in the middle of its square.
      q.zIndex = y - 9 + i * 0.01;
      q.alpha = l.body.alpha;
    });
    put(l.shadow, this.art.pic(`${name}.${(n || s) && !(w || e) ? 'v' : 'h'}.shadow`));
  }

  /** The ropes and the seat, and the girl who sits there. She is behind the frame when she swings back. */
  private drawSwing(l: Look, t: Thing) {
    const spots = this.art.spots['swing.seat'] ?? [[0, 0]], mid = (spots.length - 1) / 2, who = this.ghost?.id === t.id ? -1 : this.crew.girls.findIndex((q) => q.action === 'swing');
    if (!l.wares) { l.wares = [new Sprite(), new Sprite()]; this.things.addChild(...l.wares); }
    const [seat, girl] = l.wares, k = who < 0 ? mid : Math.round(mid + mid * Math.sin(this.clock * 2.4)), behind = k < mid ? -0.05 : 0.05;
    put(seat, this.art.pic(`swing.seat.${k}`));
    seat.position.copyFrom(l.body.position);
    seat.zIndex = l.body.zIndex + behind;
    seat.alpha = l.body.alpha;
    girl.visible = who >= 0;
    if (who < 0) return;
    const pose = k < mid - 1 ? 0 : k > mid + 1 ? 2 : 1;
    put(girl, this.art.anim(`farmer.${this.crew.girls[who].look}.swing${this.season === 'winter' ? '.winter' : ''}`).pics[pose]);
    girl.position.set(l.body.x + spots[k][0], l.body.y + spots[k][1]);
    girl.zIndex = seat.zIndex + 0.01;
  }

  /** Small birds come to the birdhouses. */
  private syncBirds(dt: number) {
    const homes = this.g.things.filter((t) => t.kind === 'birdhouse' && t.id !== this.ghost?.id).map((t) => ({ id: t.id, x: (t.x + 0.5) * TILE, y: (t.y + 1) * TILE }));
    const birds = this.birds.update(dt, homes);
    for (const [id, s] of this.birdPics) if (!birds.has(id)) { s.destroy(); this.birdPics.delete(id); }
    for (const [id, b] of birds) {
      let s = this.birdPics.get(id);
      if (!s) { this.birdPics.set(id, s = new Sprite()); this.things.addChild(s); }
      s.visible = b.stage !== 'away';
      if (!s.visible) continue;
      put(s, this.frame(this.art.anim(`bird.${b.act}`), b.t));
      s.scale.x = b.left ? -1 : 1;
      s.position.set(Math.round(b.x), Math.round(b.y));
      // In the air it is in front of everything, on the roof in front of the birdhouse.
      s.zIndex = b.act === 'fly' ? WORLD.h * TILE + 50 : b.low ? b.y : homes.find((h) => h.id === id)!.y;
    }
  }

  /** The aphids on the plants, and the sprinkler that turns on a field that was just sown or in a dry spell. True when there is one here. */
  private drawSprinkler(l: Look, t: Thing, dt: number): boolean {
    const on = !!t.crop && t.crop.left > 0 && has(this.g, SPRINKLER) && !fieldsRest(this.g) && (specialDays(this.g) === 'dry' || t.crop.left > t.crop.total * (1 - SPRINKLER_SEEN));
    const pests = !!t.crop && t.crop.pests !== undefined;
    if ((on || pests) && !l.wares) { l.wares = [new Sprite(), new Sprite()]; this.things.addChild(...l.wares); }
    if (!l.wares) return on;
    const [s, bugs] = l.wares;
    bugs.visible = pests;
    if (pests) { put(bugs, this.frame(this.art.anim('pests.crawl'), this.clock + t.x * 0.3)); bugs.position.set(l.body.x, l.body.y); bugs.zIndex = l.body.zIndex + 0.01; bugs.alpha = l.body.alpha; }
    s.visible = on;
    if (!on) return false;
    put(s, this.frame(this.art.anim('sprinkler.turn'), this.clock + t.x * 0.13));
    s.position.set((t.x + 1) * TILE, (t.y + 2) * TILE - 12);
    s.zIndex = (t.y + 2) * TILE - 9;
    s.alpha = l.body.alpha;
    if (Math.random() < dt * 2) this.drops((t.x + 0.4 + Math.random() * 1.2) * TILE, (t.y + 1.6) * TILE, 0x9fd4ec);
    return on;
  }

  private drawBoard(l: Look, t: Thing) {
    if (!t.loose) { l.board?.destroy(); l.board = undefined; return; }
    if (!l.board) this.things.addChild(l.board = new Sprite());
    const [x, y] = BOARD[(t.level ?? 1) - 1] ?? BOARD[0];
    put(l.board, this.art.pic('damage.board'));
    l.board.position.set(l.body.x + x, l.body.y + y);
    l.board.zIndex = l.body.zIndex + 0.05;
    l.board.alpha = l.body.alpha;
  }

  private syncFox(dt: number) {
    if (!this.art.has('fox.sit')) return;
    const f = this.reynard, { body, shadow } = this.fox;
    f.update(dt, foxAt(this.g), this.crew.girls);
    body.visible = shadow.visible = f.stage !== 'away';
    if (!body.visible) return;
    if (this.fox.act !== f.act) { this.fox.act = f.act; this.fox.t = 0; }
    put(body, this.frame(this.art.anim(`fox.${f.act}`), this.fox.t += dt));
    put(shadow, this.art.pic('fox.shadow'));
    body.scale.x = f.left ? -1 : 1;
    body.position.set(Math.round((f.x + 0.5) * TILE), Math.round((f.y + 0.8) * TILE));
    shadow.position.copyFrom(body.position);
    body.zIndex = body.y + 0.1;
    body.alpha = shadow.alpha = f.shown;
  }
  /** The harvester drives over the fields, and chaff flies out behind it. */
  private syncHarvester(dt: number) {
    const m = this.harvester, { body, shadow } = this.machine;
    m.update(dt);
    body.visible = shadow.visible = m.here;
    if (!m.here) return;
    put(body, m.drives ? this.frame(this.art.anim('harvester.drive'), this.clock) : this.art.pic('harvester'));
    put(shadow, this.art.pic('harvester.shadow'));
    body.scale.x = m.left ? -1 : 1;
    // Like the girls it is drawn on top of the plants among which it stands. A thumping motor makes it shake a little.
    body.position.set(Math.round(m.x), Math.round(m.y) - (m.drives && this.clock % 0.24 < 0.12 ? 1 : 0));
    shadow.position.set(Math.round(m.x), Math.round(m.y));
    const field = thingAt(this.g, Math.floor(m.x / TILE), Math.floor((m.y - 2) / TILE));
    body.zIndex = field?.kind === 'plot' ? Math.max(m.y, (field.y + 2) * TILE) : m.y;
    if (!m.cuts || (this.machine.chaffIn -= dt) > 0) return;
    this.machine.chaffIn = 0.09;
    const back = m.left ? 1 : -1;
    this.fly(new Graphics().rect(0, 0, 3, 1).fill(Math.random() < 0.5 ? 0xf0d58a : 0xd9a441), m.x + back * 30, m.y - 14 - Math.random() * 8, 0.5 + Math.random() * 0.4, -12, undefined, back * (6 + Math.random() * 12));
  }
  /** Grain runs out of the feeder into the trough. */
  pour() {
    const t = troughOf(this.g);
    if (!t) return;
    const x = (t.x + sizeOf(t.kind).w / 2) * TILE, y = (t.y + 1) * TILE;
    for (let i = 0; i < 26; i++) this.fly(new Graphics().rect(0, 0, 2, 2).fill(i % 3 ? 0xf0c75a : 0xfbe6a0), x - 2 + Math.random() * 3, y - 21, 0.5 + i * 0.05, -9, undefined, (Math.random() - 0.5) * 22);
  }
  /** A tap on the fox. */
  tapFox(p: Point): boolean {
    const { body } = this.fox;
    if (this.reynard.stage !== 'here' || Math.abs(p.x - body.x) > 18 || p.y > body.y + 6 || p.y < body.y - 28) return false;
    this.reynard.startle(foxAt(this.g), this.crew.girls);
    return true;
  }
  /** All the hens flap. */
  scare() { for (const [id, h] of this.hens) if (h.kind === 'hen' && !h.young && h.act !== 'sit' && h.act !== 'sleep' && !this.bond.busy(id)) { h.act = 'flap'; h.t = 0; h.wait = 1.14; h.tx = h.x; h.ty = h.y; } }

  /** The hole that the storm has made in a roof, and tiles on the ground. */
  private drawDamage(l: Look, t: Thing) {
    if (!t.damaged) { l.damage?.forEach((s) => s.destroy()); l.damage = undefined; return; }
    if (!l.damage) { l.damage = [new Sprite(), new Sprite()]; this.things.addChild(...l.damage); }
    const [hole, tiles] = l.damage, [fx, fy] = HOLE[`${t.kind}.${t.level}`] ?? HOLE[t.kind] ?? HOLE.henhouse, { body } = l;
    put(hole, this.art.pic('damage')); put(tiles, this.art.pic('damage.tiles'));
    hole.position.set(Math.round(body.x - body.pivot.x + body.texture.width * fx), Math.round(body.y - body.pivot.y + body.texture.height * fy));
    hole.zIndex = body.zIndex + 0.05;
    tiles.position.set(Math.round(body.x - body.texture.width * 0.22), body.y + 7);
    tiles.zIndex = body.y + 5;
    hole.alpha = tiles.alpha = body.alpha;
  }

  /** What lies on the counter now, and the coins in the box. */
  private drawWares(l: Look, t: Thing) {
    const places = this.art.spots[`${pictureOf(t.kind, t.level)}.wares`] ?? [], { shelves, goods, box } = t.shop!;
    l.wares ??= [];
    while (l.wares.length < places.length) { const s = new Sprite(); this.things.addChild(s); l.wares.push(s); }
    const lie = [...shelves, ...Object.keys(goods).filter((k) => !shelves.includes(k))], full = houseStep(t)!.room;
    l.wares.forEach((s, i) => {
      const at = places[i], last = i === places.length - 1, n = last ? 1 : goods[lie[i]] ?? 0;
      s.visible = !!at && !t.building && n > 0;
      if (!s.visible) return;
      put(s, this.art.pic(last ? `honesty.${box <= 0 ? 0 : box < 60 ? 1 : box < 200 ? 2 : 3}` : `ware.${lie[i]}.${Math.min(3, Math.ceil((n / full) * 3))}`));
      s.position.set(l.body.x + at[0], l.body.y + at[1]);
      // What stands on the back shelf comes behind the rest.
      s.zIndex = l.body.zIndex + 0.01 + at[1] * 0.0001 + i * 0.000001;
      s.alpha = l.body.alpha;
    });
  }

  /** The rack in the pen shows for how many meals there is wheat. At the cowshed the churns or the tank of the milking machine stand by the door. */
  private drawManger(l: Look, t: Thing) {
    const [at, tank] = this.art.spots[`${pictureOf(t.kind, t.level)}.manger`] ?? [];
    if (!l.wares) { l.wares = [new Sprite(), new Sprite()]; this.things.addChild(...l.wares); }
    const [s, milk] = l.wares;
    milk.visible = !!tank && !t.building;
    if (milk.visible) {
      put(milk, this.art.pic(hasMilker(this.g) ? 'milktank' : 'churns', this.season));
      milk.position.set(l.body.x + tank[0], l.body.y + tank[1]);
      milk.zIndex = l.body.zIndex + 0.02;
      milk.alpha = l.body.alpha;
    }
    s.visible = !!at && !t.building;
    if (!s.visible) return;
    put(s, this.art.pic(`manger.${Math.min(3, mealsLeft(this.g, t))}`, this.season));
    s.position.set(l.body.x + at[0], l.body.y + at[1]);
    s.zIndex = l.body.zIndex + 0.01;
    s.alpha = l.body.alpha;
  }

  /** The sails turn while there is wheat to grind, and the sacks beside the door show how much is left and how much is ready. */
  private drawMill(l: Look, t: Thing, dt: number) {
    const { wheat, flour } = t.mill!, anim = this.art.anim('mill.sails'), [hub] = this.art.spots['mill.hub'] ?? [[0, -90]], places = this.art.spots['mill.sacks'] ?? [];
    const sails = l.sails ??= { at: 3, speed: 0 };
    sails.speed += Math.max(-dt / 2, Math.min(dt / 2, (wheat ? 1 : 0) - sails.speed));
    sails.at = (sails.at + (sails.speed * dt * 1000) / anim.ms) % anim.pics.length;
    if (!l.wares) { l.wares = [new Sprite(), new Sprite(), new Sprite()]; this.things.addChild(...l.wares); }
    l.wares.forEach((s, i) => {
      const n = i === 0 ? wheat : flour, at = i === 2 ? hub : places[i];
      s.visible = !!at && (i === 2 || n > 0);
      if (!s.visible) return;
      put(s, i === 2 ? anim.pics[Math.floor(sails.at)] : this.art.pic(`mill.${i ? 'flour' : 'wheat'}.${Math.min(3, Math.ceil((n / MILL.holds) * 3))}`));
      s.position.set(l.body.x + at[0], l.body.y + at[1]);
      s.zIndex = l.body.zIndex + 0.01 * (3 - i);
      s.alpha = l.body.alpha;
    });
  }

  /** The fire burns while something is in the oven. Sacks of flour show how much is left, and the table what is ready. */
  private drawBakery(l: Look, t: Thing, dt: number) {
    const { kind, dough, ready } = t.oven!, [mouth] = this.art.spots['bakery.oven'] ?? [[0, -30]], [sack, ...table] = this.art.spots['bakery.wares'] ?? [], [top] = this.art.spots['bakery.smoke'] ?? [[0, -80]];
    if (!l.wares) { l.wares = [new Sprite(), new Sprite(), ...table.map(() => new Sprite())]; this.things.addChild(...l.wares); }
    // One place on the table fills up before the next.
    const share = OVEN.holds / Math.max(1, table.length);
    l.wares.forEach((s, i) => {
      const n = i < 2 ? dough : Math.min(share, ready - (i - 2) * share), at = i === 0 ? mouth : i === 1 ? sack : table[i - 2];
      s.visible = !!at && n > 0;
      if (!s.visible) return;
      put(s, i === 0 ? this.frame(this.art.anim('bakery.fire'), this.clock) : this.art.pic(i === 1 ? `mill.flour.${Math.min(3, Math.ceil((n / OVEN.holds) * 3))}` : `ware.${kind}.${Math.min(3, Math.ceil((n / share) * 3))}`));
      s.position.set(l.body.x + at[0], l.body.y + at[1]);
      s.zIndex = l.body.zIndex + 0.01 * (i + 1);
      s.alpha = l.body.alpha;
    });
    if (dough && (l.smokeIn = (l.smokeIn ?? 0) - dt) < 0 && this.art.has('fx.smoke')) {
      l.smokeIn = 0.8;
      this.fly(new Sprite(), l.body.x + top[0], l.body.y + top[1], 3, 26, this.art.anim('fx.smoke'));
    }
  }

  private syncNeighbours(dt: number) {
    if (!this.art.has('neighbour.farmor.idle.down')) return;
    this.neighbours.update(dt);
    const { guests } = this.neighbours, all: Visitor[] = [...this.neighbours.all, ...this.neighbours.moves.map((m) => m.who), ...guests];
    const giver = this.crew.girls.find((f) => f.action === 'give'), given = giver?.progress ?? 0;
    while (this.visitors.length < all.length) {
      const q = { body: new Sprite(), shadow: new Sprite(), bike: new Sprite(), bikeShadow: new Sprite() };
      this.shadows.addChild(q.shadow, q.bikeShadow); this.things.addChild(q.body, q.bike);
      this.visitors.push(q);
    }
    this.visitors.forEach((q, i) => {
      const v = all[i], riding = !!v?.bike && v.stage !== 'there';
      q.body.visible = q.shadow.visible = !!v && !v.inside;
      q.bike.visible = q.bikeShadow.visible = !!v?.bike && !riding;
      if (!v) return;
      const x = Math.round((v.x + 0.5) * TILE), y = Math.round((v.y + 0.8) * TILE), view = v.facing === 'left' ? 'right' : v.facing;
      // A guest looks at the girl, and has the basket from the middle of the work on.
      const meets = v.stage === 'there' && guests.some((w) => w === v), has = v.basket || given > HANDS[1];
      const act = meets ? `${has ? 'hold' : 'idle'}.right` : riding ? `ride.${view}` : v.stage !== 'there' ? `${v.basket ? 'carry' : 'walk'}.${view}` : v.basket ? 'idle.up' : v.t < 0.7 ? 'idle.down' : 'wave';
      const name = `neighbour.${v.who}.${act}`;
      put(q.body, this.frame(this.art.anim(this.season === 'winter' ? `${name}.winter` : name), this.clock));
      q.body.scale.x = v.facing === 'left' ? -1 : 1;
      q.body.position.set(x, y); q.body.zIndex = y + 0.05;
      put(q.shadow, this.art.pic(riding && view === 'right' ? 'bike.shadow' : 'neighbour.shadow'));
      q.shadow.position.set(x, y);
      if (q.bike.visible) {
        put(q.bike, this.art.pic(`bike.${v.who}`)); put(q.bikeShadow, this.art.pic('bike.shadow'));
        q.bike.position.set(x + 26, y + 5); q.bike.zIndex = y + 5;
        q.bikeShadow.position.copyFrom(q.bike.position);
      }
    });
  }

  /** What was wished for goes from the girl to the neighbour in a small curve. */
  private syncGift() {
    const giver = this.crew.girls.find((f) => f.action === 'give' && f.task), id = giver?.task!.ids[0];
    const good = this.crew.thing(id ?? -1)?.shop?.wish?.good, guest = this.neighbours.guests.find((v) => v.stall === id && v.stage === 'there');
    const k = ((giver?.progress ?? 0) - HANDS[0]) / (HANDS[1] - HANDS[0]);
    this.gift.visible = !!good && !!guest && k > 0 && k < 1;
    if (!this.gift.visible) return;
    this.gift.texture = this.art.pic(GOODS[good!].icon).tex;
    this.gift.position.set(Math.round((giver!.x + 0.5 + (guest!.x - giver!.x) * k) * TILE), Math.round((giver!.y + 0.8) * TILE - 18 - Math.sin(k * Math.PI) * 14));
  }

  /** Wood chips fly where somebody is building. */
  private carpentry(dt: number) {
    if ((this.chipsIn -= dt) > 0) return;
    this.chipsIn = 0.5;
    for (const t of this.g.things) if (t.building) {
      const s = sizeOf(t.kind, t.level);
      this.drops((t.x + 0.5 + Math.random() * (s.w - 1)) * TILE, (t.y + s.h - Math.random()) * TILE, 0xf0d8a8);
    }
  }
  /** Dust all over a house that has just become ready. */
  dust(id: number) {
    const t = this.g.things.find((q) => q.id === id);
    if (!t) return;
    const s = sizeOf(t.kind, t.level);
    for (let i = 0; i < 40; i++) {
      const r = 3 + Math.floor(Math.random() * 5);
      this.fly(new Graphics().rect(1, 0, r, r + 2).rect(0, 1, r + 2, r).fill(i % 3 ? 0xfff6dc : 0xdcc59a), (t.x + Math.random() * s.w) * TILE, (t.y + s.h) * TILE - Math.random() * 70, 0.5 + Math.random() * 0.7, 16);
    }
  }

  private syncDecor() {
    const { body, shadow } = this.decor;
    const kind = specialDays(this.g) === 'harvest' && 'bales';
    const free = (x: number, y: number) => [0, 1].every((dx) => [0, 1].every((dy) => !thingAt(this.g, x + dx, y - dy)));
    const at = kind && BALES.find(([x, y]) => free(x, y));
    body.visible = shadow.visible = !!at;
    if (!at) return;
    put(body, this.art.pic(kind, this.season));
    body.position.set((at[0] + 1) * TILE, (at[1] + 1) * TILE);
    body.zIndex = body.y;
    put(shadow, this.art.pic('bales.shadow', this.season));
    shadow.position.copyFrom(body.position);
  }

  /** Heading 0-15 clockwise from up the screen. Pictures exist for 0-8, the others are mirrored. */
  private heading(a: number) { return ((Math.round((a / Math.PI) * 8 + 4) % 16) + 16) % 16; }
  private putTurned(s: Sprite, name: (k: number) => string, p: Pose, z: number) {
    const k = this.heading(p.a);
    put(s, this.art.pic(name(k > 8 ? 16 - k : k), this.season));
    s.scale.x = k > 8 ? -1 : 1;
    s.position.set(Math.round(p.x), Math.round(p.y));
    s.zIndex = z;
  }

  private drawCart(l: Look, t: Thing) {
    const o = this.outfit, park = parkSpot(t);
    if (o.mode === 'free' || o.mode === 'coming' || !this.art.has('cart.drive.full.4.0')) {
      // The shafts lie on the ground until the horse is there.
      const full = Object.values(this.g.stock).some((n) => n > 0) || !!this.g.cart;
      put(l.body, this.art.pic(full ? 'cart.full' : 'cart', this.season));
      l.body.position.set(park.x, park.y); l.body.zIndex = park.y;
      if (l.shadow) { put(l.shadow, this.art.pic(full ? 'cart.full.shadow' : 'cart.shadow')); l.shadow.position.set(park.x, park.y); }
      return;
    }
    const at: Pose = o.cart ?? { ...park, a: -Math.PI };
    const empty = o.homeward || (!this.g.cart && !Object.values(this.g.stock).some((n) => n > 0));
    this.putTurned(l.body, (k) => `cart.drive.${empty ? 'home' : 'full'}.${k}.${Math.floor(o.spoke * 4) % 4}`, at, at.y);
    if (l.shadow) { put(l.shadow, this.art.pic(`cart.drive.${this.heading(at.a)}.shadow`)); l.shadow.position.copyFrom(l.body.position); }
  }

  private syncHorse(dt: number) {
    const cart = this.g.things.find((t) => t.kind === 'cart');
    if (!cart || !this.art.has('horse.stand.4')) return;
    const o = this.outfit, { body, shadow, hay, driver, reins } = this.horse;
    o.girls = this.crew.girls.filter((q) => !this.crew.rides(q)).map((q) => ({ x: (q.x + 0.5) * TILE, y: (q.y + 0.8) * TILE }));
    o.update(dt, parkSpot(cart), this.g.cart?.left ?? null, this.loading, this.crew.aboard);
    const p = o.horse, worn = o.mode === 'ready' || o.mode === 'drive' ? 'horse.pull' : 'horse', h = this.heading(p.a);
    const graze = o.mode === 'free' && o.grazing;
    if (graze) {
      // Grazing is drawn from the side and half from the front only.
      const right = Math.cos(p.a) >= 0, front = Math.sin(p.a) > 0.2;
      put(body, this.frame(this.art.anim(`horse.graze.${front ? 5 : 4}`), this.clock));
      body.scale.x = right ? 1 : -1;
      body.position.set(Math.round(p.x), Math.round(p.y)); body.zIndex = p.y;
      put(shadow, this.art.pic(`horse.graze.${right ? (front ? 5 : 4) : front ? 11 : 12}.shadow`));
      if (this.season === 'winter') {
        put(hay, this.art.pic('hay', 'winter'));
        hay.position.set(Math.round(p.x + (right ? 1 : -1) * (front ? 34 : 38)), Math.round(p.y + (front ? 9 : 1))); hay.zIndex = p.y - 1;
      }
    } else {
      const step = Math.floor(o.stride * 8) % 8;
      this.putTurned(body, (k) => (o.speed > 8 ? `${worn}.trot.${k}.${step}` : `${worn}.stand.${k}`), p, p.y + 0.1);
      put(shadow, this.art.pic(`horse.${h}.shadow`));
    }
    hay.visible = graze && this.season === 'winter';
    shadow.position.set(Math.round(p.x), Math.round(p.y));

    // One girl drives, and the other one can go on working.
    const c = o.cart ?? (this.riding ? { ...parkSpot(cart), a: -Math.PI } : null);
    driver.alpha = Math.max(0, Math.min(1, driver.alpha + (this.riding ? dt : -dt) * 5));
    driver.visible = driver.alpha > 0;
    reins.clear();
    if (!c) return;
    const k = this.heading(c.a), side = k > 8 ? 16 - k : k, view = side < 3 ? 'up' : side < 7 ? 'right' : 'down';
    const who = `farmer.${this.crew.driver?.look ?? 'a'}.drive.${view}`;
    const on = (q: Pose, f: number, up: number) => ({ x: Math.round(q.x + Math.cos(q.a) * f), y: Math.round(q.y + Math.sin(q.a) * f * 0.6 - up) });
    put(driver, this.frame(this.art.anim(this.season === 'winter' ? `${who}.winter` : who), o.speed > 8 ? this.clock : 0));
    const seat = on(c, 12, 22);
    driver.position.set(seat.x, seat.y);
    driver.scale.x = view === 'right' && k > 8 ? -1 : 1;
    driver.zIndex = c.y + (side < 4 ? -0.05 : 0.05);
    // Seen from behind, the horse is the farthest away and the reins run in front of it.
    const a = on(c, 18, 27), b = on(p, 0, 42), n = Math.max(1, Math.abs(b.x - a.x), Math.abs(b.y - a.y));
    if (side < 7) for (let i = 0; i <= n; i++) reins.rect(Math.round(a.x + ((b.x - a.x) * i) / n), Math.round(a.y + ((b.y - a.y) * i) / n + Math.sin((i / n) * Math.PI) * 2), 1, 1);
    reins.fill(0x3a2024);
    reins.zIndex = Math.max(c.y - (side < 4 ? 0.06 : 0), p.y) + 0.15;
    if (side < 4) reins.zIndex = c.y - 0.06;

    if (o.speed > 70 && (this.dustIn -= dt) < 0) {
      this.dustIn = 0.07;
      const w = on(c, -13, 1), r = 2 + Math.floor(Math.random() * 2);
      this.fly(new Graphics().rect(1, 0, r, r + 2).rect(0, 1, r + 2, r).fill(this.season === 'winter' ? 0xf4f8fc : 0xdcc59a), w.x + Math.round((Math.random() - 0.5) * 18), w.y, 0.45 + Math.random() * 0.3, 7);
    }
  }

  /** A place for a nest beside the door, where the girls do not stand when they feed the hens. */
  private nestSpot(home: Thing): Point {
    const s = sizeOf(home.kind, home.level), y = home.y + s.h;
    const free = [home.x, home.x + s.w - 1, home.x - 1, home.x + s.w].find((x) => !thingAt(this.g, x, y));
    return { x: ((free ?? home.x) + 0.5) * TILE, y: (y + 0.75) * TILE };
  }

  /** Can a sheep, or a cow who is `long`, stand here without covering anything that can be tapped, and without standing on the path? */
  private grassy(x: number, y: number, long = false): boolean {
    for (const dx of long ? [-27, -9, 9, 27] : [-15, 0, 15]) for (const dy of long ? [2, -16, -34] : [2, -24]) {
      const p = { x: x + dx, y: y + dy }, sx = Math.floor(p.x / TILE), sy = Math.floor(p.y / TILE);
      if (isWild(sx, sy) || onPath(sx, sy) || this.thingAt(p)) return false;
    }
    return true;
  }
  /** A patch of grass near the house, with nothing in the way and room for the others. Null when none was found. */
  private pasture(id: number, h: HenLook, home: Thing): Point | null {
    const s = sizeOf(home.kind, home.level), far = this.season === GRAZING.fed ? WINTER_YARD : PASTURE, mid = { x: (home.x + s.w / 2) * TILE, y: (home.y + s.h + 1) * TILE };
    // Whoever stands where something was built only has to get out of there.
    const long = h.kind === 'cow' && !h.young, lost = !this.grassy(h.x, h.y, long) || Math.hypot(h.x - mid.x, h.y - mid.y) > (far + s.w) * TILE;
    for (let n = 0; n < 12; n++) {
      const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * (far + s.w / 2) * TILE, x = Math.round(mid.x + Math.cos(a) * r), y = Math.round(mid.y + Math.sin(a) * r * 0.7);
      if (!this.grassy(x, y, long) || [...this.hens].some(([o, q]) => o !== id && !q.young && onMeadow(q.kind) && Math.hypot(q.tx - x, (q.ty - y) * 1.6) < (long || q.kind === 'cow' ? 60 : 38))) continue;
      const steps = Math.ceil(Math.hypot(x - h.x, y - h.y) / 12);
      if (lost || Array.from({ length: steps }, (_, i) => (i + 1) / steps).every((k) => this.grassy(h.x + (x - h.x) * k, h.y + (y - h.y) * k, long))) return { x, y };
    }
    return null;
  }

  /** Hens, chicks and the cock, sheep, lambs and the ram, and cows with their calves. */
  private syncHens(dt: number) {
    const friends: Friend[] = [], mothers = new Set(this.g.animals.filter((a) => ageOf(a) === 'chick').map((a) => a.mother));
    for (const a of this.g.animals) {
      const bird = this.hens.get(a.id), home = this.g.things.find((t) => t.kind === homeOf(a.kind));
      if (!ANIMALS[a.kind] || !bird || !home || ageOf(a) === 'chick' || a.ill) continue;
      const nesting = !!a.brood && bird.act !== 'sit';
      if (!nesting) friends.push({ id: a.id, hearts: hearts(a), bird, home, stays: !!a.brood || a.broody || mothers.has(a.id), wide: a.kind === 'cow' });
    }
    this.bond.update(dt, friends, this.crew.girls.map((q) => (q === this.crew.driver && this.crew.aboard ? null : { x: q.x, y: q.y })));
    for (const a of this.g.animals) {
      const home = this.g.things.find((t) => t.kind === homeOf(a.kind));
      if (!home) continue;
      const s = sizeOf(home.kind, home.level), mother = a.mother === null ? undefined : this.hens.get(a.mother);
      const chick = ageOf(a) === 'chick', proud = a.kind === 'cock', grazes = onMeadow(a.kind), long = a.kind === 'cow' && !chick;
      let h = this.hens.get(a.id);
      if (!h) {
        const door = { x: (home.x + s.w / 2) * TILE, y: (home.y + s.h) * TILE + (a.ill ? 26 : 8) };
        const { x, y } = a.brood ? this.nestSpot(home) : chick && mother ? { x: mother.x + Math.random() * 16 - 8, y: mother.y + Math.random() * 6 } : door;
        h = { body: new Sprite(), shadow: new Sprite(), x, y, tx: x, ty: y, wait: 0, left: false, act: 'idle', t: Math.random(), young: chick, kind: a.kind, shorn: isShorn(a), was: { x, y } };
        // The flock is out on the meadow already when the game starts.
        const spot = grazes && !mother ? this.pasture(a.id, h, home) : null;
        if (spot) { h.x = h.tx = h.was.x = spot.x; h.y = h.ty = h.was.y = spot.y; h.left = Math.random() < 0.5; h.wait = Math.random() * 6; }
        this.shadows.addChild(h.shadow);
        this.things.addChild(h.body);
        this.hens.set(a.id, h);
      }
      h.t += dt;
      h.was.x += (h.x - h.was.x) * Math.min(1, dt * 5); h.was.y += (h.y - h.was.y) * Math.min(1, dt * 5);
      h.young = chick;
      if (isShorn(a) !== h.shorn) { if (!h.shorn) for (const c of [0xfff8e8, 0xe6dccb]) this.drops(h.x, h.y + 8, c); h.shorn = !h.shorn; }
      if (a.brood) { const p = this.nestSpot(home); h.tx = p.x; h.ty = p.y; }
      // Chicks run after their mother.
      const lost = chick && mother && Math.hypot(mother.x - h.x, mother.y - h.y) > (long || a.kind === 'cow' ? 52 : grazes ? 40 : 20);
      if (lost && Math.hypot(mother.x - h.tx, mother.y - h.ty) > 20) {
        h.tx = mother.x + (mother.left ? 1 : -1) * (6 + Math.random() * 8) * (a.kind === 'cow' ? 2.4 : 1); h.ty = mother.y + Math.random() * 10 - 4;
      }
      const busy = this.bond.busy(a.id);
      if (busy) { if (!a.brood) { h.tx = h.x; h.ty = h.y; h.wait = 1; } if (h.act === 'walk') h.t += dt * 0.6; }
      const trough = h.eats && troughOf(this.g);
      if (busy || a.brood || a.ill || !trough) h.eats = undefined;
      else if (h.eats) {
        const [px, py] = this.placeAt(h.eats.place);
        h.tx = (trough.x + 1) * TILE + px; h.ty = (trough.y + 1) * TILE + py;
      }
      if (h.joy && (h.joy -= dt) <= 0) h.joy = undefined;
      const dx = h.tx - h.x, dy = h.ty - h.y, d = Math.hypot(dx, dy);
      if (busy) { /* She is with the girls, see bond.ts. */ }
      else if (a.ill) { h.act = 'sleep'; h.joy = undefined; h.tx = h.x; h.ty = h.y; h.wait = 2; }
      else if (d > 1) {
        const v = Math.min(d, (h.joy ? 62 : d > 120 && !long ? 90 : h.eats ? 34 : chick ? 26 : proud ? 13 : 16) * dt);
        h.x += (dx / d) * v; h.y += (dy / d) * v;
        if (Math.abs(dx) > 1) h.left = dx < 0;
        h.act = 'walk';
        if (h.joy) h.t += dt;
      } else if (h.eats) {
        h.act = 'peck'; h.left = this.placeAt(h.eats.place)[0] > 0; h.wait = 0.3;
        if ((h.eats.left -= dt) <= 0) h.eats = undefined;
      } else if (a.brood) { h.act = 'sit'; h.left = false; }
      else if (h.wait > 0) h.wait -= dt;
      else if (grazes && !(chick && mother)) {
        // Mostly they graze, and now and then they walk on. In winter they stand by their house.
        const spot = h.joy || Math.random() < 0.3 || !this.grassy(h.x, h.y, long) ? this.pasture(a.id, h, home) : null;
        h.act = !chick && Math.random() < (this.season === GRAZING.fed ? 0.2 : 0.8) ? 'peck' : 'idle';
        h.wait = h.joy ? 0.2 : 3 + Math.random() * 5;
        if (spot) { h.tx = spot.x; h.ty = spot.y; }
      } else {
        h.act = proud && Math.random() < 0.15 ? 'flap' : !chick && Math.random() < 0.55 ? 'peck' : 'idle';
        h.wait = h.act === 'flap' ? 0.84 : 1.5 + Math.random() * 3;
        if (h.act === 'flap') h.t = 0;
        else if (chick && mother) {
          h.wait = 0.5 + Math.random() * 2;
          const wide = a.kind === 'cow' ? 3 : grazes ? 2 : 1;
          h.tx = mother.x + (Math.random() - 0.5) * 32 * wide; h.ty = mother.y + (Math.random() - 0.4) * 18 * wide;
        } else if (Math.random() < 0.6) {
          // Hens keep to the yard in front of their house.
          const px = home.x - 1 + Math.random() * (s.w + 3), py = home.y + s.h + 0.3 + Math.random() * 3;
          const on = thingAt(this.g, Math.floor(px), Math.floor(py));
          const inNest = [...this.nests.values()].some((n) => Math.hypot(n.back.x - px * TILE, n.back.y - py * TILE) < 26);
          if (!on && !inNest) { h.tx = px * TILE; h.ty = py * TILE; }
        }
      }
      put(h.body, this.frame(this.art.anim(`${animalPicture(a)}.${h.act}`), h.t));
      put(h.shadow, this.art.pic(shadowOf(a)));
      h.body.scale.x = h.left ? -1 : 1;
      h.body.position.set(Math.round(h.x), Math.round(h.y));
      h.shadow.position.copyFrom(h.body.position);
      if (h.joy && h.act === 'walk') h.body.y -= Math.round(Math.abs(Math.sin(h.t * 5)) * 7);
      h.shadow.visible = true;
      h.body.zIndex = h.y;
      this.syncNest(a, home, h);
    }
    for (const [id, h] of this.hens) if (!this.g.animals.some((a) => a.id === id)) { h.body.destroy(); h.shadow.destroy(); this.hens.delete(id); this.bubble(id, null, 0, 0); }
  }

  /** An animal has been sold: a neighbour comes and takes it home. */
  farewell(a: Animal) {
    const look = this.hens.get(a.id);
    if (!look) return;
    this.hens.delete(a.id);
    this.bubble(a.id, null, 0, 0);
    this.leaving.set(a.id, { look, picture: animalPicture(a) });
    this.neighbours.fetch(a.id, { x: look.x / TILE - 0.5, y: look.y / TILE - 0.8 });
  }
  private syncLeaving(dt: number) {
    for (const [id, { look: h, picture }] of this.leaving) {
      const m = this.neighbours.moves.find((q) => q.id === id);
      if (!m) { h.body.destroy(); h.shadow.destroy(); this.leaving.delete(id); continue; }
      h.t += dt * 1.3;
      put(h.body, this.frame(this.art.anim(`${picture}.${m.walks ? 'walk' : isPet(h.kind) ? 'sit' : 'idle'}`), h.t));
      h.body.scale.x = m.left ? -1 : 1;
      h.body.position.set(Math.round((m.animal.x + 0.5) * TILE), Math.round((m.animal.y + 0.8) * TILE));
      h.body.zIndex = h.body.y;
      h.shadow.position.copyFrom(h.body.position);
    }
  }

  private syncNest(a: Animal, home: Thing, h: HenLook) {
    let n = this.nests.get(a.id);
    if (!a.brood) {
      if (n) { n.back.destroy(); n.front.destroy(); this.nests.delete(a.id); this.drops(h.x, h.y + 14, 0xe8c468); }
      return;
    }
    if (!n) {
      n = { back: new Sprite(), front: new Sprite() };
      put(n.back, this.art.pic('nest.eggs')); put(n.front, this.art.pic('nest.front'));
      this.things.addChild(n.back, n.front);
      this.nests.set(a.id, n);
    }
    const p = this.nestSpot(home), x = Math.round(p.x), y = Math.round(p.y);
    n.back.position.set(x, y); n.back.zIndex = p.y - 6;
    n.front.position.set(x, y); n.front.zIndex = p.y + 0.5;
    h.shadow.visible = h.act !== 'sit';
  }

  /** The driver sits on the cart as soon as the horse stands before it. */
  private get riding() { return this.crew.aboard && (this.outfit.mode === 'ready' || this.outfit.mode === 'drive'); }

  private syncGirls() {
    for (const [i, f] of this.crew.girls.entries()) {
      const { body, shadow } = this.girls[i], me = `farmer.${f.look}`, act = f.action === 'wait' ? 'hold' : f.action === 'give' ? ((f.progress ?? 0) < HANDS[0] ? 'hold' : 'idle') : f.action === 'ladybirds' ? 'sow' : f.action === 'shear' || f.action === 'milk' || f.action === 'mend' ? 'collect' : f.action;
      body.visible = shadow.visible = !(f === this.crew.driver && this.riding) && f.action !== 'swing';
      if (!body.visible) continue;
      const side = f.facing === 'left' || f.facing === 'right';
      const names = [`${me}.${act}.${f.facing}`, ...(side ? [`${me}.${act}.right`] : []), `${me}.${act}`, `${me}.idle.${f.facing}`, `${me}.idle.right`, `${me}.idle.down`];
      const name = names.find((n) => this.art.has(n, this.season)) ?? `${me}.idle.down`;
      // They do not breathe and blink in step.
      const anim = this.art.anim(name, this.season), length = (anim.pics.length * anim.ms) / 1000, done = f.progress;
      // Work is shown from its first picture to its last, once or a few times, so that no movement is cut off.
      put(body, this.frame(anim, done === null || f.action === 'give' ? this.clock + i * 0.7 : done * length * Math.max(1, Math.floor(f.seconds / length))));
      body.scale.x = f.facing === 'left' && !name.endsWith('.left') ? -1 : 1;
      const x = (f.x + 0.5) * TILE, y = (f.y + 0.8) * TILE;
      body.position.set(Math.round(x), Math.round(y));
      // A crop is one tall picture, so inside a field the farmer is drawn on top of it.
      const field = thingAt(this.g, Math.floor(f.x + 0.5), Math.floor(f.y + 0.8));
      body.zIndex = field?.kind === 'plot' ? Math.max(y, (field.y + 2) * TILE) : y;
      put(shadow, this.art.pic('farmer.shadow'));
      shadow.position.copyFrom(body.position);
    }
  }

  /** The cat and the dog walk by themselves, see `Pet` in farmer.ts. A finger finds them like the other animals. */
  private syncPets(dt: number) {
    for (const p of this.crew.pets) {
      const { id, kind } = p.animal, x = (p.x + 0.5) * TILE, y = (p.y + 0.8) * TILE;
      let h = this.hens.get(id);
      if (!h) {
        h = { body: new Sprite(), shadow: new Sprite(), x, y, tx: x, ty: y, wait: 0, left: false, act: p.action, t: 0, young: false, kind, shorn: false, was: { x, y } };
        this.shadows.addChild(h.shadow);
        this.things.addChild(h.body);
        this.hens.set(id, h);
      }
      if (h.act !== p.action) { h.act = p.action; h.t = 0; }
      h.t += dt;
      h.x = x; h.y = y;
      h.was.x += (x - h.was.x) * Math.min(1, dt * 5); h.was.y += (y - h.was.y) * Math.min(1, dt * 5);
      if (p.facing === 'left' || p.facing === 'right') h.left = p.facing === 'left';
      // The dog wags its tail while it is stroked.
      const act = p.stroked && h.act === 'sit' && this.art.has(`${kind}.glad`) ? 'glad' : h.act;
      put(h.body, this.frame(this.art.anim(`${kind}.${act}`), h.t));
      put(h.shadow, this.art.pic(`${kind}.shadow`));
      h.body.scale.x = h.left ? -1 : 1;
      h.body.position.set(Math.round(x), Math.round(y));
      h.shadow.position.copyFrom(h.body.position);
      h.body.zIndex = y + 0.1;
    }
  }
  /** A pet has run up to a girl. */
  greeting(id: number) { const h = this.hens.get(id); if (h) { this.says(id); this.burst('icon.heart', 1, h.x, h.y - this.bodyOf(h).head); } }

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
    // The sign takes its place, but a finger can still find it.
    b.visible = id !== this.picked;
    b.position.set(x, y + Math.round(Math.sin(this.clock * 3) * 1.5));
  }

  /** The bought apple tree that gets the bubble: one that a girl can get to, while there is room for its apples. */
  private ripeTree(): Thing | undefined {
    const ready = this.g.things.filter((t) => DECOR[t.kind]?.fruit && applesReady(this.g, t) && !this.crew.ids.includes(t.id));
    if (!ready.length || room(this.g, APPLES.good) < APPLES.yield) return undefined;
    // Looking for the way takes a while, so once a second is enough.
    const second = Math.floor(this.clock);
    if (second !== this.lookedAt) { this.lookedAt = second; this.hidden = new Set(cutOff(this.g.things, this.g.farmers[0]).map((t) => t.id)); }
    return ready.find((t) => !this.hidden.has(t.id));
  }
  private lookedAt = -1;
  private hidden = new Set<number>();

  private syncBubbles() {
    // One bubble is enough for all the fields with aphids, and for all the thirsty ones.
    const bugs = this.g.things.find((t) => t.crop && t.crop.left > 0 && t.crop.pests !== undefined && !this.crew.ids.includes(t.id));
    const dry = this.g.things.find((t) => t.crop && t.crop.left > 0 && (t.crop.dry ?? 0) > DROOPS && thirsty(this.g, t.crop) && !this.crew.ids.includes(t.id));
    // And one for all the apple trees that were bought, so that an orchard stays calm. The apples on the others can be seen.
    const ripe = this.ripeTree();
    for (const t of this.g.things) {
      if (DECOR[t.kind]?.fruit) { this.bubble(t.id, t === ripe ? 'icon.apple' : null, (t.x + 0.5) * TILE, (t.y + 1) * TILE - 44); continue; }
      if (t.kind === 'plot') { this.bubble(t.id, t === dry ? 'icon.water' : t === bugs ? 'icon.ladybird' : null, (t.x + 1) * TILE, t.y * TILE + 22); continue; }
      if (t.kind === 'appletree') { this.bubble(t.id, applesReady(this.g, t) ? 'icon.apple' : null, (t.x + 0.5) * TILE, (t.y + 1) * TILE - 52); continue; }
      if (t.damaged || t.loose) {
        const l = this.looks.get(t.id);
        this.bubble(t.id, 'icon.hammer', (t.x + sizeOf(t.kind, t.level).w / 2) * TILE, (l ? l.body.y - l.body.pivot.y : t.y * TILE) + 6);
        continue;
      }
      if (t.shop) {
        // Only when it is worth going there. The coins wait as long as it takes.
        const l = this.looks.get(t.id), call = stallCalls(this.g, t), icon = wishReady(this.g, t) ? 'icon.star' : call && (call === 'coins' ? 'icon.coin' : 'icon.basket');
        this.bubble(t.id, t.building ? null : icon, (t.x + sizeOf(t.kind, t.level).w / 2) * TILE, (l ? l.body.y - l.body.pivot.y : t.y * TILE) + (t.kind === 'trough' ? -1 : 6));
        continue;
      }
      const icon = t.kind === 'henhouse' ? homeCalls(this.g, t.kind) && 'icon.egg' : t.kind === 'trough' ? troughCalls(this.g) && 'icon.wheat' : t.mill ? millCalls(this.g, t) && `icon.${millCalls(this.g, t)}` : t.oven ? ovenCalls(this.g, t) && `icon.${ovenCalls(this.g, t)}` : t.manger ? !t.building && foldIcon(this.g, t) : undefined;
      if (icon === undefined) continue;
      const s = sizeOf(t.kind, t.level), l = this.looks.get(t.id);
      this.bubble(t.id, icon || null, (t.x + s.w / 2) * TILE, (l ? l.body.y - l.body.pivot.y : t.y * TILE) + (t.kind === 'trough' ? -1 : 6));
    }
    for (const a of this.g.animals) {
      const h = this.hens.get(a.id);
      if (h) this.bubble(a.id, a.ill && !a.ill.cared ? 'icon.medicine' : a.broody ? 'icon.nest' : null, h.body.x, h.body.y - (a.kind === 'cow' ? 30 : a.kind === 'sheep' ? 24 : 20));
    }
  }

  private drawMarks() {
    this.marks.clear();
    const corners = (id: number) => {
      const t = this.g.things.find((q) => q.id === id);
      if (!t) return;
      const s = sizeOf(t.kind, t.level), x = t.x * TILE, y = t.y * TILE, w = s.w * TILE, h = s.h * TILE;
      for (const [cx, cy, dx, dy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]])
        this.marks.rect(dx > 0 ? cx : cx - 8, dy > 0 ? cy : cy - 2, 8, 2).rect(dx > 0 ? cx : cx - 2, dy > 0 ? cy : cy - 8, 2, 8);
    };
    const { tasks, ids } = this.crew;
    for (const id of ids) corners(id);
    this.marks.fill({ color: 0xfff6dc, alpha: 0.95 });
    if (this.picked !== null) { corners(this.picked); this.marks.fill(0xffd34d); }
    // So one can see what a finger that swipes over the fields is sowing, and what is chosen for after the harvest.
    const sowing = tasks.flatMap((q) => (q.job === 'sow' ? q.ids : []));
    const chosen = this.g.things.flatMap((t) => (t.crop && t.next && !sowing.includes(t.id) && t.id !== this.g.harvester.field ? [{ id: t.id, seed: t.next }] : []));
    const sown = sowing.map((id) => ({ id, seed: sownNext(this.crew.thing(id)!) ?? 'wheat' })).concat(chosen);
    while (this.seedPics.length < sown.length) { const s = new Sprite(); s.anchor.set(0.5); this.world.addChildAt(s, this.world.getChildIndex(this.overlay)); this.seedPics.push(s); }
    this.seedPics.forEach((s, i) => {
      s.visible = i < sown.length;
      if (!s.visible) return;
      const c = this.center(sown[i].id);
      s.texture = this.art.pic(`icon.seeds.${sown[i].seed}`).tex;
      s.position.set(c.x, c.y);
    });
  }

  private drawGhost() {
    const q = this.ghost;
    this.overlay.visible = !!q;
    if (!q) return;
    const s = sizeOf(q.kind, q.level), ok = placeProblem(this.g, q.kind, q.x, q.y, q.id, q.level) === null;
    const g = this.ghostGrid.clear();
    for (let y = q.y - 2; y < q.y + s.h + 2; y++) for (let x = q.x - 2; x < q.x + s.w + 2; x++) g.rect(x * TILE + 0.5, y * TILE + 0.5, TILE - 1, TILE - 1);
    g.stroke({ width: 1, color: 0xffffff, alpha: 0.35 });
    g.rect(q.x * TILE, q.y * TILE, s.w * TILE, s.h * TILE).fill({ color: ok ? 0x7be05a : 0xe0402e, alpha: 0.5 });
    if (DECOR[q.kind]) { const name = `${decorPicture(q.kind, q.id ?? this.g.nextId)}${DECOR[q.kind].joins ? '.h' : ''}`; put(this.ghostSprite, this.art.pic(name, this.decorSeason(name))); }
    else put(this.ghostSprite, this.art.pic(q.kind === 'plot' ? 'soil.dry' : pictureOf(q.kind, q.level), this.season));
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
  /** Ladybirds fly out over a field. */
  ladybirds(id: number) {
    const c = this.center(id);
    for (let i = 0; i < 9; i++) this.fly(new Sprite(), c.x - 30 + Math.random() * 40, c.y - 14 + Math.random() * 34, 1.1 + Math.random() * 1.2, 8 + Math.random() * 14, this.art.anim('ladybird.fly'), 12 + Math.random() * 22);
  }
  /** The seed drill rolls over a field that has just been harvested. */
  drill(id: number) {
    const t = this.g.things.find((q) => q.id === id);
    if (!t || !this.art.has('seeddrill')) return;
    const w = sizeOf(t.kind).w * TILE, y = (t.y + sizeOf(t.kind).h - 0.5) * TILE;
    this.fly(new Sprite(), t.x * TILE + 2, y, 0.9, 0, this.art.anim('seeddrill.roll'), w - 4);
    for (let i = 0; i < 4; i++) this.drops(t.x * TILE + (w * (i + 0.5)) / 4, y + 16, i % 2 ? 0xf0d58a : 0x8d6849);
  }
  /** `along` is how far it moves to the right. */
  private fly(node: Container, x: number, y: number, life: number, rise: number, anim?: Anim, along = 0) {
    this.fx.addChild(node); node.position.set(x, y);
    this.flies.push({ node, x, y, t: 0, life, rise, anim, along });
  }
  /** Hearts over a hen, for example when her chicks have hatched. */
  hearts(id: number) { const h = this.hens.get(id); if (h) this.burst('icon.heart', 3, h.x, h.y - this.bodyOf(h).head); }
  /** A small speech bubble at her beak. */
  private says(id: number) {
    const h = this.hens.get(id);
    if (h) this.speak(h, h.kind === 'hen' ? 1 : h.kind === 'cow' ? 3 : h.kind === 'cat' ? 1 : 2, this.bodyOf(h).head + 4);
  }
  private speak(h: { kind: string; x: number; y: number; left: boolean }, long: number, up: number) {
    const word = this.art.pic(WORDS[h.kind] ?? 'bleat'), s = new Sprite(word.tex);
    // The tip of the bubble is at its left end, so it is moved over when she looks to the left.
    s.pivot.set(word.ax, word.ay);
    this.fly(s, Math.round(h.x + (h.left ? -8 : 7) * long), Math.round(h.y - up), 1.6, 3);
    this.cluck?.(h.kind, h.x, h.y);
  }
  /** The extra egg of a hen with five hearts: she flaps with joy, and it rises in a ring of sparks. */
  goldenEgg(id: number) {
    const h = this.hens.get(id);
    if (!h) return;
    if (!this.bond.busy(id) && h.act !== 'sit') { h.act = 'flap'; h.t = 0; h.wait = 1.14; h.tx = h.x; h.ty = h.y; }
    const egg = new Sprite(this.art.pic('icon.egg.golden').tex);
    egg.anchor.set(0.5);
    this.fly(egg, h.x, h.y - 24, 2.4, 20);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2, r = 15 + (i % 2) * 7;
      this.fly(new Sprite(), h.x + Math.cos(a) * r - 4, h.y - 28 + Math.sin(a) * r - 4, 0.6 + (i % 5) * 0.3, 12, this.art.anim('fx.sparkle'));
    }
  }
  /** Where the hens, the chicks and the cock are, for their voices. */
  flock() {
    return this.g.animals.flatMap((a) => { const h = this.hens.get(a.id); return h ? [{ kind: a.kind, young: h.young, x: h.x, y: h.y }] : []; });
  }
  /** On the screen, from 0 to 1. Outside the picture it is less or more. */
  onScreen(x: number, y: number): Point { const p = this.toScreen(x, y); return { x: p.x / innerWidth, y: p.y / innerHeight }; }
  center(id: number): Point {
    const t = this.g.things.find((q) => q.id === id);
    if (!t) return { x: 0, y: 0 };
    const s = sizeOf(t.kind, t.level);
    return { x: (t.x + s.w / 2) * TILE, y: (t.y + s.h / 2) * TILE };
  }

  update(dt: number) {
    this.clock += dt;
    this.setSeason();
    if (this.ground.alpha < 1) this.ground.alpha = Math.min(1, this.ground.alpha + dt / 2);
    this.placeCamera();
    this.glitter(dt);
    this.weather(dt);
    this.syncHorse(dt);
    this.grain(dt);
    this.syncThings(dt);
    this.carpentry(dt);
    this.syncDecor();
    this.syncHens(dt);
    this.syncGirls();
    this.syncPets(dt);
    this.syncBirds(dt);
    this.syncFox(dt);
    this.syncHarvester(dt);
    this.syncNeighbours(dt);
    this.syncGift();
    this.syncLeaving(dt);
    this.syncBubbles();
    this.drawMarks();
    this.drawGhost();
    this.flies = this.flies.filter((f) => {
      f.t += dt;
      const k = f.t / f.life;
      if (k >= 1) { f.node.destroy(); return false; }
      if (f.anim) put(f.node as Sprite, f.anim.pics[Math.min(f.anim.pics.length - 1, Math.floor(k * f.anim.pics.length))]);
      f.node.y = f.y - f.rise * k; if (f.along) f.node.x = Math.round(f.x + f.along * k); f.node.alpha = Math.min(1, (1 - k) * 2.5);
      return true;
    });
  }
}
