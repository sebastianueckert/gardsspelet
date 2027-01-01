import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { entries, news } from '../src/core/catalogue';
import { findPath, hasLand, placeProblem, suggestSpot, thingAt, workSpots } from '../src/core/grid';
import { actionsAt, hasSign } from '../src/core/actions';
import { buy, inSeason, jobAt, move, price, shopStatus, specialDays, tick, type GameEvent } from '../src/core/rules';
import { newThing, type GameState, type Thing } from '../src/core/state';
import { BUILDINGS, DECOR, DECOR_LAND, MARKETS, SEASON_SECONDS, SHOP, isFestive, onRoad } from '../src/data/balance';
import { sv } from '../src/data/sv';
import { decode } from '../src/save/store';
import { Birds } from '../src/view/birds';
import { Crew } from '../src/view/farmer';
import { calm, settled } from './helpers';

const YEAR = 4 * SEASON_SECONDS, MIDSUMMER = 405, CHRISTMAS = 960;
const rich = (time = 0) => Object.assign(settled(), { coins: 1e6, time });
const FAR = { x: 24, y: 17 };
/** Lets the time run until then, in steps as long as a slow picture. */
function until(g: GameState, time: number): GameEvent[] {
  const ev: GameEvent[] = [];
  while (g.time < time) ev.push(...tick(g, 0.25, calm));
  return ev;
}
const place = (g: GameState, item: string, near = FAR) => buy(g, item, suggestSpot(g, item, near)) as Thing;

describe('decorations', () => {
  it('has a name, a size, a price and a card for each', () => {
    const own = Object.keys(SHOP).filter((i) => DECOR[i]);
    expect(own.sort()).toEqual(Object.keys(DECOR).sort());
    // The apple tree gives something, so it is with the fields.
    for (const i of own) expect(SHOP[i].section, i).toBe(DECOR[i].fruit ? 'fields' : 'decor');
    for (const i of own) {
      expect(SHOP[i].gives).toEqual({ kind: 'building', id: i });
      expect(BUILDINGS[i], i).toBeDefined();
      expect(sv.shop[i], i).toHaveLength(2);
      if (DECOR[i].days) expect(MARKETS[DECOR[i].days!]).toBeDefined();
      if (isFestive(i)) { expect(sv.decor.later[i]).toBeTruthy(); expect(SHOP[i].many).toBeUndefined(); }
    }
  });

  it('gives no work, ever', () => {
    const g = rich(8 * SEASON_SECONDS);
    for (const i in DECOR) expect(place(g, i), i).toBeTruthy();
    for (const time of [0, 100, 300, MIDSUMMER, 700, CHRISTMAS, 1100]) {
      until(g, 2 * YEAR + time);
      for (const t of g.things) if (DECOR[t.kind] && !DECOR[t.kind].fruit) {
        expect(jobAt(g, t)).toBeNull();
        expect(hasSign(t)).toBe(false);
        expect(actionsAt(g, t, () => [], () => 0)).toEqual([]);
      }
    }
  });

  it('is moved for free, and not onto anything else', () => {
    const g = rich(YEAR), t = place(g, 'pot'), { coins } = g;
    expect(move(g, t.id, 21, 11)).toBe(false);
    const to = suggestSpot(g, 'pot', { x: 28, y: 9 });
    expect(move(g, t.id, to.x, to.y)).toBe(true);
    expect(g.coins).toBe(coins);
  });

  it('never takes the land of the fields, and has an end', () => {
    const g = rich(YEAR), fields = (q: GameState) => { let n = 0; while (hasLand(q, 'plot')) { q.things.push(newThing(q.nextId++, 'plot', -9, -9)); n++; } return n; };
    let n = 0;
    while (shopStatus(g, 'pot') === 'ready' && n < 200) { expect(place(g, 'pot')).toBeTruthy(); n++; }
    expect(n).toBe(DECOR_LAND);
    expect(shopStatus(g, 'pot')).toBe('full');
    expect(shopStatus(g, 'maypole')).toBe('ready');
    expect(fields(g)).toBe(fields(rich(YEAR)));
  });

  it('keeps out of the way of the girls, the horse and the cart', () => {
    const g = rich(YEAR), cart = g.things.find((t) => t.kind === 'cart')!;
    for (let y = 2; y < 25; y++) for (let x = 2; x < 38; x++) if (onRoad(x, y) && !thingAt(g, x, y)) expect(placeProblem(g, 'pot', x, y)).toBe('road');
    // A fence all the way round the henhouse needs a way in.
    const house = g.things.find((t) => t.kind === 'henhouse')!;
    g.things = g.things.filter((t) => ['henhouse', 'house', 'cart'].includes(t.kind));
    const ring: [number, number][] = [];
    for (let x = house.x - 2; x <= house.x + 4; x++) ring.push([x, house.y - 2], [x, house.y + 3]);
    for (let y = house.y - 1; y <= house.y + 2; y++) ring.push([house.x - 2, y], [house.x + 4, y]);
    const refused = ring.filter(([x, y]) => !buy(g, 'fence', { x, y }));
    expect(refused).toHaveLength(1);
    expect(placeProblem(g, 'fence', ...refused[0])).toBe('stuck');
    for (const t of [house, cart]) for (const f of g.farmers) expect(findPath(g.things, f, workSpots(t))).not.toBeNull();
    // Flowers behind a fence are fine: nobody has to get there.
    const spots = [[25, 17], [24, 18], [26, 18], [25, 19]], pot = buy(g, 'pot', { x: 25, y: 18 });
    expect(pot).toBeTruthy();
    for (const [x, y] of spots) expect(buy(g, 'fence', { x, y })).toBeTruthy();
  });

  it('comes last on the front page, after what is useful', () => {
    const g = rich(YEAR);
    g.coins = 0;
    g.seen = entries(g).map((e) => e.id);
    expect(news(g, entries(g)).some((e) => e.section === 'decor')).toBe(false);
  });
});

