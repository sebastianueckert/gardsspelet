import { bearsApples, BUILDINGS, DECOR, DECOR_LAND, HOUSES, KEEP_FREE, TROUGH_NEAR, WORLD, isFestive, isWild, onPath, onRoad } from '../data/balance';
import type { Building } from '../data/balance';
import type { GameState, Thing } from './state';

export interface Point { x: number; y: number }

/** Houses grow when they are improved, so ask with the level when there is one. */
export const sizeOf = (kind: string, level = 1): Building => {
  const b = BUILDINGS[kind] ?? { w: 1, h: 1, solid: true, fixed: true }, step = level > 1 && HOUSES[kind]?.[level - 1];
  return step ? { ...b, w: step.w, h: step.h } : b;
};
const covers = (t: Thing, x: number, y: number) => {
  if (t.away) return false;
  const s = sizeOf(t.kind, t.level);
  return x >= t.x && y >= t.y && x < t.x + s.w && y < t.y + s.h;
};
export const thingAt = (g: GameState, x: number, y: number) => g.things.find((t) => covers(t, x, y));

/** 0 = blocked, 1 = open, 2 = a field: the farmer rather walks round it. */
function walkMap(things: Thing[]): Uint8Array {
  const open = new Uint8Array(WORLD.w * WORLD.h);
  for (let y = 0; y < WORLD.h; y++) for (let x = 0; x < WORLD.w; x++) open[y * WORLD.w + x] = isWild(x, y) ? 0 : 1;
  for (const t of things) {
    if (t.away) continue;
    const s = sizeOf(t.kind, t.level);
    const mark = s.solid ? 0 : 2;
    for (let y = t.y; y < t.y + s.h; y++) for (let x = t.x; x < t.x + s.w; x++)
      if (x >= 0 && y >= 0 && x < WORLD.w && y < WORLD.h) open[y * WORLD.w + x] = open[y * WORLD.w + x] && mark;
  }
  return open;
}

export const isOpen = (things: Thing[], p: Point) => walkMap(things)[Math.round(p.y) * WORLD.w + Math.round(p.x)] > 0;

/** Squares the farmer can stand on to work with a thing. In front of it comes first. */
export function workSpots(t: Thing): Point[] {
  const s = sizeOf(t.kind, t.level);
  const spots: Point[] = [];
  const mid = t.x + Math.floor(s.w / 2);
  const row = Array.from({ length: s.w }, (_, i) => t.x + i).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid));
  for (const x of row) spots.push({ x, y: t.y + s.h });
  for (let y = t.y + s.h - 1; y >= t.y; y--) spots.push({ x: t.x - 1, y }, { x: t.x + s.w, y });
  for (const x of row) spots.push({ x, y: t.y - 1 });
  return spots;
}

/** Shortest walk with 8 directions and no corner cutting. Includes the end, not the start. Null when there is no way. `round` means never through a field. */
export function findPath(things: Thing[], from: Point, goals: Point[], round = false): Point[] | null {
  const W = WORLD.w, open = walkMap(things);
  if (round) for (let i = 0; i < open.length; i++) if (open[i] === 2) open[i] = 0;
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < WORLD.h && open[y * W + x] > 0;
  const goal = new Set(goals.filter((p) => at(p.x, p.y)).map((p) => p.y * W + p.x));
  if (!goal.size) return null;
  const start = from.y * W + from.x;
  const dist = new Float64Array(W * WORLD.h).fill(Infinity);
  const prev = new Int32Array(W * WORLD.h).fill(-1);
  const done = new Uint8Array(W * WORLD.h);
  dist[start] = 0;
  const queue = [start];
  while (queue.length) {
    let b = 0;
    for (let i = 1; i < queue.length; i++) if (dist[queue[i]] < dist[queue[b]]) b = i;
    const cur = queue.splice(b, 1)[0];
    if (done[cur]) continue;
    done[cur] = 1;
    if (goal.has(cur)) {
      const path: Point[] = [];
      for (let c = cur; c !== start; c = prev[c]) path.push({ x: c % W, y: Math.floor(c / W) });
      return path.reverse();
    }
    const cx = cur % W, cy = Math.floor(cur / W);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const x = cx + dx, y = cy + dy;
      if (!at(x, y) || (dx && dy && (!at(cx + dx, cy) || !at(cx, cy + dy)))) continue;
      const n = y * W + x, d = dist[cur] + (dx && dy ? Math.SQRT2 : 1) * (open[n] === 2 ? 3 : 1);
      if (d < dist[n] - 1e-9) { dist[n] = d; prev[n] = cur; queue.push(n); }
    }
  }
  return null;
}

function reachable(things: Thing[], from: Point): Set<number> {
  const W = WORLD.w, open = walkMap(things), start = from.y * W + from.x;
  const seen = new Set([start]);
  for (const c of seen) {
    const x = c % W;
    for (const n of [c - W, c + W, ...(x > 0 ? [c - 1] : []), ...(x < W - 1 ? [c + 1] : [])]) if (open[n] > 0) seen.add(n);
  }
  return seen;
}

/** The bought apple trees that no girl can get to from there, for example behind a fence. */
export function cutOff(things: Thing[], from: Point): Thing[] {
  const trees = things.filter((t) => DECOR[t.kind] && bearsApples(t.kind));
  if (!trees.length) return trees;
  const reach = reachable(things, from);
  return trees.filter((t) => !workSpots(t).some((p) => reach.has(p.y * WORLD.w + p.x)));
}

const levelOf = (g: GameState, id?: number) => g.things.find((t) => t.id === id)?.level ?? 1;

