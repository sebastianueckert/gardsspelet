import { describe, expect, it } from 'vitest';
import { type Animal, type GameState } from '../src/core/state';
import { animalPrice, buy, hearts, letSit, living, room, sale, sellAnimal, shopStatus, tick, workHome } from '../src/core/rules';
import { ANIMALS, ANIMAL_PRICES, BROOD, COMPANIONS, MAX_TRUST, SEASON_SECONDS, SHOP, TRUST_PER_HEART, WORLD } from '../src/data/balance';
import { decode, encode } from '../src/save/store';
import { calm, care, settled } from './helpers';
import { Neighbours } from '../src/view/neighbours';

const home = (g: GameState) => g.things.find((t) => t.kind === 'henhouse')!;
function farm(hens: number, cock = false): GameState {
  const g = Object.assign(settled(), { coins: 9999, time: SEASON_SECONDS * 4, made: { wheat: 99, egg: 99 }, stock: { wheat: 40 } });
  for (let i = 0; i < hens; i++) buy(g, 'hen');
  if (cock) buy(g, 'cock');
  return g;
}
const run = (g: GameState, seconds: number) => { for (let i = 0; i < seconds; i++) tick(g, 1, calm); };

describe('selling an animal', () => {
  it('has a price for every animal and heart, always less than a new one costs', () => {
    expect(Object.keys(ANIMAL_PRICES).sort()).toEqual([...Object.keys(ANIMALS), ...Object.keys(COMPANIONS)].sort());
    for (const kind in ANIMAL_PRICES) {
      const prices = ANIMAL_PRICES[kind];
      expect(prices).toHaveLength(ANIMALS[kind] ? MAX_TRUST : 1);
      prices.forEach((p, i) => { expect(p).toBeLessThan(SHOP[kind].cost); if (i) expect(p).toBeGreaterThan(prices[i - 1]); });
    }
    const [a] = farm(1).animals;
    for (let n = 1; n <= MAX_TRUST; n++) { a.trust = (n - 1) * TRUST_PER_HEART; expect(animalPrice(a)).toBe(ANIMAL_PRICES.hen[n - 1]); }
  });
  it('gives the coins and frees the place in the house', () => {
    const g = farm(4), [a] = g.animals, coins = g.coins, earned = g.earned;
    expect(shopStatus(g, 'hen')).toBe('full');
    expect(sellAnimal(g, a.id)).toEqual([{ type: 'coins', amount: 30, thing: home(g).id }]);
    expect([g.coins - coins, g.earned - earned, living(g, 'henhouse')]).toEqual([30, 30, 3]);
    expect(shopStatus(g, 'hen')).toBe('ready');
    expect(sellAnimal(g, a.id)).toBeNull();
  });
  it('is possible with the last hen, and the farm goes on', () => {
    const g = farm(1);
    expect(sellAnimal(g, g.animals[0].id)).not.toBeNull();
    expect(g.animals).toEqual([]);
    run(g, 60);
    expect(workHome(g, home(g).id)).toEqual([]);
    expect(decode(encode(g, 'x')).state).toEqual(g);
    expect(buy(g, 'hen')).toBeTruthy();
  });
  it('keeps the eggs that are ready, also when the storage is full', () => {
    const g = farm(1), [a] = g.animals;
    care(g);
    run(g, 100);
    g.stock.egg = 60;
    expect(room(g, 'egg')).toBe(0);
    a.trust = 40; a.collected = 2;
    expect(hearts(a)).toBe(5);
    expect(sellAnimal(g, a.id)![0]).toMatchObject({ type: 'gain', good: 'egg', amount: 3 });
    expect([g.stock.egg, g.made.egg]).toEqual([63, 102]);
    // Two rounds in the straw, and only one of them has the extra egg.
    const b = buy(g, 'hen') as Animal;
    care(g); run(g, 200);
    b.trust = 40; b.collected = 2;
    expect(sellAnimal(g, b.id)![0]).toMatchObject({ type: 'gain', amount: 5 });
  });
  it('lets the cock go, and another one can come', () => {
    const g = farm(1, true), cock = g.animals[1];
    expect(shopStatus(g, 'cock')).toBe('soldout');
    run(g, BROOD.first);
    expect(g.animals[0].broody).toBe(true);
    expect(sellAnimal(g, cock.id)).toMatchObject([{ type: 'coins', amount: 60 }]);
    run(g, 1);
    expect(g.animals[0].broody).toBe(false);
    expect(shopStatus(g, 'cock')).toBe('ready');
    expect(buy(g, 'cock')).toMatchObject({ kind: 'cock' });
    run(g, BROOD.first);
    expect(g.animals[0].broody).toBe(true);
  });
  it('waits until eggs and small chicks need her no longer, and chicks are not sold', () => {
    const g = farm(1, true), [hen, cock] = g.animals;
    run(g, BROOD.first);
    letSit(g, hen.id, true);
    expect([sale(g, hen), sellAnimal(g, hen.id)]).toEqual(['family', null]);
    // The eggs hatch without the cock.
    expect(sellAnimal(g, cock.id)).not.toBeNull();
    run(g, BROOD.seconds);
    const chicks = g.animals.filter((a) => a.grow !== null);
    expect(chicks).toHaveLength(3);
    expect(sale(g, hen)).toBe('family');
    run(g, BROOD.growing * BROOD.chick + 1);
    expect(sale(g, chicks[0])).toBe('young');
    expect(sellAnimal(g, chicks[0].id)).toBeNull();
    expect(sellAnimal(g, hen.id)).not.toBeNull();
    run(g, BROOD.growing);
    expect(chicks.map((c) => sale(g, c))).toEqual(['ok', 'ok', 'ok']);
  });
  it('brings a small income from raised hens, never the best one', () => {
    const g = farm(1, true), mother = g.animals[0].id, from = g.earned;
    for (let i = 0; i < SEASON_SECONDS * 8; i++) {
      tick(g, 1, calm);
      for (const a of [...g.animals]) {
        if (a.broody) letSit(g, a.id, true);
        if (a.mother !== null && a.id !== mother) sellAnimal(g, a.id);
      }
    }
    const perYear = (g.earned - from) / 2;
    expect(perYear).toBeGreaterThan(50);
    // The fields and eggs of a usual farm give more than 4900 a year.
    expect(perYear).toBeLessThan(500);
  });
});

