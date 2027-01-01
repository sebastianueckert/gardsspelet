import { describe, expect, it, test } from 'vitest';
import { actionsAt, hasSign, suggested, type Action } from '../src/core/actions';
import { capacity, workAt, workHome } from '../src/core/rules';
import { newAnimal, newThing, type GameState, type Thing } from '../src/core/state';
import { FULL_TRUST_BONUS_EVERY, TRUST_PER_HEART } from '../src/data/balance';
import { sv } from '../src/data/sv';
import { signSpot } from '../src/ui/sign';
import { settled } from './helpers';

const farm = (more: Partial<GameState> = {}) => Object.assign(settled(), { time: 300, flags: { sown: true }, made: { wheat: 60 }, ...more });
const at = (g: GameState, kind: string) => g.things.find((t) => t.kind === kind)!;
const short = (all: Action[]) => all.map((a) => [a.id, a.good, a.no].filter(Boolean).join(' '));
const hens = (g: GameState, n: number) => { for (let i = 0; i < n; i++) g.animals.push(newAnimal(g.nextId++, 'hen', 'white')); };
const crop = (t: Thing, left: number, kind = 'wheat', watered = false) => { t.crop = { kind, left, total: 50, watered }; };

describe('a field', () => {
  it('offers every seed that the farm has, with what it costs', () => {
    const g = farm({ bought: { carrots: 1, flowers: 1 }, coins: 5, stock: { wheat: 3 } }), all = actionsAt(g, at(g, 'plot'));
    expect(short(all)).toEqual(['sow wheat', 'sow carrot', 'sow flower poor']);
    expect(all.map((a) => a.amount ?? a.coins)).toEqual([1, 5, 8]);
    expect(suggested(all, 'carrot')?.good).toBe('carrot');
    expect(suggested(all, 'flower')?.good).toBe('wheat');
  });
  it('can always be sown on a new farm', () => {
    const g = settled();
    expect(short(actionsAt(g, at(g, 'plot')))).toEqual(['sow wheat']);
  });
  it('offers water while it grows, and says why it can not be harvested', () => {
    const g = farm(), t = at(g, 'plot');
    crop(t, 20);
    expect(short(actionsAt(g, t))).toEqual(['water', 'harvest unripe']);
    crop(t, 20, 'wheat', true);
    expect(short(actionsAt(g, t))).toEqual(['water watered', 'harvest unripe']);
    expect(suggested(actionsAt(g, t), 'wheat')).toBeUndefined();
  });
  it('is harvested, unless there is no room', () => {
    const g = farm(), t = at(g, 'plot');
    crop(t, 0);
    expect(short(actionsAt(g, t))).toEqual(['harvest']);
    g.stock.wheat = capacity(g);
    expect(short(actionsAt(g, t))).toEqual(['harvest full']);
  });
  it('can change to another crop with the seed drill', () => {
    const g = farm({ bought: { carrots: 1, seeddrill: 1 }, coins: 50 }), t = at(g, 'plot');
    crop(t, 0);
    const all = actionsAt(g, t);
    expect(short(all)).toEqual(['harvest', 'swap carrot']);
    expect(suggested(all, 'carrot')?.id).toBe('harvest');
    workAt(g, t, 'carrot');
    expect(t.crop?.kind).toBe('carrot');
  });
  it('can change to another crop at any time, also without the seed drill', () => {
    const g = farm({ bought: { carrots: 1, flowers: 1 }, coins: 50 }), t = at(g, 'plot');
    crop(t, 20);
    expect(short(actionsAt(g, t))).toEqual(['water', 'harvest unripe', 'swap carrot', 'swap flower']);
    expect(suggested(actionsAt(g, t), 'carrot')?.id).toBe('water');
    // The girl is on her way with carrots, and they can still change their minds.
    t.next = 'carrot';
    expect(short(actionsAt(g, t, () => ['sow']))).toEqual(['water busy', 'harvest unripe', 'swap wheat', 'swap flower']);
    delete t.next; t.crop!.pests = 1;
    expect(short(actionsAt(g, t))).toEqual(['ladybirds', 'harvest unripe', 'swap carrot', 'swap flower']);
    crop(t, 0);
    expect(short(actionsAt(g, t))).toEqual(['harvest', 'swap carrot', 'swap flower']);
    t.crop = null; t.next = 'carrot';
    expect(short(actionsAt(g, t, () => ['sow']))).toEqual(['sow carrot busy', 'swap wheat', 'swap flower']);
  });
  it('can be sown while the girl is on her way to harvest it, and otherwise waits for her', () => {
    const g = farm(), t = at(g, 'plot');
    crop(t, 0);
    expect(short(actionsAt(g, t, () => ['harvest']))).toEqual(['sow wheat']);
    expect(short(actionsAt(g, t, () => ['harvest', 'sow']))).toEqual(['harvest busy']);
  });
});

