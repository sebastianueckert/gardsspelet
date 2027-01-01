import { describe, expect, it } from 'vitest';
import { actionsAt, hasSign } from '../src/core/actions';
import { cutOff, placeProblem, suggestSpot } from '../src/core/grid';
import { applesReady, buy, jobAt, move, pickApples, shopStatus, tick, workAt } from '../src/core/rules';
import { newThing, type Thing } from '../src/core/state';
import { APPLES, CROPS, GOODS, MARKETS, SEASON_SECONDS as S, SHOP, STORAGE_BASE } from '../src/data/balance';
import { upgrade } from '../src/save/migrations';
import { Crew } from '../src/view/farmer';
import { calm, settled } from './helpers';

const YEAR = 4 * S, AUTUMN = 2 * S;
const rich = (time = AUTUMN) => Object.assign(settled(), { coins: 1e6, time });
const plant = (g: ReturnType<typeof rich>, x = 24, y = 17) => buy(g, 'orchardtree', { x, y }) as Thing;

describe('bought apple trees', () => {
  it('give apples in autumn like the two old ones', () => {
    const g = rich(), tree = plant(g), old = g.things.find((t) => t.kind === 'appletree')!;
    expect(hasSign(tree)).toBe(true);
    for (const t of [old, tree]) {
      expect(actionsAt(g, t, () => [], () => 0)).toEqual([{ id: 'pick', target: t.id }]);
      expect(jobAt(g, t)).toBe('harvest');
      expect(workAt(g, t, null).filter((e) => e.type === 'gain')).toEqual([{ type: 'gain', good: 'apple', amount: APPLES.yield, thing: t.id }]);
      expect(actionsAt(g, t, () => [], () => 0)[0].no).toBe('soon');
    }
    tick(g, APPLES.seconds, calm);
    expect([applesReady(g, old), applesReady(g, tree)]).toEqual([true, true]);
    tick(g, S, calm);
    expect(jobAt(g, tree)).toBeNull();
    expect(actionsAt(g, tree, () => [], () => 0)[0].no).toBe('later');
  });

  it('are picked by a girl, and nothing is lost when nobody does', () => {
    const g = rich(), tree = plant(g), crew = new Crew(g, () => null, () => {}, () => {}, () => 0.5);
    crew.send(tree.id);
    for (let t = 0; t < 30 && !g.stock.apple; t += 1 / 30) crew.update(1 / 30, false);
    expect(g.stock.apple).toBe(APPLES.yield);
    while (g.time < AUTUMN + YEAR) tick(g, 1, calm);
    expect(applesReady(g, tree)).toBe(true);
    g.stock.apple = STORAGE_BASE;
    expect(pickApples(g, tree.id)).toEqual([{ type: 'full', good: 'apple' }]);
  });

  it('pay for themselves slowly, so that fields stay the better way to earn coins', () => {
    const g = rich(), tree = plant(g);
    let apples = 0;
    while (g.time < AUTUMN + YEAR) { tick(g, 1, calm); if (pickApples(g, tree.id).length) { apples += APPLES.yield; g.stock.apple = 0; } }
    const best = Math.max(...Object.values(MARKETS).map((m) => m.prices.apple ?? 0)), usual = GOODS.apple.price, { cost } = SHOP.orchardtree;
    expect(cost / (apples * usual)).toBeGreaterThan(2);
    expect(cost / (apples * best)).toBeGreaterThan(1);
    // A field of flowers, with three seasons to grow in.
    const { yield: n, seconds, seedCost } = CROPS.flower, field = Math.floor((3 * S) / seconds) * (n * GOODS.flower.price - seedCost);
    expect(field / SHOP.plot.cost).toBeGreaterThan(2 * (apples * best) / cost);
  });

  it('from before they gave apples bear them as well', () => {
    const g = upgrade({ ...rich(), things: [{ id: 1, kind: 'orchardtree', x: 24, y: 17 }] }, 20) as ReturnType<typeof rich>;
    expect(g.things[0].picked).toBeNull();
    expect(jobAt(g, g.things[0])).toBe('harvest');
  });

  it('can always be reached, also in the middle of an orchard', () => {
    const g = rich();
    const spots = [0, 1, 2].flatMap((y) => [0, 1, 2].map((x) => [24 + x, 17 + y]));
    const refused = spots.filter(([x, y]) => !plant(g, x, y));
    expect(refused).toHaveLength(1);
    expect(placeProblem(g, 'orchardtree', ...(refused[0] as [number, number]))).toBe('stuck');
    expect(cutOff(g.things, g.farmers[0])).toEqual([]);
  });

  it('do not stand in the way when they were fenced in before they gave apples', () => {
    const g = rich(), id = g.nextId;
    for (const [kind, x, y] of [['orchardtree', 25, 18], ['fence', 25, 17], ['fence', 24, 18], ['fence', 26, 18], ['fence', 25, 19]] as const) g.things.push(newThing(g.nextId++, kind, x, y));
    expect(cutOff(g.things, g.farmers[0]).map((t) => t.id)).toEqual([id]);
    for (const item of ['plot', 'pot', 'orchardtree']) { expect(shopStatus(g, item)).toBe('ready'); expect(buy(g, item, suggestSpot(g, item, { x: 28, y: 9 })), item).toBeTruthy(); }
    const gate = g.things.find((t) => t.kind === 'fence')!, to = suggestSpot(g, 'fence', { x: 30, y: 12 }, gate.id);
    expect(move(g, gate.id, to.x, to.y)).toBe(true);
    expect(cutOff(g.things, g.farmers[0])).toEqual([]);
    expect(placeProblem(g, 'fence', 25, 17, gate.id)).toBe('stuck');
  });
});
