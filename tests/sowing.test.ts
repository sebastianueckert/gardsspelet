import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type GameState } from '../src/core/state';
import { buy, chooseNext, seedFrom, seedReserve, sownNext, tick, workPlot, type GameEvent } from '../src/core/rules';
import { CROPS, FIELD_JOIN, GOODS, SHOP, STORAGE_BASE } from '../src/data/balance';
import { decode } from '../src/save/store';
import { Crew } from '../src/view/farmer';
import { deeds, settled } from './helpers';

const plots = (g: GameState) => g.things.filter((t) => t.kind === 'plot');
/** A farm in its first summer, after the first harvest. */
const farm = (more: Partial<GameState> = {}) => Object.assign(settled(), { time: 300, flags: { sown: true }, made: { wheat: 60 }, bought: { carrots: 1, flowers: 1 }, ...more });
const grow = (g: GameState, kind = 'wheat', left = 0) => { for (const p of plots(g)) p.crop = { kind, left, total: 50, watered: false }; };

describe('seed', () => {
  it('is one wheat from the harvest, and then it has to be bought', () => {
    const g = farm({ stock: { wheat: 1 }, coins: 10 }), [a, b] = plots(g);
    expect(deeds(workPlot(g, a.id, 'wheat'))).toMatchObject([{ type: 'sown', seed: 'own' }]);
    expect([g.stock.wheat, g.coins]).toEqual([0, 10]);
    expect(deeds(workPlot(g, b.id, 'wheat'))).toMatchObject([{ type: 'sown', seed: 'bought' }]);
    expect([g.stock.wheat, g.coins]).toEqual([0, 10 - CROPS.wheat.seedCost]);
  });
  it('for carrots and flowers is bought, and without coins the field waits', () => {
    const g = farm({ stock: { wheat: 9, carrot: 9 }, coins: CROPS.carrot.seedCost }), [a, b] = plots(g);
    expect(workPlot(g, a.id, 'carrot')[0].type).toBe('sown');
    expect(g.stock).toEqual({ wheat: 9, carrot: 9 });
    expect(workPlot(g, b.id, 'carrot')).toEqual([{ type: 'noseed', crop: 'carrot' }]);
    expect(b.crop).toBeNull();
    expect(g.coins).toBe(0);
  });
  it('is a gift for a farm with neither wheat nor coins, so nobody gets stuck', () => {
    const g = farm({ stock: {}, coins: 0 });
    for (const p of plots(g)) expect(deeds(workPlot(g, p.id, 'wheat'))).toMatchObject([{ type: 'sown', seed: 'gift' }]);
    expect([g.coins, g.stock.wheat ?? 0]).toEqual([0, 0]);
  });
  it('is a gift for the whole first round', () => {
    const g = settled();
    g.coins = 50;
    for (const p of plots(g)) { expect(seedFrom(g, 'wheat')).toBe('gift'); workPlot(g, p.id, 'wheat'); }
    expect(g.coins).toBe(50);
  });
  it('never costs more than the harvest gives, and the same as one of it at most', () => {
    for (const [k, c] of Object.entries(CROPS)) expect(c.seedCost, k).toBeLessThanOrEqual(GOODS[k].price * 1.5);
  });
  it('is kept back when wheat is sold, but not so much that the storage fills up', () => {
    const g = farm();
    expect(seedReserve(g)).toBe(4);
    for (let i = 0; i < 60; i++) g.things.push({ id: 900 + i, kind: 'plot', x: 0, y: 0, crop: null });
    expect(seedReserve(g)).toBe(STORAGE_BASE / 4);
  });
});

describe('fields', () => {
  it('that are sown shortly after each other are ready together', () => {
    const g = farm({ stock: { wheat: 9 }, coins: 99 }), [a, b, c, d] = plots(g);
    workPlot(g, a.id, 'wheat'); tick(g, FIELD_JOIN - 1);
    workPlot(g, b.id, 'wheat');
    expect(b.crop!.left).toBe(a.crop!.left);
    tick(g, 10);
    workPlot(g, c.id, 'wheat');
    expect(c.crop!.left).toBe(CROPS.wheat.seconds);
    // Two rounds of wheat take as long as one of carrots, and there is nothing close to it now.
    workPlot(g, d.id, 'carrot');
    expect(d.crop!.left).toBe(CROPS.carrot.seconds);
  });
});