describe('the henhouse', () => {
  it('offers eggs and feeding, the eggs first', () => {
    const g = farm({ stock: { wheat: 20 } }), house = at(g, 'henhouse');
    expect(short(actionsAt(g, house))).toEqual(['eggs noHens', 'feed noHens']);
    hens(g, 2);
    expect(short(actionsAt(g, house))).toEqual(['eggs noEggs', 'feed']);
    expect(suggested(actionsAt(g, house), 'wheat')?.target).toBe(at(g, 'trough').id);
    g.animals[0].waiting = 1;
    expect(suggested(actionsAt(g, house), 'wheat')?.id).toBe('eggs');
  });
  it('says how many eggs there are, which is what the girl brings home', () => {
    for (const space of [Infinity, 7, 5]) {
      const g = farm(), house = at(g, 'henhouse');
      hens(g, 3);
      // The second hen has five hearts, and her next round but one has the extra egg.
      Object.assign(g.animals[1], { trust: TRUST_PER_HEART * 4, collected: FULL_TRUST_BONUS_EVERY - 2 });
      for (const a of g.animals) a.waiting = 2;
      if (space < Infinity) g.stock.egg = capacity(g) - space;
      const before = g.stock.egg ?? 0, { amount } = actionsAt(g, house)[0];
      if (space === Infinity) expect(amount).toBe(13);
      workHome(g, house.id);
      expect(g.stock.egg - before).toBe(amount);
    }
  });
  it('says why the trough is not filled', () => {
    const g = farm(), trough = at(g, 'trough');
    hens(g, 2);
    expect(short(actionsAt(g, trough))).toEqual(['feed noWheat']);
    trough.feed = 4; g.stock.wheat = 2;
    expect(short(actionsAt(g, trough))).toEqual(['feed keepWheat']);
    trough.feed = 16;
    expect(short(actionsAt(g, trough))).toEqual(['feed enough']);
  });
});

it('apple trees say when there are apples', () => {
  const g = farm({ time: 0 }), t = at(g, 'appletree');
  expect(short(actionsAt(g, t))).toEqual(['pick later']);
  g.time = 610;
  expect(short(actionsAt(g, t))).toEqual(['pick']);
  workAt(g, t, null);
  expect(short(actionsAt(g, t))).toEqual(['pick soon']);
});

it('the stall is filled, emptied of coins, and grants wishes', () => {
  const g = farm(), t = newThing(99, 'stall', 20, 17), s = t.shop!;
  g.things.push(t);
  expect(short(actionsAt(g, t))).toEqual(['stock noShelves', 'choose']);
  s.shelves = ['egg'];
  expect(short(actionsAt(g, t))).toEqual(['stock noGoods', 'choose']);
  g.stock.egg = 10; s.box = 12;
  expect(actionsAt(g, t)[0]).toEqual({ id: 'stock', target: 99, coins: 12, uses: { egg: 10 } });
  g.stock.egg = 0;
  expect(short(actionsAt(g, t))).toEqual(['coins', 'choose']);
  s.box = 0; s.goods.egg = 30;
  expect(short(actionsAt(g, t))).toEqual(['stock counterFull', 'choose']);
  s.wish = { good: 'egg', amount: 6, coins: 90, packed: false };
  expect(short(actionsAt(g, t))[2]).toBe('grant egg wishFew');
  g.stock.egg = 6;
  expect(suggested(actionsAt(g, t), 'wheat')?.id).toBe('grant');
});

