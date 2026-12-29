import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { newAnimal, newGame, type Animal, type GameState } from '../src/core/state';
import { buy, clutch, freePlaces, jobAt, letSit, living, pet, shopStatus, tick, toFetch, troughOf, workHome, works } from '../src/core/rules';
import { BROOD, HATCH_COLOURS, HEN_COLOURS, MIX, SEASON_SECONDS } from '../src/data/balance';
import { care } from './helpers';

const home = (g: GameState) => g.things.find((t) => t.kind === 'henhouse')!;
/** A farm in the spring of year 2. */
function farm(hens: number, cock = true): GameState {
  const g = Object.assign(newGame(), { coins: 9999, time: SEASON_SECONDS * 4, made: { wheat: 99, egg: 99 }, stock: { wheat: 40 } });
  for (let i = 0; i < hens; i++) buy(g, 'hen');
  if (cock) buy(g, 'cock');
  return g;
}
const run = (g: GameState, seconds: number) => Array.from({ length: seconds }, () => tick(g, 1)).flat();
const asking = (g: GameState) => g.animals.find((a) => a.broody);
const chicks = (g: GameState) => g.animals.filter((a) => a.grow !== null);
/** Goes on until eggs have hatched. */
function hatch(g: GameState): Animal {
  run(g, BROOD.first);
  const hen = asking(g)!;
  expect(letSit(g, hen.id, true)).toBe(true);
  run(g, BROOD.seconds);
  return hen;
}

describe('the cock', () => {
  it('is cheap, comes when the hens have laid some eggs, and there is only one', () => {
    const g = Object.assign(newGame(), { coins: 9999 });
    expect(shopStatus(g, 'cock')).toBe('later');
    g.time = SEASON_SECONDS;
    expect(shopStatus(g, 'cock')).toBe('locked');
    g.made.egg = 10;
    expect(buy(g, 'cock')).toMatchObject({ kind: 'cock' });
    expect(shopStatus(g, 'cock')).toBe('soldout');
  });
  it('takes no place from the hens and can come to a full house', () => {
    const g = farm(4);
    expect(g.animals).toHaveLength(5);
    expect([living(g, 'henhouse'), freePlaces(g, 'henhouse')]).toEqual([4, 0]);
  });
  it('is not petted, fed or collected from', () => {
    const g = farm(0), cock = g.animals[0];
    expect(pet(g, cock.id)).toBe(false);
    expect(cock.trust).toBe(0);
    expect(toFetch(g, 'henhouse')).toBe(false);
    expect([...workHome(g, home(g).id), ...care(g)]).toEqual([]);
    expect(g.stock.wheat).toBe(40);
  });
});

describe('a hen who would like to sit', () => {
  it('needs a cock', () => {
    const g = farm(2, false);
    expect(run(g, 900).some((e) => e.type === 'broody')).toBe(false);
  });
  it('asks once and waits for the answer as long as it takes, and lays meanwhile', () => {
    const g = farm(2);
    care(g);
    expect(run(g, 900).filter((e) => e.type === 'broody')).toHaveLength(1);
    expect(works(asking(g)!)).toBe(true);
    care(g);
    // Two hens, and two rounds of two eggs have room in the straw.
    expect(g.stock.egg).toBe(8);
    expect(asking(g)).toBeDefined();
  });
  it('is not asked for again at once after a no', () => {
    const g = farm(2);
    run(g, BROOD.first);
    expect(letSit(g, asking(g)!.id, false)).toBe(true);
    run(g, BROOD.rest - 1);
    expect(asking(g)).toBeUndefined();
    run(g, 2);
    expect(asking(g)).toBeDefined();
  });
  it('is the one who trusts the girls most, and then it is the turn of another one', () => {
    const g = farm(3);
    home(g).level = 3;
    g.animals[1].trust = 30;
    const first = hatch(g);
    expect(first).toBe(g.animals[1]);
    run(g, BROOD.rest);
    expect(asking(g)).toBeDefined();
    expect(asking(g)).not.toBe(first);
  });
  it('comes when there is room again if the henhouse is full', () => {
    const g = farm(4);
    expect(run(g, 200)).toEqual([]);
    home(g).level = 2;
    run(g, BROOD.first);
    expect(asking(g)).toBeDefined();
    while (buy(g, 'hen'));
    const { id } = asking(g)!;
    expect(letSit(g, id, true)).toBe(false);
    run(g, 1);
    expect(asking(g)).toBeUndefined();
  });
  it('comes mostly in spring', () => {
    const g = farm(1), asked = [0, 0, 0, 0];
    home(g).level = 3;
    hatch(g);
    // Seven more years, and every wish gets a no.
    g.time = SEASON_SECONDS * 8;
    for (let i = 0; i < SEASON_SECONDS * 28; i++) {
      const season = Math.floor(g.time / SEASON_SECONDS) % 4;
      for (const e of tick(g, 1)) if (e.type === 'broody') { asked[season]++; letSit(g, e.animal, false); }
    }
    expect(asked[0]).toBeGreaterThan(asked[1] + asked[2] + asked[3]);
    expect(asked[1]).toBeGreaterThan(0);
    expect(asked[3]).toBe(0);
  });
});

