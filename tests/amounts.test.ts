import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { actionsAt, type Action } from '../src/core/actions';
import { capacity, chooseRecipe, kept, millFill, oneRound, seedReserve, spare, tick, troughOf, workAt, type GameEvent } from '../src/core/rules';
import { newAnimal, newThing, type GameState } from '../src/core/state';
import { MILL, OVEN, SEASON_SECONDS as S } from '../src/data/balance';
import { sv } from '../src/data/sv';
import { decode } from '../src/save/store';
import { Crew } from '../src/view/farmer';
import { whyText } from '../src/ui/sign';
import { settled } from './helpers';

function farm(stock: Record<string, number> = {}) {
  const g: GameState = Object.assign(settled(), { time: 5 * S, flags: { sown: true }, made: { wheat: 999, flour: 100, bread: 99, carrot: 9, apple: 9, milk: 9 }, stock });
  const mill = newThing(90, 'mill', 24, 10), oven = newThing(91, 'bakery', 24, 14), stall = newThing(92, 'stall', 24, 18);
  g.things.push(mill, oven, stall, newThing(93, 'barn', 5, 15));
  return { g, mill, oven, stall };
}
const hens = (g: GameState, n: number) => { for (let i = 0; i < n; i++) g.animals.push(newAnimal(g.nextId++, 'hen', 'white')); };
const button = (all: Action[], id: string, good?: string) => all.find((a) => a.id === id && (!good || a.good === good))!;
/** What a visit has taken out of the storage. */
const taken = (ev: GameEvent[]) => Object.fromEntries(ev.flatMap((e) => (e.type === 'stock' && e.amount < 0 ? [[e.good, -e.amount]] : [])));

describe('what stays at home', () => {
  it('is what the animals and the fields need, and the mill leaves it', () => {
    const { g, mill } = farm({ wheat: 30, flour: 40 });
    hens(g, 3);
    const animals = oneRound(g) * 2 - troughOf(g)!.feed!, seed = seedReserve(g), all = animals + seed;
    expect(kept(g, 'wheat')).toEqual({ animals, seed, all });
    expect([spare(g, 'wheat'), millFill(g, mill), spare(g, 'flour')]).toEqual([30 - all, 30 - all, 40]);
  });
  it('is told on the button and in the sentence', () => {
    const { g, mill } = farm({ wheat: 3 });
    expect(whyText(button(actionsAt(g, mill), 'grind'))).toBe('3 vete sparas');
    expect(sv.keptWhy('Vete', { animals: 30, seed: 8, all: 38 })).toBe('Vi sparar 38 vete: 30 till djuren och 8 att så.');
  });
});

describe('one tap is one portion', () => {
  it('and the mill and the oven work on it equally long', () => {
    expect(MILL.portion * MILL.seconds).toBe(OVEN.portion * OVEN.seconds);
  });
  it('more taps are added until there is no more room or no more wheat', () => {
    const { g, mill } = farm({ wheat: 300 }), at = (n: number) => button(actionsAt(g, mill, () => (n ? ['stock'] : []), () => n), 'grind');
    expect(at(0)).toMatchObject({ most: 20, uses: { wheat: 20 } });
    expect(at(80)).toMatchObject({ most: 20, ordered: 80 });
    expect(at(100).no).toBe('millFull');
    g.stock.wheat = 34 + seedReserve(g);
    expect(at(20)).toMatchObject({ most: 14 });
    expect(at(34).no).toBe('kept');
  });
  it('and the oven goes on with the kind that was ordered', () => {
    const { g, oven } = farm({ flour: 24, egg: 9, carrot: 30 });
    chooseRecipe(g, oven, 'carrotcake');
    const at = (n: number, good: string) => button(actionsAt(g, oven, () => ['stock'], () => n), 'bake', good);
    expect(at(5, 'carrotcake')).toMatchObject({ most: 4, ordered: 5, uses: { flour: 8, egg: 4, carrot: 4 } });
    expect(at(5, 'bread').no).toBe('busy');
    expect(at(9, 'carrotcake').no).toBe('lack.egg');
  });
  it('the girl takes several taps on one trip', () => {
    const { g, mill } = farm({ wheat: 100 }), seen: GameEvent[] = [];
    const crew = new Crew(g, () => null, (e) => seen.push(...e), () => { throw new Error('no way'); }, () => 0.5);
    for (let i = 0; i < 3; i++) crew.order(mill.id, button(actionsAt(g, mill, (id) => crew.queued(id), (id) => crew.ordered(id)), 'grind').most!);
    expect(crew.ordered(mill.id)).toBe(60);
    for (let i = 0; i < 400; i++) crew.update(1 / 60, false);
    expect(seen.filter((e) => e.type === 'milling')).toMatchObject([{ amount: 60 }]);
    expect([crew.ordered(mill.id), g.stock.wheat]).toEqual([0, 40]);
  });
  it('the trough is filled tap by tap, and one tap is always enough for a round', () => {
    for (const n of [4, 10, 20]) {
      const { g } = farm({ wheat: 400 }), trough = troughOf(g)!;
      hens(g, n);
      const crew = new Crew(g, () => null, () => {}, () => {}, () => 0.5);
      const tap = () => button(actionsAt(g, trough, (id) => crew.queued(id), (id) => crew.ordered(id)), 'feed');
      expect(tap().most).toBeGreaterThanOrEqual(Math.max(20, oneRound(g)));
      while (!tap().no) crew.order(trough.id, tap().most!);
      expect([crew.ordered(trough.id), tap().no]).toEqual([oneRound(g) * 4, 'enough']);
    }
  });
  it('fetching the eggs every time is enough for the hens', () => {
    for (const n of [4, 10, 20]) {
      const { g } = farm({ wheat: 9999 }), house = g.things.find((t) => t.kind === 'henhouse')!;
      hens(g, n);
      const a = () => button(actionsAt(g, house), 'eggs');
      workAt(g, house, null);
      for (let i = 0; i < 4000; i++) {
        tick(g, 0.25, () => 0.999); g.stock.egg = 0;
        expect(g.animals.every((q) => q.left !== null), `${n} hens at ${i}`).toBe(true);
        if (g.animals.some((q) => q.waiting === 2)) { const { most, uses } = a(); expect(taken(workAt(g, house, null, most))).toEqual(uses ?? {}); }
      }
    }
  });
  it('fetching and then baking is one trip', () => {
    const { g, oven } = farm({ flour: 60 }), seen: GameEvent[] = [];
    oven.oven!.ready = 5;
    const crew = new Crew(g, () => null, (e) => seen.push(...e), () => {}, () => 0.5);
    for (const id of ['take', 'bake', 'bake']) crew.order(oven.id, button(actionsAt(g, oven, (q) => crew.queued(q), (q) => crew.ordered(q)), id).most!);
    for (let i = 0; i < 400; i++) crew.update(1 / 60, false);
    expect(seen.filter((e) => e.type === 'baking')).toMatchObject([{ amount: 10 }]);
    expect([g.stock.bread, g.stock.flour]).toEqual([5, 40]);
  });
  it('mending alone uses nothing', () => {
    const { g, mill } = farm({ wheat: 100 });
    mill.damaged = true;
    expect(taken(workAt(g, mill, null, button(actionsAt(g, mill), 'mend').most))).toEqual({});
    expect(mill.damaged).toBeUndefined();
  });
});

