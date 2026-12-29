import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { newGame } from '../src/core/state';
import { SAVE_VERSION, upgrade } from '../src/save/migrations';
import { Store, decode, encode } from '../src/save/store';
import { BUILDINGS, CROPS, GOODS, SHOP } from '../src/data/balance';
import { troughCalls, troughOf } from '../src/core/rules';
import { findPath, placeProblem, workSpots } from '../src/core/grid';
import { MemoryBox } from './helpers';

const farm = (coins: number) => Object.assign(newGame(), { coins });

describe('store', () => {
  it('gives back exactly what was saved', () => {
    const box = new MemoryBox(), s = new Store(box, 'a'), g = farm(7);
    s.save(g);
    expect(s.load()).toEqual({ kind: 'ok', state: g, rescued: false });
  });
  it('falls back to the spare when the save is damaged, and keeps the damaged one', () => {
    const box = new MemoryBox(), s = new Store(box, 'a');
    s.save(farm(1)); s.save(farm(2));
    box.setItem('lpa.save', '{"game":"liv-pa');
    expect(s.load()).toMatchObject({ kind: 'ok', rescued: true, state: { coins: 1 } });
    expect([...box.map.keys()].some((k) => k.startsWith('lpa.broken.'))).toBe(true);
    s.save(farm(3));
    expect(JSON.parse(box.getItem('lpa.save.prev')!).state.coins).toBe(1);
  });
  it('keeps an untouched copy before a new version of the game takes over', () => {
    const box = new MemoryBox();
    new Store(box, '1.0').save(farm(5));
    const before = box.getItem('lpa.save');
    new Store(box, '1.1').load();
    const copy = [...box.map.keys()].find((k) => k.startsWith('lpa.backup.'))!;
    expect(box.getItem(copy)).toBe(before);
  });
  it('never touches a save from a newer game, or starts over on top of a broken one', () => {
    const box = new MemoryBox(), s = new Store(box, 'a');
    box.setItem('lpa.save', JSON.stringify({ game: 'liv-pa-angen', version: SAVE_VERSION + 1, app: 'z', state: {} }));
    expect(s.load()).toEqual({ kind: 'blocked', reason: 'newer' });
    box.setItem('lpa.save', 'x');
    expect(s.load()).toEqual({ kind: 'blocked', reason: 'broken' });
  });
  it('keeps the first backup and the latest nine', () => {
    const box = new MemoryBox(), s = new Store(box, 'a');
    s.save(farm(0));
    for (let i = 0; i < 30; i++) s.backup(undefined, new Date(1e12 + i * 1000));
    const all = [...box.map.keys()].filter((k) => k.startsWith('lpa.backup.')).sort();
    expect(all).toHaveLength(10);
    expect(all[0]).toContain(new Date(1e12).toISOString());
  });
  it('moves a farm with a backup file, and backs up the farm it replaces', () => {
    const box = new MemoryBox(), s = new Store(box, 'a');
    s.save(farm(1));
    expect(s.import(encode(farm(50), 'b')).coins).toBe(50);
    expect([...box.map].some(([k, v]) => k.startsWith('lpa.backup.') && JSON.parse(v).state.coins === 1)).toBe(true);
    expect(() => s.import('{"hello":1}')).toThrow();
    expect(s.load()).toMatchObject({ state: { coins: 50 } });
  });
});

describe('upgrades', () => {
  it('runs every step in order and keeps fields it does not know', () => {
    const steps = { 1: (s: any) => ({ ...s, a: s.coins + 1 }), 2: (s: any) => ({ ...s, b: s.a + 1 }) };
    expect(upgrade({ coins: 1, dragon: 'yes' }, 1, 3, steps)).toEqual({ coins: 1, dragon: 'yes', a: 2, b: 3 });
    expect(() => upgrade({}, 1, 4, steps)).toThrow();
  });
  it('has two girls whichever farmer was chosen before', () => {
    for (const look of ['a', 'b']) {
      const { farmers } = upgrade({ farmer: { x: 4, y: 9, look }, coins: 3 }, 2, 3);
      expect(farmers).toEqual([{ x: 4, y: 9, look }, { x: 4, y: 9, look: look === 'a' ? 'b' : 'a' }]);
    }
  });
  it('has a stored example of every save version', () => {
    const files = readdirSync('tests/saves');
    for (let v = 1; v <= SAVE_VERSION; v++) expect(files.some((f) => f.startsWith(`v${v}-`)), `version ${v}`).toBe(true);
  });
  for (const f of readdirSync('tests/saves')) it(`opens ${f} with nothing lost`, () => {
    const text = readFileSync(`tests/saves/${f}`, 'utf8'), old = JSON.parse(text).state;
    const { state } = decode(text);
    expect(state.coins).toBe(old.coins);
    expect(state.time).toBe(old.time);
    expect(state.animals.map((a) => [a.name, a.trust])).toEqual(old.animals.map((a: any) => [a.name, a.trust]));
    // Nothing that was placed has moved or is covered. Older farms have got a trough, full for the hens there are.
    for (const t of old.things) expect(state.things.find((q) => q.id === t.id)).toMatchObject({ kind: t.kind, x: t.x, y: t.y });
    const had = old.things.some((t: any) => t.kind === 'trough'), trough = troughOf(state)!;
    expect(state.things.length).toBe(old.things.length + (had ? 0 : 1));
    expect(placeProblem(state, 'trough', trough.x, trough.y, trough.id)).toBeNull();
    expect(troughCalls(state)).toBe(false);
    expect(new Set(state.things.map((t) => t.id)).size).toBe(state.things.length);
    // Eggs that were ready are still there.
    for (const [i, a] of old.animals.entries()) if (a.left === 0 && a.waiting === undefined) expect(state.animals[i].waiting).toBe(1);
    for (const t of state.things) {
      expect(BUILDINGS[t.kind], t.kind).toBeDefined();
      if (t.crop) expect(CROPS[t.crop.kind], t.crop.kind).toBeDefined();
      for (const f of state.farmers) expect(findPath(state.things, f, workSpots(t)), `way to ${t.kind}`).not.toBeNull();
    }
    // Goods and coins at the stall belong to the girls too.
    for (const t of old.things) if (t.shop) expect(state.things.find((q) => q.id === t.id)!.shop).toEqual(t.shop);
    expect(state.farmers.map((f) => f.look).sort()).toEqual(['a', 'b']);
    if (old.farmer) expect(state.farmers[0]).toEqual(old.farmer);
    for (const k of Object.keys({ ...state.stock, ...state.made })) expect(GOODS[k], k).toBeDefined();
    for (const k of Object.keys(state.bought)) expect(SHOP[k], k).toBeDefined();
  });
});
