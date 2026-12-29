import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { newGame, type Animal, type GameState } from '../src/core/state';
import { buy, calendar, feedNeeded, fieldsRest, foldCalls, freePlaces, hearts, houseStep, improve, isShorn, living, mangerFill, mangerNeed, mealsLeft, pet, seedReserve, sellAnimal, shear, shearable, shopStatus, tick, toFetch, winterFeed, workFold, workHome, workMill, type GameEvent } from '../src/core/rules';
import { actionsAt, hasRing } from '../src/core/actions';
import { growSpot, suggestSpot } from '../src/core/grid';
import { ANIMALS, BROOD, GRAZING, HOUSES, LAMBS, LAMB_COLOURS, LAMB_MIX, SEASON_SECONDS, SHEEP_COLOURS, TRUST_PER_HEART } from '../src/data/balance';
import { sv } from '../src/data/sv';
import { decode, encode } from '../src/save/store';
import { calm, deeds } from './helpers';

const { seconds, yield: YIELD } = ANIMALS.sheep;
/** A farm in the given season, counted from the first spring. The trough is not needed: there are no hens. */
function farm(sheep: number, { season = 5, ram = false, level = 1 } = {}): GameState {
  const g = Object.assign(newGame(), { coins: 99999, time: SEASON_SECONDS * season, made: { wheat: 999, egg: 999, wool: 999 }, stock: { wheat: 60 } });
  g.animals = [];
  buy(g, 'sheepfold', suggestSpot(g, 'sheepfold', { x: 24, y: 16 }));
  const t = fold(g);
  for (let n = 2; n <= level; n++) { improve(g, t.id, growSpot(g, t, n) ?? suggestSpot(g, 'sheepfold', t, t.id, n)); t.building = null; }
  for (let i = 0; i < sheep; i++) buy(g, 'sheep');
  if (ram) buy(g, 'ram');
  return g;
}
const fold = (g: GameState) => g.things.find((t) => t.kind === 'sheepfold')!;
const run = (g: GameState, time: number): GameEvent[] => { const ev: GameEvent[] = []; for (let i = 0; i < time; i++) ev.push(...tick(g, 1, calm)); return ev; };
const flock = (g: GameState) => g.animals.filter((a) => a.kind === 'sheep');

describe('the sheepfold', () => {
  it('comes before the sheep, and has places for more of them with every step', () => {
    const g = Object.assign(newGame(), { coins: 9999, time: SEASON_SECONDS * 5, made: { wheat: 99, egg: 100 } });
    expect(shopStatus(g, 'sheep')).toBe('locked');
    expect(shopStatus(g, 'ram')).toBe('locked');
    expect(buy(g, 'sheep')).toBeNull();
    buy(g, 'sheepfold', suggestSpot(g, 'sheepfold', { x: 24, y: 16 }));
    expect(shopStatus(g, 'sheep')).toBe('ready');
    HOUSES.sheepfold.forEach((s, i) => expect(houseStep(fold(farm(0, { level: i + 1 })))!.room).toBe(s.room));
    const full = farm(HOUSES.sheepfold[0].room);
    expect(shopStatus(full, 'sheep')).toBe('full');
    // The ram takes no place, and there is only one.
    expect(shopStatus(full, 'ram')).toBe('ready');
    buy(full, 'ram');
    expect(shopStatus(full, 'ram')).toBe('soldout');
    expect(living(full, 'sheepfold')).toBe(HOUSES.sheepfold[0].room);
  });
  it('gives every sheep her own look first', () => {
    expect(new Set(flock(farm(6, { level: 3 })).map((a) => a.colour))).toEqual(new Set(SHEEP_COLOURS));
  });
});

describe('wool', () => {
  it('grows on grass alone, and one visit shears the whole flock', () => {
    const g = farm(3);
    expect(flock(g).every((a) => a.left === flock(g)[0].left)).toBe(true);
    run(g, seconds / 2 - 1);
    expect(foldCalls(g, fold(g))).toBeNull();
    run(g, 1);
    expect(foldCalls(g, fold(g))).toBe('goods');
    const ev = workFold(g, fold(g).id);
    expect(deeds(ev)).toEqual([{ type: 'gain', good: 'wool', amount: 3 * YIELD, thing: fold(g).id }]);
    expect(g.stock).toEqual({ wheat: 60, wool: 3 * YIELD });
    expect(flock(g).every(isShorn)).toBe(true);
    expect(foldCalls(g, fold(g))).toBeNull();
  });
  it('waits as long as it takes, and stops growing when it is thick', () => {
    const g = farm(1), [a] = flock(g);
    run(g, seconds * 1.9);
    expect([a.waiting, a.left]).toEqual([2, 0]);
    expect(deeds(workFold(g, fold(g).id))[0]).toMatchObject({ amount: 2 * YIELD });
  });
  it('can be shorn by hand, one sheep at a time', () => {
    const g = farm(3), [a, b] = flock(g);
    expect(shear(g, a.id)).toEqual([]);
    run(g, seconds / 2);
    expect(shearable(g, a)).toBe(true);
    expect(deeds(shear(g, a.id))).toEqual([{ type: 'gain', good: 'wool', amount: YIELD, thing: fold(g).id }]);
    expect([shearable(g, a), shearable(g, b)]).toEqual([false, true]);
    expect(isShorn(a)).toBe(true);
  });
  it('stays on the sheep when the storage is full', () => {
    const g = farm(1), [a] = flock(g);
    run(g, seconds / 2);
    g.stock.wool = 58;
    expect(shear(g, a.id)).toEqual([{ type: 'full', good: 'wool' }]);
    expect(a.waiting).toBe(1);
  });
  it('is a little more with five hearts', () => {
    const g = farm(1), [a] = flock(g);
    a.trust = TRUST_PER_HEART * 4;
    expect(hearts(a)).toBe(5);
    run(g, seconds / 2);
    expect(deeds(shear(g, a.id))[0]).toMatchObject({ amount: YIELD + 1 });
  });
});

