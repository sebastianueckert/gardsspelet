import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { newThing, type GameState } from '../src/core/state';
import { buy, calendar, foldCalls, freePlaces, growth, improve, isShorn, jobAt, mangerNeed, recipes, sellAnimal, shear, shearable, shopStatus, tick, workFold, type GameEvent } from '../src/core/rules';
import { actionsAt, hasSign } from '../src/core/actions';
import { growSpot, suggestSpot } from '../src/core/grid';
import { ANIMALS, BROOD, CALF_COLOURS, CALF_MIX, CALVES, COW_COLOURS, GRAZING, HAND_MILK, HOUSES, MILKER, SEASON_SECONDS as S, SHOP, TRUST_PER_HEART } from '../src/data/balance';
import { sv } from '../src/data/sv';
import { decode, encode } from '../src/save/store';
import { calm, deeds, settled } from './helpers';

const { seconds, yield: YIELD, feedAmount } = ANIMALS.cow;
/** A farm in the given season, counted from the first spring, without hens. */
function farm(cows: number, { season = 9, level = 1 } = {}): GameState {
  const g = Object.assign(settled(), { coins: 99999, time: S * season, made: { wheat: 999, egg: 999, milk: 999 }, stock: { wheat: 60 } });
  buy(g, 'cowshed', suggestSpot(g, 'cowshed', { x: 24, y: 16 }));
  const t = shed(g);
  for (let n = 2; n <= level; n++) { improve(g, t.id, growSpot(g, t, n) ?? suggestSpot(g, 'cowshed', t, t.id, n)); t.building = null; }
  for (let i = 0; i < cows; i++) buy(g, 'cow');
  return g;
}
const shed = (g: GameState) => g.things.find((t) => t.kind === 'cowshed')!;
const herd = (g: GameState) => g.animals.filter((a) => a.kind === 'cow');
const run = (g: GameState, time: number): GameEvent[] => { const ev: GameEvent[] = []; for (let i = 0; i < time; i++) ev.push(...tick(g, 1, calm)); return ev; };

it('the cowshed comes in the third year, before the cows, and has room for more with every step', () => {
  const g = Object.assign(settled(), { coins: 9999, time: S * 7, made: { wheat: 999 } });
  expect(shopStatus(g, 'cowshed')).toBe('later');
  g.time = S * 8;
  expect(shopStatus(g, 'cow')).toBe('locked');
  buy(g, 'cowshed', suggestSpot(g, 'cowshed', { x: 24, y: 16 }));
  expect(shopStatus(g, 'cow')).toBe('ready');
  HOUSES.cowshed.forEach((s, i) => expect(shopStatus(farm(s.room, { level: i + 1 }), 'cow')).toBe('full'));
  expect(new Set(herd(farm(6, { level: 3 })).map((a) => a.colour))).toEqual(new Set(COW_COLOURS));
});

