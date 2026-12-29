import {
  ANIMALS, ANIMAL_PRICES, APPLES, BROOD, CART_SECONDS, CROPS, DRY, FIELD_JOIN, FIRST_CROP_SECONDS, FULL_TRUST_BONUS_EVERY, FULL_WINTER_FROM_YEAR, GOODS, GROWTH,
  HARVEST_EXTRA, HEN_COLOURS, homeOf, HOUSES, INDOOR_WORK, KEEP_FEED_ROUNDS, MARKETS, MAX_TRUST, MIX, NEARLY_FULL, PET_REST, ROUND_JOIN,
  SALES, SEASONS, SEASON_SECONDS, SEED_DRILL, SEED_KEPT, SHOP, STALL_CALLS, STORAGE_BASE, TRUST_FEED, TRUST_PER_HEART, TRUST_PET, WATER_BONUS, WINTER_PET, WISHES,
  type HouseStep, type Sales, type Season,
} from '../data/balance';
import { hasLand, placeProblem, sizeOf, standing } from './grid';
import { newAnimal, newThing, type Animal, type GameState, type Thing } from './state';

/** Things worth showing on the screen. The rules never draw anything themselves. */
export type GameEvent =
  | { type: 'gain'; good: string; amount: number; thing: number }
  /** Goods came into the storage from this thing, or went out to it when `amount` is below 0. Every change of the stock has one. */
  | { type: 'stock'; good: string; amount: number; thing: number }
  | { type: 'watered'; thing: number }
  /** `seed` is where the seed came from, `drill` means that the seed drill did it. */
  | { type: 'sown'; thing: number; crop: string; seed: SeedFrom; drill: boolean }
  /** Not enough coins for the seed, so the field stays bare. */
  | { type: 'noseed'; crop: string }
  | { type: 'fed'; thing: number; amount: number }
  | { type: 'full'; good: string }
  /** A hen with five hearts has laid her extra egg. `first` is the very first one on the farm. */
  | { type: 'golden'; animal: number; thing: number; first: boolean }
  /** Feeding has given her one more heart. */
  | { type: 'heart'; animal: number }
  | { type: 'hungry' }
  /** `thing` is where they come from: the cart or the stall. */
  | { type: 'coins'; amount: number; thing: number }
  /** A girl has put goods out at the stall. */
  | { type: 'stocked'; thing: number; good: string; amount: number }
  /** A neighbour has been at the stall. Without goods they just wave. */
  | { type: 'bought'; thing: number; good: string; amount: number; coins: number }
  | { type: 'waved'; thing: number }
  | { type: 'wish'; thing: number; good: string; amount: number }
  /** An improved house is ready. */
  | { type: 'built'; thing: number }
  | { type: 'season'; season: Season; year: number }
  /** A hen would like to sit on her eggs. */
  | { type: 'broody'; animal: number }
  | { type: 'hatched'; animal: number; chicks: number[] }
  /** Chicks have become hens. */
  | { type: 'grown'; animals: number[] }
  /** Good days at the market or dry weather begin, null = they are over. */
  | { type: 'days'; days: string | null };

/** Seed from the own harvest, bought, or given by the neighbour. */
export type SeedFrom = 'own' | 'bought' | 'gift';

const add = (r: Record<string, number>, k: string, n: number) => { r[k] = (r[k] ?? 0) + n; };

/** Moves goods into the storage, or out of it. A change of the stock without this event is not seen on the screen. */
const store = (g: GameState, good: string, amount: number, thing: number): GameEvent => {
  add(g.stock, good, amount);
  return { type: 'stock', good, amount, thing };
};

export const seasonIndex = (g: GameState) => Math.floor(g.time / SEASON_SECONDS);
export const calendar = (g: GameState) => {
  const i = seasonIndex(g);
  return { season: SEASONS[i % 4], year: Math.floor(i / 4) + 1, part: (g.time % SEASON_SECONDS) / SEASON_SECONDS };
};

/** What is going on right now: the id of a market in MARKETS, 'dry' or null. */
export function specialDays(g: GameState): string | null {
  const c = calendar(g);
  const now = (d: { season: Season; from: number; to: number }) => d.season === c.season && c.part >= d.from && c.part < d.to;
  for (const id in MARKETS) if (now(MARKETS[id])) return id;
  return now(DRY) && c.year % DRY.everyYears === 0 ? 'dry' : null;
}
/** What the village pays for a good today. */
export const price = (g: GameState, good: string): number => MARKETS[specialDays(g) ?? '']?.prices[good] ?? GOODS[good]?.price ?? 0;

