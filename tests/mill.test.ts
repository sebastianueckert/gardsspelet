import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { newAnimal, newThing, type GameState, type Thing } from '../src/core/state';
import { buy, feedRounds, fieldsRest, fillTrough, jobAt, millCalls, millFill, oneRound, price, room, seedReserve, shopStatus, tick, troughCalls, troughOf, workAt, workMill } from '../src/core/rules';
import { MILL, SEASON_SECONDS as S } from '../src/data/balance';
import { decode } from '../src/save/store';
import { settled } from './helpers';

const farm = (time = 4 * S): GameState => Object.assign(settled(), { time, coins: 5000, flags: { sown: true }, made: { wheat: 999 } });
const build = (g: GameState) => buy(g, 'mill', { x: 24, y: 17 }) as Thing;
const run = (g: GameState, seconds: number) => { for (let i = 0; i < seconds * 4; i++) tick(g, 0.25, () => 0.5); };

it('comes in the second year, once', () => {
  expect(shopStatus(farm(3 * S), 'mill')).toBe('later');
  const g = farm();
  expect(build(g).mill).toEqual({ wheat: 0, flour: 0, left: MILL.seconds });
  expect(shopStatus(g, 'mill')).toBe('soldout');
});

describe('grinding', () => {
  it('goes on by itself, and one visit fetches the flour and pours in more', () => {
    const g = farm(), t = build(g);
    g.things.push(newThing(98, 'barn', 5, 15));
    g.stock.wheat = 150;
    expect(millCalls(g, t)).toBe('wheat');
    expect(jobAt(g, t)).toBe('stock');
    expect(workAt(g, t, null)[0]).toEqual({ type: 'milling', thing: t.id, amount: MILL.holds, first: true });
    expect(g.stock.wheat).toBe(150 - MILL.holds);
    run(g, 125);
    expect(t.mill!.wheat + t.mill!.flour).toBe(MILL.holds);
    expect(t.mill!.flour).toBeGreaterThan(45);
    expect(millCalls(g, t)).toBeNull();
    run(g, 126);
    expect(t.mill).toMatchObject({ wheat: 0, flour: MILL.holds });
    expect(millCalls(g, t)).toBe('flour');
    g.stock.wheat = 150;
    workMill(g, t.id);
    expect([g.stock.flour, g.made.flour, t.mill!.flour, t.mill!.wheat]).toEqual([MILL.holds, MILL.holds, 0, MILL.holds]);
  });
  it('makes the wheat worth more', () => expect(price(farm(), MILL.to)).toBeGreaterThan(price(farm(), MILL.from) * 2));
  it('leaves the feed and the seed at home', () => {
    const g = farm(), t = build(g);
    for (let i = 0; i < 4; i++) g.animals.push(newAnimal(g.nextId++, 'hen', 'white'));
    g.stock.wheat = oneRound(g) * feedRounds(g) + seedReserve(g);
    expect([millFill(g, t), jobAt(g, t), millCalls(g, t)]).toEqual([0, null, null]);
    g.stock.wheat += 5;
    // Worth a tap, but not worth calling for.
    expect([millFill(g, t), jobAt(g, t), millCalls(g, t)]).toEqual([5, 'stock', null]);
  });
  it('never loses flour when the storage is full', () => {
    const g = farm(), t = build(g);
    g.stock.wheat = 40; t.mill!.flour = 30;
    g.stock.flour = room(g, 'flour') - 10;
    expect(workMill(g, t.id).at(-1)).toEqual({ type: 'full', good: 'flour' });
    expect([t.mill!.flour, t.mill!.wheat, g.stock.wheat]).toEqual([20, 0, 40]);
  });
});

describe('in winter', () => {
  const winter = () => { const g = farm(7 * S - 1); build(g); tick(g, 2); return g; };
  it('the fields rest and the mill goes on', () => {
    const g = winter(), t = g.things.find((q) => q.mill)!;
    expect(fieldsRest(g)).toBe(true);
    t.mill!.wheat = 30;
    run(g, 101);
    expect(t.mill!.flour).toBe(30);
  });
  it('enough wheat for the hens until spring stays at home, already in autumn', () => {
    const g = farm(6 * S);
    expect(feedRounds(g)).toBe(2);
    build(g);
    expect(feedRounds(g)).toBe(3);
    const w = winter();
    expect(feedRounds(w)).toBe(3);
    w.time = 7.9 * S;
    expect(feedRounds(w)).toBe(2);
  });
  it('the neighbour helps when there is no wheat left for the hens, and only then', () => {
    const g = winter();
    g.animals.push(newAnimal(98, 'hen', 'white'), newAnimal(99, 'hen', 'white'));
    g.stock.wheat = 1;
    expect(troughCalls(g)).toBe(true);
    expect(fillTrough(g)[0]).toEqual({ type: 'fed', thing: troughOf(g)!.id, amount: 4, gift: 3 });
    expect(g.stock.wheat).toBe(0);
    expect(g.animals.every((a) => a.left! > 0)).toBe(true);
    run(g, 300);
    expect(fieldsRest(g)).toBe(false);
    expect(fillTrough(g)).toEqual([{ type: 'hungry' }]);
  });
});

it('a saved mill goes on where it was', () => {
  const { state: g } = decode(readFileSync('tests/saves/v9-mill-in-winter.json', 'utf8')), t = g.things.find((q) => q.mill)!;
  expect(fieldsRest(g)).toBe(true);
  const all = t.mill!.wheat + t.mill!.flour;
  expect(t.mill!.wheat).toBeGreaterThan(0);
  run(g, 5);
  expect(t.mill!.wheat + t.mill!.flour).toBe(all);
});