describe('the neighbour who fetches the animal', () => {
  const g = farm(1);
  it('comes to it and walks out of the picture with it, and nobody is in two places', () => {
    const n = new Neighbours(g, () => 0), at = { x: 8.3, y: 12.2 };
    expect(n.fetch(1, at)).toBe(true);
    expect(n.fetch(2, { x: 9, y: 12 })).toBe(true);
    const [m, other] = n.moves, seen = new Set<string>();
    expect(m.who.who).not.toBe(other.who.who);
    let last = m.animal, seconds = 0;
    while (n.moves.includes(m) && seconds < 60) {
      n.update(0.05); seconds += 0.05;
      seen.add(m.who.stage);
      expect(Math.hypot(m.animal.x - last.x, m.animal.y - last.y)).toBeLessThan(0.2);
      last = m.animal;
      if (m.who.stage !== 'go') expect(m.animal).toEqual(at);
    }
    expect([...seen]).toEqual(['come', 'there', 'go']);
    expect(last.y).toBeGreaterThan(WORLD.h);
    expect(seconds).toBeLessThan(30);
  });
  it('does not come when all of them are busy', () => {
    const n = new Neighbours(g, () => 0);
    expect([1, 2, 3, 4, 5].map((id) => n.fetch(id, { x: 8, y: 12 }))).toEqual([true, true, true, true, false]);
  });
});
