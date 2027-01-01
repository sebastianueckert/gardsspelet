import { addTrough } from '../core/rules';
import { newGame, type GameState } from '../core/state';

/**
 * The girls must never lose progress. How to change what is saved:
 *  1. Raise SAVE_VERSION and add a step MIGRATIONS[old] that turns an old save into the next version.
 *  2. Put a real save of the old version in tests/saves/. Those files are never deleted.
 *  3. Never change a step that has been released.
 */
export const SAVE_VERSION = 24;

type Raw = Record<string, any>;
export const MIGRATIONS: Record<number, (state: Raw) => Raw> = {
  // Apple trees remember when they were picked.
  1: (s) => ({ ...s, things: s.things.map((t: Raw) => (t.kind === 'appletree' ? { ...t, picked: null } : t)) }),
  // Two girls instead of one farmer. The one who was chosen keeps her place and the other one joins her there.
  2: ({ farmer, ...s }) => {
    const at = { x: farmer?.x ?? 15, y: farmer?.y ?? 10 }, first = farmer?.look === 'b' ? 'b' : 'a';
    return { ...s, farmers: [{ ...at, look: first }, { ...at, look: first === 'a' ? 'b' : 'a' }] };
  },
  // Houses can be improved in steps. All of them start at the first one.
  3: (s) => ({ ...s, things: s.things.map((t: Raw) => (['henhouse', 'barn'].includes(t.kind) ? { ...t, level: 1, building: null } : t)) }),
  // Hens can sit on eggs and have chicks. All the hens there are were bought and are full grown.
  4: (s) => ({
    ...s, broodIn: 40,
    animals: s.animals.map((a: Raw) => ({ ...a, broody: false, brood: null, hatched: 0, grow: null, mother: null })),
  }),
  // Neighbours buy at the stall, and it can grow into a farm shop. A stall that is there already is the first step.
  5: (s) => ({
    ...s,
    things: s.things.map((t: Raw) => (t.kind === 'stall' ? { ...t, level: 1, building: null, shop: { shelves: [], goods: {}, box: 0, next: 15, wish: null } } : t)),
  }),
  // The girls can choose something in the catalogue to save up for.
  6: (s) => ({ ...s, savingFor: null }),
  // Hens eat from a trough and go on laying by themselves. Eggs that are ready wait to be fetched. See addTrough for the trough.
  7: (s) => ({ ...s, animals: s.animals.map((a: Raw) => (a.left === 0 ? { ...a, left: null, waiting: 1 } : { ...a, waiting: 0 })) }),
  // The mill came. No older farm has one, but an older game must not open a farm that does.
  8: (s) => s,
  // The bakehouse came, the same way as the mill.
  9: (s) => s,
  // Sheep came, and with a ram there are lambs in spring.
  10: (s) => ({ ...s, lambs: { year: 0, left: 40 } }),
  // Cows came, and they have calves in spring.
  11: (s) => ({ ...s, calves: { year: 0, left: 90 } }),
  // Small setbacks came. All animals are healthy, and the season that is going on stays as it was.
  12: (s) => ({ ...s, trouble: { kind: null, wait: 0, busy: false }, animals: s.animals.map((a: Raw) => ({ ...a, ill: null })) }),
  // Aphids and storms came. No older farm has any, but an older game must not open a farm that does.
  13: (s) => s,
  // The fox came, and the same is true for the board it works loose.
  14: (s) => s,
  // The girls choose how much of a good always stays at home, and how much goes into the mill and the oven. Nothing is chosen yet.
  15: (s) => ({ ...s, keep: {} }),
  // Those choices are gone again: every tap uses the same amount.
  16: ({ keep, ...s }) => ({ ...s, things: s.things.map(({ portion, ...t }: Raw) => t) }),
  // The harvester and the feeder came. The harvester remembers which field it is on.
  17: (s) => ({ ...s, harvester: { field: null, left: 0, x: 0, y: 0 } }),
  // Decorations can be bought, also the maypole and the Christmas tree. A farm that has already had them keeps them as a gift.
  // They come out by themselves on their days, near this square if it is taken.
  18: (s) => {
    const had = [['maypole', 405], ['christmastree', 960]].filter(([, since]) => s.time >= since).map(([kind]) => kind as string);
    return {
      ...s, nextId: s.nextId + had.length, bought: { ...s.bought, ...Object.fromEntries(had.map((kind) => [kind, 1])) },
      things: [...s.things, ...had.map((kind, i) => ({ id: s.nextId + i, kind, x: 9, y: 14, away: true }))],
    };
  },
  // New farms begin without a henhouse, and the girls build it. Every older farm has one already, so it is not sold again.
  19: (s) => (s.things.some((t: Raw) => t.kind === 'henhouse') ? { ...s, bought: { ...s.bought, henhouse: 1 } } : s),
  // The cat can be bought and has a name. She already lived on every older farm, so she stays there as a gift.
  20: (s) => ({
    ...s, nextId: s.nextId + 1,
    animals: [...s.animals, { id: s.nextId, kind: 'cat', colour: 'cat', name: '', trust: 0, petRest: 0, left: null, waiting: 0, collected: 0, broody: false, brood: null, hatched: 0, grow: null, mother: null, ill: null }],
  }),
  // The apple trees from the catalogue give apples too, and remember when they were picked.
  21: (s) => ({ ...s, things: s.things.map((t: Raw) => (t.kind === 'orchardtree' ? { ...t, picked: null } : t)) }),
  // The horse can have a name and hearts. It has pulled the cart all along.
  22: (s) => ({
    ...s,
    horse: { id: 0, kind: 'horse', colour: 'horse', name: '', trust: 0, petRest: 0, left: null, waiting: 0, collected: 0, broody: false, brood: null, hatched: 0, grow: null, mother: null, ill: null },
  }),
  // A girl carries what a neighbour wished for to the stall. It is in her basket until they meet.
  23: (s) => ({ ...s, things: s.things.map((t: Raw) => (t.shop?.wish ? { ...t, shop: { ...t.shop, wish: { ...t.shop.wish, packed: false } } } : t)) }),
};

export function upgrade(state: Raw, from: number, to = SAVE_VERSION, steps = MIGRATIONS): Raw {
  let s = structuredClone(state);
  for (let v = from; v < to; v++) {
    const step = steps[v];
    if (!step) throw new Error(`No upgrade from save version ${v}`);
    s = step(s);
  }
  return s;
}

/** Fills in fields that are missing, and keeps everything it does not know about. */
export function complete(s: Raw): GameState {
  if (typeof s.time !== 'number' || typeof s.coins !== 'number' || !Array.isArray(s.things)) throw new Error('Not a farm');
  const g = { ...newGame(), ...s } as GameState;
  // Farms from the time before the trough. It depends on what stands where, so it is not a step in MIGRATIONS.
  addTrough(g);
  return g;
}