describe('the same again', () => {
  it('is sown by hand on every field, each with what grew there before', () => {
    const g = farm({ stock: { wheat: 9 }, coins: 99 }), [a, b] = plots(g);
    expect(sownNext(a)).toBeUndefined();
    for (const [p, crop] of [[a, 'carrot'], [b, 'wheat']] as const) { workPlot(g, p.id, crop); p.crop!.left = 0; workPlot(g, p.id, null); }
    expect([a.crop, b.crop, sownNext(a), sownNext(b)]).toEqual([null, null, 'carrot', 'wheat']);
    for (const p of [a, b]) workPlot(g, p.id, null);
    expect([a.crop!.kind, b.crop!.kind, a.next, b.next]).toEqual(['carrot', 'wheat', undefined, undefined]);
  });
  it('is remembered when the seed is too expensive, and something else can be chosen', () => {
    const g = farm({ stock: { wheat: 9 }, coins: 99 }), [a] = plots(g);
    workPlot(g, a.id, 'carrot'); a.crop!.left = 0; workPlot(g, a.id, null);
    g.coins = 0;
    expect(workPlot(g, a.id, null)).toEqual([{ type: 'noseed', crop: 'carrot' }]);
    expect(sownNext(a)).toBe('carrot');
    chooseNext(a, 'wheat');
    workPlot(g, a.id, null);
    expect(a.crop!.kind).toBe('wheat');
  });
});

describe('the seed drill', () => {
  it('sows the same crop again after the harvest, or the one that is chosen, and uses seed too', () => {
    const g = farm({ stock: {}, coins: SHOP.seeddrill.cost + 20 }), [a, b] = plots(g);
    expect(buy(g, 'seeddrill')).toBe(true);
    grow(g, 'carrot');
    expect(deeds(workPlot(g, a.id, null))).toMatchObject([{ type: 'gain' }, { type: 'sown', crop: 'carrot', drill: true }]);
    expect(g.coins).toBe(20 - CROPS.carrot.seedCost);
    workPlot(g, b.id, 'flower');
    expect(b.crop!.kind).toBe('flower');
  });
  it('leaves the field bare when the seed is too expensive, and the harvest is safe', () => {
    const g = farm({ stock: {}, coins: 0, bought: { carrots: 1, seeddrill: 1 } }), [a] = plots(g);
    grow(g, 'carrot');
    expect(deeds(workPlot(g, a.id, null)).map((e) => e.type)).toEqual(['gain', 'noseed']);
    expect(a.crop).toBeNull();
    expect(g.stock.carrot).toBe(CROPS.carrot.yield);
  });
});

describe('old farms', () => {
  for (const f of readdirSync('tests/saves')) it(`can harvest what grows in ${f} and sow it again with nothing at home`, () => {
    const g = decode(readFileSync(`tests/saves/${f}`, 'utf8')).state;
    const before = plots(g).map((p) => p.crop && { ...p.crop });
    expect(before).toEqual(JSON.parse(readFileSync(`tests/saves/${f}`, 'utf8')).state.things.filter((t: any) => t.kind === 'plot').map((t: any) => t.crop ?? null));
    g.stock = {}; g.coins = 0;
    // By hand, also on a farm that has the seed drill.
    delete g.bought.seeddrill;
    for (const p of plots(g)) {
      if (p.crop) { p.crop.left = 0; g.stock = {}; expect(workPlot(g, p.id, null)[0].type).toBe('gain'); expect(p.crop).toBeNull(); }
      g.stock = {};
      expect(workPlot(g, p.id, 'wheat')[0].type).toBe('sown');
    }
  });
});

