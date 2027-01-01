import type { Point } from '../core/grid';

/** All times in seconds, all distances in pixels. */
const FLIGHT = 1.6, FROM = { x: 150, y: 110 };
/** Where a bird sits or looks for seeds, from the foot of the post: on the roof, and on the ground on both sides. */
const SPOTS: [number, number][] = [[0, -39], [-15, 3], [14, 4]];

/** One small bird. x, y are pixels in the world. */
export interface Visit { stage: 'away' | 'come' | 'there' | 'go'; x: number; y: number; left: boolean; act: 'fly' | 'hop' | 'peck'; /** Seconds since this act began. */ t: number; /** On the ground, not on the roof or in the air. */ low: boolean }
interface Inner extends Visit { wait: number; k: number; stay: number; spot: number; from: Point; to: Point }

/** The small birds that visit the birdhouses. Only for looks, nothing of it is saved. */
export class Birds {
  private all = new Map<number, Inner>();
  constructor(private dice: () => number = Math.random) {}

  /** `homes` are the feet of the posts. Gives back the bird of each birdhouse. */
  update(dt: number, homes: (Point & { id: number })[]): Map<number, Visit> {
    for (const id of this.all.keys()) if (!homes.some((h) => h.id === id)) this.all.delete(id);
    for (const h of homes) {
      let b = this.all.get(h.id);
      if (!b) this.all.set(h.id, b = { stage: 'away', x: h.x, y: h.y, left: false, act: 'fly', t: 0, low: false, wait: 2 + this.dice() * 8, k: 0, stay: 0, spot: 0, from: h, to: h });
      this.step(dt, h, b);
    }
    return this.all;
  }

  private step(dt: number, h: Point, b: Inner): void {
    b.t += dt;
    if (b.stage === 'away') {
      if ((b.wait -= dt) > 0) return;
      b.spot = 0; b.stay = 9 + this.dice() * 12;
      this.fly(b, 'come', this.sky(h), this.spot(h, 0));
    } else if (b.stage === 'there') {
      const at = this.spot(h, b.spot);
      // The birdhouse has been moved: off it goes.
      if (Math.hypot(at.x - b.x, at.y - b.y) > 2 || (b.stay -= dt) <= 0) return this.fly(b, 'go', { x: b.x, y: b.y }, this.sky(h));
      if ((b.wait -= dt) > 0) return;
      b.wait = 1 + this.dice() * 2;
      if (this.dice() < 0.35) {
        b.spot = (b.spot + 1 + Math.floor(this.dice() * (SPOTS.length - 1))) % SPOTS.length;
        return this.fly(b, 'come', { x: b.x, y: b.y }, this.spot(h, b.spot));
      }
      if (this.dice() < 0.4) b.left = !b.left;
      b.act = b.low && this.dice() < 0.6 ? 'peck' : 'hop'; b.t = 0;
    } else {
      const far = Math.hypot(b.to.x - b.from.x, b.to.y - b.from.y);
      b.k = Math.min(1, b.k + dt / Math.max(0.35, Math.min(FLIGHT, far / 70)));
      b.x = b.from.x + (b.to.x - b.from.x) * b.k;
      // Small birds fly in waves.
      b.y = b.from.y + (b.to.y - b.from.y) * b.k - Math.sin(b.k * Math.PI) * 10 - Math.abs(Math.sin(b.k * 9.42)) * Math.min(5, far / 20);
      if (b.k < 1) return;
      if (b.stage === 'go') { b.stage = 'away'; b.wait = 12 + this.dice() * 25; return; }
      b.stage = 'there'; b.act = 'hop'; b.t = 0; b.low = b.spot > 0; b.wait = 1 + this.dice() * 2;
    }
  }
  private fly(b: Inner, stage: 'come' | 'go', from: Point, to: Point): void {
    Object.assign(b, { stage, from, to, k: 0, x: from.x, y: from.y, act: 'fly', t: 0, low: false, left: to.x < from.x });
  }
  private spot(h: Point, i: number): Point { return { x: h.x + SPOTS[i][0], y: h.y + SPOTS[i][1] }; }
  private sky(h: Point): Point { return { x: h.x + (this.dice() < 0.5 ? -1 : 1) * FROM.x, y: h.y - FROM.y - this.dice() * 40 }; }
}
