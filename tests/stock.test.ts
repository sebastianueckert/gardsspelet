import { expect, it } from 'vitest';
import { newAnimal, newThing } from '../src/core/state';
import { capacity, chooseGood, grantWish, sell, sellAnimal, stockNote, tick, workAt, type GameEvent } from '../src/core/rules';
import { GOODS, GOODS_IN_ORDER, GROUPS } from '../src/data/balance';
import { sv } from '../src/data/sv';
import { settled } from './helpers';

it('tells the screen about every change of the stock', () => {
  let seed = 7;
  const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const g = settled(), seen: Record<string, number> = {}, from = new Set<string>();
  const hear = (ev: GameEvent[] | null) => {
    for (const e of ev ?? []) if (e.type === 'stock') {
      seen[e.good] = (seen[e.good] ?? 0) + e.amount;
      from.add(`${g.things.find((t) => t.id === e.thing)!.kind}${e.amount < 0 ? '-' : '+'}`);
    }
    for (const k in g.stock) expect(seen[k] ?? 0, k).toBe(g.stock[k]);
  };
  g.bought = { carrots: 1, flowers: 1 };
  for (let i = 0; i < 4; i++) g.animals.push(newAnimal(g.nextId++, 'hen', 'white'));
  const stall = newThing(g.nextId++, 'stall', 26, 9);
  g.things.push(stall, newThing(g.nextId++, 'mill', 26, 13), newThing(g.nextId++, 'bakery', 26, 17));
  for (let i = 0; i < 4000; i++) {
    if (i === 2000) g.bought.seeddrill = 1;
    hear(tick(g, 1, dice));
    const t = g.things[Math.floor(dice() * g.things.length)];
    if (t.kind !== 'cart' && t.kind !== 'house') hear(workAt(g, t, ['wheat', 'wheat', 'carrot', 'flower'][Math.floor(dice() * 4)]));
    if (i % 90 === 0) { chooseGood(stall, dice() < 0.5 ? 'egg' : 'carrot'); hear(sell(g, { carrot: 12, flower: 9, egg: 5 })); }
    if (i % 50 === 0) hear(grantWish(g, stall.id));
    if (i === 3900) hear(sellAnimal(g, g.animals[0].id));
  }
  for (const way of ['plot+', 'plot-', 'henhouse+', 'trough-', 'cart-', 'stall-', 'stall+', 'appletree+', 'mill-', 'mill+', 'bakery-', 'bakery+']) expect(from, way).toContain(way);
});

it('knows when there is hardly any room and when there is too little', () => {
  const g = settled(), plots = g.things.filter((t) => t.kind === 'plot');
  for (const p of plots) p.crop = { kind: 'wheat', left: 5, total: 50, watered: false };
  expect(stockNote(g, 'wheat')).toBeNull();
  plots[0].crop = plots[1].crop = null;
  g.stock.wheat = 1;
  expect(stockNote(g, 'wheat')).toBe('low');
  g.stock.wheat = 2;
  expect(stockNote(g, 'wheat')).toBeNull();
  g.animals.push(newAnimal(99, 'hen', 'white'));
  expect(stockNote(g, 'wheat')).toBe('low');
  // Nobody needs eggs, so none left is no trouble.
  expect(stockNote(g, 'egg')).toBeNull();
  g.stock.egg = capacity(g) * 0.9 - 1;
  expect(stockNote(g, 'egg')).toBeNull();
  g.stock.egg++;
  expect(stockNote(g, 'egg')).toBe('nearly');
  g.stock.egg = capacity(g);
  expect(stockNote(g, 'egg')).toBe('full');
});

it('has every good in one group, with a heading', () => {
  expect([...GOODS_IN_ORDER].sort()).toEqual(Object.keys(GOODS).sort());
  for (const g of GROUPS) expect(sv.groups[g]).toBeTruthy();
});