/**
 * Where a farmer stands once the farm looks like this: on her square, or beside a building that has just been
 * put there. Null when something would be out of her reach. Nobody has to get to a decoration.
 */
export function standing(things: Thing[], from: Point): Point | null {
  const open = walkMap(things);
  const all = (reach: Set<number>) => things.every((t) => !!DECOR[t.kind] || workSpots(t).some((p) => reach.has(p.y * WORLD.w + p.x)));
  if (open[from.y * WORLD.w + from.x]) return all(reachable(things, from)) ? { x: from.x, y: from.y } : null;
  const squares: Point[] = [];
  for (let y = 0; y < WORLD.h; y++) for (let x = 0; x < WORLD.w; x++) if (open[y * WORLD.w + x]) squares.push({ x, y });
  squares.sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y));
  const closed = new Set<number>();
  for (const p of squares) {
    if (closed.has(p.y * WORLD.w + p.x)) continue;
    const reach = reachable(things, p);
    if (all(reach)) return p;
    for (const n of reach) closed.add(n);
  }
  return null;
}

/** The trough belongs in the hen yard: in front of the henhouse or beside its front. Then the hens never walk through the house. */
export function inYard(g: GameState, x: number, y: number): boolean {
  const home = g.things.find((t) => t.kind === 'henhouse'), w = sizeOf('trough').w;
  if (!home) return true;
  const s = sizeOf(home.kind, home.level), front = home.y + s.h;
  return x + w >= home.x - TROUGH_NEAR + 1 && x <= home.x + s.w + TROUGH_NEAR - 1 && y >= front - 1 && y < front + TROUGH_NEAR;
}

export type PlaceProblem = 'wild' | 'taken' | 'stuck' | 'yard' | 'road' | null;

/** `anywhere` lets the trough stand outside the hen yard. Can `kind` stand with its top left corner on x,y? `ignore` is the thing being moved. It keeps its size, unless `level` says otherwise. */
export function placeProblem(g: GameState, kind: string, x: number, y: number, ignore?: number, level = levelOf(g, ignore), anywhere = false): PlaceProblem {
  const s = sizeOf(kind, level);
  // The trough steps aside for the henhouse, see followHome in rules.ts.
  const others = g.things.filter((t) => t.id !== ignore && !(kind === 'henhouse' && t.kind === 'trough'));
  for (let yy = y; yy < y + s.h; yy++) for (let xx = x; xx < x + s.w; xx++) {
    if (isWild(xx, yy)) return 'wild';
    if (others.some((t) => covers(t, xx, yy))) return 'taken';
    if (DECOR[kind] && onRoad(xx, yy)) return 'road';
  }
  // Everything must stay reachable, so nobody gets stuck. A girl who stands in the way steps aside.
  const after = [...others, { id: ignore ?? -1, kind, x, y, level }];
  const at = g.farmers.map((f) => standing(after, f));
  if (at.some((p) => !p)) return 'stuck';
  // The same goes for bought apple trees. Those that were out of reach already, from when they were only for looks, do not count.
  const lost = cutOff(after, at[0]!);
  if (lost.length) {
    const before = cutOff(g.things, g.farmers[0]);
    if (lost.some((t) => t.id === (ignore ?? -1) || !before.some((q) => q.id === t.id))) return 'stuck';
  }
  return kind === 'trough' && !anywhere && !inYard(g, x, y) ? 'yard' : null;
}

const LAND = Array.from({ length: WORLD.w * WORLD.h }, (_, i) => isWild(i % WORLD.w, Math.floor(i / WORLD.w))).filter((wild) => !wild).length;
const area = (b: { w: number; h: number }) => b.w * b.h;
/** Is there land for another one of these, and still enough of the meadow left? Small decorations are counted by themselves. */
export function hasLand(g: GameState, kind: string): boolean {
  const used = (which: (t: Thing) => boolean) => g.things.reduce((n, t) => n + (which(t) ? area(sizeOf(t.kind, t.level)) : 0), 0) + area(sizeOf(kind));
  if (DECOR[kind]) return used((t) => !!DECOR[t.kind] && !isFestive(t.kind)) <= DECOR_LAND;
  return LAND - used((t) => !DECOR[t.kind]) >= KEEP_FREE;
}

/** A free spot near a point, to start the placing from. */
export function suggestSpot(g: GameState, kind: string, near: Point, ignore?: number, level = levelOf(g, ignore), anywhere = false): Point {
  const s = sizeOf(kind, level);
  const all: (Point & { d: number })[] = [];
  for (let y = 2; y < WORLD.h; y++) for (let x = 2; x < WORLD.w; x++)
    all.push({ x, y, d: Math.hypot(x + s.w / 2 - near.x, y + s.h / 2 - near.y) + (onPath(x, y) || onPath(x + s.w - 1, y + s.h - 1) ? 100 : 0) });
  all.sort((a, b) => a.d - b.d);
  return all.find((p) => placeProblem(g, kind, p.x, p.y, ignore, level, anywhere) === null) ?? { x: near.x, y: near.y };
}

/** Where a house can grow to `level` without leaving its place or covering anything. Its front stays where it is if possible. */
export function growSpot(g: GameState, t: Thing, level: number): Point | null {
  const now = sizeOf(t.kind, t.level), next = sizeOf(t.kind, level);
  for (let up = next.h - now.h; up >= 0; up--) for (let left = 0; left <= next.w - now.w; left++) {
    const p = { x: t.x - left, y: t.y - up };
    if (placeProblem(g, t.kind, p.x, p.y, t.id, level) === null) return p;
  }
  return null;
}
