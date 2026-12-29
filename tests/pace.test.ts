import { expect, it } from 'vitest';
import { newGame, type Thing } from '../src/core/state';
import { applesReady, feedRounds, fieldsRest, millCalls, workMill, fillTrough, feedNeeded, homeCalls, troughCalls, buy, chooseGood, grantWish, houseStatus, improve, letSit, nextStep, pickApples, price, room, seedReserve, sell, shopStatus, stallCalls, tick, wishReady, workHome, workPlot, workStall } from '../src/core/rules';
import { growSpot, suggestSpot } from '../src/core/grid';
import { SHOP } from '../src/data/balance';

const YEAR = 1200;

/**
 * A player on the real rules, who does everything soon after it is ready and always buys the cheapest thing.
 * Work is done when half of the fields are ready or the henhouse or the trough calls, or after a few seconds.
 * The best goods lie in the stall, and a girl goes there when it calls.
 * With `chicks` a cock is bought, and from then on every hen is hatched instead of bought.
 * Small things decide when something is bought, so one run says little: `run` changes the neighbours and the patience.
 * `jobs` counts strokes over the fields, taps and trips to the market, but not shopping.
 */
function play(years: number, fields: number, water: boolean, chicks: boolean, run: number) {
  const PATIENCE = 6 + (run % 5);
  let seed = run * 7919, stallTaps = 0, millTaps = 0;
  const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const g = newGame(), bought: [number, string][] = [], earned: number[] = [], jobs: number[] = [];
  let henTaps = 0, fieldsSince = Infinity;
  const spot = (kind: string) => suggestSpot(g, kind, { x: 22, y: 13 });
  while (g.time < years * YEAR - 0.5) {
    const year = Math.floor(g.time / YEAR), before = g.earned;
    // The seed drill comes before more fields: it is the way to less work.
    const rank = (w: { name: string; cost: number }) => (w.name === 'seeddrill' ? 0 : w.cost);
    const open = (s: string) => s === 'ready' || s === 'poor';
    const wishes = [
      ...Object.keys(SHOP).filter((i) => open(shopStatus(g, i)) && !(i === 'cock' && !chicks) && !(i === 'hen' && g.bought.cock) && !(i === 'plot' && (g.bought.plot ?? 0) >= fields))
        .map((i) => ({ name: i, cost: SHOP[i].cost, get: () => { const { kind, id } = SHOP[i].gives as { kind: string; id: string }; return buy(g, i, kind === 'building' ? spot(id) : undefined); } })),
      ...g.things.filter((t) => open(houseStatus(g, t))).map((t) => ({ name: `${t.kind}.${t.level! + 1}`, cost: nextStep(t)!.cost, get: () => improve(g, t.id, growSpot(g, t, t.level! + 1) ?? suggestSpot(g, t.kind, t, t.id, t.level! + 1)) })),
    ].sort((a, b) => rank(a) - rank(b));
    const wish = wishes[0];

    const work = (): number => {
      const broody = g.animals.find((a) => a.broody);
      if (broody && letSit(g, broody.id, true)) return 3;
      if (homeCalls(g, 'henhouse') && workHome(g, g.things.find((t) => t.kind === 'henhouse')!.id).some((e) => e.type === 'gain')) { henTaps++; return 2; }
      if (troughCalls(g) && fillTrough(g).some((e) => e.type === 'fed')) { henTaps++; return 2; }
      for (const t of g.things) if (t.kind === 'appletree' && applesReady(g, t) && pickApples(g, t.id)[0].type === 'gain') return 2;
      const all = g.things.filter((t) => t.kind === 'plot'), ripe = all.filter((p) => !p.crop || p.crop.left === 0);
      fieldsSince = ripe.length ? Math.min(fieldsSince, g.time) : Infinity;
      if (ripe.length * 2 >= all.length || g.time - fieldsSince >= PATIENCE) {
        const seed = (p: Thing) => { const n = all.indexOf(p) % 4; return g.bought.carrots && n === 1 ? 'carrot' : g.bought.flowers && n === 3 ? 'flower' : 'wheat'; };
        // Harvesting is one stroke. Sowing by hand is another one for every kind of seed.
        const ready = ripe.filter((p) => p.crop), bare = ripe.filter((p) => !p.crop);
        const done = ready.filter((p) => workPlot(g, p.id, seed(p)).some((e) => e.type === 'gain')).length;
        if (done) return 1.5 + done / 2;
        for (const kind of ['wheat', 'carrot', 'flower']) {
          const n = bare.filter((p) => seed(p) === kind && workPlot(g, p.id, kind)[0].type === 'sown').length;
          if (n) return 1.5 + n / 2;
        }
      }
      const mill = g.things.find((t) => t.mill);
      if (mill && millCalls(g, mill) && workMill(g, mill.id).some((e) => e.type !== 'full')) { millTaps++; return 2; }
      const stall = g.things.find((t) => t.shop);
      if (stall) {
        for (const k of ['flower', 'egg', 'carrot', 'flour', 'apple', 'wheat']) if (g.made[k] && !stall.shop!.shelves.includes(k)) chooseGood(stall, k);
        if (wishReady(g, stall)) { grantWish(g, stall.id); stallTaps++; return 3; }
        if (stallCalls(g, stall)) { workStall(g, stall.id); stallTaps++; return 2; }
      }
      const dry = water && !fieldsRest(g) ? all.filter((p) => p.crop && p.crop.left > 10 && !p.crop.watered) : [];
      for (const p of dry) workPlot(g, p.id, null);
      if (dry.length) return 1.5 + dry.length / 2;
      const feed = feedNeeded(g, 'wheat', fieldsRest(g) ? feedRounds(g) : 2);
      // With a mill, wheat is only sold when there is hardly any room left.
      const grain = mill && room(g, 'wheat') >= 12 ? 0 : Math.max(0, (g.stock.wheat ?? 0) - Math.max(8, feed) - seedReserve(g));
      const load: Record<string, number> = { ...g.stock, wheat: grain };
      const value = Object.keys(load).reduce((n, k) => n + load[k] * price(g, k), 0);
      const full = Object.keys(load).some((k) => load[k] > 0 && room(g, k) < 12);
      return value > 0 && (full || g.time < 200 || value >= (wish ? wish.cost - g.coins : 300)) && sell(g, load) ? 3 : 0;
    };

    let seconds = 1;
    if (wish && wish.cost <= g.coins && wish.get()) { bought.push([g.time, wish.name]); seconds = 5; }
    else { const t = work(); if (t) { seconds = t; jobs[year] = (jobs[year] ?? 0) + 1; } }
    tick(g, seconds, dice);
    earned[year] = (earned[year] ?? 0) + g.earned - before;
  }
  const at = (item: string) => bought.find((b) => b[1] === item)?.[0] ?? Infinity;
  const wait = Math.max(...bought.slice(1).map((b, i) => b[0] - bought[i][0]));
  return { g, at, bought, earned, wait, stallTaps, millTaps, henTaps, perMinute: jobs.map((n) => n / (YEAR / 60)) };
}

