import { afterEach, describe, expect, it } from 'vitest';
import { newGame, type GameState } from '../src/core/state';
import { applesReady, buy, fieldsRest, growth, jobAt, pet, pickApples, plotJob, price, sell, specialDays, tick, workPlot, type GameEvent } from '../src/core/rules';
import { APPLES, INDOOR_WORK, MARKETS, STORAGE_BASE, SEASON_SECONDS as S } from '../src/data/balance';
import { sv } from '../src/data/sv';

const SPRING = 0, SUMMER = S, AUTUMN = 2 * S, WINTER = 3 * S, YEAR = 4 * S;
const at = (time: number): GameState => Object.assign(newGame(), { time, flags: { sown: true }, made: { wheat: 99 } });
const plot = (g: GameState) => g.things.find((t) => t.kind === 'plot')!;
const sown = (g: GameState, kind = 'wheat', left = 20) => { const p = plot(g); p.crop = { kind, left, total: left, watered: false }; return p; };

describe('growing', () => {
  it('is quick in spring, slow in the first winter, and flowers like summer', () => {
    const wheat = { kind: 'wheat', watered: false }, flower = { kind: 'flower', watered: false };
    expect([SPRING, SUMMER, AUTUMN, WINTER].map((t) => growth(at(t), wheat))).toEqual([1.25, 1, 1, 0.6]);
    expect(growth(at(SUMMER), flower)).toBe(1.25);
  });
  it('gives extra wheat and carrots in autumn only', () => {
    for (const [time, kind, n] of [[SUMMER, 'wheat', 5], [AUTUMN, 'wheat', 7], [AUTUMN, 'carrot', 7], [AUTUMN, 'flower', 5]] as const) {
      const g = at(time);
      workPlot(g, sown(g, kind, 0).id, null);
      expect(g.stock[kind]).toBe(n);
    }
  });
  it('gets dry late in the second summer, never in the first, and water helps', () => {
    const late = SUMMER + 0.8 * S;
    expect(specialDays(at(late))).toBeNull();
    const g = at(YEAR + late);
    expect(specialDays(g)).toBe('dry');
    expect(growth(g, { kind: 'wheat', watered: false })).toBe(0.5);
    expect(growth(g, { kind: 'wheat', watered: true })).toBe(1);
  });
});

describe('full winter', () => {
  afterEach(() => { INDOOR_WORK.length = 0; });
  const nearWinter = (year: number) => { const g = at((year - 1) * YEAR + WINTER - 1); g.bought.stall = 1; return g; };

  it('does not come before there is work to do indoors, or in year 1', () => {
    let g = nearWinter(5);
    tick(g, 2);
    expect(fieldsRest(g)).toBe(false);
    INDOOR_WORK.push('stall'); // stands in for the mill
    g = nearWinter(1);
    tick(g, 2);
    expect(fieldsRest(g)).toBe(false);
  });
  it('lets crops wait for spring, and ripe ones can still be harvested', () => {
    INDOOR_WORK.push('stall');
    const g = nearWinter(2), p = sown(g, 'carrot', 45);
    tick(g, 1);
    const left = p.crop!.left;
    tick(g, S - 1);
    expect(p.crop!.left).toBe(left);
    expect(plotJob(g, p)).toBeNull();
    expect(workPlot(g, p.id, null)).toEqual([]);
    p.crop!.left = 0;
    expect(plotJob(g, p)).toBe('harvest');
    p.crop!.left = left;
    tick(g, 1); tick(g, 60);
    expect(p.crop!.left).toBe(0);
  });
  it('does not start in the middle of a winter', () => {
    INDOOR_WORK.push('stall');
    const g = at(YEAR + WINTER - 1);
    tick(g, 2);
    g.bought.stall = 1;
    expect(fieldsRest(g)).toBe(false);
  });
});

describe('apples', () => {
  it('ripen in autumn and again after a while', () => {
    const g = at(AUTUMN), tree = g.things.find((t) => t.kind === 'appletree')!;
    expect(jobAt(g, tree)).toBe('harvest');
    pickApples(g, tree.id);
    expect(g.stock.apple).toBe(APPLES.yield);
    expect(pickApples(g, tree.id)).toEqual([]);
    tick(g, APPLES.seconds);
    expect(applesReady(g, tree)).toBe(true);
    tick(g, S);
    expect(jobAt(g, tree)).toBeNull();
  });
  it('stay on the tree when the storage is full', () => {
    const g = at(AUTUMN), tree = g.things.find((t) => t.kind === 'appletree')!;
    g.stock.apple = STORAGE_BASE - APPLES.yield + 1;
    expect(pickApples(g, tree.id)).toEqual([{ type: 'full', good: 'apple' }]);
    expect(applesReady(g, tree)).toBe(true);
  });
});

describe('special days', () => {
  it('are announced once and pay better', () => {
    const g = at(0), days: string[] = [];
    const keep = (ev: GameEvent[]) => ev.forEach((e) => e.type === 'days' && e.days && days.push(e.days));
    while (g.time < 2 * YEAR) keep(tick(g, 1));
    expect(days).toEqual(['midsummer', 'harvest', 'christmas', 'midsummer', 'dry', 'harvest', 'christmas']);
    for (const d of days) expect(sv.days[d]).toHaveLength(2);
    const fair = at(SUMMER + 0.5 * S);
    expect(price(fair, 'flower')).toBe(12);
    expect(price(fair, 'wheat')).toBe(2);
    fair.stock.flower = 2;
    sell(fair, { flower: 2 });
    expect(fair.cart!.coins).toBe(24);
  });
  it('never pay less than usual', () => {
    for (const m of Object.values(MARKETS)) for (const k in m.prices) expect(m.prices[k]).toBeGreaterThan(price(at(0), k));
  });
});

it('petting counts twice in winter', () => {
  const g = at(WINTER); g.coins = 99;
  const hen = buy(g, 'hen') as { id: number; trust: number };
  pet(g, hen.id);
  expect(hen.trust).toBe(10);
});
