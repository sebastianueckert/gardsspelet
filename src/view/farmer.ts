import { findPath, thingAt, workSpots, type Point } from '../core/grid';
import { plotJob, workHome, workPlot, type GameEvent } from '../core/rules';
import type { GameState } from '../core/state';

const SPEED = 7; // squares per second
const LONGEST_WALK = 1.8; // seconds, so walking never slows the farm down
const WORK_SECONDS: Record<string, number> = { sow: 0.35, water: 0.35, harvest: 0.45, feed: 0.7 };

export type Facing = 'down' | 'up' | 'left' | 'right';

/** Walks to the tapped things in order and does the work there. */
export class Farmer {
  /** Where the feet are, in squares. */
  x: number; y: number;
  facing: Facing = 'down';
  action = 'idle';
  queue: number[] = [];
  private path: Point[] = [];
  private speed = SPEED;
  private working = 0;

  constructor(private g: GameState, private seed: () => string | null, private emit: (e: GameEvent[]) => void, private noWay: () => void) {
    this.x = g.farmer.x; this.y = g.farmer.y;
  }

  send(id: number): boolean {
    if (this.queue.includes(id)) return false;
    this.queue.push(id);
    if (this.queue.length === 1) this.start();
    return true;
  }
  /** The farm changed under the farmer's feet: find the way again. */
  rethink(): void {
    if (this.queue.length && !this.working) this.start();
  }
  get target(): number | undefined { return this.queue[0]; }

  private thing() { return this.g.things.find((t) => t.id === this.queue[0]); }

  private start(): void {
    while (this.queue.length) {
      const t = this.thing();
      if (t && (t.kind !== 'plot' || plotJob(t))) {
        const path = findPath(this.g.things, this.g.farmer, workSpots(t));
        if (path) {
          this.path = path;
          let len = 0, from: Point = this;
          for (const p of path) { len += Math.hypot(p.x - from.x, p.y - from.y); from = p; }
          this.speed = Math.max(SPEED, len / LONGEST_WALK);
          this.action = path.length ? 'walk' : this.action;
          if (!path.length) this.arrive();
          return;
        }
        this.noWay();
      }
      this.queue.shift();
    }
    this.path = [];
    this.action = 'idle';
  }

  private arrive(): void {
    const t = this.thing();
    const job = !t ? null : t.kind === 'plot' ? plotJob(t) : 'feed';
    if (!t || !job) { this.queue.shift(); this.start(); return; }
    const over = thingAt(this.g, this.g.farmer.x, this.g.farmer.y - 1) === t;
    if (over) this.facing = 'up';
    else if (thingAt(this.g, this.g.farmer.x + 1, this.g.farmer.y) === t) this.facing = 'right';
    else if (thingAt(this.g, this.g.farmer.x - 1, this.g.farmer.y) === t) this.facing = 'left';
    else this.facing = 'down';
    this.action = job;
    this.working = WORK_SECONDS[job];
  }

  update(dt: number): void {
    if (this.working > 0) {
      this.working -= dt;
      if (this.working > 0) return;
      this.working = 0;
      const t = this.thing();
      this.queue.shift();
      if (t) this.emit(t.kind === 'plot' ? workPlot(this.g, t.id, this.seed()) : workHome(this.g, t.id));
      this.start();
      return;
    }
    let step = this.speed * dt;
    while (step > 0 && this.path.length) {
      const p = this.path[0], dx = p.x - this.x, dy = p.y - this.y, d = Math.hypot(dx, dy);
      if (d > 0.01) this.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
      if (d <= step) {
        this.x = p.x; this.y = p.y; step -= d;
        this.path.shift();
        this.g.farmer.x = p.x; this.g.farmer.y = p.y;
        if (!this.path.length) this.arrive();
      } else { this.x += (dx / d) * step; this.y += (dy / d) * step; step = 0; }
    }
  }
}