for (const [name, fields, water, chicks] of [['a usual farm', 8, false, false], ['a farm that is watered too', 8, true, false], ['a farm with many fields', 24, false, false], ['a farm with chicks', 8, false, true]] as const)
  it(`${name} is calm, and there is always something to look forward to`, () => {
    const runs = Array.from({ length: 20 }, (_, i) => play(2, fields, water, chicks, i + 1));
    type Run = (typeof runs)[number];
    const mean = (f: (p: Run) => number) => runs.reduce((n, p) => n + f(p) / runs.length, 0);
    const jobs = [0, 1].map((y) => mean((p) => p.perMinute[y])), earned = [0, 1].map((y) => mean((p) => p.earned[y]));
    const p = runs[0];
    if (process.env.PACE) console.log(name, earned.map(Math.round), jobs.map((n) => n.toFixed(2)), `wait ${mean((q) => q.wait).toFixed(0)} hens ${mean((q) => q.henTaps)} mill ${mean((q) => q.millTaps)} flour ${mean((q) => q.g.made.flour ?? 0)}`, p.bought.map((b) => `${b[1]}@${(b[0] / 60).toFixed(1)}`).join(' '));
    // Before version 0.5.0 it was 7-8 jobs a minute, or 11-13 with watering, and that was too much.
    // 0.11.0 without the trough had 5.1 and 3.5, 8.5 and 7.4 with watering, 6.4 and 5.2 with many fields.
    expect(jobs[0]).toBeLessThan(water ? 8.5 : fields > 8 ? 5.9 : 4.9);
    expect(jobs[1]).toBeLessThan(water ? 7.4 : fields > 8 ? 5.1 : 3.4);
    // 0.11.0 gave 2270, 2940, 2600 and 2130 in the first year, and 4830, 7520, 10120 and 5010 in the second. It should stay near that.
    // With the mill (0.17.0) the fields rest in the second winter, which costs the most where there are many. It is made up for in the third year.
    expect(earned[0]).toBeGreaterThan(1800);
    expect(earned[0]).toBeLessThan(3600);
    expect(earned[1]).toBeGreaterThan(water ? 6900 : fields > 8 ? 8500 : 4500);
    // The mill grinds for minutes before it calls, and pays for itself within a good year.
    expect(mean((q) => q.millTaps / (q.g.time - q.at('mill')) * 60)).toBeLessThan(0.5);
    expect(mean((q) => q.g.made.flour ?? 0)).toBeGreaterThan(100);
    // The stall sells for minutes before it calls for a girl.
    expect(mean((q) => q.stallTaps / (q.g.time - q.at('stall')) * 60)).toBeLessThan(0.8);
    expect(mean((q) => q.wait)).toBeLessThan(420);
    // Nearly always the largest henhouse is there, and full.
    expect(mean((q) => q.g.animals.filter((a) => a.kind === 'hen').length)).toBeGreaterThan(9);
    for (const q of runs) {
      // Sowing by hand lasts until the seed drill comes, early in the first summer.
      expect(q.at('seeddrill')).toBeLessThan(420);
      // Quick progress in the beginning.
      expect(q.bought[0][0]).toBeLessThan(90);
      expect(q.bought[4][0]).toBeLessThan(420);
      // Who buys 24 fields first gets the barn a little later.
      expect(q.at('barn')).toBeLessThan(fields > 8 ? 1500 : YEAR + 60);
      if (chicks) expect(q.g.animals.filter((a) => a.mother !== null).length).toBeGreaterThan(2);
    }
  });