/** Do the fields rest in the winter that is here, or in the next one? Settled when the snow comes, so nothing changes half way. */
export function winterRests(g: GameState): boolean {
  const c = calendar(g);
  if (c.season === 'winter') return !!g.flags.fullWinter;
  return c.year >= FULL_WINTER_FROM_YEAR && INDOOR_WORK.some((i) => has(g, i));
}
export const fieldsRest = (g: GameState) => calendar(g).season === 'winter' && winterRests(g);

/** How fast a plot grows now. 1 is the usual speed, 0 is waiting for spring. */
export function growth(g: GameState, crop: { kind: string; watered: boolean }): number {
  if (fieldsRest(g)) return 0;
  const speed = GROWTH[calendar(g).season];
  return (speed[crop.kind] ?? speed.all) * (specialDays(g) === 'dry' && !crop.watered ? DRY.growth : 1);
}

export const has = (g: GameState, item: string) => (g.bought[item] ?? 0) > 0;

/** The step of a house that is in use. While the next one is being built, that is still the old one. */
export const houseStep = (t: Thing): HouseStep | undefined => HOUSES[t.kind]?.[(t.level ?? 1) - (t.building ? 2 : 1)];
/** How many animals have a place in this kind of house. */
export const places = (g: GameState, home: string) => g.things.reduce((n, t) => n + (t.kind === home ? houseStep(t)?.room ?? 0 : 0), 0);
/** How many places are taken. Chicks have their own, and eggs in a nest keep one each, so that there is room when they hatch. */
export const living = (g: GameState, home: string) =>
  g.animals.reduce((n, a) => n + (ANIMALS[a.kind]?.home === home ? 1 + (a.brood?.eggs ?? 0) : 0), 0);
export const freePlaces = (g: GameState, home: string) => Math.max(0, places(g, home) - living(g, home));

/** Full grown, gives goods and does not sit on eggs: an animal that is fed and collected from. */
export const works = (a: Animal) => !!ANIMALS[a.kind] && a.grow === null && !a.brood;
/** Does a tap on the house give the girls something to do? */
export const needsCare = (g: GameState, home: string) => g.animals.some((a) => works(a) && ANIMALS[a.kind].home === home && (a.left === 0 || a.left === null));

export const capacity = (g: GameState) => places(g, 'barn') || STORAGE_BASE;
export const room = (g: GameState, good: string) => Math.max(0, capacity(g) - (g.stock[good] ?? 0));
/** Wheat for one meal for the animals and for the bare fields. */
const soonNeeded = (g: GameState, good: string) => mealOf(g, good)
  + (CROPS[good]?.ownSeed ?? 0) * Math.min(seedReserve(g), g.things.filter((t) => t.kind === 'plot' && !t.crop).length);
const mealOf = (g: GameState, good: string) => g.animals.reduce((n, a) => n + (works(a) && ANIMALS[a.kind].feed === good ? ANIMALS[a.kind].feedAmount : 0), 0);
/** What is worth knowing about the stock of a good: there is hardly any room for more, or too little for what comes next. */
export function stockNote(g: GameState, good: string): 'full' | 'nearly' | 'low' | null {
  const left = room(g, good);
  if (!left) return 'full';
  if (left <= capacity(g) * NEARLY_FULL) return 'nearly';
  return (g.stock[good] ?? 0) < soonNeeded(g, good) ? 'low' : null;
}
export const hearts = (a: Animal) => Math.min(MAX_TRUST, 1 + Math.floor(a.trust / TRUST_PER_HEART));
export const cropUnlocked = (g: GameState, crop: string) => !!CROPS[crop] && (!CROPS[crop].needs || has(g, CROPS[crop].needs!));

