import { expect, it } from 'vitest';
import { CROPS, SEASON_SECONDS as S, SPRINKLER, WATER_BONUS } from '../src/data/balance';
import { actionsAt } from '../src/core/actions';
import { fieldsRest, plotJob, tick, workPlot } from '../src/core/rules';
import type { GameState, Thing } from '../src/core/state';
import { calm, settled } from './helpers';

const QUICK = 1 - WATER_BONUS;
const farm = (time = S + 1) => Object.assign(settled(), { time, coins: 999, made: { wheat: 9 }, bought: { henhouse: 1, carrots: 1, [SPRINKLER]: 1 }, flags: { sown: true, resown: true } }) as unknown as GameState;
const plots = (g: GameState) => g.things.filter((t) => t.kind === 'plot') as Thing[];

it('waters what is sown at once, in every season but winter, and leaves nothing to do by hand', () => {
  for (const season of [0, 1, 2]) {
    const g = farm(season * S + 1), p = plots(g)[0];
    workPlot(g, p.id, 'carrot');
    expect(p.crop).toMatchObject({ left: CROPS.carrot.seconds * QUICK, total: CROPS.carrot.seconds * QUICK, watered: true });
    expect(plotJob(g, p)).toBeNull();
    expect(actionsAt(g, p)[0]).toMatchObject({ id: 'water', no: 'watered' });
    // The bonus is given only once.
    expect(tick(g, 1, calm).filter((e) => e.type === 'watered')).toEqual([]);
  }
});

it('also waters what grew before it was bought, once', () => {
  const g = farm(), p = plots(g)[0];
  p.crop = { kind: 'wheat', left: 40, total: 50, watered: false };
  expect(tick(g, 0.001, calm)).toContainEqual({ type: 'watered', thing: p.id });
  expect(p.crop.left).toBeCloseTo(40 * QUICK, 1);
  expect(tick(g, 0.001, calm).some((e) => e.type === 'watered')).toBe(false);
});

it('waits for spring while the fields rest', () => {
  const g = farm(3 * S + 1), p = plots(g)[0];
  g.flags.fullWinter = true;
  p.crop = { kind: 'wheat', left: 40, total: 50, watered: false };
  tick(g, 1, calm);
  expect([fieldsRest(g), p.crop.left, p.crop.watered]).toEqual([true, 40, false]);
  g.time = 4 * S - 0.5;
  tick(g, 1, calm);
  expect([fieldsRest(g), p.crop.watered]).toEqual([false, true]);
});

it('lets fields that are sown one after the other ripen together', () => {
  const g = farm(), [a, b] = plots(g);
  workPlot(g, a.id, 'wheat');
  tick(g, 5, calm);
  workPlot(g, b.id, 'wheat');
  expect(b.crop!.left).toBeCloseTo(a.crop!.left);
});
