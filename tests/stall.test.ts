import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type GameState, type Thing } from '../src/core/state';
import { buy, chooseGood, grantWish, houseStatus, improve, jobAt, loadValue, price, stallCalls, stallJob, stallPrice, tick, wishReady, workAt } from '../src/core/rules';
import { findPath, growSpot, workSpots } from '../src/core/grid';
import { CLOCK, GOODS, HOUSES, SALES, STALL_CALLS, WISHES } from '../src/data/balance';
import { decode } from '../src/save/store';
import { sv } from '../src/data/sv';
import { Neighbours } from '../src/view/neighbours';
import { deeds, settled } from './helpers';

/** Never wishes: that needs a number under WISHES.chance. */
const calm = () => 0.5;
const rich = (season = 4): GameState => Object.assign(settled(), { coins: 99999, time: season * 300, made: { wheat: 999, egg: 999, carrot: 999, flower: 999 }, stock: { wheat: 100, egg: 100, carrot: 100, flower: 100 } });
const open = (g: GameState, ...goods: string[]) => {
  const t = buy(g, 'stall', { x: 22, y: 17 }) as Thing;
  for (const k of goods) expect(chooseGood(t, k)).toBe(true);
  workAt(g, t, null);
  return t;
};
/** All of a good, wherever it is. */
const total = (g: GameState, t: Thing, k: string) => (g.stock[k] ?? 0) + (t.shop!.goods[k] ?? 0);

describe('the steps', () => {
  it('sell more, faster and better each time, and say so', () => {
    expect(SALES).toHaveLength(HOUSES.stall.length);
    SALES.forEach((s, i) => {
      expect(sv.houses.stall.more![i]).toContain(`${s.kinds} sorters`);
      if (!i) return;
      expect(s.kinds).toBeGreaterThan(SALES[i - 1].kinds);
      expect(s.every).toBeLessThan(SALES[i - 1].every);
      expect(s.pays).toBeGreaterThan(SALES[i - 1].pays);
    });
    // The last one has room for everything that the farm makes now.
    expect(SALES[2].kinds).toBeGreaterThanOrEqual(Object.keys(GOODS).length);
  });
  it('hold enough for seven minutes at least, and sell only a thing or two at a time', () => {
    SALES.forEach((s, i) => {
      expect((s.kinds * HOUSES.stall[i].room) / s.takes[1] * s.every).toBeGreaterThanOrEqual(420);
      expect(s.takes).toEqual([1, 2]);
    });
  });
  it('have a place for all goods and the box, and pictures of them', () => {
    const { frames, spots } = JSON.parse(readFileSync('public/art/things.json', 'utf8'));
    SALES.forEach((s, i) => expect(spots[`stall${i ? `.${i + 1}` : ''}.wares`]).toHaveLength(s.kinds + 1));
    for (const k in GOODS) for (const n of [1, 2, 3]) expect(frames).toHaveProperty([`ware.${k}.${n}`]);
    for (const n of [0, 1, 2, 3]) expect(frames).toHaveProperty([`honesty.${n}`]);
    for (const n of ['stall', 'stall.2', 'stall.3']) for (const e of ['', '.spring', '.autumn', '.winter']) expect(frames).toHaveProperty([`${n}.empty${e}`]);
  });
  it('are paid like the henhouse, and wait for their year', () => {
    const g = rich(3), t = open(g, 'egg', 'flower');
    expect(houseStatus(g, t)).toBe('later');
    g.time = 4 * 300;
    expect(houseStatus(g, t)).toBe('ready');
    const coins = g.coins;
    expect(improve(g, t.id, growSpot(g, t, 2)!)).toBe(true);
    expect(coins - g.coins).toBe(HOUSES.stall[1].cost);
    // The old step works until the new one is ready.
    expect(chooseGood(t, 'carrot')).toBe(false);
    tick(g, HOUSES.stall[1].seconds, calm);
    expect(chooseGood(t, 'carrot')).toBe(true);
    expect(houseStatus(g, t)).toBe('later');
    expect(Object.keys(t.shop!.goods)).toEqual(['egg', 'flower']);
  });
});