/** Moves the clock. Only called while the game is open. */
export function tick(g: GameState, dt: number, dice: () => number = Math.random): GameEvent[] {
  const ev: GameEvent[] = [];
  const before = seasonIndex(g), daysBefore = specialDays(g), restsNext = winterRests(g);
  g.time += dt;
  if (seasonIndex(g) !== before) {
    const c = calendar(g);
    if (c.season === 'winter') g.flags.fullWinter = restsNext;
    ev.push({ type: 'season', season: c.season, year: c.year });
  }
  const days = specialDays(g);
  if (days !== daysBefore) ev.push({ type: 'days', days });
  for (const t of g.things) if (t.crop && t.crop.left > 0) t.crop.left = Math.max(0, t.crop.left - dt * growth(g, t.crop));
  for (const a of g.animals) {
    if (a.left !== null && a.left > 0 && works(a)) a.left = Math.max(0, a.left - dt);
    if (a.petRest > 0) a.petRest = Math.max(0, a.petRest - dt);
  }
  ev.push(...family(g, dt));
  for (const t of g.things) if (t.building) {
    t.building = Math.max(0, t.building - dt) || null;
    if (!t.building) ev.push({ type: 'built', thing: t.id });
  }
  for (const t of g.things) if (t.shop) {
    t.shop.next -= dt;
    while (t.shop.next <= 0) {
      ev.push(...neighbour(g, t, dice));
      t.shop.next += salesOf(t).every;
    }
  }
  if (g.cart) {
    g.cart.left -= dt;
    if (g.cart.left <= 0) {
      const amount = g.cart.coins;
      g.cart = null;
      g.coins += amount;
      g.earned += amount;
      ev.push({ type: 'coins', amount, thing: g.things.find((t) => t.kind === 'cart')?.id ?? 0 });
    }
  }
  return ev;
}

const cock = (g: GameState) => g.animals.some((a) => a.kind === 'cock');
/** How many chicks a hen can have now. */
export const clutch = (g: GameState) => Math.min(BROOD.eggs, freePlaces(g, 'henhouse'));

/** Hens that would like to sit, eggs that hatch and chicks that grow. */
function family(g: GameState, dt: number): GameEvent[] {
  const ev: GameEvent[] = [], grown: Animal[] = [];
  for (const a of [...g.animals]) {
    if (a.grow !== null && (a.grow -= dt) <= 0) { a.grow = null; grown.push(a); }
    if (a.brood && (a.brood.left -= dt) <= 0) {
      const chicks = Array.from({ length: a.brood.eggs }, (_, i) => chickOf(g, a, i));
      a.brood = null;
      a.hatched++;
      a.left = roundLeft(g, a);
      g.broodIn = BROOD.rest;
      ev.push({ type: 'hatched', animal: a.id, chicks: chicks.map((c) => c.id) });
    }
  }
  if (grown.length) {
    // They have eaten with the others, so they give no extra work.
    for (const a of grown) a.left = roundLeft(g, a);
    ev.push({ type: 'grown', animals: grown.map((a) => a.id) });
  }

  const wish = g.animals.find((a) => a.broody);
  if (wish && (!clutch(g) || !cock(g))) wish.broody = false;
  if (wish?.broody || !cock(g) || !clutch(g) || g.animals.some((a) => a.brood)) return ev;
  // The very first wish comes soon in every season.
  g.broodIn -= dt * (g.animals.some((a) => a.hatched) ? BROOD.speed[calendar(g).season] : 1);
  if (g.broodIn > 0) return ev;
  // The one who has hatched the fewest times, and of them the one who trusts the girls most.
  const next = g.animals.filter((a) => a.kind === 'hen' && works(a)).sort((a, b) => a.hatched - b.hatched || b.trust - a.trust)[0];
  if (next) { next.broody = true; ev.push({ type: 'broody', animal: next.id }); }
  return ev;
}
/** Every other chick has the mixed colours, the others look like their mother. */
function chickOf(g: GameState, mother: Animal, i: number): Animal {
  const c = newAnimal(g.nextId++, mother.kind, i % 2 ? mother.colour : MIX[mother.colour] ?? mother.colour);
  c.grow = BROOD.growing;
  c.mother = mother.id;
  g.animals.push(c);
  return c;
}
/** The time that the others of its kind have left, null when they are hungry too. */
function roundLeft(g: GameState, a: Animal): number | null {
  const left = g.animals.filter((o) => o !== a && o.kind === a.kind && works(o)).map((o) => o.left ?? 0);
  return Math.max(0, ...left) || null;
}

/** The answer to a hen who would like to sit on her eggs. */
export function letSit(g: GameState, id: number, yes: boolean): boolean {
  const a = g.animals.find((x) => x.id === id);
  if (!a?.broody) return false;
  const eggs = clutch(g);
  if (yes && !eggs) return false;
  a.broody = false;
  if (yes) { a.brood = { left: BROOD.seconds, eggs }; a.left = null; }
  else g.broodIn = BROOD.rest;
  return true;
}

