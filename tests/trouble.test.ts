import { describe, expect, it } from 'vitest';
import { newAnimal, newGame, type Animal, type GameState } from '../src/core/state';
import { buy, growth, harvestOf, isShorn, nurse, pet, price, sale, sellAnimal, specialDays, tick, troughCalls, withered, workPlot, works, type GameEvent } from '../src/core/rules';
import { actionsAt } from '../src/core/actions';
import { ANIMALS, CROPS, DRY, ILL, MEDICINE, SEASON_SECONDS as S, SPRINKLER, TROUBLE } from '../src/data/balance';
import { sv } from '../src/data/sv';

const YEAR = 4 * S, DROUGHT = YEAR + S * (1 + DRY.from);
/** Every season that can have a setback has one, or none has. */
const always = () => 0, never = () => 0.999;
const at = (time: number, hens = 3): GameState => {
  const g = Object.assign(newGame(), { time, flags: { sown: true }, made: { wheat: 99 } });
  for (let i = 0; i < hens; i++) g.animals.push(newAnimal(g.nextId++, 'hen', 'white'));
  g.things.find((t) => t.kind === 'trough')!.feed = 500;
  return g;
};
const run = (g: GameState, seconds: number, dice = always): GameEvent[] => { const ev: GameEvent[] = []; for (let i = 0; i < seconds; i++) ev.push(...tick(g, 1, dice)); return ev; };
const field = (g: GameState, left: number) => { const p = g.things.find((t) => t.kind === 'plot')!; p.crop = { kind: 'wheat', left, total: left, watered: false }; return p; };
const poorly = (g: GameState): Animal => { const a = g.animals[0]; a.ill = { cared: false, left: ILL.rest }; return a; };

describe('the dry spell', () => {
  it('leaves a neglected field withered, which gives a smaller harvest', () => {
    const g = at(DROUGHT + 1), p = field(g, 25), before = growth(g, p.crop!);
    expect(before).toBe(DRY.growth);
    run(g, DRY.patience - 5);
    expect(withered(p.crop!)).toBe(false);
    run(g, 30);
    expect([p.crop!.left, withered(p.crop!)]).toEqual([0, true]);
    expect(actionsAt(g, p)[0]).toMatchObject({ id: 'harvest' });
    expect(workPlot(g, p.id, null)[0]).toMatchObject({ type: 'gain', amount: CROPS.wheat.yield - DRY.loses });
  });
  it('is put right with water, also when the plants look withered', () => {
    const g = at(DROUGHT + 1), p = field(g, 45);
    run(g, DRY.patience + 5);
    expect(withered(p.crop!)).toBe(true);
    workPlot(g, p.id, null);
    expect([withered(p.crop!), growth(g, p.crop!), harvestOf(g, p.crop!)]).toEqual([false, 1, CROPS.wheat.yield]);
    run(g, 30);
    expect(withered(p.crop!)).toBe(false);
  });
  it('needs water only once for every field, until it rains', () => {
    const g = at(DROUGHT + 1), p = field(g, 10);
    workPlot(g, p.id, null);
    run(g, 10);
    workPlot(g, p.id, null);
    workPlot(g, p.id, 'wheat');
    expect([p.crop!.watered, growth(g, p.crop!)]).toEqual([true, 1]);
    run(g, S, never);
    expect(p.wet).toBeUndefined();
  });
  it('is forgotten by plants that only drooped, when the rain comes', () => {
    const g = at(YEAR + 2 * S - 10), p = field(g, 80);
    run(g, 12, never);
    expect(p.crop!.dry).toBe(0);
  });
  it('does nothing to a farm with a sprinkler, and every crop is still worth growing', () => {
    const g = at(DROUGHT + 1), p = field(g, 60);
    g.bought[SPRINKLER] = 1;
    run(g, 40);
    expect([p.crop!.left, withered(p.crop!)]).toEqual([20, false]);
    p.crop!.dry = 99;
    run(g, 1);
    expect(withered(p.crop!)).toBe(false);
    for (const k in CROPS) expect((CROPS[k].yield - DRY.loses) * price(at(0), k)).toBeGreaterThan(CROPS[k].seedCost);
  });
});