describe('selling', () => {
  it('pays better than the village, and the village pays the same with and without a stall', () => {
    const g = rich(), before = loadValue(g, { egg: 10 }), t = open(g, 'egg');
    expect(loadValue(g, { egg: 10 })).toBe(before);
    for (const k in GOODS) expect(stallPrice(g, t, k)).toBeGreaterThan(price(g, k));
  });
  it('puts out what was chosen, and nothing gets lost on the way', () => {
    const g = rich(), t = open(g, 'egg', 'flower');
    expect(t.shop!.goods).toEqual({ egg: 30, flower: 30 });
    expect(g.stock.egg).toBe(70);
    expect(chooseGood(t, 'carrot')).toBe(false);
    chooseGood(t, 'egg'); chooseGood(t, 'carrot');
    expect(jobAt(g, t)).toBe('stock');
    workAt(g, t, null);
    expect(t.shop!.goods).toEqual({ flower: 30, carrot: 30 });
    for (const k of ['egg', 'flower', 'carrot']) expect(total(g, t, k)).toBe(100);
    expect(stallJob(g, t)).toBe(false);
  });
  it('leaves the feed for the hens and the wheat to sow at home', () => {
    const g = rich();
    for (let i = 0; i < 4; i++) buy(g, 'hen');
    g.stock.wheat = 20;
    const t = open(g, 'wheat');
    expect(g.stock.wheat).toBe(20);
    g.stock.wheat = 25;
    workAt(g, t, null);
    // 4 hens eat 2 each, two times, and there are 4 fields.
    expect(g.stock.wheat).toBe(20);
    expect(t.shop!.goods.wheat).toBe(5);
  });
  it('gives coins for every piece, and they wait in the box', () => {
    const g = rich(), t = open(g, 'egg', 'flower'), coins = g.coins, start = { ...t.shop!.goods };
    for (let i = 0; i < 100; i++) tick(g, 1, calm);
    const sold = (k: string) => start[k] - t.shop!.goods[k];
    expect(sold('egg') + sold('flower')).toBeGreaterThan(0);
    expect(t.shop!.box).toBe(sold('egg') * stallPrice(g, t, 'egg') + sold('flower') * stallPrice(g, t, 'flower'));
    expect(g.coins).toBe(coins);
    const box = t.shop!.box, earned = g.earned;
    expect(workAt(g, t, null)[0]).toEqual({ type: 'coins', amount: box, thing: t.id });
    expect([g.coins, g.earned, t.shop!.box]).toEqual([coins + box, earned + box, 0]);
  });
  it('never sells more than there is, and then the neighbours wave', () => {
    const g = rich(), t = open(g, 'egg');
    g.stock.egg = 0;
    let bought = 0, waved = 0;
    for (let i = 0; i < 1200; i++) for (const e of tick(g, 1, calm)) { if (e.type === 'bought') bought += e.amount; if (e.type === 'waved') waved++; }
    expect(bought).toBe(30);
    expect(t.shop!.goods.egg).toBe(0);
    expect(waved).toBeGreaterThan(0);
  });
  it('calls for a girl when it is nearly empty, not before', () => {
    const g = rich(), t = buy(g, 'stall', { x: 22, y: 17 }) as Thing;
    expect(stallCalls(g, t)).toBe('choose');
    chooseGood(t, 'egg'); chooseGood(t, 'flower'); workAt(g, t, null);
    let first = 0;
    for (let i = 1; !first; i++) { tick(g, 1, calm); if (stallCalls(g, t)) first = i; }
    expect(first).toBeGreaterThan(180);
    expect(stallCalls(g, t)).toBe('coins');
    workAt(g, t, null);
    expect(stallCalls(g, t)).toBeNull();
  });
  it('calls as soon as it is empty and there is something worth putting out, or coins to fetch', () => {
    const g = rich(), t = open(g, 'carrotcake', 'carrot'), s = t.shop!;
    const calls = (stock: Record<string, number>, goods: Record<string, number>, box: number) => { g.stock = stock; s.goods = goods; s.box = box; return stallCalls(g, t); };
    // A few cakes are enough, a few carrots are not, and what was not chosen does not count.
    expect(calls({ carrotcake: 5 }, {}, 0)).toBe('goods');
    expect(calls({ carrot: 5 }, {}, 0)).toBeNull();
    expect(calls({ carrot: 30 }, {}, 0)).toBe('goods');
    expect(calls({ egg: 90 }, {}, 0)).toBeNull();
    // With something left on the counter there is no hurry.
    expect(calls({ carrotcake: 5 }, { carrot: 1 }, 100)).toBeNull();
    // Sold out and nothing at home: the last coins are called for, but not every single one.
    expect(calls({}, {}, 100)).toBe('coins');
    expect(calls({}, {}, 20)).toBeNull();
    // Whatever it called for brings in enough to be called for again.
    expect(STALL_CALLS.worth * SALES[0].pays).toBeGreaterThanOrEqual(STALL_CALLS.last);
  });
});

