import { describe, expect, it } from 'vitest';
import { newGame, type GameState } from '../src/core/state';
import { buy, calendar, hearts, move, pet, sell, shopStatus, tick, workHome, workPlot } from '../src/core/rules';
import { findPath, placeProblem, suggestSpot, thingAt, workSpots } from '../src/core/grid';
import { ANIMALS, CROPS, HEN_COLOURS, KEEP_FREE, SHOP, STORAGE_BASE } from '../src/data/balance';

const plots = (g: GameState) => g.things.filter((t) => t.kind === 'plot');
const home = (g: GameState) => g.things.find((t) => t.kind === 'henhouse')!;
const rich = (made: Record<string, number> = {}) => Object.assign(newGame(), { coins: 9999, made });

describe('fields', () => {
  it('sows, ripens and harvests, and leaves the soil bare', () => {
    const g = newGame(), p = plots(g)[0];
    workPlot(g, p.id, null);
    expect(p.crop).toMatchObject({ kind: 'wheat', left: 10 });
    tick(g, 10);
    workPlot(g, p.id, null);
    expect(g.stock.wheat).toBe(CROPS.wheat.yield);
    expect(p.crop).toBeNull();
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
    workPlot(g, p.id, null); tick(g, 10); g.stock.wheat = STORAGE_BASE;
    expect(workPlot(g, p.id, null)).toEqual([{ type: 'full', good: 'wheat' }]);
    expect(p.crop!.left).toBe(0);
    expect(g.stock.wheat).toBe(STORAGE_BASE);
  });
  it('lets a crop from before the calmer pace ripen in its own time', () => {
    const g = newGame(), p = plots(g)[0];
    g.flags.sown = true; g.made.wheat = 30;
    p.crop = { kind: 'wheat', left: 8, total: 20, watered: false };
    tick(g, 8);
    workPlot(g, p.id, null);
    expect(g.stock.wheat).toBe(CROPS.wheat.yield);
    workPlot(g, p.id, null);
    expect(p.crop!.left).toBe(CROPS.wheat.seconds);
    expect(g.stock.wheat).toBe(CROPS.wheat.yield - 1);
  });
});

describe('hens', () => {
  it('eat wheat and lay eggs', () => {
    const g = rich({ wheat: 10 });
    buy(g, 'hen');
    expect(workHome(g, home(g).id)).toEqual([{ type: 'hungry' }]);
    g.stock.wheat = 2;
    workHome(g, home(g).id); tick(g, ANIMALS.hen.seconds); workHome(g, home(g).id);
    expect(g.stock).toEqual({ wheat: 0, egg: 2 });
  });
  it('that are fed a little later are ready together with the others', () => {
    const g = rich({ wheat: 10 }), { seconds } = ANIMALS.hen;
    g.stock.wheat = 20;
    buy(g, 'hen'); workHome(g, home(g).id);
    tick(g, 30);
    buy(g, 'hen'); workHome(g, home(g).id);
    expect(g.animals.map((a) => a.left)).toEqual([seconds - 30, seconds - 30]);
    tick(g, 50);
    buy(g, 'hen'); workHome(g, home(g).id);
    expect(g.animals[2].left).toBe(seconds);
  });
  it('get the look that the fewest others have', () => {
    const g = rich({ wheat: 10 });
    // A farm from the time when there were three looks.
    for (const colour of ['white', 'brown', 'black']) { buy(g, 'hen'); g.animals.at(-1)!.colour = colour; }
    expect((buy(g, 'hen') as { colour: string }).colour).toBe(HEN_COLOURS[3]);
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
    expect(sell(g, { wheat: 99, dragon: 3 })).toBeTruthy();
    expect(g.coins).toBe(0);
    expect(sell(g, { wheat: 1 })).toBeNull();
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
  it('sells fields at one price until the rest of the meadow is needed for other things', () => {
    const g = rich();
    let x = 2, y = 2, n = 0;
    while (shopStatus(g, 'plot') === 'ready') {
      if (x > 36) { x = 2; y += 2; }
      const coins = g.coins;
      if (buy(g, 'plot', { x, y })) { n++; expect(coins - g.coins).toBe(SHOP.plot.cost); g.coins = 9999; }
      x += 2;
    }
    expect(shopStatus(g, 'plot')).toBe('full');
    expect(n).toBeGreaterThan(40);
    expect(KEEP_FREE).toBeGreaterThan(0);
    // There is still room for everything else.
    Object.assign(g, { time: 900, made: { carrot: 10, egg: 25 } });
    for (const item of ['barn', 'stall']) expect(buy(g, item, suggestSpot(g, item, { x: 20, y: 14 })), item).not.toBeNull();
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
