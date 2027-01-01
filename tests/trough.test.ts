import { describe, expect, it } from 'vitest';
import { type GameState } from '../src/core/state';
import { addTrough, buy, feedNeeded, fillTrough, homeCalls, improve, jobAt, letSit, move, oneRound, roundsLeft, tick, toFetch, troughCalls, troughFill, troughOf, workAt, workHome } from '../src/core/rules';
import { growSpot, inYard, placeProblem, sizeOf, thingAt } from '../src/core/grid';
import { ANIMALS, FEED_ROUNDS, NEST_ROUNDS, START, TRUST_FEED } from '../src/data/balance';
import { settled } from './helpers';

const { seconds, yield: eggs, feedAmount } = ANIMALS.hen;
const home = (g: GameState) => g.things.find((t) => t.kind === 'henhouse')!;
const trough = (g: GameState) => troughOf(g)!;
function farm(hens: number, wheat = 60): GameState {
  const g = Object.assign(settled(), { coins: 9999, made: { wheat: 99, egg: 99 }, stock: { wheat } });
  for (let i = 0; i < hens; i++) buy(g, 'hen');
  return g;
}
const run = (g: GameState, s: number) => Array.from({ length: s }, () => tick(g, 1)).flat();

describe('the trough', () => {
  it('holds food for four rounds, for as many hens as there are', () => {
    const g = farm(3);
    expect(troughCalls(g)).toBe(true);
    expect(jobAt(g, trough(g))).toBe('feed');
    expect(workAt(g, trough(g), null)[0]).toEqual({ type: 'fed', thing: trough(g).id, amount: 24, gift: 0 });
    // They have begun to eat at once.
    expect([g.stock.wheat, trough(g).feed]).toEqual([36, 18]);
    expect(g.animals.every((a) => a.left === seconds && a.trust === TRUST_FEED)).toBe(true);
    expect(troughCalls(g)).toBe(false);
  });
  it('sinks a step with every round, and calls when it is empty', () => {
    const g = farm(2, 20), seen: number[] = [];
    fillTrough(g);
    g.stock.wheat = 0;
    for (let i = 0; i < FEED_ROUNDS; i++) { seen.push(roundsLeft(g, trough(g).feed!)); run(g, seconds); workHome(g, home(g).id); }
    expect(seen).toEqual([3, 2, 1, 0]);
    expect(troughCalls(g)).toBe(true);
    expect(g.stock.egg).toBe(2 * FEED_ROUNDS * eggs);
    expect(g.animals.every((a) => a.left === null && a.trust === FEED_ROUNDS * TRUST_FEED)).toBe(true);
  });
  it('takes what there is, but keeps wheat to sow when nobody is hungry', () => {
    const g = farm(3, 4);
    expect(fillTrough(g)[0]).toMatchObject({ type: 'fed', amount: 4 });
    expect(g.stock.wheat).toBe(0);
    expect(jobAt(g, trough(g))).toBeNull();
    expect(fillTrough(g)).toEqual([{ type: 'hungry' }]);
    // One hen of the three has nothing yet. The next round is 6, and 4 are left for the four fields.
    g.stock.wheat = 12;
    fillTrough(g);
    expect(g.stock.wheat).toBe(4);
    expect(troughFill(g)).toBe(0);
  });
  it('gives nothing to an empty henhouse', () => {
    const g = farm(0);
    expect([troughCalls(g), troughFill(g), fillTrough(g).length]).toEqual([false, 0, 0]);
  });
  it('counts as feed that is kept at home', () => {
    const g = farm(4);
    expect(feedNeeded(g, 'wheat', 1)).toBe(8);
    fillTrough(g);
    expect(feedNeeded(g, 'wheat', 1)).toBe(0);
    expect(feedNeeded(g, 'egg', 1)).toBe(0);
  });
});

