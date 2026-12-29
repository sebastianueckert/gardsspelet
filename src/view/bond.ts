import { findPath, sizeOf, thingAt, type Point } from '../core/grid';
import { onPath } from '../data/balance';
import type { GameState, Thing } from '../core/state';

/** What the hearts of a hen lead to, see also FULL_TRUST_BONUS_EVERY for the fifth one. They add up. */
export const CLUCKS_FROM = 2, GREETS_FROM = 3, FOLLOWS_FROM = 4;

const TILE = 24;
/** All distances are in squares, all times in seconds. */
const NEAR = 4.5;
/** She has to go at least this far away before it is a new meeting. */
const GONE = 6.5;
/** One hen does not greet again before this, and two hens never at the same moment, so that it stays calm. */
export const CLUCK_REST = 45, CLUCK_GAP = 2.5;
const LOOKS = 1.2, GREETS = 1.8, FOLLOWS = 20, RUN = 2.4, STRIDE = 1.6;
/** So many hens at most are on their way to the girls or with them. */
export const COMPANY = 3;
/** A girl who runs off to work is not chased across the farm. */
const TOO_FAR = 9, FROM_HOME = 14;

/** A hen as she is drawn. x, y are pixels in the world. */
export interface Bird { x: number; y: number; left: boolean; act: string; t: number }
export interface Friend {
  id: number; hearts: number; bird: Bird; home: Thing;
  /** She has eggs or chicks to look after, so she only clucks. */
  stays: boolean;
  /** A cow is as long as two squares, so she stands a little farther away. */
  wide?: boolean;
}
interface Visit {
  mode: 'free' | 'look' | 'run' | 'greet' | 'follow' | 'home';
  left: number; girl: number; path: Point[]; rest: number; met: boolean; think: number; pecks: number;
  /** The square beside a girl where she stands or is going to stand. */
  spot: Point | null;
}

const withGirl = (v: Visit) => v.mode === 'run' || v.mode === 'greet' || v.mode === 'follow';
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const squareOf = (b: Point): Point => ({ x: Math.floor(b.x / TILE), y: Math.floor(b.y / TILE) });
/** Where a hen stands in a square: her whole tap circle lies inside it, so she never covers what is beside her. */
const feet = (p: Point): Point => ({ x: (p.x + 0.5) * TILE, y: (p.y + 0.78) * TILE });

/** Hens that know the girls: they look up, come running and walk along. Only for looks, nothing of it is saved. */
export class Bond {
  private visits = new Map<number, Visit>();
  private gap = 0;

  /**
   * `clear` says if a hen in this square would cover nothing that can be tapped.
   * `cluck` and `glad` tell the scene that a hen says something, and that she has reached a girl.
   */
  constructor(private g: GameState, private clear: (p: Point) => boolean, private cluck: (id: number) => void, private glad: (id: number) => void, private dice: () => number = Math.random) {}

  /** Does she walk by herself now? Then the scene does not move her. */
  busy(id: number) { return (this.visits.get(id)?.mode ?? 'free') !== 'free'; }
  /** She has something else to do, for example to sit on her eggs. */
  drop(id: number) { const v = this.visits.get(id); if (v) { v.mode = 'free'; v.path = []; } }

  /** `girls` are the squares where they are now, null for one who sits on the cart. */
  update(dt: number, friends: Friend[], girls: (Point | null)[]): void {
    this.gap -= dt;
    for (const id of this.visits.keys()) if (!friends.some((f) => f.id === id)) this.visits.delete(id);
    for (const f of friends) {
      let v = this.visits.get(f.id);
      // After a start they do not all greet at once.
      if (!v) this.visits.set(f.id, v = { mode: 'free', left: 0, girl: 0, path: [], rest: this.dice() * 6, met: false, think: 0, pecks: 0, spot: null });
      v.rest -= dt;
      if (v.mode === 'free') this.meet(f, v, girls); else this.go(dt, f, v, girls);
    }
  }

  private meet(f: Friend, v: Visit, girls: (Point | null)[]): void {
    const at = this.at(f.bird), d = girls.map((q) => (q ? far(q, at) : Infinity)), i = d[1] < d[0] ? 1 : 0;
    if (d[i] > GONE) v.met = false;
    if (v.met || v.rest > 0 || this.gap > 0 || f.hearts < CLUCKS_FROM || d[i] > NEAR) return;
    v.met = true; v.rest = CLUCK_REST; this.gap = CLUCK_GAP;
    v.mode = 'look'; v.left = LOOKS; v.girl = i;
    // On her nest she only says hello.
    if (f.bird.act !== 'sit') { this.show(f.bird, 'cluck'); this.face(f.bird, girls[i]!); }
    this.cluck(f.id);
  }

