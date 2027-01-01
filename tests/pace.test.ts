import { expect, it } from 'vitest';
import { newGame, type Thing } from '../src/core/state';
import { nurse, pet, workAt, thirsty, foldCalls, mangerFill, winterFeed, workFold, applesReady, feedRounds, fieldsRest, millCalls, workMill, chooseRecipe, ovenCalls, ovenFill, recipes, workOven, fillTrough, feedNeeded, homeCalls, troughCalls, buy, chooseGood, grantWish, houseStatus, improve, letSit, loadValue, nextStep, pickApples, price, room, seedReserve, sell, shopStatus, stallCalls, tick, wishReady, workHome, workPlot, workStall } from '../src/core/rules';
import { growSpot, suggestSpot } from '../src/core/grid';
import { CLOCK, DECOR, SHOP } from '../src/data/balance';

const YEAR = 1200;
/** Seconds for one field of a stroke. A girl needs about 1.4, but there are two of them. Before 0.40.1 it was 0.5. */
const FIELD = 0.9;

/**
 * A player on the real rules, who does everything soon after it is ready and always buys the cheapest thing.
 * Work is done when half of the fields are ready or the henhouse or the trough calls, or after a few seconds.
 * The best goods lie in the stall, and a girl goes there when it calls.
 * Poorly animals are nursed and thirsty plants watered, and the sprinkler and the medicine cabinet come after the bakehouse.
 * With `chicks` a cock is bought, and from then on every hen is hatched instead of bought.
 * Small things decide when something is bought, so one run says little: `run` changes the neighbours and the patience.
 * The mill and the bakehouse come before the sheep, or whatever is cheapest with `sheepFirst`.
 * The feeder and the harvester are only bought with `machines`.
 * Decorations are left out, because they change nothing.
 * `jobs` counts strokes over the fields, taps and trips to the market, but not shopping.
 */
