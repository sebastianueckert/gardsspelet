import { WORLD, isWild } from '../data/balance';
import { findPath, isOpen, sizeOf, thingAt, type Point } from '../core/grid';
import type { GameState, Thing } from '../core/state';

/** Squares per second. */
const SNEAK = 1.6, RUN = 6.5;
/** It keeps so far from the henhouse, in squares, and from the girls. */
const NEAR = 1, FAR = 4, SHY = 2.2;
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * The fox: it comes out of the forest, sneaks round the henhouse and sits down to watch the hens. When the board is
 * mended it runs home. Only for looks: the rules decide what it does to the farm. Nothing here is saved.
 */
export class Fox {
  x = 0; y = 0;
  left = false;
  stage: 'away' | 'here' | 'home' = 'away';
  act: 'sneak' | 'sit' | 'run' = 'sit';
  /** 0 in the forest, 1 when it can be seen. */
  shown = 0;
  private path: Point[] = [];
  private wait = 0;
  constructor(private g: GameState, private dice: () => number = Math.random) {}

  private get at(): Point { return { x: Math.round(this.x), y: Math.round(this.y) }; }
  /** The nearest ones where the meadow meets the forest. */
  private edge(near: Point): Point[] {
    const all: Point[] = [];
    for (let y = 1; y < WORLD.h - 1; y++) for (let x = 1; x < WORLD.w - 1; x++)
      if (!isWild(x, y) && (isWild(x - 1, y) || isWild(x + 1, y) || isWild(x, y - 1) || isWild(x, y + 1))) all.push({ x, y });
    return all.sort((a, b) => far(a, near) - far(b, near)).slice(0, 12);
  }
  /** Where it can sit: on the grass near the henhouse, a little away from the girls. */
  private spots(house: Thing, girls: Point[]): Point[] {
    const s = sizeOf(house.kind, house.level), all: Point[] = [];
    for (let y = house.y - FAR; y < house.y + s.h + FAR; y++) for (let x = house.x - FAR; x < house.x + s.w + FAR; x++) {
      const dx = Math.max(house.x - x, 0, x - (house.x + s.w - 1)), dy = Math.max(house.y - y, 0, y - (house.y + s.h - 1));
      const p = { x, y };
      // Behind the house nobody would see it.
      if (Math.max(dx, dy) <= NEAR || y < house.y || !isOpen(this.g.things, p) || thingAt(this.g, x, y) || girls.some((q) => far(q, p) < SHY + 1)) continue;
      all.push(p);
    }
    return all;
  }
  private sneakOn(house: Thing, girls: Point[]): void {
    const all = this.spots(house, girls).filter((p) => far(p, this) > 2);
    const to = all[Math.min(all.length - 1, Math.floor(this.dice() * all.length))];
    this.path = (to && findPath(this.g.things, this.at, [to], true)) || [];
    if (!this.path.length) this.wait = 2;
  }

  /** Somebody taps it: it leaps away, but it is curious and stays near. */
  startle(house: Thing | undefined, girls: Point[]): void {
    if (this.stage !== 'here' || !house) return;
    this.sneakOn(house, girls);
    if (this.path.length) this.act = 'run';
  }

  /** `house` is the henhouse that it wants to look into, undefined when there is none. */
  update(dt: number, house: Thing | undefined, girls: Point[]): void {
    if (this.stage === 'away') {
      if (!house) return;
      const from = this.edge(house).find((p) => isOpen(this.g.things, p) && !girls.some((q) => far(q, p) < SHY));
      if (!from) return;
      this.x = from.x; this.y = from.y; this.stage = 'here'; this.act = 'sneak';
      this.sneakOn(house, girls);
    }
    if (this.stage === 'here' && !house) {
      this.stage = 'home'; this.act = 'run';
      this.path = findPath(this.g.things, this.at, this.edge(this)) ?? [];
    } else if (this.stage === 'home' && house) { this.stage = 'here'; this.path = []; this.wait = 0; }
    this.walk(dt);
    if (this.stage === 'home') {
      if (!this.path.length && (this.shown = Math.max(0, this.shown - dt * 2)) === 0) this.stage = 'away';
      return;
    }
    this.shown = Math.min(1, this.shown + dt);
    if (this.path.length) return;
    if (this.act !== 'sit') { this.act = 'sit'; this.wait = 3 + this.dice() * 4; this.left = this.x > house!.x + sizeOf(house!.kind, house!.level).w / 2; }
    const shy = girls.some((q) => far(q, this) < SHY);
    if ((this.wait -= dt) > 0 && !shy) return;
    this.sneakOn(house!, girls);
    if (this.path.length) this.act = shy ? 'run' : 'sneak';
  }

  private walk(dt: number): void {
    let step = (this.act === 'run' ? RUN : SNEAK) * dt;
    while (step > 0 && this.path.length) {
      const p = this.path[0], dx = p.x - this.x, dy = p.y - this.y, d = Math.hypot(dx, dy);
      // Something was built in its way.
      if (!isOpen(this.g.things, p)) { this.path = []; return; }
      if (Math.abs(dx) > 0.01) this.left = dx < 0;
      if (d <= step) { this.x = p.x; this.y = p.y; step -= d; this.path.shift(); }
      else { this.x += (dx / d) * step; this.y += (dy / d) * step; step = 0; }
    }
  }
}
