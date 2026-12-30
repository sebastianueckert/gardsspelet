import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { actionsAt, suggested } from '../src/core/actions';
import { buy, chooseNext, kept, oneRound, seedReserve, shopStatus, tick, troughCalls, troughOf, workPlot, type GameEvent } from '../src/core/rules';
import { newAnimal, newGame, newThing, type GameState, type Thing } from '../src/core/state';
import { CROPS, FEED_ROUNDS, HARVESTER, SEASON_SECONDS as S, SHOP, STORAGE_BASE } from '../src/data/balance';
import { sv } from '../src/data/sv';
import { Harvester } from '../src/view/harvester';
import { calm } from './helpers';

const crop = (kind: string, left: number) => ({ kind, left, total: CROPS[kind].seconds, watered: false });
/** A farm in the summer of its third year with both machines and four fields of wheat. */
function farm(o: Partial<GameState> = {}, left = 0): GameState {
  const g = Object.assign(newGame(), { time: 9 * S, coins: 500, stock: { wheat: 30 }, made: { wheat: 900, egg: 200 }, bought: { seeddrill: 1, carrots: 1, flowers: 1, harvester: 1, feeder: 1 } }, o);
  g.flags.sown = true;
  for (const t of plots(g)) t.crop = crop('wheat', left);
  return g;
}
const plots = (g: GameState) => g.things.filter((t) => t.kind === 'plot');
const pass = (g: GameState, seconds: number, step = 0.25): GameEvent[] => Array.from({ length: Math.round(seconds / step) }, () => tick(g, step, calm)).flat();
const gains = (ev: GameEvent[]) => ev.filter((e) => e.type === 'gain');

describe('the harvester', () => {
  it('needs the seed drill, and the catalogue says so', () => {
    const g = farm({ time: SHOP.harvester.fromSeason * S, coins: 9000, bought: {} });
    expect(shopStatus(g, 'harvester')).toBe('locked');
    expect(sv.needsFirst.harvester).toBeTruthy();
    expect(buy(g, 'harvester')).toBeNull();
    g.bought.seeddrill = 1;
    expect(buy(g, 'harvester')).toBe(true);
    expect(g.coins).toBe(9000 - SHOP.harvester.cost);
    expect(shopStatus(g, 'harvester')).toBe('soldout');
  });
  it('gives the girls a moment, and then does all the fields and sows them again', () => {
    const g = farm();
    expect(gains(pass(g, HARVESTER.waits))).toHaveLength(0);
    const ev = pass(g, 4 * HARVESTER.seconds + 6);
    expect(gains(ev)).toHaveLength(4);
    expect(gains(ev).every((e) => 'machine' in e && e.machine)).toBe(true);
    expect(plots(g).every((t) => t.crop!.kind === 'wheat' && t.crop!.left > 0)).toBe(true);
    // Every change of the storage has its event, so the farm screen shows it.
    const moved = ev.reduce((n, e) => n + (e.type === 'stock' && e.good === 'wheat' ? e.amount : 0), 0);
    expect(g.stock.wheat).toBe(30 + moved);
  });
  it('keeps up with a large farm of quick wheat', () => {
    const g = farm({ stock: {} });
    for (let i = 0; i < 16; i++) { const t = newThing(g.nextId++, 'plot', 20 + (i % 8) * 2, 15 + 2 * Math.floor(i / 8)); t.crop = crop('wheat', 0); g.things.push(t); }
    g.things.push(newThing(g.nextId++, 'barn', 30, 4));
    pass(g, HARVESTER.waits + 20 * HARVESTER.seconds + 10);
    expect(plots(g).filter((t) => t.crop!.left <= 0).length).toBeLessThan(3);
  });
  it('leaves the fields that the girls have done', () => {
    const g = farm();
    pass(g, 3);
    for (const t of plots(g)) workPlot(g, t.id, null);
    expect(gains(pass(g, 15))).toHaveLength(0);
    expect(g.harvester.field).toBeNull();
  });
  it('leaves ripe fields alone while the storage is full, takes other crops, and says nothing', () => {
    const g = farm({ stock: { wheat: STORAGE_BASE } }), [a] = plots(g);
    a.crop = crop('carrot', 0);
    const ev = pass(g, 20);
    expect(gains(ev)).toMatchObject([{ good: 'carrot', thing: a.id }]);
    expect(ev.some((e) => e.type === 'full')).toBe(false);
    expect(plots(g).filter((t) => t.crop!.left <= 0)).toHaveLength(3);
    g.stock.wheat = 0;
    expect(gains(pass(g, 20))).toHaveLength(3);
  });
  it('never leaves a bare field because there are no coins for the seed', () => {
    const g = farm({ coins: 0 }), [a] = plots(g);
    a.crop = crop('flower', 0);
    const ev = pass(g, 20);
    expect(ev.some((e) => e.type === 'noseed')).toBe(false);
    expect(a.crop).toMatchObject({ kind: 'flower', left: 0 });
    g.coins = 50;
    pass(g, 10);
    expect(a.crop!.left).toBeGreaterThan(0);
  });
  it('rests in a full winter', () => {
    const g = farm({ time: 11 * S + 5, bought: { seeddrill: 1, harvester: 1, mill: 1 } }, 30);
    g.flags.fullWinter = true;
    expect(gains(pass(g, 200))).toHaveLength(0);
    expect(plots(g).every((t) => t.crop!.left === 30)).toBe(true);
  });
  it('sows another crop when the girls have chosen one, once, whoever harvests', () => {
    const g = farm({}, 10), [a, b] = plots(g);
    chooseNext(a, 'carrot'); chooseNext(b, 'flower');
    pass(g, 9);
    // It is still wheat, and nothing is lost.
    expect(a.crop!.kind).toBe('wheat');
    pass(g, 1.5);
    workPlot(g, b.id, null);
    pass(g, 18);
    expect([a.crop!.kind, b.crop!.kind]).toEqual(['carrot', 'flower']);
    expect([a.next, b.next]).toEqual([undefined, undefined]);
    chooseNext(a, 'wheat'); chooseNext(a, 'carrot');
    expect('next' in a).toBe(false);
  });
  it('offers another crop on a field that grows, but never for a second tap', () => {
    const g = farm({}, 10), [a] = plots(g), swaps = () => actionsAt(g, a).filter((q) => q.id === 'swap').map((q) => q.good);
    expect(swaps()).toEqual(['carrot', 'flower']);
    chooseNext(a, 'carrot');
    expect(swaps()).toEqual(['wheat', 'flower']);
    expect(suggested(actionsAt(g, a), 'wheat')!.id).toBe('water');
    a.crop!.watered = true;
    expect(suggested(actionsAt(g, a), 'wheat')).toBeUndefined();
    delete g.bought.harvester;
    expect(swaps()).toEqual([]);
  });
  it('drives over a field and leaves it just when it is done, and then goes home beside the fields', () => {
    const g = farm(), h = new Harvester(g), seen = new Set<number>();
    const over = (t: Thing) => h.x >= t.x * 24 && h.x <= (t.x + 2) * 24 && h.y > t.y * 24 && h.y <= (t.y + 2) * 24;
    h.update(0.05);
    const home = { x: h.x, y: h.y };
    expect(plots(g).some(over)).toBe(false);
    for (let i = 0; i < 500; i++) {
      const ev = gains(tick(g, 0.05, calm)) as { thing: number }[];
      for (const e of ev) { expect(over(g.things.find((t) => t.id === e.thing)!), `field ${e.thing}`).toBe(true); seen.add(e.thing); }
      h.update(0.05);
      if (h.cuts) expect(plots(g).some(over)).toBe(true);
    }
    expect(seen.size).toBe(4);
    expect(Math.hypot(h.x - home.x, h.y - home.y)).toBeLessThan(3);
    expect(h.drives).toBe(false);
  });
});

