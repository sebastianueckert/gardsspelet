import { describe, expect, it } from 'vitest';
import { newAnimal, newThing, type Animal, type GameState } from '../src/core/state';
import { buy, foxAt, growth, harvestOf, isShorn, jobAt, nibbled, nurse, pet, price, sale, sellAnimal, specialDays, storming, tick, troughCalls, withered, workAt, workPlot, works, type GameEvent } from '../src/core/rules';
import { actionsAt, hasSign, suggested } from '../src/core/actions';
import { ANIMALS, CROPS, DRY, FOX, ILL, MEDICINE, PESTS, STORM, SEASON_SECONDS as S, SPRINKLER, TROUBLE, WATER_BONUS } from '../src/data/balance';
import { sv } from '../src/data/sv';
import { Fox } from '../src/view/fox';
import { isOpen } from '../src/core/grid';
import { settled } from './helpers';

const YEAR = 4 * S, DROUGHT = YEAR + S * (1 + DRY.from);
/** Every season that can have a setback has one, or none has. */
const always = () => 0, never = () => 0.999;
const at = (time: number, hens = 3): GameState => {
  const g = Object.assign(settled(), { time, flags: { sown: true }, made: { wheat: 99 } });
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
    expect([p.crop!.left, withered(p.crop!)]).toEqual([60 * (1 - WATER_BONUS) - 40, false]);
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
    expect(TROUBLE.kinds.winter).toEqual([]);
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
    expect(run(g, S - 5).some((e) => e.type === 'ill')).toBe(false);
  });
});

describe('aphids', () => {
  const infested = (left: number) => { const g = at(YEAR + 10), p = field(g, left); g.trouble = { kind: 'pests', wait: 0, busy: false }; return { g, p }; };
  it('come to a few growing fields, and wait until something grows', () => {
    const g = at(YEAR + 10), plots = g.things.filter((t) => t.kind === 'plot');
    g.trouble = { kind: 'pests', wait: 0, busy: false };
    expect(run(g, 5).some((e) => e.type === 'pests')).toBe(false);
    for (const p of plots) p.crop = { kind: 'carrot', left: 90, total: 100, watered: false };
    expect(run(g, 5).filter((e) => e.type === 'pests')).toHaveLength(1);
    expect(plots.filter((p) => p.crop!.pests !== undefined)).toHaveLength(PESTS.fields);
  });
  it('leave a smaller harvest if nobody helps', () => {
    const { g, p } = infested(60);
    run(g, 60);
    expect(nibbled(p.crop!)).toBe(true);
    expect(workPlot(g, p.id, null)[0]).toMatchObject({ type: 'gain', amount: CROPS.wheat.yield - PESTS.loses });
    expect(p.crop).toBeNull();
  });
  it('are eaten by ladybirds, and the plants recover', () => {
    const { g, p } = infested(90);
    run(g, PESTS.patience + 5);
    expect([jobAt(g, p), actionsAt(g, p).map((a) => a.id)]).toEqual(['ladybirds', ['ladybirds', 'harvest']]);
    expect(workPlot(g, p.id, null)).toEqual([{ type: 'ladybirds', thing: p.id }]);
    expect([nibbled(p.crop!), harvestOf(g, p.crop!), jobAt(g, p)]).toEqual([false, CROPS.wheat.yield, 'water']);
  });
});

describe('the storm', () => {
  it('comes only in autumn, waters the fields, and then makes a hole in one roof', () => {
    expect(Object.entries(TROUBLE.kinds).filter(([, k]) => k.includes('storm')).map(([s]) => s)).toEqual(['autumn']);
    const g = at(YEAR + 2 * S + 40), p = field(g, 90);
    g.trouble = { kind: 'storm', wait: STORM.blows + 2, busy: false };
    expect(run(g, 1).some((e) => e.type === 'storm')).toBe(false);
    expect(storming(g)).toBe(false);
    expect(run(g, 2)).toContainEqual({ type: 'storm' });
    expect([storming(g), p.crop!.watered]).toEqual([true, true]);
    const ev = run(g, STORM.blows), house = g.things.find((t) => t.damaged)!;
    expect(house.kind).toBe('henhouse');
    expect(ev).toContainEqual({ type: 'damaged', thing: house.id });
    expect(storming(g)).toBe(false);
  });
  it('takes nothing away: the hens lay as before, and one visit mends the roof and fetches the eggs', () => {
    const g = at(YEAR + 10), house = g.things.find((t) => t.kind === 'henhouse')!;
    house.damaged = true;
    run(g, 110, never);
    expect(suggested(actionsAt(g, house), 'wheat')?.id).toBe('mend');
    expect(jobAt(g, house)).toBe('mend');
    const ev = workAt(g, house, null);
    expect(ev[0]).toEqual({ type: 'mended', thing: house.id });
    expect(ev.some((e) => e.type === 'gain')).toBe(true);
    expect(house.damaged).toBeUndefined();
  });
  it('is followed by nothing new until the roof is mended', () => {
    const g = at(YEAR + 3 * S - 5), house = g.things.find((t) => t.kind === 'henhouse')!;
    house.damaged = true;
    expect(run(g, 2 * S).some((e) => ['ill', 'pests', 'storm'].includes(e.type))).toBe(false);
    expect(g.trouble.busy).toBe(true);
  });
  it('can only hit houses that the texts and the sign know', () => {
    for (const k of STORM.hits) { expect(sv.roofs[k], k).toBeTruthy(); expect(hasSign(newThing(1, k, 0, 0)), k).toBe(true); }
  });
});

