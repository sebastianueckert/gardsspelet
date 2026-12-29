import { describe, expect, it } from 'vitest';
import { newGame, type GameState } from '../src/core/state';
import { buy, calendar, hearts, move, pet, sell, shopPrice, shopStatus, tick, workHome, workPlot } from '../src/core/rules';
import { findPath, placeProblem, suggestSpot, thingAt, workSpots } from '../src/core/grid';
import { GOODS, SHOP } from '../src/data/balance';

const plots = (g: GameState) => g.things.filter((t) => t.kind === 'plot');
const home = (g: GameState) => g.things.find((t) => t.kind === 'henhouse')!;
const rich = (made: Record<string, number> = {}) => Object.assign(newGame(), { coins: 9999, made });

describe('fields', () => {
  it('sows, ripens and harvests, and resows the same crop', () => {
    const g = newGame(), p = plots(g)[0];
    workPlot(g, p.id, null);
    expect(p.crop).toMatchObject({ kind: 'wheat', left: 10 });
    tick(g, 10);
    workPlot(g, p.id, null);
    expect(g.stock.wheat).toBe(2);
    expect(p.crop).toMatchObject({ kind: 'wheat', left: 20 });
  });
  it('gives the watering bonus only once', () => {
    const g = newGame(), p = plots(g)[0];
    workPlot(g, p.id, null); workPlot(g, p.id, null); workPlot(g, p.id, null);
    expect(p.crop!.left).toBe(7.5);
  });
  it('does not sow seeds that are not bought', () => {
    const g = newGame(), p = plots(g)[0];
    workPlot(g, p.id, 'carrot');
    expect(p.crop!.kind).toBe('wheat');
  });
  it('keeps a ripe crop on the field when the storage is full', () => {
    const g = newGame(), p = plots(g)[0];
    workPlot(g, p.id, null); tick(g, 10); g.stock.wheat = 40;
    expect(workPlot(g, p.id, null)).toEqual([{ type: 'full', good: 'wheat' }]);
    expect(p.crop!.left).toBe(0);
    expect(g.stock.wheat).toBe(40);
  });
});

describe('hens', () => {
  it('eat wheat and lay eggs', () => {
    const g = rich({ wheat: 10 });
    buy(g, 'hen');
    expect(workHome(g, home(g).id)).toEqual([{ type: 'hungry' }]);
    g.stock.wheat = 2;
    workHome(g, home(g).id); tick(g, 40); workHome(g, home(g).id);
    expect(g.stock).toEqual({ wheat: 0, egg: 1 });
  });
  it('trust more after petting, with a rest in between, and never less', () => {
    const g = rich({ wheat: 10 });
    const hen = buy(g, 'hen') as { id: number };
    expect(pet(g, hen.id)).toBe(true);
    expect(pet(g, hen.id)).toBe(false);
    tick(g, 60);
    expect(pet(g, hen.id)).toBe(true);
    expect(hearts(g.animals[0])).toBe(2);
    tick(g, 5000);
    expect(hearts(g.animals[0])).toBe(2);
  });
});

describe('market and shop', () => {
  it('pays when the cart is back and never sells more than there is', () => {
    const g = newGame(); g.stock = { wheat: 5 };
    expect(sell(g, { wheat: 99, dragon: 3 })).toBe(true);
    expect(g.coins).toBe(0);
    expect(sell(g, { wheat: 1 })).toBe(false);
    tick(g, 6);
    expect(g.coins).toBe(10);
    expect(g.stock.wheat).toBe(0);
  });
  it('unlocks by season and by what the farm has made', () => {
    const g = rich();
    expect(shopStatus(g, 'hen')).toBe('locked');
    expect(shopStatus(g, 'carrots')).toBe('later');
    g.made.wheat = 30; g.time = 300;
    expect(shopStatus(g, 'carrots')).toBe('ready');
    expect(calendar(g)).toMatchObject({ season: 'summer', year: 1 });
  });
  it('takes no money when a building cannot stand there', () => {
    const g = rich();
    expect(buy(g, 'plot', { x: 11, y: 5 })).toBeNull();
    expect(g.coins).toBe(9999);
  });
});

