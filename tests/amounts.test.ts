import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { actionsAt, suggested, type Action } from '../src/core/actions';
import { capacity, chooseRecipe, kept, millCalls, millFill, nextPortion, oneRound, ovenCalls, ovenFill, seedReserve, setKeep, spare, stallRefill, troughOf, workAt, workStall, type GameEvent } from '../src/core/rules';
import { newAnimal, newGame, newThing, type GameState } from '../src/core/state';
import { KEEP_STEP, MILL, OVEN, SEASON_SECONDS as S } from '../src/data/balance';
import { sv } from '../src/data/sv';
import { decode } from '../src/save/store';
import { whyText } from '../src/ui/ring';

function farm(stock: Record<string, number> = {}) {
  const g: GameState = Object.assign(newGame(), { time: 5 * S, flags: { sown: true }, made: { wheat: 999, flour: 100, bread: 99, carrot: 9, apple: 9, milk: 9 }, stock });
  const mill = newThing(90, 'mill', 24, 10), oven = newThing(91, 'bakery', 24, 14), stall = newThing(92, 'stall', 24, 18);
  g.things.push(mill, oven, stall, newThing(93, 'barn', 5, 15));
  return { g, mill, oven, stall };
}
const hens = (g: GameState, n: number) => { for (let i = 0; i < n; i++) g.animals.push(newAnimal(g.nextId++, 'hen', 'white')); };
const button = (all: Action[], id: string, good?: string) => all.find((a) => a.id === id && (!good || a.good === good))!;
/** What a visit has taken out of the storage. */
const taken = (ev: GameEvent[]) => Object.fromEntries(ev.flatMap((e) => (e.type === 'stock' && e.amount < 0 ? [[e.good, -e.amount]] : [])));

describe('what always stays at home', () => {
  it('is what the animals and the fields need, or more if the girls want', () => {
    const { g } = farm({ wheat: 100, flour: 40 });
    hens(g, 3);
    const animals = oneRound(g) * 2 - troughOf(g)!.feed!, seed = seedReserve(g), all = animals + seed;
    expect(kept(g, 'wheat')).toEqual({ animals, seed, chosen: false, all });
    expect(kept(g, 'flour').all).toBe(0);
    setKeep(g, 'wheat', 60);
    expect(kept(g, 'wheat')).toMatchObject({ chosen: true, all: 60 });
    expect(spare(g, 'wheat')).toBe(40);
    setKeep(g, 'wheat', 1);
    expect(kept(g, 'wheat')).toMatchObject({ chosen: false, all });
    expect(g.keep).toEqual({});
    setKeep(g, 'flour', 99999);
    expect(kept(g, 'flour').all).toBe(capacity(g));
    setKeep(g, 'flour', -KEEP_STEP);
    expect(spare(g, 'flour')).toBe(40);
  });
  it('is left by the mill, the oven and the stall', () => {
    const { g, mill, oven, stall } = farm({ wheat: 100, flour: 40, egg: 30 });
    stall.shop!.shelves = ['egg'];
    setKeep(g, 'wheat', 80); setKeep(g, 'flour', 30); setKeep(g, 'egg', 25);
    expect([millFill(g, mill), ovenFill(g, oven)]).toEqual([20, 5]);
    workStall(g, stall.id);
    expect(g.stock.egg).toBe(25);
    expect(stallRefill(g, stall)).toBe(false);
  });
  it('is told on the buttons', () => {
    const { g, mill, oven, stall } = farm({ wheat: 20, flour: 10, egg: 5 });
    stall.shop!.shelves = ['egg'];
    setKeep(g, 'wheat', 50); setKeep(g, 'flour', 10); setKeep(g, 'egg', 5);
    const no = [button(actionsAt(g, mill), 'grind'), button(actionsAt(g, oven), 'bake', 'bread'), button(actionsAt(g, stall), 'stock')];
    expect(no.map(whyText)).toEqual(['20 vete sparas', '10 mjöl sparas', '5 ägg sparas']);
    expect(sv.keptWhy('Vete', { animals: 30, seed: 8, chosen: false, all: 38 })).toBe('Vi sparar 38 vete: 30 till djuren och 8 att så.');
  });
  it('does not keep the hens from their food', () => {
    const { g } = farm({ wheat: 20 });
    hens(g, 2);
    setKeep(g, 'wheat', 60);
    const trough = troughOf(g)!;
    expect(button(actionsAt(g, trough), 'feed').uses!.wheat).toBeGreaterThan(0);
  });
});

describe('a lot, half or a little', () => {
  it('goes round, and a lot is the usual', () => {
    const { g, mill, oven } = farm({ wheat: 200, flour: 200 });
    const fills = () => { const n = [millFill(g, mill), ovenFill(g, oven)]; nextPortion(mill); nextPortion(oven); return n; };
    expect([fills(), fills(), fills(), fills()]).toEqual([[100, 25], [50, 12], [20, 5], [100, 25]]);
    expect([MILL.portions[0], OVEN.portions[0]]).toEqual([MILL.holds, OVEN.holds]);
  });
  it('a little is still worth calling for', () => {
    const { g, mill, oven } = farm({ wheat: 200, flour: 200 });
    mill.portion = oven.portion = 2;
    expect([millCalls(g, mill), ovenCalls(g, oven)]).toEqual(['wheat', 'flour']);
  });
  it('is never what a second tap does', () => {
    const { g, mill } = farm();
    expect(suggested(actionsAt(g, mill), 'wheat')).toBeUndefined();
  });
});

describe('what a button says is what happens', () => {
  it('at the mill and the oven, also when there is flour or bread to fetch', () => {
    for (const portion of [undefined, 1, 2]) for (const ready of [0, 5]) for (const id of ['grind', 'flour', 'bake', 'take']) {
      const { g, mill, oven } = farm({ wheat: 90, flour: 41, egg: 9, carrot: 30 }), t = id === 'grind' || id === 'flour' ? mill : oven;
      if (portion) t.portion = portion;
      if (ready) { mill.mill!.flour = ready; oven.oven!.ready = ready; }
      const a = button(actionsAt(g, t), id, id === 'bake' ? 'carrotcake' : undefined);
      if (!a || a.no) continue;
      if (id === 'bake') chooseRecipe(g, t, a.good!);
      expect(taken(workAt(g, t, null, a.most)), `${id} ${portion} ${ready}`).toEqual(a.uses);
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

it('the choices are saved', () => {
  const { state: g } = decode(readFileSync('tests/saves/v16-keeps-flour.json', 'utf8'));
  expect(kept(g, 'flour')).toMatchObject({ chosen: true, all: 30 });
  expect(g.things.find((t) => t.mill)!.portion).toBe(1);
});