describe('winter', () => {
  it('needs one visit with wheat, in the autumn or when they call', () => {
    const g = farm(3, { season: 6 }), t = fold(g), need = 3 * ANIMALS.sheep.feedAmount * Math.ceil(SEASON_SECONDS / GRAZING.meal);
    expect(mangerNeed(g, t)).toBe(need);
    expect(workFold(g, t.id)).toContainEqual({ type: 'fed', thing: t.id, amount: need, gift: 0 });
    expect(mealsLeft(g, t)).toBe(3);
    expect(mangerFill(g, t)).toBe(0);
    run(g, SEASON_SECONDS);
    expect(calendar(g).season).toBe('winter');
    const calls: unknown[] = [];
    for (let i = 0; i < SEASON_SECONDS - 1; i++) { tick(g, 1, calm); calls.push(foldCalls(g, t)); }
    expect(calls.filter(Boolean)).toEqual([]);
    expect(t.manger!.feed).toBe(0);
  });
  it('they keep their wool until spring', () => {
    const g = farm(2, { season: 7 }), t = fold(g), [a] = flock(g);
    workFold(g, t.id);
    run(g, seconds / 2);
    expect(a.waiting).toBe(1);
    expect(toFetch(g, 'sheepfold')).toBe(false);
    expect(shear(g, a.id)).toEqual([]);
    expect(actionsAt(g, t)[0]).toMatchObject({ id: 'shear', no: 'keepsWool' });
    run(g, SEASON_SECONDS / 2 + 1);
    expect(calendar(g).season).toBe('spring');
    expect(foldCalls(g, t)).toBe('goods');
  });
  it('hungry sheep call and wait, but nothing is lost', () => {
    const g = farm(2, { season: 7 }), t = fold(g), [a] = flock(g), before = a.left;
    g.stock.wheat = 0;
    run(g, 50);
    expect(foldCalls(g, t)).toBe('feed');
    expect(a.left).toBe(before);
    g.stock.wheat = 40;
    workFold(g, t.id);
    tick(g, 1, calm);
    expect(foldCalls(g, t)).toBeNull();
    expect(a.left).toBeLessThan(before!);
  });
  it('the neighbour helps when nothing grows and the wheat is gone', () => {
    const g = farm(2, { season: 7 });
    g.stock.wheat = 0;
    expect(workFold(g, fold(g).id)).toEqual([]);
    g.flags.fullWinter = true;
    expect(fieldsRest(g)).toBe(true);
    const need = 2 * ANIMALS.sheep.feedAmount;
    expect(workFold(g, fold(g).id)).toEqual([{ type: 'fed', thing: fold(g).id, amount: need, gift: need }]);
    expect(g.stock.wheat).toBe(0);
  });
  it('the mill leaves their wheat at home', () => {
    const g = farm(3, { season: 6 }), mill = buy(g, 'mill', suggestSpot(g, 'mill', { x: 10, y: 18 })) as { id: number };
    const keep = winterFeed(g, 'wheat') + seedReserve(g) + feedNeeded(g, 'wheat', 3);
    expect(winterFeed(g, 'wheat')).toBe(18);
    workMill(g, mill.id);
    expect(g.stock.wheat).toBeGreaterThanOrEqual(keep);
    expect(winterFeed(farm(3), 'wheat')).toBe(0);
  });
  it('hens and sheep do not eat from the same place', () => {
    const g = farm(2, { season: 7 }), trough = g.things.find((t) => t.kind === 'trough')!;
    trough.feed = 20;
    workHome(g, g.things.find((t) => t.kind === 'henhouse')!.id);
    run(g, 50);
    expect(trough.feed).toBe(20);
  });
});