function play(years: number, fields: number, water: boolean, chicks: boolean, run: number, sheepFirst = false, machines = false) {
  const PATIENCE = 6 + (run % 5);
  let seed = run * 7919, stallTaps = 0, millTaps = 0, foldTaps = 0, ovenTaps = 0, cowTaps = 0, troubles = 0;
  const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const g = newGame(), bought: [number, string][] = [], earned: number[] = [], jobs: number[] = [];
  let henTaps = 0, fieldsSince = Infinity;
  const spot = (kind: string) => suggestSpot(g, kind, { x: 22, y: 13 });
  while (g.time < years * YEAR - 0.5) {
    const year = Math.floor(g.time / YEAR), before = g.earned;
    // The henhouse and the seed drill come before more fields: first something new to look after, then the way to less work.
    const rank = (w: { name: string; cost: number }) => (['henhouse', 'seeddrill'].includes(w.name) ? 0 : w.cost);
    const open = (s: string) => s === 'ready' || s === 'poor';
    const wishes = [
      ...Object.keys(SHOP).filter((i) => !DECOR[i] && open(shopStatus(g, i)) && !(['feeder', 'harvester'].includes(i) && !machines) && !(i === 'cock' && !chicks) && !(i === 'hen' && g.bought.cock) && !(i === 'sheep' && g.bought.ram) && !(i === 'sheepfold' && !sheepFirst && !g.bought.bakery) && !(['sprinkler', 'medicine'].includes(i) && !g.bought.bakery) && !(i === 'plot' && (g.bought.plot ?? 0) >= fields))
        .map((i) => ({ name: i, cost: SHOP[i].cost, get: () => { const { kind, id } = SHOP[i].gives as { kind: string; id: string }; return buy(g, i, kind === 'building' ? spot(id) : undefined); } })),
      ...g.things.filter((t) => open(houseStatus(g, t))).map((t) => ({ name: `${t.kind}.${t.level! + 1}`, cost: nextStep(t)!.cost, get: () => improve(g, t.id, growSpot(g, t, t.level! + 1) ?? suggestSpot(g, t.kind, t, t.id, t.level! + 1)) })),
    ].sort((a, b) => rank(a) - rank(b));
    const wish = wishes[0];

    const work = (): number => {
      // Setbacks: medicine and one stroke for whoever is poorly, ladybirds, a mended roof or board, and water when plants begin to droop.
      const ill = g.animals.find((a) => a.ill && !a.ill.cared);
      if (ill) { nurse(g, ill.id); pet(g, ill.id); troubles++; return 5; }
      const roof = g.things.find((t) => t.damaged || t.loose);
      if (roof) { workAt(g, roof, null); troubles++; return 3; }
      const eaten = g.things.filter((t) => t.crop && t.crop.left > 0 && t.crop.pests !== undefined);
      if (eaten.length) { for (const t of eaten) workPlot(g, t.id, null); troubles++; return 3; }
      const thirst = g.things.filter((t) => t.crop && t.crop.left > 0 && (t.crop.dry ?? 0) > 5 && thirsty(g, t.crop));
      if (thirst.length) { for (const t of thirst) workPlot(g, t.id, null); troubles++; return 1.5 + thirst.length * FIELD; }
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
        const ready = ripe.filter((p) => p.crop && !g.bought.harvester), bare = ripe.filter((p) => !p.crop);
        const done = ready.filter((p) => workPlot(g, p.id, seed(p)).some((e) => e.type === 'gain')).length;
        if (done) return 1.5 + done * FIELD;
        for (const kind of ['wheat', 'carrot', 'flower']) {
          const n = bare.filter((p) => seed(p) === kind && workPlot(g, p.id, kind)[0].type === 'sown').length;
          if (n) return 1.5 + n * FIELD;
        }
      }
      for (const fold of g.things) if (fold.manger && (foldCalls(g, fold) || (!fold.manger!.feed && mangerFill(g, fold) > 0)) && workFold(g, fold.id).some((e) => e.type === 'gain' || e.type === 'fed')) { if (fold.kind === 'cowshed') cowTaps++; else foldTaps++; return 2; }
      const mill = g.things.find((t) => t.mill);
      if (mill && millCalls(g, mill) && workMill(g, mill.id).some((e) => e.type !== 'full')) { millTaps++; return 2; }
      // Whatever there is the most of is baked.
      const oven = g.things.find((t) => t.oven);
      if (oven && ovenCalls(g, oven)) {
        chooseRecipe(g, oven, recipes(g).reduce((a, b) => (ovenFill(g, oven, b) >= Math.max(8, ovenFill(g, oven, a)) ? b : a)));
        if (workOven(g, oven.id).some((e) => e.type !== 'full')) { ovenTaps++; return 2; }
      }
      const stall = g.things.find((t) => t.shop);
      if (stall) {
        for (const k of ['cinnamonbun', 'carrotcake', 'applecake', 'bread', 'milk', 'flower', 'egg', 'carrot', 'flour', 'apple', 'wool', 'wheat']) if (g.made[k] && !stall.shop!.shelves.includes(k)) chooseGood(stall, k);
        if (wishReady(g, stall)) { grantWish(g, stall.id); stallTaps++; return 3; }
        if (stallCalls(g, stall)) { workStall(g, stall.id); stallTaps++; return 2; }
      }
      const dry = water && !fieldsRest(g) ? all.filter((p) => p.crop && p.crop.left > 10 && !p.crop.watered) : [];
      for (const p of dry) workPlot(g, p.id, null);
      if (dry.length) return 1.5 + dry.length * FIELD;
      const feed = feedNeeded(g, 'wheat', fieldsRest(g) ? feedRounds(g) : 2);
      // With a mill, wheat is only sold when there is hardly any room left.
      const grain = mill && room(g, 'wheat') >= 12 ? 0 : Math.max(0, (g.stock.wheat ?? 0) - Math.max(8, feed) - seedReserve(g) - winterFeed(g, 'wheat'));
      const load: Record<string, number> = { ...g.stock, wheat: grain };
      // What the next cakes are made of stays at home, as long as there is room.
      if (oven) for (const [k, n] of [['flour', 50], ['egg', 25], ['milk', 25], ['carrot', 25], ['apple', 25]] as const) if (room(g, k) >= 12) load[k] = Math.max(0, (load[k] ?? 0) - n);
      const value = Object.keys(load).reduce((n, k) => n + load[k] * price(g, k), 0);
      const full = Object.keys(load).some((k) => load[k] > 0 && room(g, k) < 12);
      return value > 0 && (full || g.time < 200 || value >= (wish ? wish.cost - g.coins : 300)) && sell(g, load) ? 3 : 0;
    };

    let seconds = 1;
    if (wish && wish.cost <= g.coins && wish.get()) { bought.push([g.time, wish.name]); seconds = 5; }
    else { const t = work(); if (t) { seconds = t; jobs[year] = (jobs[year] ?? 0) + 1; } }
    // The girls work in real seconds, the farm follows its own clock.
    tick(g, seconds * CLOCK, dice);
    earned[year] = (earned[year] ?? 0) + g.earned - before;
  }
  // What is in the storage at the end is earned too, it is only not sold yet.
  earned[years - 1] += loadValue(g, g.stock);
  const at = (item: string) => bought.find((b) => b[1] === item)?.[0] ?? Infinity;
  const wait = Math.max(...bought.slice(1).map((b, i) => b[0] - bought[i][0]));
  return { g, at, bought, earned, wait, stallTaps, millTaps, foldTaps, cowTaps, ovenTaps, henTaps, troubles, perMinute: jobs.map((n) => n / (YEAR / CLOCK / 60)) };
}