  private go(dt: number, f: Friend, v: Visit, girls: (Point | null)[]): void {
    const b = f.bird, girl = girls[v.girl];
    v.left -= dt; v.think -= dt;
    if (v.mode === 'home') { if (this.walk(b, v, STRIDE * dt)) this.drop(f.id); return; }
    // Eggs or chicks come first, also in the middle of a walk.
    if (v.mode !== 'look' && f.stays) return this.goHome(f, v);
    if (v.mode === 'look') {
      if (v.left > 0) return;
      const others = [...this.visits.values()].filter(withGirl).length;
      if (f.hearts < GREETS_FROM || f.stays || !girl || others >= COMPANY || !this.wayTo(f, v, girl)) return this.goHome(f, v);
      v.mode = 'run'; v.left = 7;
      return;
    }
    if (v.mode === 'greet') {
      if (v.left > 0) return;
      if (f.hearts < FOLLOWS_FROM) return this.goHome(f, v);
      v.mode = 'follow'; v.left = FOLLOWS;
      return;
    }
    if (!girl || v.left <= 0 || far(girl, this.at(b)) > TOO_FAR || far(f.home, this.at(b)) > FROM_HOME) return this.goHome(f, v);
    // The girl has walked on: find the way again, but not in every picture.
    const end = v.path[v.path.length - 1] ?? squareOf(b);
    if (v.think <= 0 && far(end, girl) > 2) { v.think = 0.4; this.wayTo(f, v, girl); }
    const there = this.walk(b, v, RUN * dt);
    if (v.mode === 'run') {
      if (!there) return;
      if (far(girl, this.at(b)) > (f.wide ? 3.5 : 2.5)) return;
      v.mode = 'greet'; v.left = GREETS;
      this.show(b, 'cluck'); this.face(b, girl);
      this.glad(f.id);
    } else if (there && (b.act === 'walk' || (v.pecks -= dt) <= 0)) {
      v.pecks = 1.2 + this.dice() * 2;
      this.show(b, this.dice() < 0.4 ? 'peck' : 'idle');
      this.face(b, girl);
    }
  }

  private at(b: Point): Point { return { x: b.x / TILE - 0.5, y: b.y / TILE - 0.78 }; }
  private face(b: Bird, girl: Point) { const dx = girl.x - this.at(b).x; if (Math.abs(dx) > 0.2) b.left = dx < 0; }
  private show(b: Bird, act: string) { if (b.act !== act) { b.act = act; b.t = 0; } }

  /** Hens walk round fields and houses. */
  private path(from: Point, goals: Point[]) { return goals.length ? findPath(this.g.things, from, goals, true) : null; }

  /** The way to a free square beside a girl, where no other hen stands. */
  private wayTo(f: Friend, v: Visit, girl: Point): boolean {
    const gx = Math.round(girl.x), gy = Math.round(girl.y), goals: Point[] = [];
    const taken = [...this.visits].filter(([id, o]) => id !== f.id && withGirl(o)).map(([, o]) => o.spot);
    const by = f.wide ? 2 : 1, room = f.wide ? 2 : 0.5;
    for (let y = gy - 1; y <= gy + 1; y++) for (let x = gx - by; x <= gx + by; x++) {
      const p = { x, y };
      if ((x === gx && y === gy) || (f.wide && (Math.abs(x - gx) < 2 || !this.clear({ x: x - 1, y }) || !this.clear({ x: x + 1, y }))) || taken.some((q) => q && far(q, p) < room) || thingAt(this.g, x, y) || (onPath(x, y) && y >= 14) || !this.clear(p)) continue;
      goals.push(p);
    }
    const way = this.path(squareOf(f.bird), goals);
    if (!way) return false;
    v.path = way;
    v.spot = way[way.length - 1] ?? squareOf(f.bird);
    return true;
  }

  private goHome(f: Friend, v: Visit): void {
    const s = sizeOf(f.home.kind, f.home.level), at = squareOf(f.bird), y = f.home.y + s.h;
    v.path = [];
    // The yard in front of the henhouse, where the scene lets her wander.
    if (at.x >= f.home.x - 1 && at.x <= f.home.x + s.w + 1 && at.y >= y && at.y <= y + 3) return this.drop(f.id);
    const yard: Point[] = [];
    for (let yy = y + 1; yy <= y + 2; yy++) for (let x = f.home.x; x < f.home.x + s.w; x++) if (!thingAt(this.g, x, yy)) yard.push({ x, y: yy });
    const way = this.path(at, yard);
    if (!way?.length) return this.drop(f.id);
    v.path = way; v.mode = 'home';
  }

  /** Moves along the path, in squares. True when she stands at its end. */
  private walk(b: Bird, v: Visit, step: number): boolean {
    let left = step * TILE;
    while (left > 0 && v.path.length) {
      const p = feet(v.path[0]), dx = p.x - b.x, dy = p.y - b.y, d = Math.hypot(dx, dy);
      if (Math.abs(dx) > 1) b.left = dx < 0;
      b.act = 'walk';
      if (d <= left) { b.x = p.x; b.y = p.y; left -= d; v.path.shift(); } else { b.x += (dx / d) * left; b.y += (dy / d) * left; left = 0; }
    }
    return !v.path.length;
  }
}