it('the helpers can be bought in the second year', () => {
  const g = Object.assign(at(YEAR + S + 1), { coins: 9999, made: { wheat: 999, egg: 999 } });
  for (const k of [SPRINKLER, MEDICINE.item]) { expect(buy(g, k)).toBeTruthy(); expect(sv.bought[k]).toBeTruthy(); }
});

describe('the fox', () => {
  const visited = () => { const g = at(YEAR + 10), house = g.things.find((t) => t.kind === 'henhouse')!; return { g, house }; };
  it('is seen first, and then a board is loose', () => {
    const { g, house } = visited();
    g.trouble = { kind: 'fox', wait: FOX.sneaks + 2, busy: false };
    expect([run(g, 1).some((e) => e.type === 'fox'), foxAt(g)]).toEqual([false, undefined]);
    expect(run(g, 2)).toContainEqual({ type: 'fox', thing: house.id });
    expect([foxAt(g), house.loose]).toEqual([house, undefined]);
    expect(run(g, FOX.sneaks)).toContainEqual({ type: 'loose', thing: house.id });
    expect([foxAt(g), house.loose, g.trouble.kind]).toEqual([house, true, null]);
  });
  it('waits until the carpenters have gone', () => {
    const { g, house } = visited();
    g.trouble = { kind: 'fox', wait: 1, busy: false };
    house.building = 10;
    run(g, 5);
    expect(house.loose).toBeUndefined();
    run(g, 10);
    expect(house.loose).toBe(true);
  });
  it('takes no hen and no egg, and the hens only lay more slowly', () => {
    const { g, house } = visited(), hen = g.animals[0], eggs = g.animals.map((a) => (a.waiting = 1, a.trust));
    house.loose = true;
    hen.left = 60;
    run(g, 20, never);
    expect(hen.left).toBeCloseTo(60 - 20 * FOX.lays);
    expect([g.animals.length, g.animals.every((a) => a.waiting >= 1), g.animals.every((a, i) => a.trust >= eggs[i])]).toEqual([3, true, true]);
  });
  it('goes when the board is mended, on the same visit as the eggs', () => {
    const { g, house } = visited();
    house.loose = true;
    g.animals.forEach((a) => (a.waiting = 1));
    expect([jobAt(g, house), suggested(actionsAt(g, house), 'wheat')?.id]).toEqual(['mend', 'board']);
    const ev = workAt(g, house, null);
    expect(ev[0]).toEqual({ type: 'boarded', thing: house.id });
    expect(ev.some((e) => e.type === 'gain')).toBe(true);
    expect([house.loose, foxAt(g)]).toEqual([undefined, undefined]);
  });
  it('is followed by nothing new until then, and never comes to a farm without hens', () => {
    const { g, house } = visited();
    house.loose = true;
    expect(run(g, 2 * S).some((e) => ['ill', 'pests', 'storm', 'fox'].includes(e.type))).toBe(false);
    const empty = at(YEAR - 1, 0);
    expect(run(empty, 4 * S, () => 0.55).some((e) => e.type === 'fox')).toBe(false);
  });
  it('comes out of the forest, stays outside, keeps away from the girls and runs home', () => {
    const { g, house } = visited(), fox = new Fox(g, () => 0.4), acts = new Set<string>();
    for (let i = 0; i < 1200; i++) { fox.update(0.05, house, [{ x: 30, y: 16 }]); acts.add(fox.act); expect(isOpen(g.things, fox)).toBe(true); }
    expect([fox.stage, fox.shown, [...acts].sort()]).toEqual(['here', 1, ['sit', 'sneak']]);
    const was = { x: fox.x, y: fox.y };
    for (let i = 0; i < 60; i++) fox.update(0.05, house, [was]);
    expect(Math.hypot(fox.x - was.x, fox.y - was.y)).toBeGreaterThan(2);
    for (let i = 0; i < 400; i++) fox.update(0.05, undefined, []);
    expect([fox.stage, fox.shown]).toEqual(['away', 0]);
  });
});