for (const [name, fields, water, chicks, sheepFirst] of [['a usual farm', 8, false, false], ['a farm that is watered too', 8, true, false], ['a farm with many fields', 24, false, false], ['a farm with chicks', 8, false, true], ['a farm with sheep before the mill', 8, false, false, true]] as [string, number, boolean, boolean, boolean?][])
  it(`${name} is calm, and there is always something to look forward to`, () => {
    const runs = Array.from({ length: 20 }, (_, i) => play(2, fields, water, chicks, i + 1, sheepFirst));
    type Run = (typeof runs)[number];
    const mean = (f: (p: Run) => number) => runs.reduce((n, p) => n + f(p) / runs.length, 0);
    const jobs = [0, 1].map((y) => mean((p) => p.perMinute[y])), earned = [0, 1].map((y) => mean((p) => p.earned[y]));
    const p = runs[0];
    if (process.env.PACE) console.log(name, 'troubles', mean((q) => q.troubles), 'mill/min', (mean((q) => q.millTaps) / mean((q) => Math.max(0, q.g.time - q.at('mill'))) * 60 * CLOCK).toFixed(2), 'mill at', runs.map((q) => Math.round(q.at('mill') / 60)).join(), earned.map(Math.round), jobs.map((n) => n.toFixed(2)), `wait ${mean((q) => q.wait).toFixed(0)} hens ${mean((q) => q.henTaps)} mill ${mean((q) => q.millTaps)} oven ${mean((q) => q.ovenTaps)} fold ${mean((q) => q.foldTaps)} wool ${mean((q) => q.g.made.wool ?? 0)} baked ${mean((q) => (q.g.made.bread ?? 0) + (q.g.made.carrotcake ?? 0) + (q.g.made.applecake ?? 0))} at ${mean((q) => q.at('bakery') / 60).toFixed(1)} shop ${mean((q) => q.at('stall.3') / 60).toFixed(1)} flour ${mean((q) => q.g.made.flour ?? 0)}`, p.bought.map((b) => `${b[1]}@${(b[0] / 60).toFixed(1)}`).join(' '));
    // Before version 0.5.0 it was 7-8 jobs a minute, or 11-13 with watering, and that was too much.
    // 0.11.0 without the trough had 5.1 and 3.5, 8.5 and 7.4 with watering, 6.4 and 5.2 with many fields.
    // Since 0.34.0 the clock goes slower, so that there is time to think: minutes are those of the girls, and nothing else here is.
    expect(jobs[0]).toBeLessThan(water ? 7.2 : fields > 8 ? 5.7 : 4.2);
    expect(jobs[1]).toBeLessThan(water ? 5.8 : fields > 8 ? 3.8 : 3.3);
    // The small setbacks of 0.21.0 are two or three visits in the second year.
    expect(mean((p) => p.troubles)).toBeLessThan(4);
    // 0.11.0 gave 2270, 2940, 2600 and 2130 in the first year, and 4830, 7520, 10120 and 5010 in the second. It should stay near that.
    // With the mill (0.17.0) the fields rest in the second winter, which costs the most where there are many. It is made up for in the third year.
    expect(earned[0]).toBeGreaterThan(1800);
    expect(earned[0]).toBeLessThan(3600);
    // The bakehouse (0.18.0) is bought late in the second year and pays for itself in the third, see below.
    expect(earned[1]).toBeGreaterThan(water ? 6500 : fields > 8 ? 8500 : 4500);
    // The mill grinds for minutes before it calls, and pays for itself within a good year.
    // All runs together: a mill that is bought in the last minute says nothing about the pace.
    expect(mean((q) => q.millTaps) / mean((q) => Math.max(0, q.g.time - q.at('mill'))) * 60 * CLOCK).toBeLessThan(0.5);
    // 0.28.0 fills the trough in portions, which moves the mill by about a minute: 98 flour on the usual farm instead of 127.
    if (!sheepFirst) expect(mean((q) => q.g.made.flour ?? 0)).toBeGreaterThan(90);
    // The stall sells for minutes before it calls for a girl.
    expect(mean((q) => q.stallTaps / (q.g.time - q.at('stall')) * 60 * CLOCK)).toBeLessThan(0.8);
    expect(mean((q) => q.wait)).toBeLessThan(420);
    // Nearly always the largest henhouse is there, and full.
    // With chicks it is ready just when the spring of the second year ends. Who is a minute late hatches the last three a year later.
    expect(mean((q) => q.g.animals.filter((a) => a.kind === 'hen').length)).toBeGreaterThan(chicks ? 8 : 9);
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
  }, 30_000);