describe('the girls and the birds', () => {
  const dice = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  it('sells one well and one swing, and many of the others', () => {
    for (const i of ['orchardtree', 'birch', 'flowerbed', 'stonewall', 'birdhouse', 'flowerbarrow']) expect(SHOP[i].many, i).toBe(true);
    for (const i of ['well', 'swing']) expect(SHOP[i].many, i).toBeUndefined();
  });

  it('lets one girl at a time sit on the swing, and work comes first', () => {
    const g = rich(YEAR), swing = place(g, 'swing'), crew = new Crew(g, () => 'wheat', () => {}, () => {}, dice(77));
    const on = () => crew.girls.filter((q) => q.action === 'swing');
    let seen = 0;
    for (let t = 0; t < 400; t += 1 / 30) {
      crew.update(1 / 30, false);
      expect(on().length).toBeLessThan(2);
      for (const q of on()) { seen++; expect(workSpots(swing)).toContainEqual({ x: q.at.x, y: q.at.y }); }
    }
    expect(seen).toBeGreaterThan(30 * 9);
    expect(seen).toBeLessThan(30 * 300);
    while (!on().length) crew.update(1 / 30, false);
    for (const p of g.things.filter((t) => t.kind === 'plot').slice(0, 2)) crew.send(p.id);
    expect(on()).toHaveLength(0);
  });

  it('has a bird at the birdhouse now and then, also after it has been moved', () => {
    const birds = new Birds(dice(5)), home = { id: 1, x: 200, y: 300 }, stages = new Set<string>();
    for (let t = 0; t < 120; t += 1 / 30) {
      const b = birds.update(1 / 30, [home]).get(1)!;
      stages.add(b.stage);
      if (b.stage === 'there') expect(Math.hypot(b.x - home.x, b.y - home.y)).toBeLessThan(45);
    }
    expect([...stages].sort()).toEqual(['away', 'come', 'go', 'there']);
    while (birds.update(1 / 30, [home]).get(1)!.stage !== 'there');
    expect(birds.update(1 / 30, [{ ...home, x: 500 }]).get(1)!.stage).toBe('go');
    expect(birds.update(1 / 30, []).size).toBe(0);
  });
});

