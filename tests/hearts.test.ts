import { describe, expect, it } from 'vitest';
import { newAnimal, newGame } from '../src/core/state';
import { hearts, move, pet, workHome } from '../src/core/rules';
import { sizeOf, thingAt } from '../src/core/grid';
import { FULL_TRUST_BONUS_EVERY, TRUST_PER_HEART } from '../src/data/balance';
import { sv } from '../src/data/sv';
import { Bond, CLUCK_GAP, CLUCK_REST, COMPANY, type Friend } from '../src/view/bond';

const DT = 1 / 30, TILE = 24;
/** Hens in the yard, and one girl who walks where the test says. */
function yard(henHearts: number[], stays = false) {
  let seed = 4711;
  const g = newGame(), home = g.things.find((t) => t.kind === 'henhouse')!, clucks: number[] = [], glad: number[] = [], said: number[] = [];
  let time = 0;
  const bond = new Bond(g, () => true, (id) => { clucks.push(id); said.push(time); }, (id) => glad.push(id), () => (seed = (seed * 16807) % 2147483647) / 2147483647);
  const y = home.y + sizeOf(home.kind, home.level).h;
  const hens: Friend[] = henHearts.map((n, i) => ({ id: 100 + i, hearts: n, home, stays, bird: { x: (home.x + (i % 4) + 0.5) * TILE, y: (y + 1 + Math.floor(i / 4) + 0.78) * TILE, left: false, act: 'idle', t: 0 } }));
  const girl = { x: 26, y: 10 };
  const run = (seconds: number, each?: () => void) => { for (let t = 0; t < seconds; t += DT) { time += DT; bond.update(DT, hens, [girl, null]); each?.(); } };
  const apart = (i: number) => Math.hypot(hens[i].bird.x / TILE - 0.5 - girl.x, hens[i].bird.y / TILE - 0.78 - girl.y);
  return { g, home, y, bond, hens, girl, run, apart, clucks, glad, said };
}

describe('the hearts of a hen', () => {
  it('one: nothing yet, two: she looks up and clucks, but stays where she is', () => {
    const { girl, home, y, run, hens, clucks, bond } = yard([1, 2]);
    run(10); expect(clucks).toEqual([]);
    girl.x = home.x + 3; girl.y = y + 1;
    const x = hens[1].bird.x;
    let looked = false;
    run(10, () => { looked ||= hens[1].bird.act === 'cluck'; });
    expect(clucks).toEqual([101]); expect(looked).toBe(true);
    expect(hens[1].bird.x).toBe(x); expect(bond.busy(101)).toBe(false);
  });
  it('three: she comes running, and goes back to her own things after that', () => {
    const { girl, home, y, run, apart, glad, bond } = yard([3]);
    run(7); girl.x = home.x + 4; girl.y = y + 1;
    let near = 99;
    run(6, () => { near = Math.min(near, apart(0)); });
    expect(glad).toEqual([100]); expect(near).toBeLessThan(1.6);
    run(15); expect(bond.busy(100)).toBe(false);
  });
  it('four: she walks along for a while, and then home again', () => {
    const { girl, home, y, run, apart, hens, bond } = yard([4]);
    run(7); girl.x = home.x + 3; girl.y = y + 1;
    run(5);
    run(5, () => { girl.x += DT * 1.5; });
    run(2);
    expect(bond.busy(100)).toBe(true); expect(apart(0)).toBeLessThan(2.1);
    run(40);
    expect(bond.busy(100)).toBe(false);
    expect(hens[0].bird.x / TILE).toBeLessThan(home.x + 6);
  });
  it('a girl who runs off to work is not chased across the farm', () => {
    const { girl, home, y, run, bond } = yard([5]);
    run(7); girl.x = home.x + 3; girl.y = y + 1;
    run(5); girl.x = 36; girl.y = 12;
    run(12); expect(bond.busy(100)).toBe(false);
  });
  it('hens with eggs or chicks only cluck', () => {
    const { girl, home, y, run, clucks, glad } = yard([5], true);
    run(7); girl.x = home.x + 3; girl.y = y + 1;
    run(20); expect(clucks).toHaveLength(1); expect(glad).toEqual([]);
  });
  it('ten good friends stay out of the way: few at a time, each on her own square, never in a field or a house', () => {
    const { g, girl, home, y, run, hens, clucks, said, bond } = yard(Array(10).fill(5));
    const plot = g.things.find((t) => t.kind === 'plot')!;
    move(g, plot.id, home.x + 5, y + 1);
    let most = 0, way = 0;
    run(240, () => {
      // Up and down past the hens and right through the field.
      way += DT; const k = Math.abs(((way / 12) % 2) - 1);
      girl.x = home.x + 10 * k; girl.y = y + 2;
      const busy = hens.filter((h) => bond.busy(h.id) && h.bird.act !== 'cluck');
      most = Math.max(most, busy.length);
      for (const h of busy) expect(thingAt(g, Math.floor(h.bird.x / TILE), Math.floor(h.bird.y / TILE))).toBeUndefined();
    });
    expect(most).toBeGreaterThan(1);
    for (let i = 1; i < said.length; i++) expect(said[i] - said[i - 1]).toBeGreaterThan(CLUCK_GAP - 0.1);
    for (const h of hens) expect(clucks.filter((id) => id === h.id).length).toBeLessThanOrEqual(Math.ceil(240 / CLUCK_REST) + 1);
    expect(COMPANY).toBeLessThan(5);
  });
  it('five: the extra egg is golden brown, and the first one is told about', () => {
    const g = newGame(), home = g.things.find((t) => t.kind === 'henhouse')!;
    const a = newAnimal(99, 'hen', 'white'); a.trust = TRUST_PER_HEART * 4; g.animals.push(a); g.stock.wheat = 100;
    workHome(g, home.id);
    const golden: boolean[] = []; let eggs = 0;
    for (let i = 0; i < FULL_TRUST_BONUS_EVERY * 2; i++) {
      a.left = 0;
      for (const e of workHome(g, home.id)) { if (e.type === 'golden') golden.push(e.first); if (e.type === 'gain') eggs += e.amount; }
    }
    expect(golden).toEqual([true, false]);
    expect(eggs).toBe(FULL_TRUST_BONUS_EVERY * 4 + 2); expect(g.stock.egg).toBe(eggs);
  });
  it('every new heart is told about, and feeding shows it too', () => {
    const g = newGame(), home = g.things.find((t) => t.kind === 'henhouse')!, a = newAnimal(99, 'hen', 'white');
    g.animals.push(a); g.stock.wheat = 100; a.trust = TRUST_PER_HEART - 1;
    expect(workHome(g, home.id)).toContainEqual({ type: 'heart', animal: 99 });
    expect(hearts(a)).toBe(2);
    pet(g, 99); expect(hearts(a)).toBe(2);
    for (const n of [2, 3, 4, 5]) expect(sv.heartDoes[n]).toBeTruthy();
  });
});