it('the third year with the mill and the bakehouse is calm, and earns the most', () => {
  for (const fields of [8, 24]) {
    const runs = Array.from({ length: 10 }, (_, i) => play(3, fields, false, false, i + 1));
    const mean = (f: (p: (typeof runs)[number]) => number) => runs.reduce((n, p) => n + f(p) / runs.length, 0);
    if (process.env.PACE) console.log(fields, [1, 2].map((y) => [mean((p) => p.perMinute[y]).toFixed(2), Math.round(mean((p) => p.earned[y]))]), mean((p) => p.foldTaps), mean((p) => p.g.made.wool ?? 0), runs[0].bought.slice(-25).map((b) => `${b[1]}@${(b[0] / 60).toFixed(1)}`).join(' '));
    expect(mean((p) => p.perMinute[2])).toBeLessThan(4.5);
    expect(mean((p) => p.earned[2])).toBeGreaterThan(mean((p) => p.earned[1]) * 1.4);
    // The oven bakes for minutes before it calls.
    expect(mean((p) => p.ovenTaps / (p.g.time - p.at('bakery')) * 60 * CLOCK)).toBeLessThan(0.5);
    expect(mean((p) => p.g.made.bread)).toBeGreaterThan(40);
    expect(mean((p) => (p.g.made.carrotcake ?? 0) + (p.g.made.applecake ?? 0))).toBeGreaterThan(10);
  }
}, 20_000);

it('sheep give wool with only a few trips a year, and leave the farm calm', () => {
  const runs = Array.from({ length: 10 }, (_, i) => play(3, 8, false, false, i + 1, true)), mean = (f: (p: (typeof runs)[number]) => number) => runs.reduce((n, p) => n + f(p) / runs.length, 0);
  if (process.env.PACE) console.log('sheep', [1, 2].map((y) => [mean((p) => p.perMinute[y]).toFixed(2), Math.round(mean((p) => p.earned[y]))]), mean((p) => p.foldTaps), mean((p) => p.g.made.wool), mean((p) => p.at('bakery') / 60));
  expect(mean((p) => p.perMinute[2])).toBeLessThan(4.5);
  expect(mean((p) => p.earned[2])).toBeGreaterThan(mean((p) => p.earned[1]) * 1.3);
  expect(mean((p) => p.foldTaps / (p.g.time - p.at('sheepfold')) * YEAR)).toBeLessThan(5);
  expect(mean((p) => p.g.made.wool)).toBeGreaterThan(50);
  // Who leaves room for them gets lambs, as with the chicks.
  expect(runs.some((p) => p.g.animals.some((a) => a.kind === 'sheep' && a.mother !== null))).toBe(true);
}, 30_000);

