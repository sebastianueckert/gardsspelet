import { describe, expect, it } from 'vitest';
import { COMPANIONS, PET_REST, SEASON_SECONDS, SHOP, TRUST_PER_HEART, isPet } from '../src/data/balance';
import { sv } from '../src/data/sv';
import { buy, hearts, pet, rename, sellAnimal, shopStatus, tick } from '../src/core/rules';
import { thingAt } from '../src/core/grid';
import type { Animal, GameState } from '../src/core/state';
import { Crew } from '../src/view/farmer';
import { upgrade } from '../src/save/migrations';
import { befriended, calm, settled, withPets } from './helpers';

const dice = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const PETS = Object.keys(COMPANIONS).filter(isPet);

describe('the cat and the dog', () => {
  it('are bought once each, need no house, and get a name', () => {
    const g = Object.assign(settled(), { coins: 1000, time: 2 * SEASON_SECONDS });
    g.things = g.things.filter((t) => t.kind !== 'henhouse' && t.kind !== 'trough');
    for (const kind of PETS) {
      expect(shopStatus(g, kind)).toBe('ready');
      const a = buy(g, kind) as Animal;
      rename(g, a.id, ' Kola ');
      expect(a).toMatchObject({ kind, name: 'Kola' });
      expect(shopStatus(g, kind)).toBe('soldout');
      expect(buy(g, kind)).toBeNull();
    }
    expect(g.coins).toBe(1000 - SHOP.cat.cost - SHOP.dog.cost);
  });
  it('like to be stroked, and the hearts grow', () => {
    const g = withPets(...PETS);
    for (const a of g.animals) {
      expect(pet(g, a.id)).toBe(true);
      expect(pet(g, a.id)).toBe(false);
      tick(g, PET_REST, calm);
      expect(pet(g, a.id)).toBe(true);
      expect(hearts(a)).toBe(2);
      for (const n of [2, 3, 4, 5]) expect(sv.animals[a.kind].hearts![n]).toBeTruthy();
    }
  });
  it('give no work: they ask for nothing in three years', () => {
    const g = withPets(...PETS);
    for (let t = 0; t < 12 * SEASON_SECONDS; t++) {
      tick(g, 1, () => 0);
      for (const a of g.animals) expect([a.ill, a.broody, a.waiting]).toEqual([null, false, 0]);
    }
  });
  it('can move to the neighbour like the others, and be bought again', () => {
    const g = Object.assign(withPets(...PETS), { time: 2 * SEASON_SECONDS });
    for (const a of [...g.animals]) expect(sellAnimal(g, a.id)).toEqual([expect.objectContaining({ type: 'coins', thing: g.things.find((t) => t.kind === 'house')!.id })]);
    expect(g.animals).toEqual([]);
    expect(shopStatus(g, 'cat')).toBe('ready');
  });
  it('older farms keep the cat that has always been there, and nobody gets a dog', () => {
    const g = upgrade(settled(), 20, 21) as GameState;
    expect(g.animals.map((a) => a.kind)).toEqual(['cat']);
    expect(shopStatus(g, 'cat')).toBe('soldout');
  });
});

describe('a pet in the yard', () => {
  const live = (g: GameState, seconds: number, each: (crew: Crew) => void = () => {}, seed = 11) => {
    const crew = new Crew(g, () => null, () => {}, () => {}, dice(seed)), met: number[] = [];
    crew.greeted = (id) => met.push(id);
    for (let t = 0; t < seconds; t += 1 / 20) { crew.update(1 / 20, false); each(crew); }
    return { crew, met };
  };
  it('comes and goes with the one that is bought or sold', () => {
    const g = settled(), { crew } = live(g, 1);
    expect(crew.pets).toEqual([]);
    g.animals.push(...withPets('dog').animals); crew.update(0.05, false);
    expect(crew.pets.map((q) => q.kind)).toEqual(['dog']);
    g.animals = []; crew.update(0.05, false);
    expect(crew.pets).toEqual([]);
  });
  it('is stroked by the girls, both the cat and the dog', () => {
    const seen = new Set<string>();
    live(withPets(...PETS), 600, (crew) => { for (const q of crew.pets) if (q.stroked) { seen.add(q.kind); expect(q.path).toEqual([]); } });
    expect([...seen].sort()).toEqual(['cat', 'dog']);
  });
  it('runs to the girls from three hearts on, and never rests on a field or in a house', () => {
    for (const n of [1, 2, 3, 4, 5]) {
      const g = befriended((n - 1) * TRUST_PER_HEART, ...PETS);
      const { met } = live(g, 400, (crew) => { for (const q of crew.pets) if (!q.path.length) expect(thingAt(g, Math.round(q.x), Math.round(q.y))).toBeUndefined(); });
      if (n < 3) expect(met).toEqual([]); else expect(new Set(met).size).toBe(2);
    }
  }, 30_000);
  it('walks along with the girls, longer with every heart', () => {
    const near = (n: number) => {
      let sum = 0;
      live(befriended((n - 1) * TRUST_PER_HEART, 'dog'), 900, ({ pets: [q], girls }) => { if (Math.min(...girls.map((p) => Math.hypot(p.x - q.x, p.y - q.y))) < 2.5) sum++; });
      return sum;
    };
    const [one, four, five] = [1, 4, 5].map(near);
    expect(four).toBeGreaterThan(one); expect(five).toBeGreaterThan(four);
  }, 30_000);
});
