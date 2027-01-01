import { CART_SECONDS, MAX_TRUST, WORLD, isWild } from '../data/balance';
import { hearts } from '../core/rules';
import { findPath, sizeOf, thingAt, type Point } from '../core/grid';
import type { GameState, Thing } from '../core/state';

/**
 * Where the horse and the cart are and which way they face. No drawing and nothing that is saved:
 * the rules only know how long the cart will be away.
 *
 * Positions are art pixels. A step down the screen looks shorter than a step to the side, so all
 * lengths and turns are worked out on the ground, where y is stretched by 1 / TILT.
 */

/** These five have to agree with tools/art/horse.py. */
const TILT = 0.6;
const HITCH = 28; // from the horse back to the hitch
const REACH = 21; // from the hitch back to the middle of the cart
const STRIDE = 55;
const SPOKE = (2 * Math.PI * 7) / 6; // how far the cart rolls until the wheels look the same again

const TILE = 24;
/** The middle of the road, as it is painted in tools/art/ground.py, from the cart down to the edge of the world. */
const ROAD: Point[] = [{ x: 398, y: 446 }, { x: 420, y: 490 }, { x: 428, y: 560 }, { x: 420, y: 640 }];
const OUTSIDE = 735;

const WAIT = 0.25; // the shortest time between "send" and leaving
const TURN_AROUND = 2.6; // seconds after "send": out of the picture, on the way home again
const AT_CART = CART_SECONDS - 0.95; // the rest is for backing into place

export interface Pose { x: number; y: number; a: number }
interface Both { horse: Pose; cart: Pose; /** ground covered by each, backwards counts down */ walked: number; rolled: number }

const ground = (p: Point): Point => ({ x: p.x, y: p.y / TILT });
const screen = (x: number, y: number, a: number): Pose => ({ x, y: y * TILT, a });
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
/** The shortest way round from one direction to another. */
export const turnTo = (from: number, to: number) => { const d = (to - from) % (2 * Math.PI); return d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d; };
const clamp = (v: number) => Math.max(0, Math.min(1, v));

/** Rounds the corners and puts a point on every second pixel of ground. */
function smooth(points: Point[]): Point[] {
  let p = points.map(ground);
  for (let n = 0; n < 3; n++) {
    const q = [p[0]];
    for (let i = 0; i + 1 < p.length; i++) {
      const a = p[i], b = p[i + 1];
      q.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 }, { x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
    }
    q.push(p[p.length - 1]);
    p = q;
  }
  const out = [p[0]];
  let last = p[0];
  for (let i = 1; i < p.length; i++) {
    let d = far(last, p[i]);
    while (d >= 2) {
      last = { x: last.x + ((p[i].x - last.x) * 2) / d, y: last.y + ((p[i].y - last.y) * 2) / d };
      out.push(last);
      d = far(last, p[i]);
    }
  }
  return out;
}

/** The horse walks along the points and the cart follows where the shafts pull it. */
function pull(way: Point[], horseA: number, cartA: number): Both[] {
  const at = (h: Point, a: number) => ({ x: h.x - Math.cos(a) * HITCH, y: h.y - Math.sin(a) * HITCH });
  let hitch = at(way[0], horseA), cart = { x: hitch.x - Math.cos(cartA) * REACH, y: hitch.y - Math.sin(cartA) * REACH };
  let a = horseA, rolled = 0;
  return way.map((h, i) => {
    const next = way[Math.min(way.length - 1, i + 4)], prev = way[Math.max(0, i - 4)];
    a += Math.max(-0.09, Math.min(0.09, turnTo(a, Math.atan2(next.y - prev.y, next.x - prev.x))));
    hitch = at(h, a);
    const ca = Math.atan2(hitch.y - cart.y, hitch.x - cart.x);
    const now = { x: hitch.x - Math.cos(ca) * REACH, y: hitch.y - Math.sin(ca) * REACH };
    rolled += far(cart, now);
    cart = now;
    return { horse: screen(h.x, h.y, a), cart: screen(cart.x, cart.y, ca), walked: i * 2, rolled };
  });
}