describe('sitting', () => {
  it('keeps the places for the chicks, and she neither eats nor lays', () => {
    const g = farm(2);
    run(g, BROOD.first);
    const hen = asking(g)!, other = g.animals.find((a) => a.kind === 'hen' && a !== hen)!;
    letSit(g, hen.id, true);
    expect(hen.brood!.eggs).toBe(2);
    expect(shopStatus(g, 'hen')).toBe('full');
    care(g);
    // Food for four rounds, for the one who does not sit.
    expect(troughOf(g)!.feed).toBe(8);
    expect([hen.left, other.left]).toEqual([null, 100]);
    expect(toFetch(g, 'henhouse')).toBe(false);
    expect(jobAt(g, home(g))).toBeNull();
  });
  it('gives chicks that cost nothing and never more than there is room for', () => {
    for (const [hens, want] of [[1, 3], [2, 2], [3, 1]]) {
      const g = farm(hens), coins = g.coins, wheat = g.stock.wheat, hen = hatch(g);
      expect(chicks(g)).toHaveLength(want);
      expect(chicks(g).every((c) => c.mother === hen.id)).toBe(true);
      expect([g.coins, g.stock.wheat, living(g, 'henhouse'), clutch(g)]).toEqual([coins, wheat, 4, 0]);
      expect(new Set(g.animals.map((a) => a.id)).size).toBe(g.animals.length);
    }
  });
});

describe('chicks', () => {
  it('can be petted and keep name and trust when they are hens', () => {
    const g = farm(1);
    hatch(g);
    const c = chicks(g)[0];
    c.name = 'Pip';
    expect(pet(g, c.id)).toBe(true);
    expect(works(c)).toBe(false);
    const events = run(g, BROOD.growing + 1);
    expect(events.filter((e) => e.type === 'grown')).toHaveLength(1);
    expect(c).toMatchObject({ kind: 'hen', name: 'Pip', trust: 5, grow: null });
    expect(works(c)).toBe(true);
  });
  it('join the round of the others when they are grown', () => {
    const g = farm(1), hen = g.animals[0];
    hatch(g);
    run(g, BROOD.growing - 30);
    care(g);
    run(g, 31);
    for (const a of g.animals.filter(works)) expect(a.left).toBe(hen.left);
  });
  it('have the mixed look or that of the mother', () => {
    const g = farm(1), hen = hatch(g);
    expect(chicks(g).map((c) => c.colour)).toEqual([MIX[hen.colour], hen.colour, MIX[hen.colour]]);
  });
  it('have looks with pictures, whoever the mother is', () => {
    const { frames, anims } = JSON.parse(readFileSync('public/art/animals.json', 'utf8'));
    const all = [...HEN_COLOURS, ...HATCH_COLOURS];
    expect(Object.keys(MIX).sort()).toEqual([...all].sort());
    for (const look of Object.values(MIX)) expect(HATCH_COLOURS).toContain(look);
    for (const c of all) for (const act of ['idle', 'walk', 'peck', 'sit', 'close.idle', 'close.happy', 'young.idle', 'young.walk', 'young.peck']) expect(anims).toHaveProperty([`hen.${c}.${act}`]);
    for (const d of ['yellow', 'brown', 'dark', 'grey']) for (const act of ['idle', 'walk', 'close.idle', 'close.happy']) expect(anims).toHaveProperty([`chick.${d}.${act}`]);
    for (const act of ['idle', 'walk', 'peck', 'flap', 'close.idle', 'close.flap']) expect(anims).toHaveProperty([`cock.${act}`]);
    for (const f of ['nest.eggs', 'icon.nest', 'nest.front', 'cock.shadow', 'hen.shadow', 'young.shadow', 'chick.shadow', 'cock.close']) expect(frames).toHaveProperty([f]);
  });
});

it('nothing gets lost when the mother is gone', () => {
  const g = farm(1), hen = hatch(g);
  g.animals = g.animals.filter((a) => a !== hen);
  run(g, BROOD.growing + 1);
  expect(g.animals.filter(works)).toHaveLength(3);
  expect(newAnimal(1, 'hen', 'white')).toMatchObject({ grow: null, brood: null });
});
