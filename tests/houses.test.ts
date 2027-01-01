import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type GameState, type Thing } from '../src/core/state';
import { buy, capacity, houseStatus, freePlaces, houseStep, improve, improvements, living, move, places, shopStatus, tick, workHome } from '../src/core/rules';
import { findPath, growSpot, placeProblem, sizeOf, thingAt, workSpots } from '../src/core/grid';
import { BUILDINGS, HOUSES, SHOP } from '../src/data/balance';
import { sv } from '../src/data/sv';
import { care, settled } from './helpers';

const rich = (): GameState => Object.assign(settled(), { coins: 99999, time: 900, made: { wheat: 999, egg: 999, carrot: 999 }, stock: { wheat: 40 } });
const home = (g: GameState) => g.things.find((t) => t.kind === 'henhouse')!;
const grow = (g: GameState, t: Thing) => improve(g, t.id, growSpot(g, t, t.level! + 1)!);
const finish = (g: GameState, t: Thing) => tick(g, t.building!);

describe('the steps', () => {
  it('fit together, and all have a text', () => {
    for (const [kind, steps] of Object.entries(HOUSES)) {
      expect(steps[0]).toMatchObject({ w: BUILDINGS[kind].w, h: BUILDINGS[kind].h, cost: 0 });
      expect(sv.houses[kind].steps).toHaveLength(steps.length);
      for (let i = 1; i < steps.length; i++) {
        expect(steps[i].room).toBeGreaterThan(steps[i - 1].room);
        expect(steps[i].w).toBeGreaterThanOrEqual(steps[i - 1].w);
        expect(steps[i].h).toBeGreaterThanOrEqual(steps[i - 1].h);
        expect(steps[i].seconds).toBeGreaterThan(0);
      }
    }
  });
  it('have pictures for every season and for the time of building', () => {
    const { frames } = JSON.parse(readFileSync('public/art/things.json', 'utf8'));
    for (const kind in HOUSES) for (let n = 2; n <= HOUSES[kind].length; n++)
      for (const end of ['', '.spring', '.autumn', '.winter', '.build', '.shadow']) expect(frames, `${kind}.${n}${end}`).toHaveProperty([`${kind}.${n}${end}`]);
  });
});

describe('the henhouse', () => {
  it('has room for 4, 7 and 10 hens', () => {
    const g = rich(), t = home(g);
    for (const room of [4, 7, 10]) {
      expect(places(g, 'henhouse')).toBe(room);
      while (buy(g, 'hen'));
      expect(living(g, 'henhouse')).toBe(room);
      expect(shopStatus(g, 'hen')).toBe('full');
      if (room < 10) { expect(grow(g, t)).toBe(true); finish(g, t); }
    }
    expect(houseStatus(g, t)).toBe('done');
    expect(improve(g, t.id, t)).toBe(false);
  });
  it('takes the same price for every hen, and each gets her own look', () => {
    const g = rich(), t = home(g);
    for (let n = 0; n < 10; n++) {
      if (!freePlaces(g, 'henhouse')) { grow(g, t); finish(g, t); }
      const coins = g.coins;
      expect(buy(g, 'hen')).not.toBeNull();
      expect(coins - g.coins).toBe(SHOP.hen.cost);
    }
    expect(new Set(g.animals.map((a) => a.colour)).size).toBe(10);
  });
  it('costs coins once and is ready after a while, and the hens lay meanwhile', () => {
    const g = rich(), t = home(g), step = HOUSES.henhouse[1];
    buy(g, 'hen'); g.stock.wheat = 40; care(g);
    const coins = g.coins;
    grow(g, t);
    expect(coins - g.coins).toBe(step.cost);
    expect(houseStatus(g, t)).toBe('building');
    expect(improve(g, t.id, t)).toBe(false);
    expect(houseStep(t)!.room).toBe(4);
    expect(tick(g, step.seconds - 1)).toEqual([]);
    expect(tick(g, 1)).toEqual([{ type: 'built', thing: t.id }]);
    expect(t.building).toBeNull();
    expect(tick(g, 1)).toEqual([]);
    tick(g, 100);
    expect(workHome(g, t.id)[0]).toMatchObject({ type: 'gain', good: 'egg' });
  });
  it('waits for eggs and coins', () => {
    const g = settled(), t = home(g);
    expect(houseStatus(g, t)).toBe('locked');
    g.made.egg = 10;
    expect(houseStatus(g, t)).toBe('poor');
    expect(grow(g, t)).toBe(false);
    g.coins = 150;
    expect(houseStatus(g, t)).toBe('ready');
  });
});

describe('growing', () => {
  it('keeps the place on a new farm, and everything can still be reached', () => {
    const g = rich(), t = home(g), front = t.y + sizeOf(t.kind, 1).h;
    for (let i = 0; i < 2; i++) {
      grow(g, t); finish(g, t);
      expect([t.x, t.y + sizeOf(t.kind, t.level).h]).toEqual([6, front]);
    }
    expect(thingAt(g, 11, 10)).toBe(t);
    for (const q of g.things) expect(findPath(g.things, g.farmers[0], workSpots(q)), q.kind).not.toBeNull();
  });
  it('goes to the other side when something stands in the way', () => {
    const g = rich(), t = home(g);
    buy(g, 'plot', { x: 9, y: 9 });
    expect(growSpot(g, t, 2)).toEqual({ x: 4, y: 9 });
  });
  it('never covers anything: without room it needs a new place, and nothing is paid before', () => {
    const g = rich(), t = home(g), before = g.things.length;
    buy(g, 'plot', { x: 9, y: 9 }); buy(g, 'plot', { x: 4, y: 9 });
    const coins = g.coins;
    expect(growSpot(g, t, 2)).toBeNull();
    expect(improve(g, t.id, { x: 6, y: 9 })).toBe(false);
    expect([g.coins, t.level, g.things.length]).toEqual([coins, 1, before + 2]);
    expect(improve(g, t.id, { x: 6, y: 13 })).toBe(true);
    expect(t).toMatchObject({ x: 6, y: 13, level: 2 });
  });
  it('counts the new size when things are moved', () => {
    const g = rich(), t = home(g);
    grow(g, t);
    expect(placeProblem(g, 'plot', 10, 9)).toBe('taken');
    expect(move(g, t.id, 18, 10)).toBe(false); // a field on the right is in the way
    expect(move(g, t.id, 6, 13)).toBe(true);
    expect(t.level).toBe(2);
  });
});

it('the barn holds more with every step, never less while building', () => {
  const g = rich();
  expect(capacity(g)).toBe(60);
  const barn = buy(g, 'barn', { x: 24, y: 6 }) as Thing;
  for (const [now, next] of [[150, 300], [300, 600]]) {
    expect(capacity(g)).toBe(now);
    expect(grow(g, barn)).toBe(true);
    expect(capacity(g)).toBe(now);
    finish(g, barn);
    expect(capacity(g)).toBe(next);
  }
});

it('the catalogue offers the next step of every house, until there is none', () => {
  const g = settled(), t = home(g), list = () => improvements(g).map((q) => [q.id, q.open]);
  expect(list()).toEqual([['henhouse.2', false]]);
  Object.assign(g, { coins: 9999, made: { egg: 60 } });
  expect(list()).toEqual([['henhouse.2', true]]);
  grow(g, t);
  expect(improvements(g)[0].open).toBe(false);
  finish(g, t);
  expect(list()).toEqual([['henhouse.3', true]]);
  grow(g, t); finish(g, t);
  expect(list()).toEqual([]);
});