it('cows come in the third year, fill the pails with few trips, and leave the farm calm', () => {
  const runs = Array.from({ length: 6 }, (_, i) => play(4, 8, false, false, i + 1)), mean = (f: (p: (typeof runs)[number]) => number) => runs.reduce((n, p) => n + f(p) / runs.length, 0);
  if (process.env.PACE) console.log('cows', [1, 2, 3].map((y) => [mean((p) => p.perMinute[y]).toFixed(2), Math.round(mean((p) => p.earned[y]))]), 'trips', mean((p) => p.cowTaps), 'milk', mean((p) => p.g.made.milk), 'buns', mean((p) => p.g.made.cinnamonbun ?? 0), 'troubles', mean((p) => p.troubles), runs[0].bought.filter((b) => /cow|milk/.test(b[1])).map((b) => `${b[1]}@${(b[0] / 60).toFixed(1)}`).join(' '));
  expect(mean((p) => p.perMinute[3])).toBeLessThan(4.5);
  // Setbacks are few, and take only a moment.
  expect(mean((p) => p.troubles)).toBeGreaterThan(1);
  expect(mean((p) => p.troubles) / 3).toBeLessThan(6);
  expect(mean((p) => p.earned[3])).toBeGreaterThan(mean((p) => p.earned[2]));
  // Before the milking machine comes it is one round for every milking, and afterwards fewer.
  expect(mean((p) => (p.cowTaps / (p.g.time - p.at('cowshed'))) * YEAR)).toBeLessThan(7);
  expect(mean((p) => p.g.made.milk)).toBeGreaterThan(120);
  expect(mean((p) => p.g.made.cinnamonbun ?? 0)).toBeGreaterThan(0);
}, 30_000);

it('the feeder and the harvester take over a good part of the work', () => {
  for (const fields of [8, 24]) {
    const [by, own] = [true, false].map((machines) => Array.from({ length: 4 }, (_, i) => play(5, fields, false, false, i + 1, false, machines)));
    const mean = (runs: typeof by, f: (p: (typeof by)[number]) => number) => runs.reduce((n, p) => n + f(p) / runs.length, 0);
    const jobs = (runs: typeof by, y: number) => mean(runs, (p) => p.perMinute[y]), earned = (runs: typeof by, y: number) => mean(runs, (p) => p.earned[y]);
    if (process.env.PACE) console.log('machines', fields, [1, 2, 3, 4].map((y) => `y${y + 1}: ${jobs(own, y).toFixed(2)}>${jobs(by, y).toFixed(2)} ${Math.round(earned(own, y))}>${Math.round(earned(by, y))}`), 'feeder', by.map((p) => (p.at('feeder') / YEAR + 1).toFixed(2)).join(), 'harvester', by.map((p) => (p.at('harvester') / YEAR + 1).toFixed(2)).join(), 'left', by.map((p) => p.g.coins).join());
    // The last year with everything: about a third fewer jobs, and none of them on the fields.
    expect(jobs(by, 4)).toBeLessThan(jobs(own, 4) * 0.8);
    expect(jobs(by, 4)).toBeLessThan(3.3);
    // They save work, not coins: the farm earns about as much as before.
    expect(earned(by, 4)).toBeGreaterThan(earned(own, 4) * 0.85);
    expect(earned(by, 4)).toBeLessThan(earned(own, 4) * 1.2);
    for (const p of by) { expect(p.at('feeder')).toBeGreaterThan(2 * YEAR); expect(p.at('harvester')).toBeLessThan(5 * YEAR); }
    expect(SHOP.feeder.cost + SHOP.harvester.cost).toBeLessThan(earned(own, 3) / 2);
  }
}, 30_000);
