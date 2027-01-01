import { describe, expect, it } from 'vitest';
import { type GameState } from '../src/core/state';
import { hearts, pet, rename, sell, sellAnimal, tick } from '../src/core/rules';
import { thingAt } from '../src/core/grid';
import { CART_SECONDS, PET_REST, TRUST_PER_HEART } from '../src/data/balance';
import { sv } from '../src/data/sv';
import { Outfit, harnessSpot, parkSpot, turnTo, type Pose } from '../src/view/outfit';
import { calm, settled } from './helpers';

const DT = 1 / 60;
const parkOf = (g: GameState) => parkSpot(g.things.find((t) => t.kind === 'cart')!);
const len = (a: Pose, b: Pose) => Math.hypot(a.x - b.x, (a.y - b.y) / 0.6);

/** Sells and plays until the horse is grazing again. */
function trip(g: GameState, loading = 0, o = new Outfit(g, () => 0.5)) {
  const park = parkOf(g), log: { t: number; horse: Pose; cart: Pose | null; mode: string }[] = [];
  let t = 0;
  const step = (wanted: boolean) => { tick(g, DT); o.update(DT, park, g.cart?.left ?? null, wanted); };
  for (; t < loading; t += DT) step(true);
  g.stock.wheat = 4;
  sell(g, { wheat: 4 });
  for (t = DT; t < CART_SECONDS + 6; t += DT) { step(false); log.push({ t, horse: { ...o.horse }, cart: o.cart && { ...o.cart }, mode: o.mode }); }
  return { log, park, o };
}

describe('the horse and the cart', () => {
  for (const loading of [0, 0.3, 4]) it(`drives out and backs into its place, sent after ${loading} s`, () => {
    const g = settled(), { log, park, o } = trip(g, loading);
    expect(g.earned).toBe(8);
    const out = log.filter((p) => p.cart);
    expect(out[0].t).toBeLessThan(1.1);
    expect(Math.max(...out.map((p) => p.cart!.y))).toBeGreaterThan(655);
    // It is home when the coins come, facing the way it is parked.
    const last = out[out.length - 1];
    expect(len(last.cart!, { ...park, a: 0 })).toBeLessThan(1);
    expect(Math.abs(turnTo(last.cart!.a, -Math.PI))).toBeLessThan(0.02);
    expect(len(last.horse, { ...harnessSpot(park), a: 0 })).toBeLessThan(1);
    expect(o.mode).toBe('free');
  });

  it('never jumps, never spins and keeps the horse in the shafts', () => {
    const { log } = trip(settled(), 4);
    for (let i = 1; i < log.length; i++) {
      const a = log[i - 1], b = log[i];
      const turning = a.t < 2.6 && b.t >= 2.6; // out of the picture
      if (!turning) {
        expect(len(a.horse, b.horse)).toBeLessThan(10);
        expect(Math.abs(turnTo(a.horse.a, b.horse.a))).toBeLessThan(0.25);
        if (a.cart && b.cart) expect(Math.abs(turnTo(a.cart.a, b.cart.a))).toBeLessThan(0.25);
      }
      if (b.cart) {
        const hitch = (p: Pose, d: number) => ({ x: p.x + Math.cos(p.a) * d, y: p.y + Math.sin(p.a) * d * 0.6, a: 0 });
        expect(len(hitch(b.horse, -28), hitch(b.cart, 21))).toBeLessThan(2);
      }
    }
  });

  it('goes round what has been built on the road', () => {
    const g = settled();
    g.things.push({ id: 90, kind: 'henhouse', x: 16, y: 20 });
    const { log } = trip(g, 4);
    for (const p of log) if (p.cart && p.cart.y > 440 && p.cart.y < 590) expect(thingAt(g, Math.floor(p.cart.x / 24), Math.floor(p.cart.y / 24))).toBeUndefined();
  });

  it('carries on when the game was closed during the trip', () => {
    const g = settled();
    g.cart = { left: 1, coins: 8 };
    const o = new Outfit(g);
    o.update(DT, parkOf(g), g.cart.left, false);
    expect(o.mode).toBe('drive');
    expect(o.homeward).toBe(true);
  });

  it('grazes on free ground, also when the meadow is built over', () => {
    const g = settled();
    for (let x = 9; x < 17; x += 2) for (let y = 14; y < 20; y += 2) g.things.push({ id: 100 + x * 30 + y, kind: 'plot', x, y, crop: null });
    const o = new Outfit(g);
    expect(thingAt(g, Math.floor(o.horse.x / 24), Math.floor(o.horse.y / 24))).toBeUndefined();
  });
});

describe('the horse as a friend', () => {
  it('has a name and hearts, and is never sold', () => {
    const g = settled(), { id } = g.horse;
    rename(g, id, ' Kastanj ');
    expect(g.horse.name).toBe('Kastanj');
    expect(pet(g, id)).toBe(true);
    expect(pet(g, id)).toBe(false);
    tick(g, PET_REST, calm);
    expect(pet(g, id)).toBe(true);
    expect(hearts(g.horse)).toBe(2);
    for (const n of [2, 3, 4, 5]) expect(sv.horse.hearts![n]).toBeTruthy();
    expect(sellAnimal(g, id)).toBeNull();
  });

  /** A girl stands in the yard for a while. Gives back what the horse did. */
  const visit = (n: number, girl = { x: 350, y: 330 }, seconds = 300) => {
    const g = settled(), said: boolean[] = [], o = new Outfit(g, () => 0.3), at: Pose[] = [];
    g.horse.trust = (n - 1) * TRUST_PER_HEART;
    o.girls = [girl];
    o.greets = (close) => { said.push(close); if (close) expect(len(o.horse, { ...girl, a: 0 })).toBeLessThan(75); };
    for (let t = 0; t < seconds; t += DT) { o.update(DT, parkOf(g), null, false); at.push({ ...o.horse }); }
    return { g, o, said, at };
  };
  it('looks up from two hearts on, and walks up to the girls from three', () => {
    expect(visit(1).said).toEqual([]);
    const two = visit(2).said, three = visit(3).said, five = visit(5).said;
    expect(two.length).toBeGreaterThan(2); expect(two).not.toContain(true);
    expect(three).toContain(true);
    expect(five.length).toBeGreaterThan(three.length);
  });
  it('never stands on a field or in a house while she is with the girls', () => {
    for (const girl of [{ x: 350, y: 330 }, { x: 250, y: 300 }, { x: 400, y: 340 }]) {
      const { g, at } = visit(5, girl);
      for (const p of at) { const t = thingAt(g, Math.floor(p.x / 24), Math.floor(p.y / 24)); expect(t === undefined || t.kind === 'cart').toBe(true); }
    }
  });
  it('comes to the cart also when she is with a girl', () => {
    const { g, o } = visit(5, undefined, 7.5), { park } = trip(g, 0, o);
    expect(o.mode).toBe('free');
    expect(g.earned).toBe(8);
    expect(park).toEqual(parkOf(g));
  });
});