export const hasDrill = (g: GameState) => has(g, SEED_DRILL);
/** The whole first round of plots is quick and its seed is a gift, not just the first square. */
const firstRound = (g: GameState, crop: string) => !g.flags.sown || (crop === 'wheat' && !(g.made.wheat > 0));

/**
 * Where the seed for one more field would come from. Null means that it costs too much. That never happens with wheat:
 * the neighbour gives some to a farm that has neither wheat nor coins, so nobody can get stuck.
 */
export function seedFrom(g: GameState, crop: string): SeedFrom | null {
  const { ownSeed, seedCost, needs } = CROPS[crop];
  if (firstRound(g, crop)) return 'gift';
  if (ownSeed && (g.stock[crop] ?? 0) >= ownSeed) return 'own';
  if (g.coins >= seedCost) return 'bought';
  return needs ? null : 'gift';
}
/** The wheat to keep for sowing when everything is sold. */
export const seedReserve = (g: GameState) => Math.min(g.things.filter((t) => t.kind === 'plot').length, Math.floor(capacity(g) * SEED_KEPT));

/** How long a crop that is sown now needs. It follows the field that is ready at nearly the same time. */
function ripeTogether(g: GameState, crop: string): number {
  const { seconds } = CROPS[crop], speed = growth(g, { kind: crop, watered: false });
  if (!speed) return seconds;
  let best = seconds, d = FIELD_JOIN;
  for (const { crop: c } of g.things) {
    if (!c || c.left <= 0) continue;
    const wait = c.left / growth(g, c), off = Math.abs(wait - seconds / speed);
    if (off <= d) { d = off; best = wait * speed; }
  }
  return best;
}

function sow(g: GameState, plot: Thing, crop: string, drill: boolean): GameEvent[] {
  const seed = seedFrom(g, crop), first = firstRound(g, crop);
  if (!seed) return [{ type: 'noseed', crop }];
  const ev: GameEvent[] = seed === 'own' ? [store(g, crop, -CROPS[crop].ownSeed!, plot.id)] : [];
  if (seed === 'bought') g.coins -= CROPS[crop].seedCost;
  g.flags.sown = true;
  if (!first) g.flags.resown = true;
  const total = first ? FIRST_CROP_SECONDS : ripeTogether(g, crop);
  plot.crop = { kind: crop, left: total, total, watered: false };
  return [{ type: 'sown', thing: plot.id, crop, seed, drill }, ...ev];
}

/**
 * The farmer works on a plot: sows a bare one, waters a growing one, harvests a ripe one. After the harvest the soil is
 * bare, but the seed drill sows it at once. `seed` is the seed chosen by the girls, or null for "the same as before".
 */
export function workPlot(g: GameState, id: number, seed: string | null): GameEvent[] {
  const plot = g.things.find((t) => t.id === id && t.kind === 'plot');
  if (!plot) return [];
  const wish = seed && cropUnlocked(g, seed) ? seed : null;
  if (!plot.crop) return sow(g, plot, wish ?? 'wheat', false);
  const c = plot.crop;
  if (c.left > 0) {
    if (c.watered || fieldsRest(g)) return [];
    c.watered = true;
    c.left *= 1 - WATER_BONUS;
    return [{ type: 'watered', thing: id }];
  }
  const amount = CROPS[c.kind].yield + (HARVEST_EXTRA[calendar(g).season]?.[c.kind] ?? 0);
  if (room(g, c.kind) < amount) return [{ type: 'full', good: c.kind }];
  add(g.made, c.kind, amount);
  const ev: GameEvent[] = [{ type: 'gain', good: c.kind, amount, thing: id }, store(g, c.kind, amount, id)];
  plot.crop = null;
  if (hasDrill(g)) ev.push(...sow(g, plot, wish ?? c.kind, true));
  return ev;
}

/** What tapping a plot would do right now. Null means nothing to do. */
export function plotJob(g: GameState, plot: Thing): 'sow' | 'water' | 'harvest' | null {
  if (!plot.crop) return 'sow';
  if (plot.crop.left <= 0) return 'harvest';
  return plot.crop.watered || fieldsRest(g) ? null : 'water';
}

