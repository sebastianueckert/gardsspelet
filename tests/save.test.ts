import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { newGame } from '../src/core/state';
import { SAVE_VERSION, upgrade } from '../src/save/migrations';
import { MAX_KEPT, Store, decode, encode } from '../src/save/store';
import { BUILDINGS, CROPS, DECOR, GOODS, SHOP } from '../src/data/balance';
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

describe('several farms', () => {
  const used = (coins: number) => Object.assign(farm(coins), { earned: 1 });
  const at = (n: number) => new Date(1e12 + n * 1000);
  /** Everything stored, to see that nothing has changed. */
  const all = (box: MemoryBox) => Object.fromEntries(box.map);

  it('keeps the farm when a new one begins, and opens it again with nothing lost', () => {
    const box = new MemoryBox(), s = new Store(box, 'a'), old = used(77);
    box.setItem('lpa.music', 'off');
    s.save(used(76)); s.save(old);
    s.startNew(old, newGame(), at(1));
    expect(s.load()).toEqual({ kind: 'ok', state: newGame(), rescued: false });
    expect(s.farms().map((f) => f.state)).toEqual([old]);
    const second = used(5);
    s.save(second);
    s.open(s.farms()[0].id, second, at(2));
    expect(s.load()).toEqual({ kind: 'ok', state: old, rescued: false });
    expect(s.farms().map((f) => f.state)).toEqual([second]);
    expect(box.getItem('lpa.music')).toBe('off');
  });
  it('keeps what is on the farm right now, not only what was saved last', () => {
    const box = new MemoryBox(), s = new Store(box, 'a');
    s.save(used(1));
    s.startNew(used(2), newGame());
    expect(s.farms()[0].state!.coins).toBe(2);
  });
  it('never puts the old farm in the place of a damaged new one from the spare', () => {
    const box = new MemoryBox(), s = new Store(box, 'a');
    s.save(used(1)); s.save(used(2));
    s.startNew(used(2), newGame());
    expect(box.getItem('lpa.save.prev')).toBeNull();
  });
  it('is not cleared away by the backups', () => {
    const box = new MemoryBox(), s = new Store(box, 'a');
    s.startNew(used(9), newGame(), at(0));
    for (let i = 0; i < 40; i++) s.backup(undefined, at(i));
    expect(s.farms()[0].state!.coins).toBe(9);
  });
  it('never writes one farm over another, also at the same moment', () => {
    const s = new Store(new MemoryBox(), 'a');
    for (const n of [1, 2, 3]) s.startNew(used(n), newGame(), at(0));
    expect(s.farms().map((f) => f.state!.coins).sort()).toEqual([1, 2, 3]);
  });
  it('says no when the shelf is full, but can still change farms', () => {
    const box = new MemoryBox(), s = new Store(box, 'a');
    for (let i = 0; i < MAX_KEPT; i++) s.startNew(used(i), newGame(), at(i));
    s.save(used(99));
    const before = all(box);
    expect(() => s.startNew(used(99), newGame(), at(50))).toThrow();
    expect(all(box)).toEqual(before);
    s.open(s.farms().at(-1)!.id, used(99), at(51));
    expect(s.load()).toMatchObject({ state: { coins: 0 } });
    expect(s.farms()).toHaveLength(MAX_KEPT);
  });
  it('does not fill the shelf with farms where nothing has happened', () => {
    const box = new MemoryBox(), s = new Store(box, 'a');
    s.startNew(used(4), newGame(), at(0));
    s.open(s.farms()[0].id, newGame(), at(1));
    expect(s.farms()).toEqual([]);
    expect(s.load()).toMatchObject({ state: { coins: 4 } });
  });
  it('changes nothing when there is no room, whichever write fails', () => {
    for (const fails of [1, 2]) for (const how of ['new', 'open']) {
      const box = new MemoryBox(), s = new Store(box, 'a');
      s.startNew(used(1), newGame(), at(0));
      s.save(used(2)); s.save(used(3));
      const before = all(box), { id } = s.farms()[0], set = box.setItem.bind(box);
      let n = 0;
      box.setItem = (k, v) => { if (++n === fails) throw new Error('QuotaExceededError'); set(k, v); };
      expect(() => (how === 'new' ? s.startNew(used(3), newGame(), at(1)) : s.open(id, used(3), at(1)))).toThrow();
      expect(all(box)).toEqual(before);
    }
  });
  it('leaves a farm it can not read where it is', () => {
    const box = new MemoryBox(), s = new Store(box, 'a');
    s.save(used(1));
    box.setItem('lpa.farm.x', 'broken');
    box.setItem('lpa.farm.y', JSON.stringify({ game: 'liv-pa-angen', version: SAVE_VERSION + 1, app: 'z', state: {} }));
    const before = all(box);
    expect(s.farms().map((f) => f.state)).toEqual([null, null]);
    for (const id of ['lpa.farm.x', 'lpa.farm.y', 'lpa.save', 'lpa.farm.none']) expect(() => s.open(id, used(1))).toThrow();
    expect(all(box)).toEqual(before);
  });
  for (const f of readdirSync('tests/saves')) it(`keeps ${f} and opens it in a later version, with a backup first`, () => {
    const text = readFileSync(`tests/saves/${f}`, 'utf8'), box = new MemoryBox();
    // The farm lay on the shelf when the game got its new version.
    box.setItem('lpa.farm.2026-01-01T00:00:00.000Z', text);
    const s = new Store(box, 'later');
    s.save(used(1));
    expect(s.farms()[0].state).toEqual(decode(text).state);
    s.open(s.farms()[0].id, used(1));
    expect(s.load()).toEqual({ kind: 'ok', state: decode(text).state, rescued: false });
    expect([...box.map].some(([k, v]) => k.startsWith('lpa.backup.') && v === text)).toBe(true);
    // And an old save that is played can be left for a new farm.
    const from = new MemoryBox(), t = new Store(from, 'later');
    from.setItem('lpa.save', text);
    const got = t.load();
    if (got.kind !== 'ok') throw new Error(got.kind);
    t.startNew({ ...got.state, earned: got.state.earned || 1 }, newGame());
    expect(t.farms()[0].state).toEqual({ ...got.state, earned: got.state.earned || 1 });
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
    // The cat of the older farms is theirs, and comes after the animals they had.
    const cat = JSON.parse(text).version < 21 ? [['', 0]] : [];
    if (cat.length) expect(state.animals.at(-1)).toMatchObject({ kind: 'cat', name: '', trust: 0 });
    expect(state.animals.map((a) => [a.name, a.trust])).toEqual([...old.animals.map((a: any) => [a.name, a.trust]), ...cat]);
    // Everybody has a horse, and her name stays.
    expect(state.horse).toMatchObject(old.horse ?? { kind: 'horse', name: '', trust: 0 });
    expect([...state.things, ...state.animals].some((q) => q.id === state.horse.id)).toBe(false);
    // Nothing that was placed has moved or is covered. Older farms have got a trough, full for the hens there are.
    for (const t of old.things) expect(state.things.find((q) => q.id === t.id)).toMatchObject({ kind: t.kind, x: t.x, y: t.y });
    // Whoever has seen the maypole or the Christmas tree before they were for sale has got them.
    const gifts = JSON.parse(text).version < 19 ? [...(old.time >= 405 ? ['maypole'] : []), ...(old.time >= 960 ? ['christmastree'] : [])] : [];
    for (const kind of gifts) { expect(state.things.filter((t) => t.kind === kind)).toHaveLength(1); expect(state.bought[kind]).toBe(1); }
    expect(state.nextId).toBeGreaterThan(Math.max(...state.things.map((t) => t.id), ...state.animals.map((a) => a.id)));
    const had = old.things.some((t: any) => t.kind === 'trough'), trough = troughOf(state)!;
    expect(state.things.length).toBe(old.things.length + (had ? 0 : 1) + gifts.length);
    expect(placeProblem(state, 'trough', trough.x, trough.y, trough.id)).toBeNull();
    expect(troughCalls(state)).toBe(false);
    expect(new Set(state.things.map((t) => t.id)).size).toBe(state.things.length);
    // Eggs that were ready are still there.
    for (const [i, a] of old.animals.entries()) if (a.left === 0 && a.waiting === undefined) expect(state.animals[i].waiting).toBe(1);
    for (const t of state.things) {
      expect(BUILDINGS[t.kind], t.kind).toBeDefined();
      if (t.crop) expect(CROPS[t.crop.kind], t.crop.kind).toBeDefined();
      if (!DECOR[t.kind]) for (const f of state.farmers) expect(findPath(state.things, f, workSpots(t)), `way to ${t.kind}`).not.toBeNull();
    }
    // Goods and coins at the stall belong to the girls too.
    for (const t of old.things) if (t.shop) expect(state.things.find((q) => q.id === t.id)!.shop).toMatchObject(t.shop.wish ? { ...t.shop, wish: { packed: false, ...t.shop.wish } } : t.shop);
    expect(state.farmers.map((f) => f.look).sort()).toEqual(['a', 'b']);
    if (old.farmer) expect(state.farmers[0]).toEqual(old.farmer);
    for (const k of Object.keys({ ...state.stock, ...state.made })) expect(GOODS[k], k).toBeDefined();
    for (const k of Object.keys(state.bought)) expect(SHOP[k], k).toBeDefined();
  });
});
