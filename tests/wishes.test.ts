import { describe, expect, it } from 'vitest';
import { actionsAt } from '../src/core/actions';
import { forBaking, grantWish, packWish, tick, wishReady, buy, chooseGood, type GameEvent } from '../src/core/rules';
import { thingAt } from '../src/core/grid';
import type { GameState, Thing } from '../src/core/state';
import { decode, encode } from '../src/save/store';
import { Crew } from '../src/view/farmer';
import { Neighbours } from '../src/view/neighbours';
import { settled } from './helpers';

const DT = 1 / 30, calm = () => 0.5;
function farm(level = 1, g?: GameState) {
  if (!g) {
    g = Object.assign(settled(), { coins: 99999, time: 1200, made: { egg: 999, wheat: 999 }, stock: { egg: 10, wheat: 50 } });
    const t = buy(g, 'stall', { x: 22, y: 17 }) as Thing;
    t.level = level;
    t.shop!.wish = { good: 'egg', amount: 6, coins: 90, packed: false };
    g.coins = 0;
  }
  const events: GameEvent[] = [], n = new Neighbours(g, calm), t = g.things.find((q) => q.shop)!;
  const crew = new Crew(g, () => null, (e) => events.push(...e), () => { throw new Error('no way'); }, calm);
  crew.host = {
    meet: (s) => { const v = n.invite(s); return v && { at: v.beside, facing: v.way[0].x > v.beside.x ? 'right' : 'left' }; },
    arrived: (id) => n.arrived(id), thank: (id) => { n.thank(id); },
  };
  const run = (seconds: number, each?: () => void) => { for (let s = 0; s < seconds; s += DT) { tick(g, DT, calm); crew.update(DT, false); n.update(DT); each?.(); } };
  return { g, t, n, crew, events, run };
}

describe('a wish is handed over in person', () => {
  it('a girl and a neighbour stand side by side in front of every stall, and then the coins come', () => {
    for (const level of [1, 2, 3]) {
      const { g, t, n, crew, run } = farm(level);
      expect(crew.give(t.id)).toBe(true);
      expect([g.stock.egg, g.coins]).toEqual([4, 0]);
      let met = 0;
      run(12, () => {
        const q = crew.girls.find((f) => f.action === 'give'), v = n.guests[0];
        if (!q) return;
        met += DT;
        expect(v.stage).toBe('there');
        expect([v.x - q.x, v.y - q.y]).toEqual([1, 0]);
        expect([q.facing, v.facing]).toEqual(['right', 'left']);
        expect(thingAt(g, v.x, v.y)).toBeUndefined();
        expect(g.coins).toBe(0);
      });
      expect(met).toBeGreaterThan(2);
      expect([g.stock.egg, g.coins, g.earned, t.shop!.wish]).toEqual([4, 90, 90, null]);
      run(15);
      expect(n.guests).toHaveLength(0);
    }
  });
  it('only once, however often it is tapped, and nothing else uses what is in the basket', () => {
    const { g, t, crew, events, run } = farm();
    chooseGood(t, 'egg');
    expect([crew.give(t.id), crew.give(t.id)]).toEqual([true, false]);
    expect(actionsAt(g, t, (id) => crew.queued(id)).find((a) => a.id === 'grant')!.no).toBe('busy');
    expect(wishReady(g, t)).toBe(false);
    expect(forBaking(g, 'egg')).toBe(4);
    // The other girl can fill the counter meanwhile.
    expect(actionsAt(g, t, (id) => crew.queued(id))[0]).toMatchObject({ id: 'stock', uses: { egg: 4 } });
    crew.send(t.id);
    run(12);
    expect(g.stock.egg).toBe(0);
    expect(events.filter((e) => e.type === 'coins' && e.amount === 90)).toHaveLength(1);
  });
  it('not before everything is at home', () => {
    const { g, t, n, crew } = farm();
    g.stock.egg = 5;
    expect(crew.give(t.id)).toBe(false);
    expect([g.stock.egg, n.guests.length, crew.tasks.length]).toEqual([5, 0, 0]);
  });
  it('goes on when the game was closed on the way', () => {
    const before = farm();
    before.crew.give(before.t.id); before.run(1);
    const { g, run } = farm(1, decode(encode(before.g, 'x')).state);
    run(12);
    expect([g.stock.egg, g.coins]).toEqual([4, 90]);
  });
  it('before other work, also when both girls are busy', () => {
    const { g, t, crew, run } = farm();
    const plots = g.things.filter((q) => q.kind === 'plot');
    for (const p of plots) crew.send(p.id);
    crew.give(t.id);
    run(1);
    let first = 0;
    for (let s = 0; !first && s < 20; s += DT) { run(DT); if (crew.girls.some((q) => q.task?.job === 'give')) first = plots.filter((p) => !p.crop).length; }
    expect(first).toBeGreaterThan(0);
    run(15);
    expect(g.coins).toBe(90);
  });
  it('also when the stall is moved meanwhile, or nobody can stand in front of it', () => {
    const moved = farm();
    moved.crew.give(moved.t.id); moved.run(1);
    moved.t.x -= 3; moved.crew.rethink(); moved.n.rethink();
    moved.run(15);
    expect(moved.g.coins).toBe(90);
    const tight = farm(), { g, t } = tight;
    for (let x = t.x - 3; x < t.x + 6; x++) for (const y of [t.y + 2, t.y + 3]) g.things.push({ id: g.nextId++, kind: 'pot', x, y });
    expect(tight.n.invite(t)).toBeNull();
    tight.crew.give(t.id); tight.run(15);
    expect(g.coins).toBe(90);
  });
  it('can still be done by the rules alone', () => {
    const { g, t } = farm();
    packWish(g, t.id);
    expect(grantWish(g, t.id).map((e) => e.type)).toEqual(['coins']);
    expect(grantWish(g, t.id)).toEqual([]);
  });
});