export const applesReady = (g: GameState, tree: Thing) =>
  calendar(g).season === APPLES.season && (tree.picked == null || g.time - tree.picked >= APPLES.seconds);

export function pickApples(g: GameState, id: number): GameEvent[] {
  const tree = g.things.find((t) => t.id === id && t.kind === 'appletree');
  if (!tree || !applesReady(g, tree)) return [];
  if (room(g, APPLES.good) < APPLES.yield) return [{ type: 'full', good: APPLES.good }];
  add(g.made, APPLES.good, APPLES.yield);
  tree.picked = g.time;
  return [{ type: 'gain', good: APPLES.good, amount: APPLES.yield, thing: id }, store(g, APPLES.good, APPLES.yield, id)];
}

/** What the farmer would do at a thing right now, null means nothing. */
export function jobAt(g: GameState, t: Thing): 'sow' | 'water' | 'harvest' | 'feed' | 'stock' | null {
  if (t.kind === 'plot') return plotJob(g, t);
  if (t.kind === 'appletree') return applesReady(g, t) ? 'harvest' : null;
  if (t.shop) return stallJob(g, t) ? 'stock' : null;
  return 'feed';
}
export function workAt(g: GameState, t: Thing, seed: string | null): GameEvent[] {
  if (t.kind === 'plot') return workPlot(g, t.id, seed);
  if (t.shop) return workStall(g, t.id);
  return t.kind === 'appletree' ? pickApples(g, t.id) : workHome(g, t.id);
}

/**
 * How long an animal that is fed now needs. If the others have eaten not long ago, it is ready together with them,
 * so that one tap is enough for all of them and not one for each.
 */
function joinRound(g: GameState, kind: string): number {
  const { seconds } = ANIMALS[kind];
  const others = Math.max(0, ...g.animals.filter((a) => a.kind === kind && works(a)).map((a) => a.left ?? 0));
  return others >= seconds * ROUND_JOIN ? others : seconds;
}

/** How much lies ready from an animal, with the extra one for five hearts. */
const laid = (a: Animal) => ANIMALS[a.kind].yield + (hearts(a) === MAX_TRUST && (a.collected + 1) % FULL_TRUST_BONUS_EVERY === 0 ? 1 : 0);

/** Collects from every animal of the house and feeds the hungry ones. */
export function workHome(g: GameState, id: number): GameEvent[] {
  const home = g.things.find((t) => t.id === id);
  if (!home) return [];
  const ev: GameEvent[] = [];
  const got: Record<string, number> = {}, eaten: Record<string, number> = {};
  const golden: number[] = [], closer: number[] = [];
  let fed = 0, hungry = false, full = '';
  for (const a of g.animals) {
    const k = ANIMALS[a.kind];
    if (!works(a) || k.home !== home.kind) continue;
    if (a.left === 0) {
      if (room(g, k.good) < k.yield) { full = k.good; continue; }
      const n = Math.min(room(g, k.good), laid(a));
      add(g.stock, k.good, n);
      add(g.made, k.good, n);
      add(got, k.good, n);
      if (n > k.yield) golden.push(a.id);
      a.collected++;
      a.left = null;
    }
    if (a.left === null) {
      if ((g.stock[k.feed] ?? 0) >= k.feedAmount) {
        g.stock[k.feed] -= k.feedAmount;
        add(eaten, k.feed, k.feedAmount);
        a.left = joinRound(g, a.kind);
        const before = hearts(a);
        a.trust += TRUST_FEED;
        if (hearts(a) > before) closer.push(a.id);
        fed++;
      } else hungry = true;
    }
  }
  for (const good in got) ev.push({ type: 'gain', good, amount: got[good], thing: id }, { type: 'stock', good, amount: got[good], thing: id });
  for (const good in eaten) ev.push({ type: 'stock', good, amount: -eaten[good], thing: id });
  if (fed) ev.push({ type: 'fed', thing: id, amount: fed });
  if (full) ev.push({ type: 'full', good: full });
  if (hungry) ev.push({ type: 'hungry' });
  for (const animal of golden) { ev.push({ type: 'golden', animal, thing: id, first: !g.flags.golden }); g.flags.golden = true; }
  for (const animal of closer) ev.push({ type: 'heart', animal });
  return ev;
}

