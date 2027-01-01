import { findPath, thingAt, type Point } from '../core/grid';
import { hasHarvester } from '../core/rules';
import { CLOCK, isWild, onPath } from '../data/balance';
import type { GameState, Thing } from '../core/state';

const TILE = 24;
/** The squares it takes when it is parked. */
const W = 3, H = 2;
/** Art pixels per second: when it sets off for the first field, and on the way home. */
const PACE = 34;
/** Seconds that it stays by the last field before it drives home. */
const LINGERS = 4;
/** Where the bales of the harvest market can stand on the meadow, see syncDecor in scene.ts. */
export const BALES: readonly (readonly [number, number])[] = [[9, 14], [11, 12], [9, 17], [24, 18], [28, 9]];

const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Where the harvester is. No drawing and nothing that is saved: the rules decide which field is next and when it is done,
 * and here it drives so that it leaves the field just then. Positions are art pixels, between its wheels on the ground.
 */
export class Harvester {
  x = 0; y = 0;
  left = false;
  /** On the farm at all? */
  here = false;
  /** Is it driving, and is it among the plants? */
  drives = false;
  cuts = false;
  private way: Point[] = [];
  private field: number | null = null;
  private rest = 0;
  private home: Point | null = null;

  constructor(private g: GameState) {}

  private free(x: number, y: number): boolean {
    for (let dy = 0; dy < H; dy++) for (let dx = 0; dx < W; dx++) {
      const p = { x: x + dx, y: y + dy };
      if (isWild(p.x, p.y) || onPath(p.x, p.y) || thingAt(this.g, p.x, p.y) || BALES.some(([a, b]) => p.x >= a && p.x <= a + 1 && p.y >= b - 1 && p.y <= b)) return false;
    }
    return true;
  }
  /** On the free meadow, as near to the fields as there is room. */
  private park(): Point {
    if (this.home && this.free(this.home.x, this.home.y)) return this.home;
    const plots = this.g.things.filter((t) => t.kind === 'plot'), n = plots.length || 1;
    const mid = plots.length ? { x: plots.reduce((s, t) => s + t.x, 0) / n, y: plots.reduce((s, t) => s + t.y, 0) / n } : { x: 22, y: 13 };
    let best: Point = { x: Math.round(mid.x), y: Math.round(mid.y) }, least = Infinity;
    for (let y = 2; y < 25; y++) for (let x = 2; x < 38; x++) {
      const d = Math.hypot(x + 0.5 - mid.x, y - mid.y);
      if (d < least && this.free(x, y)) { least = d; best = { x, y }; }
    }
    return this.home = best;
  }
  private get parked(): Point { const p = this.park(); return { x: (p.x + W / 2) * TILE, y: (p.y + H) * TILE - 8 }; }

  /** Round the houses, unless it is only a step. */
  private round(to: Point): Point[] {
    if (far(this, to) < 3 * TILE) return [to];
    const square = (p: Point) => ({ x: Math.floor(p.x / TILE), y: Math.floor(p.y / TILE) });
    const path = findPath(this.g.things, square(this), [square(to)]);
    return [...(path ?? []).slice(0, -1).map((p) => ({ x: (p.x + 0.5) * TILE, y: (p.y + 0.7) * TILE })), to];
  }
  private across(t: Thing): Point[] {
    const a = { x: t.x * TILE + 6, y: (t.y + 2) * TILE - 6 }, b = { x: a.x + 36, y: a.y };
    return this.x <= (a.x + b.x) / 2 ? [...this.round(a), b] : [...this.round(b), a];
  }

  update(dt: number): void {
    if (!hasHarvester(this.g)) { this.here = this.drives = false; return; }
    if (!this.here) { this.here = true; Object.assign(this, this.parked); }
    const { field } = this.g.harvester, left = this.g.harvester.left / CLOCK, t = this.g.things.find((q) => q.id === field);
    if (field !== this.field) {
      this.field = field;
      this.rest = LINGERS;
      this.way = t ? this.across(t) : [];
    }
    let speed = PACE;
    if (t) {
      const len = this.way.reduce((s, p, i) => s + far(p, i ? this.way[i - 1] : this), 0);
      // While the plants may still be left to the girls it stands and waits.
      speed = left > len / PACE ? 0 : len / Math.max(left, dt);
    } else if (!this.way.length && (this.rest -= dt) < 0) {
      const at = this.parked;
      if (far(this, at) > 2) this.way = this.round(at);
    }
    let step = speed * dt;
    this.drives = step > 0 && this.way.length > 0;
    while (step > 0 && this.way.length) {
      const p = this.way[0], d = far(this, p);
      if (Math.abs(p.x - this.x) > 2) this.left = p.x < this.x;
      if (d <= step) { this.x = p.x; this.y = p.y; this.way.shift(); step -= d; }
      else { this.x += ((p.x - this.x) / d) * step; this.y += ((p.y - this.y) / d) * step; step = 0; }
    }
    this.cuts = this.drives && !!t && this.way.length <= 1;
  }
}
