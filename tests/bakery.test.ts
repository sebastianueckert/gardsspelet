import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { newThing, type GameState, type Thing } from '../src/core/state';
import { actionsAt, suggested, type Action } from '../src/core/actions';
import { buy, chooseRecipe, jobAt, ovenCalls, ovenFill, price, recipes, room, shopStatus, tick, workAt, workOven } from '../src/core/rules';
import { GOODS, MARKETS, OVEN, RECIPES, SALES, SEASON_SECONDS as S } from '../src/data/balance';
import { sv } from '../src/data/sv';
import { decode } from '../src/save/store';
import { settled } from './helpers';

const farm = (time = 5 * S): GameState => Object.assign(settled(), { time, coins: 5000, flags: { sown: true }, made: { wheat: 999, flour: 100 } });
const build = (g: GameState) => { const t = buy(g, 'bakery', { x: 24, y: 17 }) as Thing; g.things.push(newThing(98, 'barn', 5, 15)); return t; };
const run = (g: GameState, seconds: number) => { for (let i = 0; i < seconds * 4; i++) tick(g, 0.25, () => 0.5); };
const short = (all: Action[]) => all.map((a) => [a.id, a.good, a.amount, a.no].filter((v) => v !== undefined).join(' '));

it('comes after the mill, once', () => {
  expect(shopStatus(farm(4 * S), 'bakery')).toBe('later');
  expect(shopStatus(Object.assign(farm(), { made: { wheat: 999 } }), 'bakery')).toBe('locked');
  const g = farm();
  expect(build(g).oven).toEqual({ choice: 'bread', kind: 'bread', dough: 0, ready: 0, left: OVEN.seconds });
  expect(shopStatus(g, 'bakery')).toBe('soldout');
});

it('everything baked is worth more than what goes into it, every day and in the farm shop', () => {
  const days = [{}, ...Object.values(MARKETS).map((m) => m.prices)] as Record<string, number>[];
  for (const prices of days) for (const pays of [1, ...SALES.map((s) => s.pays)]) for (const [k, { uses }] of Object.entries(RECIPES)) {
    const worth = (good: string) => Math.round((prices[good] ?? GOODS[good].price) * pays);
    expect(worth(k), k).toBeGreaterThan(Object.entries(uses).reduce((n, [good, each]) => n + each * worth(good), 0) * 1.2);
  }
});

it('has words for every recipe and everything that can be missing', () => {
  for (const [k, { uses }] of Object.entries(RECIPES)) {
    expect(sv.oven.uses[k]).toBeTruthy();
    for (const good in uses) expect(sv.sign.why[`lack.${good}`], good).toBeTruthy();
  }
});

describe('baking', () => {
  it('goes on by itself, and one visit fetches the bread and fills the oven again', () => {
    const g = farm(), t = build(g);
    g.stock.flour = 120;
    expect([ovenCalls(g, t), jobAt(g, t)]).toEqual(['flour', 'stock']);
    expect(workAt(g, t, null)[0]).toEqual({ type: 'baking', thing: t.id, good: 'bread', amount: OVEN.holds, first: true });
    expect(g.stock.flour).toBe(120 - 2 * OVEN.holds);
    run(g, 101);
    expect(t.oven).toMatchObject({ dough: OVEN.holds - 10, ready: 10 });
    expect(ovenCalls(g, t)).toBeNull();
    run(g, 150);
    expect([t.oven!.ready, ovenCalls(g, t)]).toEqual([OVEN.holds, 'bread']);
    workOven(g, t.id);
    expect([g.stock.bread, g.made.bread, t.oven!.ready, t.oven!.dough, g.stock.flour]).toEqual([OVEN.holds, OVEN.holds, 0, OVEN.holds, 20]);
  });
  it('the recipes come one after the other', () => {
    const g = farm(), t = build(g);
    Object.assign(g.made, { carrot: 9, apple: 9 });
    expect(recipes(g)).toEqual(['bread']);
    expect(chooseRecipe(g, t, 'carrotcake')).toBe(false);
    t.oven!.ready = 25;
    expect(workOven(g, t.id)).toContainEqual({ type: 'recipe', thing: t.id, good: 'carrotcake' });
    t.oven!.ready = 25;
    expect(workOven(g, t.id).filter((e) => e.type === 'recipe')).toEqual([{ type: 'recipe', thing: t.id, good: 'applecake' }]);
    expect(recipes(g)).toEqual(['bread', 'carrotcake', 'applecake']);
  });
  it('goes on with the chosen recipe, and never mixes two kinds', () => {
    const g = farm(), t = build(g), o = t.oven!;
    Object.assign(g.made, { bread: 99, carrot: 9 });
    Object.assign(g.stock, { flour: 40, egg: 12, carrot: 30 });
    Object.assign(o, { dough: 3, ready: 2 });
    chooseRecipe(g, t, 'carrotcake');
    expect(ovenFill(g, t)).toBe(0);
    workOven(g, t.id);
    expect(o).toMatchObject({ kind: 'bread', dough: 3, ready: 0 });
    run(g, 31);
    workOven(g, t.id);
    expect(o).toMatchObject({ kind: 'carrotcake', choice: 'carrotcake', dough: 12 });
    expect(g.stock).toMatchObject({ bread: 5, flour: 16, egg: 0, carrot: 18 });
    run(g, 121);
    Object.assign(g.stock, { flour: 40, egg: 5 });
    workOven(g, t.id);
    expect([g.stock.carrotcake, o.kind, o.dough]).toEqual([12, 'carrotcake', 5]);
  });
  it('loses nothing when the storage is full', () => {
    const g = farm(), t = build(g);
    g.stock.flour = 40; t.oven!.ready = 20;
    g.stock.bread = room(g, 'bread') - 5;
    expect(workOven(g, t.id).at(-1)).toEqual({ type: 'full', good: 'bread' });
    expect([t.oven!.ready, t.oven!.dough, g.stock.flour]).toEqual([15, 0, 40]);
  });
  it('leaves what a neighbour has wished for at home', () => {
    const g = farm(), t = build(g), stall = newThing(97, 'stall', 30, 9);
    g.things.push(stall);
    g.stock.flour = 10;
    stall.shop!.wish = { good: 'flour', amount: 9, coins: 100, packed: false };
    expect(ovenFill(g, t)).toBe(0);
    expect(short(actionsAt(g, t))).toEqual(['bake bread forWish']);
    g.stock.flour = 15;
    expect(ovenFill(g, t)).toBe(3);
  });
});