export function pet(g: GameState, id: number): boolean {
  const a = g.animals.find((x) => x.id === id);
  // The cock will not have it.
  if (!a || !ANIMALS[a.kind] || a.petRest > 0) return false;
  a.trust += TRUST_PET * (calendar(g).season === 'winter' ? WINTER_PET : 1);
  a.petRest = PET_REST;
  return true;
}

export function rename(g: GameState, id: number, name: string): void {
  const a = g.animals.find((x) => x.id === id);
  if (a) a.name = name.trim().slice(0, 16);
}

/** A chick that still follows its mother. */
export const isSmall = (a: Animal) => a.grow !== null && a.grow > BROOD.growing * (1 - BROOD.chick);
/** Can this animal move to the neighbour? 'young' is not full grown, 'family' has eggs or small chicks to look after. */
export function sale(g: GameState, a: Animal): 'ok' | 'young' | 'family' {
  if (a.grow !== null) return 'young';
  return a.brood || g.animals.some((c) => c.mother === a.id && isSmall(c)) ? 'family' : 'ok';
}
export function animalPrice(a: Animal): number {
  const prices = ANIMAL_PRICES[a.kind];
  return prices[Math.min(prices.length, hearts(a)) - 1];
}
/** Sells an animal to the neighbour. Every grown one can go, also the last. Null when it has to stay for now. */
export function sellAnimal(g: GameState, id: number): GameEvent[] | null {
  const a = g.animals.find((x) => x.id === id);
  if (!a || sale(g, a) !== 'ok') return null;
  const ev: GameEvent[] = [], coins = animalPrice(a), thing = g.things.find((t) => t.kind === homeOf(a.kind))?.id ?? 0;
  if (a.left === 0 && works(a)) {
    // Her eggs stay on the farm, also when the storage is full.
    const { good } = ANIMALS[a.kind], amount = laid(a);
    add(g.made, good, amount);
    ev.push({ type: 'gain', good, amount, thing }, store(g, good, amount, thing));
  }
  g.animals = g.animals.filter((x) => x !== a);
  g.coins += coins;
  g.earned += coins;
  return [...ev, { type: 'coins', amount: coins, thing }];
}

export function loadValue(g: GameState, load: Record<string, number>): number {
  let v = 0;
  for (const k in load) v += price(g, k) * load[k];
  return v;
}

/** Sends the cart to the village. The coins arrive when it is back. Null when there is nothing to send, or no cart. */
export function sell(g: GameState, load: Record<string, number>): GameEvent[] | null {
  if (g.cart) return null;
  const clean: Record<string, number> = {};
  for (const k in load) {
    const n = Math.min(Math.floor(load[k]), g.stock[k] ?? 0);
    if (GOODS[k] && n > 0) clean[k] = n;
  }
  const coins = loadValue(g, clean);
  if (coins <= 0) return null;
  const cart = g.things.find((t) => t.kind === 'cart')?.id ?? 0;
  g.cart = { left: CART_SECONDS, coins };
  return Object.keys(clean).map((k) => store(g, k, -clean[k], cart));
}

// --- the stall -------------------------------------------------------------------
/** How the step that is in use sells. */
export const salesOf = (t: Thing): Sales => SALES[(t.level ?? 1) - (t.building ? 2 : 1)];
/** What a neighbour pays for one of these today. */
export const stallPrice = (g: GameState, t: Thing, good: string) => Math.round(price(g, good) * salesOf(t).pays);
/** How many of a good may leave the storage for the stall: the animals' feed and the wheat to sow stay at home. */
function spare(g: GameState, good: string): number {
  return Math.max(0, (g.stock[good] ?? 0) - mealOf(g, good) * KEEP_FEED_ROUNDS - (CROPS[good]?.ownSeed ? seedReserve(g) : 0));
}
const refill = (g: GameState, t: Thing, good: string) => Math.max(0, Math.min(houseStep(t)!.room - (t.shop!.goods[good] ?? 0), spare(g, good)));
const unwanted = (t: Thing) => Object.keys(t.shop!.goods).filter((k) => t.shop!.goods[k] > 0 && !t.shop!.shelves.includes(k));

/** Is there anything for a girl to do at the stall? */
export const stallJob = (g: GameState, t: Thing) => t.shop!.box > 0 || unwanted(t).length > 0 || t.shop!.shelves.some((k) => refill(g, t, k) > 0);

/**
 * Is a trip to the stall worth it? Not for every coin and every carrot, so that it does not call all the time:
 * the counter is nearly empty and there is a good handful of coins, or nothing is left and there is more to put out.
 */