describe('milk', () => {
  it('one visit milks the whole herd, also in winter', () => {
    for (const season of [9, 11]) {
      const g = farm(2, { season }), t = shed(g);
      workFold(g, t.id);
      run(g, seconds / 2);
      expect([foldCalls(g, t), jobAt(g, t)]).toEqual(['goods', 'milk']);
      expect(deeds(workFold(g, t.id))[0]).toEqual({ type: 'gain', good: 'milk', amount: 2 * YIELD, thing: t.id });
      expect(foldCalls(g, t)).toBeNull();
      expect(herd(g).every((a) => a.left === seconds && !isShorn(a))).toBe(true);
    }
  });
  it('milking by hand gives a little more, and nothing is lost without it', () => {
    const g = farm(2), [a, b] = herd(g);
    expect(shear(g, a.id)).toEqual([]);
    run(g, seconds / 2);
    expect(deeds(shear(g, a.id))[0]).toMatchObject({ type: 'gain', good: 'milk', amount: YIELD + HAND_MILK });
    expect(g.stock.milk).toBe(YIELD + HAND_MILK);
    expect([shearable(g, a), shearable(g, b)]).toEqual([false, true]);
    b.trust = TRUST_PER_HEART * 4;
    expect(deeds(workFold(g, shed(g).id))[0]).toMatchObject({ amount: YIELD + 1 });
  });
  it('waits in the udder when the storage is full', () => {
    const g = farm(1), [a] = herd(g);
    run(g, seconds / 2);
    g.stock.milk = 57;
    expect(shear(g, a.id)).toEqual([{ type: 'full', good: 'milk' }]);
    expect([a.waiting, g.stock.milk]).toEqual([1, 57]);
  });
  it('with the milking machine the tank holds more, and the girls are called less often', () => {
    const g = farm(1), t = shed(g), [a] = herd(g);
    t.manger!.feed = 999;
    run(g, seconds * 2);
    expect([a.waiting, a.left]).toEqual([2, 0]);
    buy(g, MILKER.item);
    // She goes on at once when the machine has come.
    run(g, 1);
    expect(a.left).toBe(seconds - 1);
    expect(foldCalls(g, t)).toBeNull();
    run(g, seconds);
    expect(foldCalls(g, t)).toBe('goods');
    run(g, seconds * 3);
    expect(a.waiting).toBe(MILKER.rounds);
    expect(deeds(workFold(g, t.id))[0]).toMatchObject({ amount: MILKER.rounds * YIELD });
  });
  it('is all that is missing for the cinnamon buns', () => {
    const g = farm(1);
    Object.assign(g.made, { bread: 99, milk: 0 });
    g.things.push(newThing(900, 'bakery', 30, 12));
    expect(recipes(g)).not.toContain('cinnamonbun');
    run(g, seconds / 2);
    expect(workFold(g, shed(g).id)).toContainEqual({ type: 'recipe', thing: 900, good: 'cinnamonbun' });
    expect(recipes(g)).toContain('cinnamonbun');
  });
});

it('one visit in the autumn is enough food for the winter, and hungry cows only wait', () => {
  const g = farm(2, { season: 10 }), t = shed(g), need = 2 * feedAmount * Math.ceil(S / GRAZING.meal);
  expect(mangerNeed(g, t)).toBe(need);
  expect(workFold(g, t.id)).toContainEqual({ type: 'fed', thing: t.id, amount: need, gift: 0 });
  const calls: unknown[] = [];
  run(g, S);
  expect(calendar(g).season).toBe('winter');
  for (let i = 0; i < S - 1; i++) { tick(g, 1, calm); calls.push(foldCalls(g, t)); }
  expect(calls).not.toContain('feed');

  const poor = farm(1, { season: 11 }), [a] = herd(poor), { left } = a;
  poor.stock.wheat = 0;
  run(poor, 50);
  expect([foldCalls(poor, shed(poor)), a.left]).toEqual(['feed', left]);
  poor.flags.fullWinter = true;
  expect(growth(poor, { kind: 'wheat', watered: false })).toBe(0);
  expect(workFold(poor, shed(poor).id)).toEqual([{ type: 'fed', thing: shed(poor).id, amount: feedAmount, gift: feedAmount }]);
});