describe('festive things', () => {
  it('stand on the farm on their days every year, and are put away between them', () => {
    const g = rich(SEASON_SECONDS), pole = place(g, 'maypole'), at = { x: pole.x, y: pole.y };
    expect(pole.away).toBe(true);
    expect(thingAt(g, at.x, at.y)).toBeUndefined();
    expect(shopStatus(g, 'maypole')).toBe('soldout');
    for (const year of [0, 1, 2]) {
      const ev = until(g, year * YEAR + MIDSUMMER + 2);
      expect(ev.filter((e) => e.type === 'festive')).toEqual([{ type: 'festive', thing: pole.id }]);
      expect(pole).toMatchObject(at);
      expect(thingAt(g, at.x, at.y)).toBe(pole);
      until(g, year * YEAR + 600);
      expect(pole.away).toBe(true);
    }
  });

  it('stands there at once when it is bought on the day', () => {
    const g = rich(CHRISTMAS + 5);
    expect(place(g, 'christmastree').away).toBeUndefined();
    expect(place(g, 'snowman').away).toBeUndefined();
    expect(place(g, 'maypole').away).toBe(true);
  });

  it('keeps the snowman all winter and the tree at Christmas', () => {
    const at = (time: number) => Object.assign(settled(), { time });
    expect([905, CHRISTMAS, 1190, 1210].map((t) => inSeason(at(t), 'snowman'))).toEqual([true, true, true, false]);
    expect([905, CHRISTMAS, 1190].map((t) => inSeason(at(t), 'christmastree'))).toEqual([false, true, false]);
  });

  it('always comes out, also when something else stands on its square', () => {
    const g = rich(3 * SEASON_SECONDS + 1), same = suggestSpot(g, 'christmastree', FAR);
    const all = ['christmastree', 'strawgoat'].map((i) => buy(g, i, same) as Thing);
    const plot = buy(g, 'plot', same) as Thing;
    expect(plot).toBeTruthy();
    until(g, CHRISTMAS + 2);
    for (const t of all) {
      expect(t.away).toBeUndefined();
      expect(placeProblem(g, t.kind, t.x, t.y, t.id)).toBeNull();
      expect(Object.keys(t).sort()).toEqual(['id', 'kind', 'x', 'y']);
      expect(Math.hypot(t.x - same.x, t.y - same.y)).toBeLessThan(5);
    }
  });

  it('comes out on a farm that is as full as it can be', () => {
    const g = rich(8 * SEASON_SECONDS);
    place(g, 'maypole');
    while (shopStatus(g, 'plot') === 'ready') if (!place(g, 'plot')) break;
    while (shopStatus(g, 'pot') === 'ready') if (!place(g, 'pot')) break;
    until(g, 2 * YEAR + MIDSUMMER + 2);
    expect(g.things.find((t) => t.kind === 'maypole')!.away).toBeUndefined();
  });

  it('changes neither the special days nor what they pay', () => {
    const a = rich(MIDSUMMER - 5), b = rich(MIDSUMMER - 5);
    place(a, 'maypole');
    until(a, MIDSUMMER + 5); until(b, MIDSUMMER + 5);
    expect(specialDays(b)).toBe('midsummer');
    expect([specialDays(a), price(a, 'flower')]).toEqual([specialDays(b), price(b, 'flower')]);
  });
});

describe('older farms', () => {
  for (const f of readdirSync('tests/saves')) it(`${f} has the maypole and the tree on the next days, where they can stand`, () => {
    const text = readFileSync(`tests/saves/${f}`, 'utf8'), had = JSON.parse(text).state.time, { state: g } = decode(text);
    if (JSON.parse(text).version >= 19) return;
    for (const [kind, first] of [['maypole', MIDSUMMER], ['christmastree', CHRISTMAS]] as const) {
      const t = g.things.find((q) => q.kind === kind);
      expect(!!t, kind).toBe(had >= first);
      expect(shopStatus(g, kind) === 'soldout').toBe(had >= first);
      if (!t) continue;
      const year = Math.ceil((g.time - first) / YEAR);
      until(g, year * YEAR + first + 2);
      expect(t.away).toBeUndefined();
      expect(placeProblem(g, kind, t.x, t.y, t.id)).toBeNull();
    }
  });
});