it('the mill offers its flour and to grind more, and says why not', () => {
  const g = farm(), t = newThing(99, 'mill', 20, 17), m = t.mill!;
  g.things.push(t);
  expect(short(actionsAt(g, t))).toEqual(['flour flour noFlour', 'grind flour millWheat']);
  g.stock.wheat = 3;
  expect(short(actionsAt(g, t))[1]).toBe('grind flour kept');
  g.stock.wheat = 30;
  expect(actionsAt(g, t)[1]).toEqual({ id: 'grind', target: 99, good: 'flour', amount: 20, most: 20, uses: { wheat: 20 } });
  expect(suggested(actionsAt(g, t), 'wheat')?.id).toBe('grind');
  // A girl who is on her way to fetch can take wheat along.
  expect(short(actionsAt(g, t, () => ['stock']))[1]).toBe('grind flour');
  m.wheat = 100;
  expect(short(actionsAt(g, t))).toEqual(['flour flour grinding', 'grind flour millFull']);
  m.flour = 8;
  expect(suggested(actionsAt(g, t), 'wheat')).toMatchObject({ id: 'flour', amount: 8 });
  g.stock.flour = capacity(g); m.wheat = 0;
  expect(short(actionsAt(g, t))).toEqual(['flour flour full', 'grind flour full']);
});

it('everything a girl can be sent to has a sign, and every reason has a text', () => {
  const kinds = settled().things.map((t) => t.kind).filter((kind) => hasSign(newThing(1, kind, 0, 0)));
  expect([...new Set(kinds)].sort()).toEqual(['appletree', 'henhouse', 'plot', 'trough']);
  for (const text of Object.values(sv.sign.why)) expect(text.length).toBeLessThan(22);
});

test('the sign stays on the screen, away from the finger and off the stock display, wherever the thing is', () => {
  const view = { x0: 0, y0: 72, x1: 1280, y1: 800 }, stock = { x0: 18, y0: 86, x1: 520, y1: 160 };
  for (let rows = 1; rows <= 5; rows++) for (const [w, h] of [[96, 96], [48, 110], [150, 170], [290, 260]]) for (let x = -40; x < 1300; x += 60) for (let y = -40; y < 820; y += 40) for (const sides of [undefined, ['above', 'below', 'right', 'left'] as const]) {
    const thing = { x0: x, y0: y, x1: x + w, y1: y + h }, tap = { x: x + w / 2, y: y + h * 0.7 }, size = { w: 240, h: rows * 47 + 3 };
    // Nobody can tap the farm through the bars at the top.
    if (tap.x < 0 || tap.x > 1280 || tap.y < 72 || tap.y > 800 || (tap.x < 540 && tap.y < 180)) continue;
    const s = signSpot(size, thing, tap, view, [stock], sides && [...sides]), where = `${rows} at ${x},${y} size ${w}x${h}`;
    expect(s.x >= 0 && s.x + size.w <= 1280 && s.y >= 72 && s.y + size.h <= 800, where).toBe(true);
    expect(s.x > tap.x + 20 || s.x + size.w < tap.x - 20 || s.y > tap.y + 20 || s.y + size.h < tap.y - 20, `${where} under the finger`).toBe(true);
    expect(s.x >= stock.x1 || s.y >= stock.y1, `${where} over the stock`).toBe(true);
  }
});
