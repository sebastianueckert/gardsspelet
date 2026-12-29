import { WORLD } from '../data/balance';
import { findPath, sizeOf, workSpots, type Point } from '../core/grid';
import { salesOf } from '../core/rules';
import type { GameState, Thing } from '../core/state';
import type { Facing } from './farmer';

const WHO = ['farfar', 'farmor', 'granne', 'barn'];
const WALK = 2.4, RIDE = 4.6; // squares per second
/** Where they come from: the road below the farm, outside the picture. */
const ROAD = [17, 16, 18], OUTSIDE = WORLD.h + 2;
const STAY = 2.4;

export interface Visitor {
  stall: number;
  who: string;
  bike: boolean;
  /** In squares. */
  x: number; y: number;
  facing: Facing;
  /** come, there or go. Only `there` stands still. */
  stage: 'come' | 'there' | 'go';
  /** Seconds at the stall. */
  t: number;
  /** Has taken something, so there is a basket to carry home. */
  basket: boolean;
  /** In the shop, behind the door. */
  inside: boolean;
  speed: number;
  /** From the stall out to the road, and how far along it they are. */
  way: Point[];
  far: number;
}

/**
 * The neighbours on their way to the stall and home again. Only for looks: the rules decide when somebody buys, and
 * whoever is seen coming is placed so far away that they arrive just then. Nothing here is saved.
 */
export class Neighbours {
  readonly all: Visitor[] = [];
  constructor(private g: GameState, private dice: () => number = Math.random) {}

  /** The way from the stall to the road, or null when it is blocked. */
  private way(t: Thing, from?: Point): Point[] | null {
    const s = sizeOf(t.kind, t.level);
    // Into the shop goes by the door in the middle. At the counter they leave the middle to the girls.
    const front = workSpots(t).slice(0, s.w), spots = from ? [from] : salesOf(t).kinds > 3 ? front : [...front.slice(1), front[0]];
    for (const spot of [...spots, ...workSpots(t)]) for (const goals of [ROAD, Array.from({ length: WORLD.w }, (_, x) => x)]) {
      const path = findPath(this.g.things, spot, goals.map((x) => ({ x, y: WORLD.h - 2 })));
      // The door is in the middle of the front, between two squares.
      const door = !from && salesOf(t).kinds > 3 && spot.y === t.y + s.h ? [{ x: t.x + s.w / 2 - 0.5, y: spot.y }] : [];
      if (path) { const all = [...door, spot, ...path], end = all[all.length - 1]; return [...all, { x: end.x, y: OUTSIDE }]; }
      if (from) return null;
    }
    return null;
  }
  private length(way: Point[]) { return way.slice(1).reduce((n, p, i) => n + Math.hypot(p.x - way[i].x, p.y - way[i].y), 0); }

  private place(v: Visitor, home: boolean) {
    let left = v.far;
    for (let i = 0; i + 1 < v.way.length; i++) {
      const a = v.way[i], b = v.way[i + 1], d = Math.hypot(b.x - a.x, b.y - a.y);
      if (left > d && i + 2 < v.way.length) { left -= d; continue; }
      const k = d ? Math.min(1, left / d) : 0, dx = (b.x - a.x) * (home ? 1 : -1), dy = (b.y - a.y) * (home ? 1 : -1);
      v.x = a.x + (b.x - a.x) * k; v.y = a.y + (b.y - a.y) * k;
      v.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
      return;
    }
  }

  /** Somebody has bought something, or found nothing and waves. */
  served(stall: number, basket: boolean): void {
    const v = this.all.find((q) => q.stall === stall && q.stage === 'come');
    const t = this.g.things.find((q) => q.id === stall);
    if (!v || !t) return;
    v.stage = 'there'; v.t = 0; v.far = 0; v.basket = basket;
    v.inside = basket && salesOf(t).kinds > 3;
    this.place(v, false);
    v.facing = basket ? 'up' : 'down';
  }

  /** Something was built or moved: find the way again. */
  rethink(): void {
    for (const v of [...this.all]) {
      const t = this.g.things.find((q) => q.id === v.stall);
      const way = t && this.way(t, v.stage === 'go' ? { x: Math.round(v.x), y: Math.min(WORLD.h - 2, Math.round(v.y)) } : undefined);
      if (!way) { this.all.splice(this.all.indexOf(v), 1); continue; }
      v.way = way;
      if (v.stage === 'go') v.far = 0;
    }
  }

  update(dt: number): void {
    for (const t of this.g.things) if (t.shop && !this.all.some((v) => v.stall === t.id && v.stage === 'come')) {
      // Nobody sets out before it is time, so the way is only looked for now and then.
      if (t.shop.next > 14 || Math.floor((t.shop.next + dt) * 2) === Math.floor(t.shop.next * 2)) continue;
      const way = this.way(t);
      if (!way) continue;
      const bike = this.dice() < 0.4, len = this.length(way), speed = Math.max(bike ? RIDE : WALK, len / (salesOf(t).every * 0.8));
      if (t.shop.next * speed > len || t.shop.next < 1) continue;
      const free = WHO.filter((w) => !this.all.some((v) => v.who === w));
      if (!free.length) continue;
      const who = free[Math.min(free.length - 1, Math.floor(this.dice() * free.length))];
      this.all.push({ stall: t.id, who, bike, x: 0, y: 0, facing: 'up', stage: 'come', t: 0, basket: false, inside: false, speed, way, far: len });
    }
    for (const v of [...this.all]) {
      const shop = this.g.things.find((t) => t.id === v.stall)?.shop;
      if (v.stage === 'come' && shop) { v.far = Math.min(v.far, shop.next * v.speed); this.place(v, false); }
      else if (v.stage === 'there') { if ((v.t += dt) > STAY) { v.stage = 'go'; v.inside = false; v.speed = v.bike ? RIDE : WALK; } }
      else {
        v.far += v.speed * dt;
        this.place(v, true);
        if (!shop || v.y >= OUTSIDE - 0.1) this.all.splice(this.all.indexOf(v), 1);
      }
    }
  }
}
