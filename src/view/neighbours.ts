import { WORLD } from '../data/balance';
import { findPath, isOpen, sizeOf, thingAt, workSpots, type Point } from '../core/grid';
import { salesOf } from '../core/rules';
import type { GameState, Thing } from '../core/state';
import type { Facing } from './farmer';

const WHO = ['farfar', 'farmor', 'granne', 'barn'];
const WALK = 2.4, RUSH = 3.2, RIDE = 4.6; // squares per second
/** Where they come from: the road below the farm, outside the picture. */
const ROAD = [17, 16, 18], OUTSIDE = WORLD.h + 2;
const STAY = 2.4;

/** How far in front of the animal the neighbour stops and walks, in squares, and how fast the two go home. */
const LEAD = 1.3, STROLL = 1.8;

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

/** A neighbour who comes to fetch what they wished for, and the square beside them where the girl hands it over. */
export interface Guest extends Visitor { beside: Point }
/** The longest time the walk to the stall may take, in seconds, and how long they stay after they got it. */
const LONGEST = 5, THANKS = 1;

/** A neighbour who fetches an animal that has been sold. */
export interface Move {
  id: number;
  who: Visitor;
  /** Where the animal is, in squares. */
  animal: Point; left: boolean; walks: boolean;
}

/**
 * The neighbours on their way to the stall and home again. Only for looks: the rules decide when somebody buys, and
 * whoever is seen coming is placed so far away that they arrive just then. Nothing here is saved.
 */
export class Neighbours {
  readonly all: Visitor[] = [];
  readonly moves: Move[] = [];
  readonly guests: Guest[] = [];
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

  private place(v: Pick<Visitor, 'way' | 'x' | 'y' | 'facing'>, home: boolean, far: number) {
    let left = far;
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
    this.place(v, false, v.far);
    v.facing = basket ? 'up' : 'down';
  }

  private get free() { return WHO.filter((w) => !this.all.some((v) => v.who === w) && !this.moves.some((m) => m.who.who === w) && !this.guests.some((v) => v.who === w)); }

  /** Two free squares side by side in front of the stall, beside those who buy something, and the way home from there. */
  private meeting(t: Thing): { beside: Point; way: Point[] } | null {
    const s = sizeOf(t.kind, t.level), mid = t.x + Math.floor(s.w / 2), y = t.y + s.h;
    const free = (p: Point) => isOpen(this.g.things, p) && !thingAt(this.g, p.x, p.y);
    for (const [girl, guest, row] of [[1, 2, 0], [-2, -3, 0], [1, 2, 1], [0, -1, 1], [0, 1, 1]]) {
      const beside = { x: mid + girl, y: y + row }, spot = { x: mid + guest, y: y + row };
      const way = free(beside) && free(spot) && this.way(t, spot);
      if (way) return { beside, way };
    }
    return null;
  }
  private guest(stall: number) { return this.guests.find((v) => v.stall === stall && v.stage !== 'go'); }
  /** Somebody sets out to fetch their wish, if nobody has yet. Null when there is no place to meet. */
  invite(t: Thing): Guest | null {
    const old = this.guest(t.id), meet = this.meeting(t);
    if (old && meet && old.way[0].x === meet.way[0].x && old.way[0].y === meet.way[0].y) { old.way = meet.way; return old; }
    // The stall has moved, or something stands there now.
    if (old) this.guests.splice(this.guests.indexOf(old), 1);
    if (!meet) return null;
    const from = this.free.length ? this.free : WHO, far = this.length(meet.way);
    const v: Guest = { stall: t.id, who: old?.who ?? from[Math.min(from.length - 1, Math.floor(this.dice() * from.length))], bike: false, x: 0, y: 0, facing: 'up', stage: 'come', t: 0, basket: false, inside: false, speed: Math.max(RUSH, far / LONGEST), ...meet, far };
    this.place(v, false, far);
    this.guests.push(v);
    return v;
  }
  /** Nobody is still on the way to fetch a wish there. */
  arrived(stall: number): boolean { return this.guest(stall)?.stage !== 'come'; }
  /** They have got it. */
  thank(stall: number): Guest | undefined {
    const v = this.guest(stall);
    if (v) { v.basket = true; v.t = 0; }
    return v;
  }
  private fetchWishes(dt: number): void {
    for (const v of [...this.guests]) {
      if (v.stage === 'come') {
        v.far = Math.max(0, v.far - v.speed * dt);
        this.place(v, false, v.far);
        if (!v.far) { v.stage = 'there'; v.facing = v.beside.x < v.x ? 'left' : 'right'; }
      } else if (v.stage === 'there') {
        if (v.basket && (v.t += dt) > THANKS) { v.stage = 'go'; v.speed = WALK; }
      } else {
        v.far += v.speed * dt;
        this.place(v, true, v.far);
        if (v.y >= OUTSIDE - 0.1) this.guests.splice(this.guests.indexOf(v), 1);
      }
    }
  }