export function stallCalls(g: GameState, t: Thing): 'choose' | 'coins' | 'goods' | null {
  const s = t.shop!, left = Object.values(s.goods).reduce((n, v) => n + v, 0), full = s.shelves.length * houseStep(t)!.room;
  if (!s.shelves.length) return 'choose';
  if (left <= full * STALL_CALLS.left && s.box >= STALL_CALLS.coins) return 'coins';
  return left === 0 && s.shelves.reduce((n, k) => n + refill(g, t, k), 0) >= STALL_CALLS.goods ? 'goods' : null;
}

/** One visit does it all: takes the coins out of the box, takes home what should not be sold and puts out more of the rest. */
export function workStall(g: GameState, id: number): GameEvent[] {
  const t = g.things.find((q) => q.id === id), s = t?.shop;
  if (!t || !s) return [];
  const ev: GameEvent[] = [];
  if (s.box > 0) {
    g.coins += s.box;
    g.earned += s.box;
    ev.push({ type: 'coins', amount: s.box, thing: id });
    s.box = 0;
  }
  for (const k of unwanted(t)) { ev.push(store(g, k, s.goods[k], id)); delete s.goods[k]; }
  for (const k of s.shelves) {
    const n = refill(g, t, k);
    if (!n) continue;
    add(s.goods, k, n);
    ev.push({ type: 'stocked', thing: id, good: k, amount: n }, store(g, k, -n, id));
  }
  return ev;
}

/** Chooses a kind of goods to sell at the stall, or not any more. A girl moves the goods later, see workStall. */
export function chooseGood(t: Thing, good: string): boolean {
  const s = t.shop;
  if (!s || !GOODS[good]) return false;
  if (s.shelves.includes(good)) s.shelves = s.shelves.filter((k) => k !== good);
  else if (s.shelves.length < salesOf(t).kinds) s.shelves.push(good);
  else return false;
  return true;
}

const between = ([a, b]: [number, number], dice: () => number) => a + Math.min(b - a, Math.floor(dice() * (b - a + 1)));

/** A neighbour comes by, takes something and leaves coins in the box. */
function neighbour(g: GameState, t: Thing, dice: () => number): GameEvent[] {
  const s = t.shop!, ev: GameEvent[] = [];
  const kinds = Object.keys(s.goods).filter((k) => s.goods[k] > 0);
  if (kinds.length) {
    const good = kinds[Math.min(kinds.length - 1, Math.floor(dice() * kinds.length))];
    const amount = Math.min(s.goods[good], between(salesOf(t).takes, dice)), coins = amount * stallPrice(g, t, good);
    s.goods[good] -= amount;
    s.box += coins;
    ev.push({ type: 'bought', thing: t.id, good, amount, coins });
  } else ev.push({ type: 'waved', thing: t.id });
  if (!s.wish && dice() < WISHES.chance) {
    // Only what the farm can make. Apples are only wished for when they are ripe.
    const can = WISHES.goods.filter((k) => (g.made[k] ?? 0) > 0 && (k !== APPLES.good || calendar(g).season === APPLES.season));
    if (can.length) {
      const good = can[Math.min(can.length - 1, Math.floor(dice() * can.length))], amount = between(WISHES.amount, dice);
      s.wish = { good, amount, coins: Math.round(amount * GOODS[good].price * WISHES.pays) };
      ev.push({ type: 'wish', thing: t.id, good, amount });
    }
  }
  return ev;
}

export const wishReady = (g: GameState, t: Thing) => !!t.shop?.wish && (g.stock[t.shop.wish.good] ?? 0) >= t.shop.wish.amount;
/** Gives the neighbour what they wished for, out of the storage. */
export function grantWish(g: GameState, id: number): GameEvent[] {
  const t = g.things.find((q) => q.id === id), wish = t?.shop?.wish;
  if (!t || !wish || !wishReady(g, t)) return [];
  g.coins += wish.coins;
  g.earned += wish.coins;
  t.shop!.wish = null;
  return [store(g, wish.good, -wish.amount, id), { type: 'coins', amount: wish.coins, thing: id }];
}