describe('the hens', () => {
  it('get an empty trough filled by the girl who fetches the eggs, so one tap is enough', () => {
    const g = farm(2);
    expect(jobAt(g, home(g))).toBe('collect');
    expect(workAt(g, home(g), null)[0]).toMatchObject({ type: 'fed', amount: 16 });
    expect(jobAt(g, home(g))).toBeNull();
    let taps = 0;
    for (let i = 0; i < 40; i++) { run(g, 10); if (homeCalls(g, 'henhouse')) { workAt(g, home(g), null); taps++; } }
    expect([taps, g.stock.egg, troughCalls(g)]).toEqual([2, 16, false]);
  });
  it('go on by themselves until the straw is full of eggs, and nothing is lost', () => {
    const g = farm(1);
    fillTrough(g);
    run(g, seconds);
    expect([toFetch(g, 'henhouse'), homeCalls(g, 'henhouse')]).toEqual([true, false]);
    run(g, seconds * 5);
    expect(homeCalls(g, 'henhouse')).toBe(true);
    expect(g.animals[0]).toMatchObject({ left: 0, waiting: NEST_ROUNDS });
    expect(trough(g).feed).toBe((FEED_ROUNDS - NEST_ROUNDS) * feedAmount);
    workHome(g, home(g).id);
    expect(g.stock.egg).toBe(NEST_ROUNDS * eggs);
    expect(g.animals[0]).toMatchObject({ left: seconds, waiting: 0 });
  });
  it('call for every egg on a farm that is quite new', () => {
    const g = farm(1);
    g.made.egg = 0;
    fillTrough(g); run(g, seconds);
    expect(homeCalls(g, 'henhouse')).toBe(true);
  });
  it('leave their eggs to be fetched when they begin to sit', () => {
    const g = farm(1);
    fillTrough(g); run(g, seconds);
    g.animals[0].broody = true;
    letSit(g, g.animals[0].id, true);
    expect(workHome(g, home(g).id)[0]).toMatchObject({ type: 'gain', amount: eggs });
    run(g, 5);
    expect(g.animals[0].left).toBeNull();
  });
  it('keep their eggs when the storage is full', () => {
    const g = farm(1);
    fillTrough(g); run(g, seconds * 2);
    g.stock.egg = 60;
    expect(workHome(g, home(g).id)).toEqual([{ type: 'full', good: 'egg' }]);
    expect(g.animals[0].waiting).toBe(2);
  });
});

describe('the place of the trough', () => {
  const free = (g: GameState) => { const t = trough(g); return [0, 1].every((i) => g.things.filter((q) => q.id !== t.id).every((q) => thingAt({ ...g, things: [q] }, t.x + i, t.y) === undefined)); };
  it('is in the yard, and the girls can not carry it off', () => {
    const g = farm(1), t = trough(g);
    expect(placeProblem(g, 'trough', t.x, t.y, t.id)).toBeNull();
    expect(placeProblem(g, 'trough', 28, 15, t.id)).toBe('yard');
    expect(move(g, t.id, 6, 12)).toBe(true);
  });
  it('comes along when the henhouse is moved, also by a single square', () => {
    const g = farm(1), t = trough(g), h = home(g), off = [t.x - h.x, t.y - h.y];
    expect(move(g, h.id, h.x + 1, h.y)).toBe(true);
    expect(move(g, h.id, 25, 16)).toBe(true);
    expect([t.x - h.x, t.y - h.y]).toEqual(off);
    expect(free(g)).toBe(true);
  });
  it('is no obstacle when the henhouse grows', () => {
    const g = farm(1), h = home(g);
    for (const level of [2, 3]) {
      expect(improve(g, h.id, growSpot(g, h, level)!)).toBe(true);
      tick(g, 40);
      expect(sizeOf('henhouse', h.level).w).toBeGreaterThan(4);
      expect(free(g)).toBe(true);
      expect(inYard(g, trough(g).x, trough(g).y)).toBe(true);
    }
  });
  it('is found on a farm that is full round the henhouse, without touching anything', () => {
    const g = farm(3), before = START.things.length - 1;
    g.things = g.things.filter((t) => t.kind !== 'trough');
    let id = 500;
    for (let y = 3; y < 24; y += 2) for (let x = 2; x < 20; x += 2)
      if ([0, 1].every((i) => [0, 1].every((j) => !thingAt(g, x + i, y + j)))) g.things.push({ id: id++, kind: 'plot', x, y, crop: null });
    for (let x = 2; x < 20; x++) for (let y = 2; y < 25; y++) if (!thingAt(g, x, y) && placeProblem(g, 'appletree', x, y) === null) g.things.push({ id: id++, kind: 'laundry1', x, y });
    const old = structuredClone(g.things);
    expect(old.length).toBeGreaterThan(before);
    addTrough(g); addTrough(g);
    expect(g.things.slice(0, -1)).toEqual(old);
    expect(g.things.at(-1)).toMatchObject({ kind: 'trough', feed: oneRound(g) * FEED_ROUNDS });
    expect(free(g)).toBe(true);
  });
});
