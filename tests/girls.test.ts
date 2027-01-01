import { describe, expect, it } from 'vitest';
import { type GameState } from '../src/core/state';
import { buy, move, sell, tick, type GameEvent } from '../src/core/rules';
import { suggestSpot, thingAt } from '../src/core/grid';
import { CART_SECONDS, CLOCK, CROPS } from '../src/data/balance';
import { Crew } from '../src/view/farmer';
import { settled, withPets } from './helpers';

const DT = 1 / 30;
/** The same numbers every time. */
const dice = (n: number, seed = n * 7654321) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
function farm(seed = 1, g = settled()) {
  const events: GameEvent[] = [], crew = new Crew(g, () => null, (e) => events.push(...e), () => { throw new Error('no way'); }, dice(seed));
  const run = (seconds: number, each?: () => void, loading = false) => { for (let t = 0; t < seconds; t += DT) { tick(g, DT); crew.update(DT, loading); each?.(); } };
  return { g, crew, events, run, plots: g.things.filter((t) => t.kind === 'plot') };
}
const at = (q: { x: number; y: number }) => [q.x, q.y];

describe('the two girls', () => {
  it('take turns by chance', () => {
    const who = new Set<string>();
    let a = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const { crew, plots } = farm(seed);
      crew.send(plots[0].id);
      const busy = crew.girls.filter((q) => q.task);
      expect(busy).toHaveLength(1);
      who.add(busy[0].look); if (busy[0].look === 'a') a++;
    }
    expect(who.size).toBe(2);
    expect(a).toBeGreaterThan(60); expect(a).toBeLessThan(140);
  });
  it('one stroke of the finger is work for one girl, also when the finger is slower than she is', () => {
    const { crew, plots, run } = farm();
    let task = crew.send(plots[0].id);
    const girl = crew.girls.find((q) => q.task)!, other = crew.girls.find((q) => q !== girl)!;
    for (const p of plots.slice(1)) { run(3, () => expect(other.task).toBeNull()); task = crew.send(p.id, task); }
    run(3, () => expect(other.task).toBeNull());
    expect(plots.every((p) => p.crop)).toBe(true);
  });
  it('the free one takes the next task, and nothing is done twice', () => {
    const { crew, events, plots, run } = farm();
    for (const p of plots) { crew.send(p.id); crew.send(p.id); }
    expect(crew.girls.every((q) => q.task)).toBe(true);
    expect(crew.ids).toHaveLength(4);
    run(6);
    expect(events.filter((e) => e.type === 'sown')).toHaveLength(4);
    expect(events.filter((e) => e.type !== 'sown')).toHaveLength(0);
    expect(crew.ids).toHaveLength(0);
  });
  it('do not work on the same square', () => {
    const { crew, plots, run } = farm(3);
    crew.send(plots[0].id); crew.send(plots[1].id);
    run(4, () => { const [a, b] = crew.girls; if (a.action === 'sow' && b.action === 'sow') expect(at(a)).not.toEqual(at(b)); });
  });
  it('stroll about, stroke the cat, and never stand in a house or a field', () => {
    const seen = new Set<string>();
    const { g, crew, run } = farm(5, withPets('cat'));
    run(300, () => {
      for (const q of crew.girls) { seen.add(q.look + q.action); if (!q.path.length) expect(thingAt(g, q.at.x, q.at.y)).toBeUndefined(); }
      const [cat] = crew.pets;
      expect(thingAt(g, Math.round(cat.x), Math.round(cat.y))?.kind ?? 'plot').toBe('plot');
    });
    for (const s of ['awalk', 'bwalk', 'aidle', 'bidle', 'apet', 'bpet']) expect([...seen]).toContain(s);
  });
  it('start apart when an old farm has both on one square', () => {
    const g = settled(); Object.assign(g.farmers[1], { x: g.farmers[0].x, y: g.farmers[0].y });
    const { crew, run } = farm(2, g);
    run(8);
    expect(at(crew.girls[0])).not.toEqual(at(crew.girls[1]));
  });
  it('walk out from under a house that is put on them', () => {
    const { g, crew, run } = farm();
    const house = g.things.find((t) => t.kind === 'henhouse')!, q = crew.girls[0];
    expect(move(g, house.id, q.at.x - 1, q.at.y - 1)).toBe(true);
    crew.rethink(); run(1);
    expect(thingAt(g, Math.round(q.x), Math.round(q.y))).toBeUndefined();
  });
});

