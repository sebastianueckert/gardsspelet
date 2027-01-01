import { ANIMALS, bearsApples, BROOD, CALVES, FIRST_NEIGHBOUR, HOUSES, LAMBS, MILL, OVEN, START } from '../data/balance';

/** Saved as is. Changing its shape means a new SAVE_VERSION and a migration in src/save/migrations.ts. */
export interface Thing {
  id: number;
  kind: string;
  x: number;
  y: number;
  /** Only plots. */
  crop?: {
    kind: string; left: number; total: number; watered: boolean;
    /** Seconds it has been thirsty in a dry spell. From DRY.patience on it is withered. */
    dry?: number;
    /** Seconds since aphids came. From PESTS.patience on it is nibbled. Missing = no aphids. */
    pests?: number;
  } | null;
  /** Only plots: watered in the dry spell that is going on, so what is sown next is not thirsty either. */
  wet?: true;
  /** Only plots: what is sown next. On a bare one that is what grew there before, or what a girl is on her way to sow. While something grows, missing = the same again. */
  next?: string;
  /** Only apple trees: the time when they were last picked, null = never. */
  picked?: number | null;
  /** Only houses that can be improved: the step in HOUSES, from 1. While it is being built, this is already the new one. */
  level?: number;
  /** Only houses that can be improved: seconds until the new step is ready, null = nothing is being built. */
  building?: number | null;
  /** Only houses: the storm has made a hole in the roof. */
  damaged?: true;
  /** Only the henhouse: the fox has worked a board loose, and the hens are scared. */
  loose?: true;
  /** Only festive things, see DECOR: put away until their days come, so nothing stands on this square now. */
  away?: true;
  /** Only the trough: how much wheat lies in it. */
  feed?: number;
  /** Only the stall. */
  shop?: Shop;
  /** Only the mill: the wheat that is not ground yet, the flour that is ready, and seconds until the next flour. */
  mill?: { wheat: number; flour: number; left: number };
  /** Only houses of animals that graze: the winter food in the manger, and seconds until the next meal, 0 = they are hungry. */
  manger?: { feed: number; left: number };
  /** Only the bakehouse: the recipe the girls have chosen, what is in the oven, how many wait to be baked, how many are ready, and seconds until the next one. */
  oven?: { choice: string; kind: string; dough: number; ready: number; left: number };
}
export interface Shop {
  /** The kinds of goods the girls have chosen to sell here. */
  shelves: string[];
  /** What lies on the counter now. */
  goods: Record<string, number>;
  /** Coins in the honesty box. */
  box: number;
  /** Seconds until the next neighbour comes. */
  next: number;
  /** Something special a neighbour would like to have. It waits as long as it takes. `packed`: a girl has it in her basket, and it is no longer in the storage. */
  wish: { good: string; amount: number; coins: number; packed: boolean } | null;
}
export interface Animal {
  id: number;
  kind: string;
  colour: string;
  name: string;
  /** Trust points. They never fall. */
  trust: number;
  /** Seconds until petting counts again. */
  petRest: number;
  /** Seconds left until the next product is ready. Null = hungry, but only for those who eat from the trough. 0 = no room for more until it is fetched. */
  left: number | null;
  /** Rounds of the product that are ready and wait to be fetched. */
  waiting: number;
  collected: number;
  /** She would like to sit on her eggs, and waits for an answer. */
  broody: boolean;
  /** Seconds until the eggs she sits on hatch, and how many there are. null = she does not sit. */
  brood: { left: number; eggs: number } | null;
  /** How many times she has hatched chicks. */
  hatched: number;
  /** Seconds until a chick is a hen. null = full grown. */
  grow: number | null;
  /** The id of the hen that hatched it, null when it was bought. */
  mother: number | null;
  /** Poorly: has it had its medicine, and seconds of rest until it is well. That time only runs after the medicine. null = healthy. */
  ill: { cared: boolean; left: number } | null;
}
/** One of the two girls: the square she stands on, and her pictures (`farmer.<look>`). */
export interface FarmerState { x: number; y: number; look: string }
export interface GameState {
  time: number;
  coins: number;
  nextId: number;
  things: Thing[];
  animals: Animal[];
  /** The horse that pulls the cart. It has always been there and is never sold, so it is not one of `animals`. */
  horse: Animal;
  stock: Record<string, number>;
  /** Everything ever produced. Unlocks look at this. */
  made: Record<string, number>;
  bought: Record<string, number>;
  earned: number;
  /** Shop items the girls have already seen, so new ones can be marked. */
  seen: string[];
  /** What the girls save up for: the id of a card in the catalogue, see src/core/catalogue.ts. */
  savingFor: string | null;
  cart: { left: number; coins: number } | null;
  farmers: FarmerState[];
  /** Seconds until the next hen would like to sit. Only runs with a cock on the farm, see BROOD. */
  broodIn: number;
  /** The last year in which lambs were born, and seconds of spring until the next ones come, see LAMBS. */
  lambs: { year: number; left: number };
  /** The same for the calves, see CALVES. */
  calves: { year: number; left: number };
  /** The setback of this season, see TROUBLE: its kind, or null for none, and seconds until it comes. `busy` means that something from before still waited when the season began. */
  trouble: { kind: string | null; wait: number; busy: boolean };
  /** The harvester: the field it is working on, or null when it rests, seconds until that one is done, and where it was before. */
  harvester: { field: number | null; left: number; x: number; y: number };
  flags: Record<string, boolean>;
}

/** A new thing with everything its kind needs. */
export function newThing(id: number, kind: string, x: number, y: number): Thing {
  const t: Thing = { id, kind, x, y };
  if (kind === 'plot') t.crop = null;
  if (bearsApples(kind)) t.picked = null;
  if (HOUSES[kind]) { t.level = 1; t.building = null; }
  if (kind === 'trough') t.feed = 0;
  if (kind === 'stall') t.shop = { shelves: [], goods: {}, box: 0, next: FIRST_NEIGHBOUR, wish: null };
  if (Object.values(ANIMALS).some((k) => k.grazes && k.home === kind)) t.manger = { feed: 0, left: 0 };
  if (kind === 'mill') t.mill = { wheat: 0, flour: 0, left: MILL.seconds };
  if (kind === 'bakery') t.oven = { choice: 'bread', kind: 'bread', dough: 0, ready: 0, left: OVEN.seconds };
  return t;
}

export function newAnimal(id: number, kind: string, colour: string): Animal {
  return {
    id, kind, colour, name: '', trust: 0, petRest: 0, left: null, waiting: 0, collected: 0,
    broody: false, brood: null, hatched: 0, grow: null, mother: null, ill: null,
  };
}

/** Things and animals count from 1, so this id is free on every farm. */
export const HORSE_ID = 0;

export function newGame(): GameState {
  let nextId = 1;
  return {
    time: 0,
    coins: START.coins,
    things: START.things.map((t) => newThing(nextId++, t.kind, t.x, t.y)),
    animals: [],
    horse: newAnimal(HORSE_ID, 'horse', 'horse'),
    stock: {}, made: {}, bought: {}, earned: 0, seen: [], savingFor: null,
    cart: null,
    farmers: START.farmers.map((f) => ({ ...f })),
    broodIn: BROOD.first,
    lambs: { year: 0, left: LAMBS.after },
    calves: { year: 0, left: CALVES.after },
    trouble: { kind: null, wait: 0, busy: false },
    harvester: { field: null, left: 0, x: 0, y: 0 },
    flags: {},
    nextId,
  };
}
