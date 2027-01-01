import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { entries } from '../src/core/catalogue';
import { placeProblem } from '../src/core/grid';
import { buy, fillTrough, houseStatus, places, shopStatus, tick, troughOf, workHome, workPlot } from '../src/core/rules';
import { newGame, type GameState, type Thing } from '../src/core/state';
import { HENHOUSE_AT, HOUSES, SHOP } from '../src/data/balance';
import { decode } from '../src/save/store';

const building = HOUSES.henhouse[0].seconds;
const wheat = (g: GameState) => { for (const t of g.things) if (t.kind === 'plot') workPlot(g, t.id, 'wheat'); };

it('a new farm has no henhouse, and coins for one, for the first hen and a little more', () => {
  const g = newGame();
  expect(g.things.some((t) => ['henhouse', 'trough'].includes(t.kind))).toBe(false);
  expect(shopStatus(g, 'henhouse')).toBe('ready');
  expect(shopStatus(g, 'hen')).toBe('locked');
  expect(g.coins).toBeGreaterThanOrEqual(SHOP.henhouse.cost + 2 * SHOP.hen.cost);
  expect(placeProblem(g, 'henhouse', HENHOUSE_AT.x, HENHOUSE_AT.y)).toBeNull();
});

it('the girls build it, and have eggs from their first hen without selling anything', () => {
  const g = newGame();
  wheat(g);
  const house = buy(g, 'henhouse', HENHOUSE_AT) as Thing, trough = troughOf(g)!;
  expect(placeProblem(g, 'trough', trough.x, trough.y, trough.id)).toBeNull();
  expect([houseStatus(g, house), places(g, 'henhouse'), shopStatus(g, 'hen')]).toEqual(['building', 0, 'locked']);
  // There is a single card for it in the catalogue, now and later.
  const card = () => entries(g).filter((e) => e.id.startsWith('henhouse')).map((e) => [e.id, e.status]);
  expect(card()).toEqual([['henhouse.1', 'building']]);
  expect(tick(g, building).some((e) => e.type === 'built' && e.thing === house.id)).toBe(true);
  expect(card()).toEqual([['henhouse.2', 'locked']]);
  expect([places(g, 'henhouse'), shopStatus(g, 'henhouse')]).toEqual([4, 'soldout']);
  wheat(g);
  expect(buy(g, 'hen')).toBeTruthy();
  fillTrough(g);
  tick(g, 1); tick(g, 100);
  workHome(g, house.id);
  expect(g.made.egg).toBeGreaterThan(0);
  expect(g.earned).toBe(0);
});

it('nobody gets stuck who spends the coins on fields first', () => {
  const g = newGame();
  g.coins = 0;
  expect(shopStatus(g, 'henhouse')).toBe('poor');
  wheat(g); tick(g, 10); wheat(g); wheat(g);
  expect(g.things.every((t) => t.kind !== 'plot' || t.crop)).toBe(true);
});

it('an older farm keeps its henhouse and is never offered another one', () => {
  for (const f of readdirSync('tests/saves')) {
    const text = readFileSync(`tests/saves/${f}`, 'utf8'), old = JSON.parse(text).state, { state } = decode(text);
    const houses = (things: Thing[]) => things.filter((t) => t.kind === 'henhouse').map((t) => [t.id, t.x, t.y, t.level ?? 1]);
    expect(houses(state.things), f).toEqual(houses(old.things));
    expect(state.coins, f).toBe(old.coins);
    expect(shopStatus(state, 'henhouse'), f).toBe('soldout');
  }
});
