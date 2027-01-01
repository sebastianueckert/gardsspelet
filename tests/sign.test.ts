import { describe, expect, it } from 'vitest';
import { actionsAt, suggested } from '../src/core/actions';
import { SignRows, type View } from '../src/core/sign';
import { newThing, type GameState } from '../src/core/state';
import { settled } from './helpers';

function farm() {
  const g: GameState = Object.assign(settled(), { time: 300, coins: 50, flags: { sown: true }, made: { wheat: 60, bread: 99, carrot: 9, apple: 9 }, stock: { flour: 40, egg: 12, carrot: 12, wheat: 90 } });
  const t = newThing(91, 'bakery', 24, 14);
  g.things.push(t);
  Object.assign(t.oven!, { choice: 'carrotcake', kind: 'carrotcake' });
  let queued: string[] = [], ordered = 0;
  const all = () => actionsAt(g, t, () => queued, () => ordered), rows = new SignRows((some) => suggested(some, 'wheat'));
  return { g, t, oven: t.oven!, rows, all, see: () => rows.view(all()), busy: (n = 0) => { queued = ['stock']; ordered = n; }, done: () => { queued = []; ordered = 0; } };
}
const keys = (v: View) => v.rows.map((r) => r.key);

describe('the oven', () => {
  it('shows the recipes at once when there is nothing else to do', () => {
    const f = farm();
    expect(keys(f.see())).toEqual(['bake bread', 'bake carrotcake', 'bake applecake']);
    expect(f.see().best?.key).toBe('bake carrotcake');
  });
  it('puts them in a submenu beside "Hämta"', () => {
    const f = farm();
    f.oven.ready = 5;
    expect(keys(f.see())).toEqual(['take', 'bake']);
    expect(f.see().best?.key).toBe('take');
    expect(f.see().rows[1]).toMatchObject({ group: 'bake', action: { good: 'carrotcake' } });
    f.rows.turn('bake', f.all());
    expect(keys(f.see())).toEqual(['bake bread', 'bake carrotcake', 'bake applecake']);
    expect([f.see().group, f.see().best?.key]).toEqual(['bake', 'bake carrotcake']);
    f.rows.turn(null, f.all());
    expect(keys(f.see())).toEqual(['take', 'bake']);
  });
  it('a single recipe needs no submenu', () => {
    const f = farm();
    f.g.made = { wheat: 60 }; Object.assign(f.oven, { ready: 5, kind: 'bread', choice: 'bread' });
    expect(keys(f.see())).toEqual(['take', 'bake bread']);
  });
  it('keeps every row in its place while the cakes are fetched, and the yellow one goes to "Baka"', () => {
    const f = farm();
    f.oven.ready = 5;
    f.see();
    f.busy();
    expect([keys(f.see()), f.see().best?.key]).toEqual([['take', 'bake'], 'bake']);
    f.oven.ready = 0; f.done();
    expect([keys(f.see()), f.see().best?.key, f.see().rows[0].action.no]).toEqual([['take', 'bake'], 'bake', 'done']);
    // New cakes that get ready are in the same row again.
    f.oven.ready = 3;
    expect(f.see().best?.key).toBe('take');
  });
  it('shows no new row when baking starts while it is open', () => {
    const f = farm(), before = keys(f.see());
    f.oven.dough = 5;
    expect(keys(f.see())).toEqual(before);
    f.oven.ready = 5;
    expect([keys(f.see()), f.see().best?.key]).toEqual([before, 'bake carrotcake']);
  });
  it('yellow never jumps to another recipe by itself', () => {
    const f = farm();
    expect(f.see().best?.key).toBe('bake carrotcake');
    f.g.stock.carrot = 0;
    expect([f.see().best, f.see().canAct]).toEqual([undefined, true]);
    f.g.stock.carrot = 9;
    expect(f.see().best?.key).toBe('bake carrotcake');
    f.rows.chosen(f.all().find((a) => a.good === 'bread')!); f.oven.choice = 'bread'; f.busy(5);
    expect(f.see().best?.key).toBe('bake bread');
  });
  it('another recipe is yellow from the start when something is missing for the last one', () => {
    const f = farm();
    f.g.stock.carrot = 0;
    expect(f.see().best?.key).toBe('bake bread');
    f.g.stock.carrot = 9;
    expect(f.see().best?.key).toBe('bake bread');
  });
});

it('a field shows its seeds at once, and other crops for the seed drill in a submenu', () => {
  const { g } = farm(), t = g.things.find((q) => q.kind === 'plot')!, open = () => { const r = new SignRows((some) => suggested(some, 'carrot')); return r.view(actionsAt(g, t)); };
  g.bought = { carrots: 1, flowers: 1, seeddrill: 1 };
  g.stock.wheat = 10;
  t.crop = null;
  expect([keys(open()), open().best?.key]).toEqual([['sow wheat', 'sow carrot', 'sow flower'], 'sow carrot']);
  t.crop = { kind: 'wheat', left: 0, total: 50, watered: false };
  expect([keys(open()), open().best?.key]).toEqual([['harvest', 'swap'], 'harvest']);
  delete g.bought.flowers;
  expect(keys(open())).toEqual(['harvest', 'swap carrot']);
});

it('starts again when nothing is left of what it said', () => {
  const { g } = farm(), t = g.things.find((q) => q.kind === 'plot')!, rows = new SignRows((some) => suggested(some, 'wheat'));
  t.crop = null;
  expect(keys(rows.view(actionsAt(g, t)))).toEqual(['sow wheat']);
  t.crop = { kind: 'wheat', left: 20, total: 50, watered: false };
  expect(keys(rows.view(actionsAt(g, t)))).toEqual(['water', 'harvest']);
});