describe('a poorly animal', () => {
  it('never comes in year 1 or in winter, at most one in a season, and never beside a dry spell', () => {
    const g = at(0), seasons: number[] = [];
    while (g.time < 4 * YEAR) for (const e of run(g, 1)) {
      if (e.type === 'ill') { seasons.push(Math.floor(g.time / S)); nurse(g, e.animal); }
      // One at a time, also with the dry spell.
      if (specialDays(g) === 'dry') expect(g.animals.some((a) => a.ill)).toBe(false);
    }
    // Spring and autumn of year 2 and 4, and three seasons of year 3.
    expect(seasons).toEqual([4, 6, 8, 9, 10, 12, 14]);
    expect(TROUBLE.seasons).not.toContain('winter');
  });
  it('does not always come', () => {
    expect(run(at(YEAR - 1), YEAR, never).filter((e) => e.type === 'ill')).toEqual([]);
  });
  it('waits as long as it takes, gives nothing and eats nothing, and keeps other setbacks away', () => {
    const g = at(YEAR - 1), a = g.animals[0];
    run(g, 2, never);
    poorly(g); a.waiting = 0; a.trust = 12;
    const ev = run(g, 2 * S);
    expect([a.ill, a.waiting, a.trust]).toEqual([{ cared: false, left: ILL.rest }, 0, 12]);
    expect(ev.some((e) => e.type === 'ill' || (e.type === 'ate' && e.animals.includes(a.id)))).toBe(false);
    expect(specialDays(g)).toBeNull();
    expect(g.animals[1].waiting).toBeGreaterThan(0);
  });
  it('is well after medicine and rest, likes the girls more, and lays with the others again', () => {
    const g = at(YEAR + 10);
    run(g, 5, never);
    const a = poorly(g), trust = a.trust;
    expect(works(a)).toBe(false);
    expect(nurse(g, a.id)).toBe(true);
    expect(nurse(g, a.id)).toBe(false);
    expect(run(g, ILL.rest - 1, never).some((e) => e.type === 'well')).toBe(false);
    expect(run(g, 1, never)).toContainEqual({ type: 'well', animal: a.id });
    expect([a.ill, works(a)]).toEqual([null, true]);
    expect(a.trust).toBeGreaterThanOrEqual(trust + ILL.trust);
    run(g, 2, never);
    expect(a.left).toBe(g.animals[1].left);
  });
  it('gets well faster when it is stroked, or with a medicine cabinet', () => {
    const g = at(YEAR + 10), a = poorly(g);
    a.petRest = 40;
    nurse(g, a.id);
    expect(pet(g, a.id)).toBe(true);
    expect(a.ill!.left).toBe(ILL.rest * ILL.stroke);
    const h = at(YEAR - 1);
    h.bought[MEDICINE.item] = 1;
    run(h, S * TROUBLE.from + 2);
    expect(h.animals.find((q) => q.ill)!.ill!.left).toBe(ILL.rest * MEDICINE.rest);
  });
  it('is not sold, and does not stop the hens or the wheat', () => {
    const g = at(YEAR + 10, 1), a = poorly(g);
    expect(sale(g, a)).toBe('ill');
    expect(sellAnimal(g, a.id)).toBeNull();
    g.things.find((t) => t.kind === 'trough')!.feed = 0;
    expect(troughCalls(g)).toBe(false);
  });
  it('a shorn sheep stays shorn', () => {
    const g = at(YEAR + 10, 0), a = newAnimal(99, 'sheep', 'white');
    g.animals.push(a);
    a.left = ANIMALS.sheep.seconds;
    a.ill = { cared: false, left: 9 };
    expect(isShorn(a)).toBe(true);
  });
  it('finds nobody on a farm without animals', () => {
    const g = at(YEAR - 1, 0);
    run(g, S - 5);
    expect(g.trouble.kind).toBeNull();
  });
});

it('the helpers can be bought in the second year', () => {
  const g = Object.assign(at(YEAR + S + 1), { coins: 9999, made: { wheat: 999, egg: 999 } });
  for (const k of [SPRINKLER, MEDICINE.item]) { expect(buy(g, k)).toBeTruthy(); expect(sv.bought[k]).toBeTruthy(); }
});