/** 'full' means that there is no room for another one: no place in the house, or no free land. */
export type ShopStatus = 'ready' | 'poor' | 'later' | 'locked' | 'soldout' | 'full';
export function shopStatus(g: GameState, item: string): ShopStatus {
  const { gives, many, fromSeason, needs } = SHOP[item];
  // An animal that has been sold can be bought again.
  if (!many && (gives.kind === 'animal' ? g.animals.some((a) => a.kind === gives.id) : has(g, item))) return 'soldout';
  if (gives.kind === 'animal' && ANIMALS[gives.id] && !freePlaces(g, ANIMALS[gives.id].home)) return 'full';
  if (seasonIndex(g) < fromSeason) return 'later';
  if (Object.entries(needs).some(([k, v]) => (g.made[k] ?? 0) < v)) return 'locked';
  if (many && gives.kind === 'building' && !hasLand(g, gives.id)) return 'full';
  return g.coins >= SHOP[item].cost ? 'ready' : 'poor';
}

/** Whoever stands where something has just been put steps aside. */
const stepAside = (g: GameState) => { for (const f of g.farmers) Object.assign(f, standing(g.things, f)); };

/** The next hen gets the look that the fewest hens have. */
export function nextColour(g: GameState): string {
  const count = (c: string) => g.animals.filter((a) => a.colour === c).length;
  return HEN_COLOURS.reduce<string>((best, c) => (count(c) < count(best) ? c : best), HEN_COLOURS[0]);
}

/** Buys an item. Buildings need the place where they should stand. */
export function buy(g: GameState, item: string, at?: { x: number; y: number }): Thing | Animal | true | null {
  if (shopStatus(g, item) !== 'ready') return null;
  const gives = SHOP[item].gives, cost = SHOP[item].cost;
  let result: Thing | Animal | true = true;
  if (gives.kind === 'building') {
    if (!at || placeProblem(g, gives.id, at.x, at.y)) return null;
    const t = newThing(g.nextId++, gives.id, at.x, at.y);
    g.things.push(t);
    stepAside(g);
    result = t;
  } else if (gives.kind === 'animal') {
    const a = newAnimal(g.nextId++, gives.id, ANIMALS[gives.id] ? nextColour(g) : gives.id);
    g.animals.push(a);
    result = a;
  }
  g.coins -= cost;
  add(g.bought, item, 1);
  if (g.savingFor === item) g.savingFor = null;
  return result;
}

export function move(g: GameState, id: number, x: number, y: number): boolean {
  const t = g.things.find((q) => q.id === id);
  if (!t || sizeOf(t.kind).fixed || placeProblem(g, t.kind, x, y, id)) return false;
  t.x = x; t.y = y;
  stepAside(g);
  return true;
}

/** The step that comes after the one a house has, or is getting. Undefined when there is no more. */
export const nextStep = (t: Thing): HouseStep | undefined => HOUSES[t.kind]?.[t.level ?? 1];
export type HouseStatus = 'ready' | 'poor' | 'later' | 'locked' | 'building' | 'done';
export function houseStatus(g: GameState, t: Thing): HouseStatus {
  const next = nextStep(t);
  if (t.building) return 'building';
  if (!next) return 'done';
  if (seasonIndex(g) < (next.fromSeason ?? 0)) return 'later';
  if (Object.entries(next.needs).some(([k, v]) => (g.made[k] ?? 0) < v)) return 'locked';
  return g.coins >= next.cost ? 'ready' : 'poor';
}

/** The next step of every house that can still be improved. `open` means that only coins are missing, `id` marks it as seen. */
export const improvements = (g: GameState) => g.things.flatMap((thing) => {
  const st = houseStatus(g, thing);
  if (!HOUSES[thing.kind] || st === 'done') return [];
  return [{ id: `${thing.kind}.${(thing.level ?? 1) + 1}`, thing, open: st === 'ready' || st === 'poor' }];
});

/** Starts building the next step of a house, with its top left corner at `at`. See growSpot for a place around the old house. */
export function improve(g: GameState, id: number, at: { x: number; y: number }): boolean {
  const t = g.things.find((q) => q.id === id);
  if (!t || houseStatus(g, t) !== 'ready') return false;
  const step = nextStep(t)!, level = (t.level ?? 1) + 1;
  if (placeProblem(g, t.kind, at.x, at.y, id, level)) return false;
  g.coins -= step.cost;
  if (g.savingFor === `${t.kind}.${level}`) g.savingFor = null;
  t.x = at.x; t.y = at.y;
  t.level = level;
  t.building = step.seconds;
  stepAside(g);
  return true;
}