const LEFT = -Math.PI, UP = -Math.PI / 2;

/** Everything about one trip, worked out when the cart leaves so that nobody drives through a new hen house. */
export class Trip {
  readonly out: Both[];
  readonly home: Both[];
  constructor(g: GameState, readonly park: Point) {
    const horse = harnessSpot(park), road = wayOut(g, park);
    const { x, y } = horse;
    this.out = pull(smooth([horse, { x: x - 10, y: y + 1 }, { x: x - 13, y: y + 12 }, { x: x - 5, y: y + 27 }, ...road, { x: road[road.length - 1].x, y: OUTSIDE }]), LEFT, LEFT);
    // Home again: past its place along the road, then backwards round the corner.
    const end = road[road.length - 1];
    this.home = pull(smooth([{ x: end.x, y: OUTSIDE - 55 }, ...[...road].reverse(), { x: x + 5, y: y + 4 }, { x: x + 3, y: y - 26 }, { x: x + 3, y: y - 55 }]), UP, UP);
    const from = this.home[this.home.length - 1], bend = turnTo(from.horse.a, from.cart.a);
    const a = ground(from.cart), b = ground(park), k = far(a, b) * 0.85;
    let { walked, rolled } = from, was = from;
    for (let i = 1; i <= 60; i++) {
      const t = i / 60, u = 1 - t;
      const p1 = { x: a.x - Math.cos(from.cart.a) * k * 0.6, y: a.y - Math.sin(from.cart.a) * k * 0.6 }, p2 = { x: b.x - k * 0.6, y: b.y };
      const bez = (q: 'x' | 'y') => u * u * u * a[q] + 3 * u * u * t * p1[q] + 3 * u * t * t * p2[q] + t * t * t * b[q];
      const d = (q: 'x' | 'y') => u * u * (p1[q] - a[q]) + 2 * u * t * (p2[q] - p1[q]) + t * t * (b[q] - p2[q]);
      const ca = Math.atan2(-d('y'), -d('x')), ha = ca - bend * u, c = { x: bez('x'), y: bez('y') };
      const h = { x: c.x + Math.cos(ca) * REACH + Math.cos(ha) * HITCH, y: c.y + Math.sin(ca) * REACH + Math.sin(ha) * HITCH };
      walked -= far(h, ground(was.horse)); rolled -= far(c, ground(was.cart));
      was = { horse: screen(h.x, h.y, ha), cart: screen(c.x, c.y, ca), walked, rolled };
      this.home.push(was);
    }
  }

  /** `t` is the time since the cart was sent, `start` when the horse was ready. */
  at(t: number, start: number): Both & { homeward: boolean } {
    const pick = (l: Both[], from: number, to: number, k: number) => {
      const i = from + (to - from) * clamp(k), a = l[Math.floor(i)], b = l[Math.min(l.length - 1, Math.floor(i) + 1)], q = i % 1;
      const mix = (m: Pose, n: Pose): Pose => ({ x: m.x + (n.x - m.x) * q, y: m.y + (n.y - m.y) * q, a: m.a + turnTo(m.a, n.a) * q });
      return { horse: mix(a.horse, b.horse), cart: mix(a.cart, b.cart), walked: a.walked + (b.walked - a.walked) * q, rolled: a.rolled + (b.rolled - a.rolled) * q };
    };
    if (t < TURN_AROUND) return { ...pick(this.out, 0, this.out.length - 1, clamp((t - start) / (TURN_AROUND - start)) ** 1.4), homeward: false };
    const corner = this.home.length - 61;
    if (t < AT_CART) return { ...pick(this.home, 0, corner, 1 - (1 - (t - TURN_AROUND) / (AT_CART - TURN_AROUND)) ** 1.4), homeward: true };
    const k = clamp((t - AT_CART) / (CART_SECONDS - AT_CART));
    return { ...pick(this.home, corner, this.home.length - 1, k * k * (3 - 2 * k)), homeward: true };
  }
}