describe('the girls', () => {
  const DT = 1 / 30;
  function work(g: GameState, seed: () => string | null = () => 'wheat') {
    let n = 7;
    const events: GameEvent[] = [], crew = new Crew(g, seed, (e) => events.push(...e), () => { throw new Error('no way'); }, () => { n = (n * 16807) % 2147483647; return n / 2147483647; });
    const run = (s: number) => { for (let t = 0; t < s; t += DT) { tick(g, DT); crew.update(DT, false); } };
    const stroke = () => { let task = null; for (const p of plots(g)) task = crew.send(p.id, task); return task; };
    return { crew, events, run, stroke, count: (type: string) => events.filter((e) => e.type === type).length };
  }
  it('harvest with one stroke and sow with the next, also when it comes at once', () => {
    const g = farm();
    grow(g);
    const { events, stroke, run, count, crew } = work(g);
    stroke(); stroke(); stroke();
    expect(crew.ids).toHaveLength(8);
    run(14);
    expect([count('gain'), count('sown'), count('watered')]).toEqual([4, 4, 0]);
    expect(events.every((e) => e.type !== 'sown' || e.seed === 'own')).toBe(true);
    expect(g.stock.wheat).toBe(4 * (CROPS.wheat.yield - 1));
    expect(crew.ids).toHaveLength(0);
  });
  it('replace what grows with the crop that was chosen, and harvest what is ripe first', () => {
    for (const bought of [{}, { seeddrill: 1 }] as Record<string, number>[]) {
      const g = farm({ stock: { wheat: 9 }, coins: 99, bought: { ...farm().bought, carrots: 1, ...bought } }), [a, b, c] = plots(g), { crew, run, count } = work(g, () => null);
      for (const p of [a, b, c]) p.crop = { kind: 'wheat', left: p === b ? 0 : 500, total: 500, watered: true };
      for (const p of [a, b]) { chooseNext(p, 'carrot'); crew.replace(p.id); crew.replace(p.id); }
      expect(crew.ids).toHaveLength(2);
      run(10);
      expect([a, b, c].map((p) => p.crop!.kind)).toEqual(['carrot', 'carrot', 'wheat']);
      expect([count('gain'), count('sown'), g.coins]).toEqual([1, 2, 99 - 2 * CROPS.carrot.seedCost]);
    }
  });
  it('leave what grows alone when they change their minds, or when the seed is too expensive', () => {
    const g = farm({ stock: { wheat: 9 }, coins: 99 }), [a, b] = plots(g), { crew, run, count } = work(g, () => null);
    for (const p of [a, b]) { p.crop = { kind: 'wheat', left: 500, total: 500, watered: true }; chooseNext(p, 'carrot'); crew.replace(p.id); }
    chooseNext(a, 'wheat'); g.coins = 0;
    run(10);
    expect([a.crop!.kind, b.crop!.kind, count('sown'), count('noseed'), crew.ids.length]).toEqual(['wheat', 'wheat', 0, 1, 0]);
  });
  it('one stroke over ripe fields only harvests', () => {
    const g = farm();
    grow(g);
    const { stroke, run, count } = work(g);
    stroke(); run(8);
    expect([count('gain'), count('sown')]).toEqual([4, 0]);
  });
  it('sow what was chosen when the finger landed', () => {
    const g = farm({ stock: { wheat: 9 }, coins: 99 });
    let seed = 'carrot';
    const { stroke, run } = work(g, () => seed);
    stroke(); seed = 'wheat'; run(8);
    expect(plots(g).map((p) => p.crop?.kind)).toEqual(['carrot', 'carrot', 'carrot', 'carrot']);
  });
  it('do not wait for ever at a ripe field when the storage is full', () => {
    const g = farm({ stock: { wheat: STORAGE_BASE } });
    grow(g);
    const { stroke, run, count, crew } = work(g);
    stroke(); stroke(); run(12);
    expect(count('sown')).toBe(0);
    expect(crew.ids).toHaveLength(0);
    expect(plots(g).every((p) => p.crop?.left === 0)).toBe(true);
  });
  it('need only one stroke with the seed drill', () => {
    const g = farm({ bought: { seeddrill: 1 } });
    grow(g);
    const { stroke, run, count, crew } = work(g, () => null);
    stroke(); stroke();
    expect(crew.ids).toHaveLength(4);
    run(8);
    expect([count('gain'), count('sown')]).toEqual([4, 4]);
  });
});