describe('the feeder', () => {
  /** Hens that begin to eat at different times. */
  function yard(o: Partial<GameState> = {}, hens = 4) {
    const g = farm(o);
    for (const t of plots(g)) t.crop = crop('wheat', 1e6);
    for (let i = 0; i < hens; i++) g.animals.push(newAnimal(g.nextId++, 'hen', 'white'));
    return g;
  }
  for (const hens of [4, 10]) it(`fills the trough of ${hens} hens before they go hungry, and it never calls`, () => {
    const g = yard({ stock: { wheat: 200 } }, hens);
    let called = 0, fed = 0;
    for (let i = 0; i < 400; i++) {
      for (const e of tick(g, 0.5, calm)) if (e.type === 'fed') { fed++; expect(e).toMatchObject({ machine: true, gift: 0 }); }
      for (const a of g.animals) a.waiting = 0;
      if (troughCalls(g)) called++;
    }
    expect(fed).toBeGreaterThan(0);
    expect(called).toBe(0);
    expect(troughOf(g)!.feed!).toBeLessThanOrEqual(oneRound(g) * FEED_ROUNDS);
    expect(g.animals.every((a) => a.left! > 0)).toBe(true);
  });
  it('leaves the wheat to sow. Then the trough calls as before, and a girl can still fill it', () => {
    const g = yard(), seed = seedReserve(g);
    expect(kept(g, 'wheat').seed).toBe(seed);
    g.stock.wheat = seed + oneRound(g) - 1;
    expect(pass(g, 5).some((e) => e.type === 'fed')).toBe(false);
    expect(troughCalls(g)).toBe(true);
    expect(actionsAt(g, troughOf(g)!)[0].no).toBeUndefined();
    g.stock.wheat++;
    pass(g, 1);
    expect(g.stock.wheat).toBe(seed);
    expect(g.animals.every((a) => a.left! > 0)).toBe(true);
  });
  it('does nothing on a farm without hens, or before it is bought', () => {
    const g = farm();
    expect(pass(g, 5).some((e) => e.type === 'fed')).toBe(false);
    const h = yard({ bought: { seeddrill: 1 } });
    expect(pass(h, 5).some((e) => e.type === 'fed')).toBe(false);
  });
});

it('both have texts, pictures and come from the third year on', () => {
  const things = JSON.parse(readFileSync('public/art/things.json', 'utf8'));
  for (const k of ['harvester', 'feeder']) {
    expect(sv.shop[k]).toHaveLength(2);
    expect(sv.bought[k]).toBeTruthy();
    expect(things.frames[SHOP[k].icon], SHOP[k].icon).toBeTruthy();
    expect(SHOP[k].section).toBe('machines');
    expect(SHOP[k].fromSeason).toBeGreaterThanOrEqual(8);
  }
  for (const s of ['', '.1', '.2', '.3', '.full']) for (const e of ['', '.winter']) expect(things.frames[`feeder${s}${e}`]).toBeTruthy();
  expect(things.anims['harvester.drive'].frames).toHaveLength(4);
});