/** Where the cart stands: the middle of it, on the ground. */
export const parkSpot = (cart: Thing): Point => { const s = sizeOf(cart.kind); return { x: (cart.x + s.w / 2) * TILE, y: (cart.y + s.h) * TILE - 6 }; };
/** The horse in front of the parked cart, facing left. */
export const harnessSpot = (park: Point): Point => ({ x: park.x - HITCH - REACH, y: park.y });

const taken = (g: GameState, x: number, y: number, half: number) => {
  for (let q = Math.floor((x - half) / TILE); q <= Math.floor((x + half) / TILE); q++) {
    const t = thingAt(g, q, Math.floor(y / TILE));
    if ((t && t.kind !== 'cart') || isWild(q, Math.floor(y / TILE))) return true;
  }
  return false;
};

/** Down the painted road, or round whatever has been built on it. */
function wayOut(g: GameState, park: Point): Point[] {
  let free = true;
  for (let i = 0; i + 1 < ROAD.length; i++) for (let k = 0; k < 1; k += 0.2) {
    const x = ROAD[i].x + (ROAD[i + 1].x - ROAD[i].x) * k, y = ROAD[i].y + (ROAD[i + 1].y - ROAD[i].y) * k;
    if (y < (WORLD.h - 1) * TILE && taken(g, x, y, 9)) free = false;
  }
  if (free) return ROAD;
  const from = { x: Math.floor((park.x - 50) / TILE), y: Math.floor(park.y / TILE) + 1 };
  const goals = Array.from({ length: WORLD.w }, (_, x) => ({ x, y: WORLD.h - 2 }));
  const path = findPath(g.things, from, goals);
  if (!path || path.length < 2) return ROAD;
  return path.map((p) => ({ x: (p.x + 0.5) * TILE, y: (p.y + 0.7) * TILE }));
}

const MEADOW: Point = { x: 318, y: 392 };
/** What the hearts of the horse lead to. With every heart up to there she also does what came before. */
export const LOOKS_UP_FROM = 2, COMES_FROM = 3, GRAZES_NEAR_FROM = 4;
/** In art pixels and seconds: how near a girl has to come, how far from the meadow the horse goes, how long she stays, and the rest before she greets again (the last is for five hearts). */
const SEES = 170, ROAMS = 150, STAYS = 3, GREET_REST = 60, GREET_REST_BEST = 25;

export class Outfit {
  mode: 'free' | 'coming' | 'ready' | 'drive' = 'free';
  horse: Pose;
  cart: Pose | null = null;
  homeward = false;
  /** 0-1: where in the stride, and where between two spokes. */
  stride = 0; spoke = 0;
  /** Ground pixels per second. */
  speed = 0;
  grazing = true;
  private way: Point[] = [];
  private trip: Trip | null = null;
  private start = WAIT;
  private linger = 0;
  private rest = 8;
  private look = 1;
  private pace = 70;
  private new = true;
  /** Where the girls on foot are, in art pixels. */
  girls: Point[] = [];
  /** She says hello to a girl. `close` means that she has walked up to her, `left` that the girl is to her left. */
  greets: (close: boolean, left: boolean) => void = () => {};
  /** The girl she walks up to or looks at, and seconds until she goes on grazing. */
  private girl: Point | null = null;
  private stay = 0;
  private shy = 5;
  private cartAt: Point = MEADOW;

  constructor(private g: GameState, private dice: () => number = Math.random) {
    const p = this.spot(true);
    this.horse = { ...p, a: 0 };
  }