describe('wishes', () => {
  it('wait until the girls have the goods, and pay well', () => {
    const g = rich(), t = open(g, 'egg');
    let i = 0;
    const ev = tick(g, 20, () => [0.5, 0.5, WISHES.chance / 2, 0.4, 0][i++] ?? 0.5);
    const { wish } = t.shop!;
    expect(ev.at(-1)).toMatchObject({ type: 'wish', good: 'flower', amount: 6 });
    expect(wish!.coins).toBeGreaterThan(6 * stallPrice(g, t, 'flower'));
    g.stock.flower = 5;
    for (let n = 0; n < 1000; n++) tick(g, 1, () => 0);
    expect(t.shop!.wish).toEqual(wish);
    expect([wishReady(g, t), grantWish(g, t.id)]).toEqual([false, []]);
    g.stock.flower = 7;
    const coins = g.coins;
    expect(deeds(grantWish(g, t.id))).toHaveLength(1);
    expect([g.stock.flower, g.coins - coins, t.shop!.wish]).toEqual([1, wish!.coins, null]);
  });
  it('are only for things that the farm has made', () => {
    const g = rich(); g.made = { egg: 999 };
    const t = open(g);
    for (let n = 0; n < 50; n++) tick(g, 20, () => 0);
    expect(t.shop!.wish!.good).toBe('egg');
  });
});

it('a farm from before keeps its stall as the first step, and can go on at once', () => {
  for (const f of ['v1-year-1-winter', 'v4-market-stall']) {
    const text = readFileSync(`tests/saves/${f}.json`, 'utf8'), old = JSON.parse(text).state.things.find((t: Thing) => t.kind === 'stall');
    const { state: g } = decode(text), t = g.things.find((q) => q.kind === 'stall')!;
    expect(t).toMatchObject({ id: old.id, x: old.x, y: old.y, level: 1, building: null, shop: { shelves: [], box: 0 } });
    g.stock.egg = 10;
    chooseGood(t, 'egg'); workAt(g, t, null);
    expect(t.shop!.goods.egg).toBe(10);
    tick(g, 60, calm);
    expect(t.shop!.box).toBeGreaterThan(0);
  }
});

it('the neighbours arrive just when they buy, and go home again', () => {
  const g = rich(), t = open(g, 'egg', 'flower'), n = new Neighbours(g, () => 0.9);
  let served = 0;
  for (let i = 0; i < 3000; i++) {
    for (const e of tick(g, 0.05, calm)) if (e.type === 'bought') {
      const v = n.all.find((q) => q.stage === 'come');
      if (!v) continue;
      const spot = v.way[0];
      expect(Math.hypot(v.x - spot.x, v.y - spot.y)).toBeLessThan(0.5);
      expect(workSpots(t)).toContainEqual(spot);
      n.served(t.id, true);
      served++;
    }
    n.update(0.05);
    expect(n.all.length).toBeLessThan(4);
  }
  expect(served).toBeGreaterThan(5);
});
it('in the farm shop, where they come most often, there is a neighbour to see for every sale', () => {
  const g = rich(8), t = open(g, 'egg', 'flower'), n = new Neighbours(g, () => 0.9);
  t.level = 3;
  let sales = 0, seen = 0;
  for (let i = 0; i < 6000; i++) {
    for (const e of tick(g, 0.05 * CLOCK, calm)) if (e.type === 'bought') { sales++; if (n.all.some((v) => v.stage === 'come')) seen++; n.served(t.id, true); }
    n.update(0.05);
    expect(n.all.length).toBeLessThan(4);
  }
  expect(sales).toBeGreaterThan(25);
  expect(seen).toBeGreaterThanOrEqual(sales - 1);
});
it('neighbours find the way on every farm where the girls do', () => {
  const g = rich(), t = open(g, 'egg');
  expect(findPath(g.things, workSpots(t)[0], [{ x: 17, y: 24 }])).not.toBeNull();
});