  /** Somebody comes to fetch an animal. False when nobody can come, then it is just gone. */
  fetch(id: number, from: Point): boolean {
    const { free } = this;
    const path = free.length && findPath(this.g.things, { x: Math.round(from.x), y: Math.round(from.y) }, ROAD.map((x) => ({ x, y: WORLD.h - 2 })));
    if (!path) return false;
    const end = path[path.length - 1] ?? from, way = [{ ...from }, ...path, { x: end.x, y: OUTSIDE }];
    const who: Visitor = { stall: 0, who: free[Math.min(free.length - 1, Math.floor(this.dice() * free.length))], bike: false, x: 0, y: 0, facing: 'up', stage: 'come', t: 0, basket: false, inside: false, speed: RUSH, way, far: this.length(way) };
    this.place(who, false, who.far);
    this.moves.push({ id, who, animal: { ...from }, left: who.x < from.x, walks: false });
    return true;
  }
  /** The neighbour comes, says hello and walks home with the animal behind. */
  private lead(dt: number): void {
    for (const m of [...this.moves]) {
      const v = m.who, was = m.animal;
      if (v.stage === 'come') {
        v.far = Math.max(LEAD, v.far - v.speed * dt);
        this.place(v, false, v.far);
        if (v.far <= LEAD) { v.stage = 'there'; v.t = 0; v.facing = 'down'; }
      } else if (v.stage === 'there') { if ((v.t += dt) > STAY) { v.stage = 'go'; v.speed = STROLL; } }
      else {
        v.far += v.speed * dt;
        this.place(v, true, v.far);
        const a = { way: v.way, x: was.x, y: was.y, facing: v.facing };
        this.place(a, true, v.far - LEAD);
        if (Math.abs(a.x - was.x) > 0.001) m.left = a.x < was.x;
        m.animal = { x: a.x, y: a.y };
        m.walks = true;
        if (a.y >= OUTSIDE - 0.1) this.moves.splice(this.moves.indexOf(m), 1);
      }
    }
  }

  /** Something was built or moved: find the way again. */
  rethink(): void {
    for (const v of [...this.guests]) {
      const t = this.g.things.find((q) => q.id === v.stall);
      if (t && v.stage !== 'go' && !v.basket) { this.invite(t); continue; }
      const way = t && this.way(t, { x: Math.round(v.x), y: Math.min(WORLD.h - 2, Math.round(v.y)) });
      if (way) { v.way = way; v.far = 0; } else this.guests.splice(this.guests.indexOf(v), 1);
    }
    for (const v of [...this.all]) {
      const t = this.g.things.find((q) => q.id === v.stall);
      const way = t && this.way(t, v.stage === 'go' ? { x: Math.round(v.x), y: Math.min(WORLD.h - 2, Math.round(v.y)) } : undefined);
      if (!way) { this.all.splice(this.all.indexOf(v), 1); continue; }
      v.way = way;
      if (v.stage === 'go') v.far = 0;
    }
  }

  update(dt: number): void {
    this.lead(dt);
    this.fetchWishes(dt);
    for (const t of this.g.things) if (t.shop && !this.all.some((v) => v.stall === t.id && v.stage === 'come')) {
      // Nobody sets out before it is time, so the way is only looked for now and then.
      if (t.shop.next > 14 || Math.floor((t.shop.next + dt) * 2) === Math.floor(t.shop.next * 2)) continue;
      const way = this.way(t);
      if (!way) continue;
      const bike = this.dice() < 0.4, len = this.length(way), speed = Math.max(bike ? RIDE : WALK, len / (salesOf(t).every * 0.8));
      if (t.shop.next * speed > len || t.shop.next < 1) continue;
      const { free } = this;
      if (!free.length) continue;
      const who = free[Math.min(free.length - 1, Math.floor(this.dice() * free.length))];
      this.all.push({ stall: t.id, who, bike, x: 0, y: 0, facing: 'up', stage: 'come', t: 0, basket: false, inside: false, speed, way, far: len });
    }
    for (const v of [...this.all]) {
      const shop = this.g.things.find((t) => t.id === v.stall)?.shop;
      if (v.stage === 'come' && shop) { v.far = Math.min(v.far, shop.next * v.speed); this.place(v, false, v.far); }
      else if (v.stage === 'there') { if ((v.t += dt) > STAY) { v.stage = 'go'; v.inside = false; v.speed = v.bike ? RIDE : WALK; } }
      else {
        v.far += v.speed * dt;
        this.place(v, true, v.far);
        if (!shop || v.y >= OUTSIDE - 0.1) this.all.splice(this.all.indexOf(v), 1);
      }
    }
  }
}