  private free(p: Point) { return !taken(this.g, p.x, p.y, 34) && !taken(this.g, p.x, p.y - 8, 34); }
  /** A place to graze, near the cart but out of the way. */
  private spot(first = false): Point {
    if (first && this.free(MEADOW)) return MEADOW;
    const good: Point[] = [];
    for (let n = 0; n < 24; n++) {
      const p = { x: MEADOW.x + (this.dice() - 0.7) * 90, y: MEADOW.y + (this.dice() - 0.4) * 70 };
      if (this.free(p)) { good.push(p); break; }
    }
    if (good.length) return good[0];
    let best = MEADOW, d = Infinity;
    for (let y = 3; y < WORLD.h - 1; y++) for (let x = 3; x < WORLD.w - 3; x++) {
      const p = { x: (x + 0.5) * TILE, y: (y + 0.6) * TILE }, q = far(p, MEADOW);
      if (q < d && this.free(p)) { best = p; d = q; }
    }
    return best;
  }

  /** Nothing stands between two places. */
  private clear(a: Point, b: Point) {
    const n = Math.ceil(far(a, b) / 10);
    for (let i = 0; i <= n; i++) if (taken(this.g, a.x + ((b.x - a.x) * i) / (n || 1), a.y + ((b.y - a.y) * i) / (n || 1), 14)) return false;
    return true;
  }
  /** A free place beside a girl, from where the horse also finds straight back to the cart. */
  private beside(girl: Point, out: number): Point | undefined {
    const side = this.horse.x < girl.x ? -1 : 1;
    return [side, -side].flatMap((q) => [0, 14, -14].map((dy) => ({ x: girl.x + q * out, y: girl.y + dy })))
      .find((p) => far(p, MEADOW) < ROAMS && this.free(p) && this.clear(this.horse, p) && this.clear(p, { x: this.cartAt.x - 4, y: this.cartAt.y - 20 }));
  }
  /** A girl is near, and the horse knows her well. */
  private meet(): boolean {
    const n = hearts(this.g.horse);
    if (this.shy > 0 || n < LOOKS_UP_FROM) return false;
    const girl = this.girls.filter((q) => far(q, this.horse) < SEES).sort((a, b) => far(a, this.horse) - far(b, this.horse))[0];
    if (!girl) return false;
    this.shy = n === MAX_TRUST ? GREET_REST_BEST : GREET_REST;
    this.girl = girl;
    const to = n >= COMES_FROM && this.beside(girl, 38);
    if (to) this.walkTo([to], 60); else this.greet(false);
    return true;
  }
  private greet(close: boolean) { this.grazing = false; this.speed = 0; this.stay = STAYS; this.greets(close, this.girl!.x < this.horse.x); }

  private walkTo(points: Point[], pace: number) { this.way = smooth([this.horse, ...points]); this.pace = pace; this.grazing = false; }
  private step(dt: number) {
    if (!this.way.length) { this.speed = 0; return; }
    const here = ground(this.horse), aim = this.way[Math.min(4, this.way.length - 1)];
    const want = far(here, aim) > 0.5 ? Math.atan2(aim.y - here.y, aim.x - here.x) : this.horse.a;
    const off = turnTo(this.horse.a, want), most = Math.max(6, this.pace / 14) * dt;
    this.horse.a += Math.max(-most, Math.min(most, off));
    // It turns first when it has to go the other way.
    let go = this.pace * dt * (Math.abs(off) > 1.2 ? 0.25 : 1);
    this.speed = go / dt;
    this.stride = (this.stride + go / STRIDE) % 1;
    while (go > 0 && this.way.length) {
      const p = this.way[0], h = ground(this.horse), d = far(h, p);
      if (d <= go) { this.horse.x = p.x; this.horse.y = p.y * TILT; go -= d; this.way.shift(); }
      else { this.horse.x += ((p.x - h.x) / d) * go; this.horse.y += (((p.y - h.y) / d) * go) * TILT; go = 0; }
    }
  }