describe('calm movements', () => {
  it('she walks at a pace one can follow, and every job can be seen', () => {
    const { crew, plots, run } = farm();
    const q = (crew.send(plots[0].id), crew.girls.find((g) => g.task)!);
    let was = { x: q.x, y: q.y }, fastest = 0, worked = 0;
    const shown: number[] = [];
    run(8, () => {
      fastest = Math.max(fastest, Math.hypot(q.x - was.x, q.y - was.y) / DT); was = { x: q.x, y: q.y };
      if (q.progress !== null) { worked += DT; shown.push(q.progress); }
    });
    expect(fastest).toBeLessThan(5);
    expect(worked).toBeGreaterThan(0.6);
    // The picture goes from the first to the last one.
    expect(shown[0]).toBeLessThan(0.1); expect(shown[shown.length - 1]).toBeGreaterThan(0.9);
    expect(shown).toEqual([...shown].sort((a, b) => a - b));
  });
  it('a big farm still keeps up: 28 fields are harvested with one stroke before wheat could be ripe again', () => {
    const g = settled(); g.coins = 1e6; g.stock.wheat = 50; g.stock.carrot = 0;
    while (g.things.filter((t) => t.kind === 'plot').length < 28) buy(g, 'plot', suggestSpot(g, 'plot', { x: 22, y: 13 }));
    const { crew, run, events } = farm(1, g);
    const stroke = () => { let task = null; for (const p of g.things.filter((t) => t.kind === 'plot').sort((a, b) => a.y - b.y || a.x - b.x)) task = crew.send(p.id, task); };
    const finish = () => { let n = 0; while (crew.ids.length && n < 200) { run(DT); /* Room for everything. */ g.stock.wheat = Math.min(40, g.stock.wheat ?? 0); n += DT; } return n; };
    stroke(); finish();
    for (const p of g.things) if (p.crop) p.crop.left = 0;
    stroke();
    expect(finish()).toBeLessThan(CROPS.wheat.seconds / CLOCK);
    expect(events.filter((e) => e.type === 'gain')).toHaveLength(28);
  });
});

describe('the driver', () => {
  const sold = (g: GameState) => { g.stock.wheat = 4; sell(g, { wheat: 4 }); };
  it('is a girl who is free, and the other one goes on working', () => {
    for (let seed = 1; seed < 20; seed++) {
      const { g, crew, plots, run } = farm(seed);
      crew.send(plots[0].id);
      const busy = crew.girls.find((q) => q.task)!;
      sold(g); run(DT);
      expect(crew.driver).not.toBe(busy);
      run(1); expect(crew.aboard).toBe(true);
      for (const p of plots.slice(1)) crew.send(p.id);
      run(3.5); expect(crew.driver).not.toBeNull();
      run(2); expect(crew.driver).toBeNull(); expect(crew.aboard).toBe(false); expect(g.earned).toBe(8);
      run(3); expect(plots.every((p) => p.crop)).toBe(true);
    }
  });
  it('leaves her work to the other one when both are busy, and selling takes no longer', () => {
    const { g, crew, plots, run } = farm();
    let one = crew.send(plots[0].id); one = crew.send(plots[1].id, one);
    let two = crew.send(plots[2].id); two = crew.send(plots[3].id, two);
    sold(g); run(1);
    expect(crew.aboard).toBe(true);
    run(CART_SECONDS - 0.9);
    expect(g.earned).toBe(8);
    expect(crew.driver).toBeNull();
    run(3);
    expect(plots.every((p) => p.crop)).toBe(true);
  });
  it('waits by the cart while the market is open', () => {
    const { g, crew, run } = farm();
    run(4, undefined, true);
    const cart = g.things.find((t) => t.kind === 'cart')!, near = crew.girls.filter((q) => Math.hypot(q.x - cart.x - 0.5, q.y - cart.y) < 2.5);
    expect(near).toHaveLength(1);
    sold(g); run(DT);
    expect(crew.driver).toBe(near[0]);
  });
  it('sits on the cart at once when the game was closed during the trip', () => {
    const g = settled(); sold(g); g.cart!.left = 3;
    const { crew, run } = farm(1, g);
    run(DT); expect(crew.aboard).toBe(true);
    run(4); expect(crew.driver).toBeNull();
  });
});