describe('the grid', () => {
  it('lets the farmer reach everything at the start', () => {
    const g = newGame();
    for (const t of g.things) expect(findPath(g.things, g.farmers[0], workSpots(t)), t.kind).not.toBeNull();
  });
  it('lets a girl step aside when something is put where she stands', () => {
    const g = newGame(), house = g.things.find((t) => t.kind === 'henhouse')!;
    const [a, b] = g.farmers;
    a.x = 15; a.y = 12; b.x = 24; b.y = 9;
    expect(placeProblem(g, 'henhouse', 14, 11, house.id)).toBeNull();
    expect(move(g, house.id, 14, 11)).toBe(true);
    expect(thingAt(g, a.x, a.y)).toBeUndefined();
    expect(Math.hypot(a.x - 15, a.y - 12)).toBeLessThan(3);
    expect([b.x, b.y]).toEqual([24, 9]);
    for (const f of g.farmers) for (const t of g.things) expect(findPath(g.things, f, workSpots(t)), t.kind).not.toBeNull();
  });
  it('refuses to lock something in', () => {
    const g = newGame();
    const at = { x: 34, y: 17 };
    g.things.push({ id: 90, kind: 'plot', x: 36, y: 18 }); // against the trees and the lake
    for (const [i, x] of [31, 34].entries()) g.things.push({ id: 91 + i, kind: 'henhouse', x, y: 14 });
    g.things.push({ id: 95, kind: 'henhouse', x: 31, y: 16 }, { id: 96, kind: 'henhouse', x: 31, y: 18 });
    expect(placeProblem(g, 'plot', at.x, at.y)).toBeNull();
    // Closes the last gap at the right edge.
    g.things.push({ id: 97, kind: 'cart', x: 36, y: 15 });
    expect(placeProblem(g, 'cart', 34, 16)).toBe('stuck');
  });
});

/** A relaxed player on the real rules: one job every 5 seconds. Guards the approved pace. */
it('year 1 keeps a relaxed player buying', () => {
  const g = newGame();
  const log: [number, string][] = [];
  while (g.time < 1200) {
    let busy = false;
    for (const item of Object.keys(SHOP).sort((a, b) => shopPrice(g, a) - shopPrice(g, b))) {
      if (shopStatus(g, item) !== 'ready') continue;
      const gives = SHOP[item].gives;
      const ok = buy(g, item, gives.kind === 'building' ? suggestSpot(g, gives.id, { x: 22, y: 13 }) : undefined);
      if (ok) { log.push([Math.round(g.time), item]); busy = true; break; }
    }
    if (!busy) {
      const h = g.animals.some((a) => a.left === 0 || (a.left === null && (g.stock.wheat ?? 0) > 0));
      if (h) { workHome(g, home(g).id); busy = true; }
    }
    if (!busy) {
      const ps = plots(g), ready = ps.filter((p) => !p.crop || p.crop.left === 0).slice(0, 4);
      const done = ready.flatMap((p) => workPlot(g, p.id, g.bought.carrots && ps.indexOf(p) % 4 === 1 ? 'carrot' : g.bought.flowers && ps.indexOf(p) % 4 === 3 ? 'flower' : null));
      // A full storage is no work: time to sell.
      busy = done.some((e) => e.type !== 'full');
    }
    if (!busy && !g.cart) {
      const load = { ...g.stock, wheat: Math.max(0, (g.stock.wheat ?? 0) - 8) };
      busy = Object.keys(load).some((k) => GOODS[k]) && sell(g, load);
    }
    tick(g, busy ? 5 : 1);
  }
  const at = (item: string) => log.find((l) => l[1] === item)?.[0] ?? Infinity;
  expect(at('plot')).toBeLessThan(120);
  expect(at('hen')).toBeLessThan(200);
  expect(at('barn')).toBeLessThan(1200);
  // The approved plan says about 2,020 coins in year 1.
  expect(g.earned).toBeGreaterThan(1700);
  expect(g.earned).toBeLessThan(2600);
});
