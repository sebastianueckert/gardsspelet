import { describe, expect, it, test } from 'vitest';
import { actionsAt, hasRing, suggested, type Action } from '../src/core/actions';
import { capacity, workAt } from '../src/core/rules';
import { newAnimal, newGame, newThing, type GameState, type Thing } from '../src/core/state';
import { START } from '../src/data/balance';
import { sv } from '../src/data/sv';
import { BUTTON, ringSpots } from '../src/ui/ring';

const farm = (more: Partial<GameState> = {}) => Object.assign(newGame(), { time: 300, flags: { sown: true }, made: { wheat: 60 }, ...more });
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
    const g = newGame();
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
  s.wish = { good: 'egg', amount: 6, coins: 90 };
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

it('everything a girl can be sent to has a ring, and every reason has a text', () => {
  const kinds = START.things.map((t) => t.kind).filter((kind) => hasRing(newThing(1, kind, 0, 0)));
  expect([...new Set(kinds)].sort()).toEqual(['appletree', 'henhouse', 'plot', 'trough']);
  for (const text of Object.values(sv.ring.why)) expect(text.length).toBeLessThan(22);
});

test('the buttons stay on the screen, apart from each other and away from the finger, wherever the thing is', () => {
  const view = { x0: 0, y0: 72, x1: 1280, y1: 800 };
  for (let n = 1; n <= 8; n++) for (const [w, h] of [[96, 96], [48, 110], [150, 170], [290, 260]]) for (let x = -40; x < 1300; x += n > 3 ? 110 : 60) for (let y = -40; y < 820; y += n > 3 ? 70 : 40) {
    const thing = { x0: x, y0: y, x1: x + w, y1: y + h }, tap = { x: x + w / 2, y: y + h * 0.7 };
    if (tap.x < 0 || tap.x > 1280 || tap.y < 0 || tap.y > 800) continue;
    const spots = ringSpots(n, thing, tap, view), where = `${n} at ${x},${y} size ${w}x${h}`;
    for (const [i, s] of spots.entries()) {
      expect(s.x - BUTTON.w / 2 >= 0 && s.x + BUTTON.w / 2 <= 1280 && s.y - BUTTON.h / 2 >= 72 && s.y + BUTTON.h / 2 <= 800, where).toBe(true);
      expect(Math.abs(s.x - tap.x) > BUTTON.w / 2 + 20 || Math.abs(s.y - tap.y) > BUTTON.h / 2 + 20, `${where} under the finger`).toBe(true);
      for (const q of spots.slice(i + 1)) expect(Math.abs(s.x - q.x) >= BUTTON.w || Math.abs(s.y - q.y) >= BUTTON.h, where).toBe(true);
    }
  }
});

test('many buttons stand in a tight circle round a house in the open, and never spread out along the screen', () => {
  const view = { x0: 0, y0: 72, x1: 1280, y1: 800 }, size = (spots: { x: number; y: number }[], k: 'x' | 'y') => Math.max(...spots.map((s) => s[k])) - Math.min(...spots.map((s) => s[k])) + (k === 'x' ? BUTTON.w : BUTTON.h);
  for (let n = 4; n <= 8; n++) {
    const house = { x0: 540, y0: 330, x1: 732, y1: 530 }, spots = ringSpots(n, house, { x: 636, y: 430 }, view);
    expect(Math.max(size(spots, 'x'), size(spots, 'y')), `${n}`).toBeLessThan(570);
    // On all sides of it.
    expect(spots.some((s) => s.x < 580) && spots.some((s) => s.x > 690) && spots.some((s) => s.y < 380) && spots.some((s) => s.y > 480)).toBe(true);
    for (let x = 0; x < 1280; x += 80) for (let y = 80; y < 800; y += 60) {
      const at = ringSpots(n, { x0: x - 96, y0: y - 100, x1: x + 96, y1: y + 100 }, { x, y }, view);
      expect(size(at, 'x') + size(at, 'y'), `${n} at ${x},${y}`).toBeLessThan(1250);
    }
  }
});