describe('calves', () => {
  it('are born once each spring when there is room, and need no bull', () => {
    const g = farm(3, { season: 12, level: 3 });
    const ev = run(g, CALVES.after + 1).filter((e) => e.type === 'calves');
    const calves = herd(g).filter((a) => a.grow !== null);
    expect(ev).toEqual([{ type: 'calves', calves: calves.map((a) => a.id) }]);
    expect(calves).toHaveLength(CALVES.most);
    expect(new Set(calves.map((c) => c.mother)).size).toBe(CALVES.most);
    for (const c of calves) { const m = g.animals.find((a) => a.id === c.mother)!; expect([m.colour, CALF_MIX[m.colour]]).toContain(c.colour); }
    expect(sellAnimal(g, calves[0].id)).toBeNull();
    expect(run(g, BROOD.growing)).toContainEqual({ type: 'grown', kind: 'cow', animals: calves.map((c) => c.id) });
    expect(run(g, S * 2).some((e) => e.type === 'calves')).toBe(false);
  });
  it('do not come to a full cowshed or without cows, and lambs do not depend on them', () => {
    for (const g of [farm(2, { season: 12 }), farm(0, { season: 12 }), farm(1, { season: 9 })]) expect(run(g, 200).some((e) => e.type === 'calves')).toBe(false);
    const g = farm(1, { season: 12 });
    run(g, 100);
    expect([freePlaces(g, 'cowshed'), g.lambs.year, g.calves.year]).toEqual([0, 0, 4]);
  });
});

it('a cow is sold for less than she costs', () => {
  const g = farm(1), [a] = herd(g);
  a.trust = TRUST_PER_HEART * 4;
  const coins = sellAnimal(g, a.id)!.find((e) => e.type === 'coins')!;
  expect(coins).toMatchObject({ amount: 250 });
  expect(250).toBeLessThan(SHOP.cow.cost);
});

it('the sign says what can be done, in the words for cows', () => {
  const g = farm(0), t = shed(g), short = () => actionsAt(g, t).map((a) => [a.id, a.no]);
  expect(hasSign(t)).toBe(true);
  expect(short()).toEqual([['milk', 'noCows'], ['feedCows', 'noCows']]);
  buy(g, 'cow');
  expect(short()).toEqual([['milk', 'noMilk'], ['feedCows', 'grass']]);
  run(g, seconds / 2);
  expect(short()).toEqual([['milk', undefined], ['feedCows', 'grass']]);
  for (const why of ['noCows', 'noMilk', 'grass'] as const) { expect(sv.sign.why[why]).toBeTruthy(); expect(sv.shed[why]).toBeTruthy(); }
});

it('is saved with the farm, and older farms can get cows', () => {
  const g = farm(2, { season: 12, level: 2 });
  run(g, 120);
  expect(decode(encode(g, 'x')).state).toEqual(g);
  const old = decode(readFileSync('tests/saves/v11-sheep-with-lambs.json', 'utf8')).state;
  expect(old.calves).toEqual({ year: 0, left: CALVES.after });
});

it('has pictures and words for every cow and calf', () => {
  const { frames, anims } = JSON.parse(readFileSync('public/art/cows.json', 'utf8'));
  for (const c of [...COW_COLOURS, ...CALF_COLOURS]) {
    for (const look of [`cow.${c}`, `cow.${c}.young`]) for (const act of ['idle', 'walk', 'peck', 'cluck']) expect(anims[`${look}.${act}`], `${look}.${act}`).toBeDefined();
    for (const act of ['idle', 'walk', 'cluck']) expect(anims[`calf.${c}.${act}`]).toBeDefined();
    for (const look of [`cow.${c}`, `calf.${c}`]) for (const mood of ['idle', 'happy']) expect(anims[`${look}.close.${mood}`]).toBeDefined();
  }
  for (const n of ['cow.shadow', 'cow.young.shadow', 'calf.shadow', 'moo', 'pail.0', 'pail.4']) expect(frames[n], n).toBeDefined();
  const things = JSON.parse(readFileSync('public/art/things.json', 'utf8')), icons = JSON.parse(readFileSync('public/art/icons.json', 'utf8'));
  for (const n of ['', '.2', '.3']) { expect(things.spots[`cowshed${n}.manger`]).toHaveLength(2); for (const s of ['body', 'body.winter', 'build', 'shadow']) expect(things.frames[`cowshed${n}.${s}`], s).toBeDefined(); }
  for (const n of ['icon.pail', 'icon.milk', 'icon.cinnamonbun']) expect(JSON.stringify(icons.frames)).toContain(n);
  expect(things.frames.milktank && things.frames.churns).toBeTruthy();
});