  /** `left` is what remains of a trip, or null. `wanted` means the girls are loading the cart, `aboard` that the driver sits on it. */
  update(dt: number, park: Point, left: number | null, wanted: boolean, aboard = true): void {
    const spot = this.cartAt = harnessSpot(park);
    const stand = () => { this.mode = 'ready'; this.way = []; this.speed = 0; this.grazing = false; this.horse = { ...spot, a: LEFT }; };
    if (left !== null) {
      const t = CART_SECONDS - left;
      if (this.new) stand(); // the game was closed during the trip
      if (this.mode === 'free') this.fetch(spot);
      if (this.mode === 'coming') {
        let len = 0;
        for (let i = 1; i < this.way.length; i++) len += far(this.way[i - 1], this.way[i]);
        this.pace = Math.max(this.pace, len / Math.max(0.1, 0.7 - t));
        this.step(dt);
        if (!this.way.length || t > 1) stand();
      }
      if (this.mode === 'ready' && t >= WAIT && (aboard || t > 1)) { this.trip = new Trip(this.g, park); this.start = this.new ? WAIT : t; this.mode = 'drive'; }
      if (this.mode === 'drive') {
        const p = this.trip!.at(t, this.start), was = this.cart ?? { ...park, a: LEFT };
        this.speed = dt > 0 ? far(ground(was), ground(p.cart)) / dt : 0;
        this.horse = p.horse; this.cart = p.cart; this.homeward = p.homeward;
        const part = (v: number, one: number) => (((v / one) % 1) + 1) % 1;
        this.stride = part(p.walked, STRIDE); this.spoke = part(p.rolled, SPOKE);
      }
      this.linger = 0.8;
    } else {
      if (this.mode === 'drive') { stand(); this.cart = null; this.trip = null; this.homeward = false; }
      if (wanted) {
        this.linger = 0.8;
        if (this.mode === 'free') this.fetch(spot);
      }
      if (this.mode === 'coming') { this.step(dt); if (!this.way.length) stand(); }
      if (this.mode !== 'free' && !wanted && (this.linger -= dt) <= 0) {
        this.mode = 'free';
        this.walkTo([{ x: spot.x - 18, y: spot.y }, this.spot(true)], 75);
      }
      if (this.mode === 'free') this.wander(dt);
    }
    this.new = false;
  }

  private fetch(spot: Point) {
    this.mode = 'coming'; this.girl = null;
    this.walkTo([{ x: spot.x - 4, y: spot.y - 20 }, { x: spot.x + 14, y: spot.y - 19 }, { x: spot.x + 20, y: spot.y - 9 }, { x: spot.x + 14, y: spot.y }, spot], 95);
  }

  private wander(dt: number) {
    this.shy -= dt;
    if (this.way.length) {
      this.step(dt);
      if (this.way.length) return;
      this.speed = 0;
      // The girl may have walked on in the meantime.
      const near = this.girl && this.girls.find((q) => far(q, this.horse) < 70);
      if (near) { this.girl = near; this.greet(true); } else { this.girl = null; this.graze(); }
    }
    if (this.girl) {
      const a = ground(this.horse), b = ground(this.girl), off = turnTo(this.horse.a, Math.atan2(b.y - a.y, b.x - a.x));
      this.horse.a += Math.max(-4 * dt, Math.min(4 * dt, off));
      if ((this.stay -= dt) < 0) { this.girl = null; this.graze(); }
      return;
    }
    if (this.meet()) return;
    // Somebody may have built on the meadow.
    if ((this.look -= dt) < 0) { this.look = 1; if (!this.free(this.horse)) this.rest = 0; }
    if ((this.rest -= dt) < 0) {
      if (this.grazing && this.dice() < 0.5) { this.grazing = false; this.rest = 2.5; } // looks up
      else this.walkTo([this.nearGirl() ?? this.spot()], 45);
    }
  }
  private graze() { this.grazing = true; this.rest = 9 + this.dice() * 10; }
  /** With many hearts she likes to graze where the girls are. */
  private nearGirl(): Point | undefined {
    const girl = hearts(this.g.horse) >= GRAZES_NEAR_FROM && this.dice() < 0.6 && this.girls[this.dice() < 0.5 ? 0 : this.girls.length - 1];
    return girl ? this.beside(girl, 60) : undefined;
  }
}