describe('lambs', () => {
  it('are born once each spring when there is a ram and room, and grow up by themselves', () => {
    const g = farm(3, { season: 8, ram: true, level: 2 });
    const ev = run(g, LAMBS.after + 1).filter((e) => e.type === 'lambs');
    expect(ev).toHaveLength(1);
    const lambs = flock(g).filter((a) => a.grow !== null);
    expect(lambs).toHaveLength(2);
    expect(freePlaces(g, 'sheepfold')).toBe(0);
    // Every lamb has a mother of her own, and a look from her.
    expect(new Set(lambs.map((l) => l.mother)).size).toBe(lambs.length);
    for (const l of lambs) { const m = g.animals.find((a) => a.id === l.mother)!; expect([m.colour, LAMB_MIX[m.colour]]).toContain(l.colour); }
    // Not sold while they are small, and neither is the mother.
    expect(sellAnimal(g, lambs[0].id)).toBeNull();
    expect(sellAnimal(g, lambs[0].mother!)).toBeNull();
    expect(pet(g, lambs[0].id)).toBe(true);
    const later = run(g, BROOD.growing);
    expect(later).toContainEqual({ type: 'grown', kind: 'sheep', animals: lambs.map((l) => l.id) });
    improve(g, fold(g).id, growSpot(g, fold(g), 3) ?? suggestSpot(g, 'sheepfold', fold(g), fold(g).id, 3));
    expect(run(g, SEASON_SECONDS * 2).some((e) => e.type === 'lambs')).toBe(false);
    expect(run(g, SEASON_SECONDS * 2).filter((e) => e.type === 'lambs')).toHaveLength(1);
  });
  it('do not come without a ram, in a full house, or in other seasons', () => {
    for (const g of [farm(2, { season: 8 }), farm(3, { season: 8, ram: true }), farm(1, { season: 5, ram: true }), farm(0, { season: 8, ram: true })])
      expect(run(g, 200).some((e) => e.type === 'lambs')).toBe(false);
  });
});

it('sheep can be sold with their wool, and the ram too', () => {
  const g = farm(1, { ram: true }), [a, ram] = g.animals;
  run(g, seconds / 2);
  expect(sellAnimal(g, a.id)).toMatchObject([{ type: 'gain', good: 'wool', amount: YIELD }, { type: 'stock' }, { type: 'coins', amount: 76 }]);
  expect(sellAnimal(g, ram.id)).toMatchObject([{ type: 'coins', amount: 100 }]);
  expect(pet(g, ram.id)).toBe(false);
});

it('the ring of the sheepfold says what can be done', () => {
  const g = farm(0), t = fold(g);
  expect(hasRing(t)).toBe(true);
  expect(actionsAt(g, t).map((a) => a.no)).toEqual(['noSheep', 'noSheep']);
  buy(g, 'sheep');
  expect(actionsAt(g, t).map((a) => a.no)).toEqual(['noWool', 'grass']);
  run(g, seconds / 2);
  expect(actionsAt(g, t).map((a) => a.no)).toEqual([undefined, 'grass']);
  const autumn = farm(2, { season: 6 });
  expect(actionsAt(autumn, fold(autumn))[1]).toEqual({ id: 'winterFeed', target: fold(autumn).id, most: 12, uses: { wheat: 12 } });
  for (const a of ['shear', 'winterFeed'] as const) expect(sv.ring[a]).toBeTruthy();
  for (const why of ['noSheep', 'noWool', 'keepsWool', 'grass']) expect(sv.ring.why[why]).toBeTruthy();
});

it('is saved with the farm', () => {
  const g = farm(3, { season: 8, ram: true, level: 2 });
  run(g, 100);
  expect(decode(encode(g, 'x')).state).toEqual(g);
});

it('has pictures and words for every animal', () => {
  const { frames, anims } = JSON.parse(readFileSync('public/art/sheep.json', 'utf8'));
  for (const c of [...SHEEP_COLOURS, ...LAMB_COLOURS]) {
    for (const look of [`sheep.${c}`, `sheep.${c}.shorn`, `sheep.${c}.young`]) for (const act of ['idle', 'walk', 'peck', 'cluck']) expect(anims[`${look}.${act}`], `${look}.${act}`).toBeDefined();
    for (const act of ['idle', 'walk', 'cluck']) expect(anims[`lamb.${c}.${act}`]).toBeDefined();
    for (const look of [`sheep.${c}`, `sheep.${c}.shorn`, `lamb.${c}`]) for (const mood of ['idle', 'happy']) expect(anims[`${look}.close.${mood}`]).toBeDefined();
    // The shorn sheep lies under the thick wool.
    const [a, b] = [`sheep.${c}.close.idle.0`, `sheep.${c}.shorn.close.idle.0`].map((n) => frames[n]);
    expect([a.w, a.h, a.ax, a.ay]).toEqual([b.w, b.h, b.ax, b.ay]);
  }
  for (const kind in sv.animals) expect(sv.animals[kind].sale.home).toBeTruthy();
  const things = JSON.parse(readFileSync('public/art/things.json', 'utf8'));
  for (const n of ['', '.2', '.3']) { expect(things.spots[`sheepfold${n}.manger`]).toHaveLength(1); expect(things.frames[`sheepfold${n}.body.winter`]).toBeDefined(); expect(things.frames[`sheepfold${n}.build`]).toBeDefined(); }
  const lamb: Animal | undefined = flock(farm(1))[0];
  expect(sv.animals[lamb.kind].young).toBeDefined();
});