describe('what a button says is what happens', () => {
  it('at the mill and the oven, also when there is flour or bread to fetch', () => {
    for (const ready of [0, 5]) for (const id of ['grind', 'flour', 'bake', 'take']) {
      const { g, mill, oven } = farm({ wheat: 90, flour: 41, egg: 9, carrot: 30 }), t = id === 'grind' || id === 'flour' ? mill : oven;
      if (ready) { mill.mill!.flour = ready; oven.oven!.ready = ready; }
      const a = button(actionsAt(g, t), id, id === 'bake' ? 'carrotcake' : undefined);
      if (!a || a.no) continue;
      if (id === 'bake') chooseRecipe(g, t, a.good!);
      expect(taken(workAt(g, t, null, a.most)), `${id} ${ready}`).toEqual(a.uses ?? {});
      if (id === 'flour' || id === 'take') expect(a.uses, 'fetching uses nothing').toBeUndefined();
      expect(t.mill?.flour || t.oven?.ready || 0, 'what is ready comes along').toBe(0);
    }
  });
  it('also when more has come home while the girl was on her way', () => {
    const { g, mill } = farm({ wheat: 30 });
    const a = button(actionsAt(g, mill), 'grind');
    g.stock.wheat += 40;
    expect(taken(workAt(g, mill, null, a.most))).toEqual(a.uses);
  });
  it('nothing is taken when the new flour has no room', () => {
    const { g, mill } = farm({ wheat: 90 });
    mill.mill!.flour = 20; g.stock.flour = capacity(g) - 5;
    const a = button(actionsAt(g, mill), 'flour');
    expect(a.uses).toBeUndefined();
    expect(taken(workAt(g, mill, null, a.most))).toEqual({});
  });
  it('at the stall, the trough and the manger', () => {
    const { g, stall } = farm({ wheat: 90, egg: 7, carrot: 50 });
    stall.shop!.shelves = ['egg', 'carrot'];
    hens(g, 3);
    for (const [t, id] of [[stall, 'stock'], [troughOf(g)!, 'feed']] as const) {
      const a = button(actionsAt(g, t), id);
      expect(taken(workAt(g, t, null, a.most)), id).toEqual(a.uses);
    }
  });
});

it('the choices of an older version are gone, and nothing else', () => {
  const text = readFileSync('tests/saves/v16-keeps-flour.json', 'utf8'), { state: g } = decode(text), old = JSON.parse(text).state;
  expect(old.keep).toEqual({ flour: 30 });
  expect(g).not.toHaveProperty('keep');
  expect(g.things.find((t) => t.mill)).not.toHaveProperty('portion');
  expect([g.stock, g.things.filter((t) => !t.away).length]).toEqual([old.stock, old.things.length]);
});