it('the sign offers to fetch and every recipe, and says why not', () => {
  const g = farm(), t = build(g), o = t.oven!;
  expect(short(actionsAt(g, t))).toEqual(['bake bread lack.flour']);
  Object.assign(g.made, { bread: 99, carrot: 9, apple: 9 });
  Object.assign(g.stock, { flour: 30, egg: 6, carrot: 9 });
  expect(short(actionsAt(g, t))).toEqual(['bake bread 5', 'bake carrotcake 5', 'bake applecake lack.apple']);
  expect(suggested(actionsAt(g, t), 'wheat')).toMatchObject({ good: 'bread' });
  // The one that was chosen last is a second tap away, unless something is missing for it.
  o.choice = 'carrotcake';
  expect(suggested(actionsAt(g, t), 'wheat')).toMatchObject({ good: 'carrotcake' });
  o.choice = 'applecake';
  expect(suggested(actionsAt(g, t), 'wheat')).toMatchObject({ good: 'bread' });
  Object.assign(o, { choice: 'bread', kind: 'bread', dough: 25 });
  expect(short(actionsAt(g, t))).toEqual(['take bread baking', 'bake bread ovenFull', 'bake carrotcake ovenOther', 'bake applecake ovenOther']);
  Object.assign(o, { dough: 20, ready: 5 });
  expect(suggested(actionsAt(g, t), 'wheat')).toMatchObject({ id: 'take', amount: 5 });
  expect(short(actionsAt(g, t, () => ['stock'])).slice(0, 2)).toEqual(['take bread 5 busy', 'bake bread 5']);
  // While the girl is on her way, the one that was baked last is the yellow one, not the first.
  Object.assign(o, { choice: 'carrotcake', kind: 'carrotcake', dough: 0 });
  expect(suggested(actionsAt(g, t), 'wheat')).toMatchObject({ id: 'take' });
  expect(suggested(actionsAt(g, t, () => ['stock']), 'wheat')).toMatchObject({ id: 'bake', good: 'carrotcake' });
});

it('bakes on through the winter, and the Christmas market pays more', () => {
  const g = farm(7 * S - 1), t = build(g);
  tick(g, 2);
  t.oven!.dough = 5;
  run(g, 60);
  expect(t.oven!.ready).toBe(5);
  for (const k in RECIPES) expect(price(g, k)).toBeGreaterThan(GOODS[k].price);
});

it('a saved oven goes on where it was', () => {
  const { state: g } = decode(readFileSync('tests/saves/v10-baking-carrot-cakes.json', 'utf8')), { oven } = g.things.find((q) => q.oven)!;
  expect(oven).toMatchObject({ choice: 'carrotcake', kind: 'carrotcake' });
  const all = oven!.dough + oven!.ready;
  expect(oven!.dough).toBeGreaterThan(0);
  run(g, 11);
  expect(oven!.dough + oven!.ready).toBe(all);
  expect(oven!.ready).toBeGreaterThan(0);
});
