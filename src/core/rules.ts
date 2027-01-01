import {
  ANIMALS, ANIMAL_PRICES, APPLES, bearsApples, BROOD, CALF_MIX, CALVES, CART_SECONDS, CROPS, DECOR, DRY, FEED_PORTION, FEED_ROUNDS, FEEDER, FIELD_JOIN, FIRST_CROP_SECONDS, FIRST_EGGS, FULL_TRUST_BONUS_EVERY, FULL_WINTER_FROM_YEAR, GOODS, GRAZING, GROWTH, HAND_MILK, ILL, MEDICINE, SPRINKLER, FOX, PESTS, STORM, TROUBLE,
  HARVEST_EXTRA, HARVESTER, homeOf, HOUSES, INDOOR_WORK, isFestive, isPet, KEEP_FEED_ROUNDS, LAMB_MIX, LAMBS, LOOKS, MARKETS, MAX_TRUST, MILKER, MILL, MIX, NEARLY_FULL, NEST_ROUNDS, NEW_FLEECE, OVEN, PET_REST, RECIPES, ROUND_JOIN,
  SALES, SEASONS, SEASON_SECONDS, SEED_DRILL, SEED_KEPT, SHEAR_CALLS, SHOP, STALL_CALLS, STORAGE_BASE, TRUST_FEED, TRUST_PER_HEART, TRUST_PET, WATER_BONUS, WINTER_PET, WISHES,
  type HouseStep, type Sales, type Season,
} from '../data/balance';
import { hasLand, placeProblem, sizeOf, standing, suggestSpot } from './grid';
import { newAnimal, newThing, type Animal, type GameState, type Thing } from './state';

/** Things worth showing on the screen. The rules never draw anything themselves. */
export type GameEvent =
  /** `machine` means that the harvester did it. */
  | { type: 'gain'; good: string; amount: number; thing: number; machine?: true }
  /** Goods came into the storage from this thing, or went out to it when `amount` is below 0. Every change of the stock has one. */
  | { type: 'stock'; good: string; amount: number; thing: number }
  | { type: 'watered'; thing: number }
  /** `seed` is where the seed came from, `drill` means that the seed drill did it. */
  | { type: 'sown'; thing: number; crop: string; seed: SeedFrom; drill: boolean }
  /** Not enough coins for the seed, so the field stays bare. */
  | { type: 'noseed'; crop: string }
  /** A girl has filled the trough, or the feeder has. `gift` is how much of it came from the neighbour. */
  | { type: 'fed'; thing: number; amount: number; gift: number; machine?: true }
  /** These animals eat from the trough now. */
  | { type: 'ate'; thing: number; animals: number[] }
  | { type: 'full'; good: string }
  /** A hen with five hearts has laid her extra egg. `first` is the very first one on the farm. */
  | { type: 'golden'; animal: number; thing: number; first: boolean }
  /** Feeding has given her one more heart. */
  | { type: 'heart'; animal: number }
  | { type: 'hungry' }
  /** `thing` is where they come from: the cart or the stall. */
  | { type: 'coins'; amount: number; thing: number }
  /** A girl has poured wheat into the mill. `first` is the very first time. */
  | { type: 'milling'; thing: number; amount: number; first: boolean }
  /** A girl has filled the oven. `first` is the very first time. */
  | { type: 'baking'; thing: number; good: string; amount: number; first: boolean }
  /** Something new can be baked from now on. */
  | { type: 'recipe'; thing: number; good: string }
  /** A girl has put goods out at the stall. */
  | { type: 'stocked'; thing: number; good: string; amount: number }
  /** A neighbour has been at the stall. Without goods they just wave. */
  | { type: 'bought'; thing: number; good: string; amount: number; coins: number }
  | { type: 'waved'; thing: number }
  | { type: 'wish'; thing: number; good: string; amount: number }
  /** An improved house is ready. */
  | { type: 'built'; thing: number }
  /** The days of a festive thing have come, and now it stands on the farm. */
  | { type: 'festive'; thing: number }
  | { type: 'season'; season: Season; year: number }
  /** A hen would like to sit on her eggs. */
  | { type: 'broody'; animal: number }
  | { type: 'hatched'; animal: number; chicks: number[] }
  | { type: 'lambs'; lambs: number[] }
  | { type: 'calves'; calves: number[] }
  /** Chicks have become hens, lambs have become sheep, or calves have become cows. */
  | { type: 'grown'; kind: string; animals: number[] }
  /** Aphids have come to these fields, and ladybirds have eaten those of one field. */
  | { type: 'pests'; things: number[] }
  | { type: 'ladybirds'; thing: number }
  /** A storm begins, it has damaged a house, and the house is mended. */
  | { type: 'storm' }
  | { type: 'damaged' | 'mended'; thing: number }
  /** A fox comes to the henhouse, it has worked a board loose, and the board is mended. */
  | { type: 'fox' | 'loose' | 'boarded'; thing: number }
  /** An animal is poorly, or well again. */
  | { type: 'ill' | 'well'; animal: number }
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
  return now(DRY) && drySummer(g) && !g.trouble.busy ? 'dry' : null;
}
const drySummer = (g: GameState) => { const c = calendar(g); return c.season === DRY.season && c.year % DRY.everyYears === 0; };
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
export function growth(g: GameState, crop: Pick<Crop, 'kind' | 'watered'>): number {
  if (fieldsRest(g)) return 0;
  const speed = GROWTH[calendar(g).season];
  return (speed[crop.kind] ?? speed.all) * (thirsty(g, crop) ? DRY.growth : 1);
}
type Crop = NonNullable<Thing['crop']>;
/** Does it need water now? Only in a dry spell. */
export const thirsty = (g: GameState, crop: Pick<Crop, 'watered'>) => specialDays(g) === 'dry' && !crop.watered && !has(g, SPRINKLER);
/** It has been without water for too long, and gives less. Water still helps until it is ripe. */
export const withered = (crop: Crop) => (crop.dry ?? 0) >= DRY.patience;
/** Aphids have eaten of it for too long. */
export const nibbled = (crop: Crop) => (crop.pests ?? 0) >= PESTS.patience;
/** What a field gives when it is harvested now. */
export const harvestOf = (g: GameState, crop: Crop) => CROPS[crop.kind].yield + (HARVEST_EXTRA[calendar(g).season]?.[crop.kind] ?? 0) - (withered(crop) ? DRY.loses : nibbled(crop) ? PESTS.loses : 0);

/** What lies in the trough. */
const TROUGH_GOOD = ANIMALS.hen.feed;

export const has = (g: GameState, item: string) => (g.bought[item] ?? 0) > 0;

/** The step of a house that is in use. While the next one is being built, that is still the old one. */
export const houseStep = (t: Thing): HouseStep | undefined => HOUSES[t.kind]?.[(t.level ?? 1) - (t.building ? 2 : 1)];
/** How many animals have a place in this kind of house. */
export const places = (g: GameState, home: string) => g.things.reduce((n, t) => n + (t.kind === home ? houseStep(t)?.room ?? 0 : 0), 0);
/** How many places are taken. Chicks have their own, and eggs in a nest keep one each, so that there is room when they hatch. */
export const living = (g: GameState, home: string) =>
  g.animals.reduce((n, a) => n + (ANIMALS[a.kind]?.home === home ? 1 + (a.brood?.eggs ?? 0) : 0), 0);
export const freePlaces = (g: GameState, home: string) => Math.max(0, places(g, home) - living(g, home));

/** Full grown, healthy, gives goods and does not sit on eggs: an animal that is fed and collected from. */
export const works = (a: Animal) => !!ANIMALS[a.kind] && a.grow === null && !a.brood && !a.ill;
/** Is there something to fetch in the house? Also from a hen who has begun to sit in the meantime. */
export const toFetch = (g: GameState, home: string) => g.animals.some((a) => a.waiting > 0 && ANIMALS[a.kind]?.home === home && ANIMALS[a.kind].keepsIn !== calendar(g).season);
/** An animal that eats from the trough. The others graze, see GRAZING. */
const eatsHere = (a: Animal) => works(a) && !ANIMALS[a.kind].grazes;
/** Is a trip to the house worth it? Not for every egg: some animal can not go on before its goods are fetched. */
export const homeCalls = (g: GameState, home: string) =>
  toFetch(g, home) && ((g.made.egg ?? 0) < FIRST_EGGS || g.animals.some((a) => ANIMALS[a.kind]?.home === home && a.waiting > 0 && !(a.left! > 0)));

export const troughOf = (g: GameState) => g.things.find((t) => t.kind === 'trough');
/** What all the hens eat in one round. */
export const oneRound = (g: GameState) => g.animals.reduce((n, a) => n + (eatsHere(a) ? ANIMALS[a.kind].feedAmount : 0), 0);
/** How much of a good to keep at home for this many rounds, besides what lies in the trough. */
export const feedNeeded = (g: GameState, good: string, rounds: number) =>
  Object.values(ANIMALS).some((k) => k.feed === good) ? Math.max(0, oneRound(g) * rounds - (troughOf(g)?.feed ?? 0)) : 0;
/** How many rounds of feed to keep at home. Before and in a winter when nothing grows, that is enough until spring. */
export function feedRounds(g: GameState): number {
  const { season, part } = calendar(g);
  if (!winterRests(g) || (season !== 'autumn' && season !== 'winter')) return KEEP_FEED_ROUNDS;
  return Math.max(KEEP_FEED_ROUNDS, Math.ceil((SEASON_SECONDS * (season === 'winter' ? 1 - part : 1)) / ANIMALS.hen.seconds));
}
/** How many rounds of food are left, 0 to FEED_ROUNDS. */
export const roundsLeft = (g: GameState, feed: number) => (feed <= 0 ? 0 : Math.min(FEED_ROUNDS, Math.ceil(feed / Math.max(1, oneRound(g)))));
/** The next round would leave somebody hungry, so it is time to fill the trough. */
export const troughCalls = (g: GameState, feed = troughOf(g)?.feed ?? 0) => oneRound(g) > 0 && feed < oneRound(g);
/** How much one tap on the trough puts in: never less than one round, so that no hen goes hungry after it. */
export const feedPortion = (g: GameState) => Math.max(FEED_PORTION, oneRound(g));
/** What the girl who fetches the eggs puts in on her way: enough until the nests are full again, so that nobody needs an extra trip. */
export function feedOnTheWay(g: GameState): number {
  // As soon as the nests are empty, those who had no more room eat again.
  const eatNow = g.animals.reduce((n, a) => n + (eatsHere(a) && a.left === 0 && a.waiting > 0 ? ANIMALS[a.kind].feedAmount : 0), 0);
  const feed = Math.max(0, (troughOf(g)?.feed ?? 0) - eatNow);
  return troughCalls(g, feed) ? Math.min(troughFill(g, feed), Math.max(FEED_PORTION, oneRound(g) * NEST_ROUNDS)) : 0;
}
/** How much could be put in now. The next round comes before everything else, the rest leaves the wheat to sow. */
export function troughFill(g: GameState, feed = troughOf(g)?.feed ?? 0): number {
  const round = oneRound(g), have = g.stock[TROUGH_GOOD] ?? 0;
  return Math.max(troughGift(g, feed), 0, Math.min(round * FEED_ROUNDS - feed, Math.max(Math.min(have, round - feed), have - seedReserve(g))));
}
/** In a winter when nothing grows, the neighbour gives what is missing for the next round, so that no hen goes hungry until spring. */
const troughGift = (g: GameState, feed: number) => {
  const missing = oneRound(g) - feed;
  return fieldsRest(g) && troughCalls(g, feed) && (g.stock[TROUGH_GOOD] ?? 0) < missing ? missing : 0;
};

export const capacity = (g: GameState) => places(g, 'barn') || STORAGE_BASE;
export const room = (g: GameState, good: string) => Math.max(0, capacity(g) - (g.stock[good] ?? 0));
/** What the trough lacks for the next round, and the seed for the bare fields. */
const soonNeeded = (g: GameState, good: string) => feedNeeded(g, good, 1)
  + (CROPS[good]?.ownSeed ?? 0) * Math.min(seedReserve(g), g.things.filter((t) => t.kind === 'plot' && !t.crop).length);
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
    planTrouble(g, dice);
  }
  const days = specialDays(g);
  if (days !== daysBefore) ev.push({ type: 'days', days });
  if (days !== 'dry') for (const t of g.things) if (t.wet) delete t.wet;
  ev.push(...sprinkle(g));
  for (const { crop } of g.things) if (crop && crop.left > 0) {
    if (thirsty(g, crop)) crop.dry = (crop.dry ?? 0) + dt; else if (crop.dry && (days === 'dry' || !withered(crop))) crop.dry = 0;
    if (crop.pests !== undefined) crop.pests += dt;
    crop.left = Math.max(0, crop.left - dt * growth(g, crop));
  }
  // Once a second is often enough.
  if (Math.floor(g.time) !== Math.floor(g.time - dt)) ev.push(...festive(g));
  const fed = graze(g, dt, ev);
  const laying = dt * (g.things.some((t) => t.loose) ? FOX.lays : 1);
  for (const a of g.animals) {
    if (works(a) && ANIMALS[a.kind].grazes) {
      // There is room again, for example because the milking machine has come.
      if (a.left === 0 && a.waiting < roundsHeld(g, a)) a.left = ANIMALS[a.kind].seconds;
      if (fed(ANIMALS[a.kind].home) && a.left! > 0 && !(a.left = Math.max(0, a.left! - dt)) && ++a.waiting < roundsHeld(g, a)) a.left = ANIMALS[a.kind].seconds;
    } else if (a.left !== null && a.left > 0 && works(a) && !(a.left = Math.max(0, a.left - laying))) a.waiting++;
    if (a.petRest > 0) a.petRest = Math.max(0, a.petRest - dt);
  }
  g.horse.petRest = Math.max(0, g.horse.petRest - dt);
  ev.push(...trouble(g, dt, dice), ...family(g, dt), ...lambing(g, dt), ...calving(g, dt), ...eat(g), ...feeder(g), ...reap(g, dt));
  for (const t of g.things) if (t.building) {
    t.building = Math.max(0, t.building - dt) || null;
    if (!t.building) ev.push({ type: 'built', thing: t.id });
  }
  for (const { mill } of g.things) if (mill?.wheat) {
    mill.left -= dt;
    while (mill.left <= 0 && mill.wheat) { mill.wheat--; mill.flour++; mill.left += MILL.seconds; }
    if (!mill.wheat) mill.left = MILL.seconds;
  }
  for (const { oven } of g.things) if (oven?.dough) {
    oven.left -= dt;
    while (oven.left <= 0 && oven.dough) { oven.dough--; oven.ready++; oven.left += OVEN.seconds; }
    if (!oven.dough) oven.left = OVEN.seconds;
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

// --- decorations --------------------------------------------------------------------
/** Is it time for this festive thing now? Everything else is always there. */
export function inSeason(g: GameState, kind: string): boolean {
  const { days, season } = DECOR[kind] ?? {};
  return days ? specialDays(g) === days : !season || calendar(g).season === season;
}
/**
 * Festive things put themselves up and away. Nothing is kept free for them meanwhile: when something else has been built
 * on their square, they stand as near to it as they can.
 */
function festive(g: GameState): GameEvent[] {
  const ev: GameEvent[] = [];
  for (const t of g.things) if (isFestive(t.kind)) {
    if (!inSeason(g, t.kind)) { t.away = true; continue; }
    if (!t.away) continue;
    const s = sizeOf(t.kind), fits = (p: { x: number; y: number }) => Number.isInteger(p.x) && Number.isInteger(p.y) && placeProblem(g, t.kind, p.x, p.y, t.id) === null;
    const at = fits(t) ? { x: t.x, y: t.y } : suggestSpot(g, t.kind, { x: t.x + s.w / 2, y: t.y + s.h / 2 }, t.id);
    if (!fits(at)) continue;
    t.x = at.x; t.y = at.y;
    delete t.away;
    stepAside(g);
    ev.push({ type: 'festive', thing: t.id });
  }
  return ev;
}

// --- small setbacks ---------------------------------------------------------------
/** Settles what will go wrong in the season that begins now, if anything. */
function planTrouble(g: GameState, dice: () => number): void {
  const c = calendar(g), busy = g.animals.some((a) => a.ill) || g.things.some((t) => t.damaged || t.loose);
  const kinds = TROUBLE.kinds[c.season].filter((k) => k === 'ill' ? g.animals.some(works) : k !== 'fox' || g.animals.some(lays));
  const comes = c.year >= TROUBLE.fromYear && kinds.length > 0 && !busy && !drySummer(g) && dice() < TROUBLE.chance;
  g.trouble = { kind: comes ? one(kinds, dice) : null, wait: comes ? SEASON_SECONDS * (TROUBLE.from + dice() * (TROUBLE.to - TROUBLE.from)) : 0, busy };
}
const one = <T>(from: T[], dice: () => number): T => from[Math.min(from.length - 1, Math.floor(dice() * from.length))];
/** Hens that can lay eggs. Without them there is nothing for a fox to look at. */
const lays = (a: Animal) => a.kind === 'hen' && works(a);
/** The henhouse that a fox sneaks round now. */
export const foxAt = (g: GameState): Thing | undefined =>
  g.things.find((t) => t.loose) ?? (g.trouble.kind === 'fox' && g.trouble.wait <= FOX.sneaks ? g.things.find((t) => t.kind === 'henhouse') : undefined);
/** Is there a storm now? */
export const storming = (g: GameState) => g.trouble.kind === 'storm' && g.trouble.wait <= STORM.blows;
function trouble(g: GameState, dt: number, dice: () => number): GameEvent[] {
  const ev: GameEvent[] = [], plan = g.trouble;
  for (const a of g.animals) if (a.ill?.cared && (a.ill.left -= dt) <= 0) {
    a.ill = null;
    a.trust += ILL.trust;
    // From now on she eats and gives together with the others again.
    if (a.left) a.left = roundLeft(g, a) ?? a.left;
    ev.push({ type: 'well', animal: a.id });
  }
  if (!plan.kind) return ev;
  const calmBefore = !storming(g), noFox = !foxAt(g);
  plan.wait -= dt;
  if (calmBefore && storming(g)) {
    ev.push({ type: 'storm' });
    if (!fieldsRest(g)) for (const t of g.things) if (t.crop && t.crop.left > 0 && !t.crop.watered) waterCrop(t.crop);
  }
  if (noFox && foxAt(g)) ev.push({ type: 'fox', thing: foxAt(g)!.id });
  if (plan.wait > 0) return ev;
  if (plan.kind === 'ill') {
    const all = g.animals.filter((a) => works(a) && !a.broody), a = one(all, dice);
    if (a) { a.ill = { cared: false, left: ILL.rest * (has(g, MEDICINE.item) ? MEDICINE.rest : 1) }; ev.push({ type: 'ill', animal: a.id }); }
  } else if (plan.kind === 'pests') {
    const all = g.things.filter((t) => t.crop && t.crop.left > PESTS.patience / 2);
    // They wait until something grows.
    if (!all.length) return ev;
    const first = one(all, dice), far = (t: Thing) => Math.hypot(t.x - first.x, t.y - first.y);
    const hit = all.sort((a, b) => far(a) - far(b)).slice(0, PESTS.fields);
    for (const t of hit) t.crop!.pests = 0;
    ev.push({ type: 'pests', things: hit.map((t) => t.id) });
  } else if (plan.kind === 'storm') {
    const house = one(g.things.filter((t) => STORM.hits.includes(t.kind) && !t.building), dice);
    if (house) { house.damaged = true; ev.push({ type: 'damaged', thing: house.id }); }
  } else if (plan.kind === 'fox') {
    const house = foxAt(g);
    // It waits until the carpenters have gone.
    if (house?.building) return ev;
    if (house) { house.loose = true; ev.push({ type: 'loose', thing: house.id }); }
  }
  g.trouble = { ...plan, kind: null, wait: 0 };
  return ev;
}
/** The girls give a poorly animal its medicine. Then it rests, and stroking it helps. */
export function nurse(g: GameState, id: number): boolean {
  const a = g.animals.find((x) => x.id === id);
  if (!a?.ill || a.ill.cared) return false;
  a.ill.cared = true;
  a.petRest = 0;
  return true;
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
      const chicks = Array.from({ length: a.brood.eggs }, (_, i) => youngOf(g, a, i, MIX));
      a.brood = null;
      a.hatched++;
      a.left = roundLeft(g, a);
      g.broodIn = BROOD.rest;
      ev.push({ type: 'hatched', animal: a.id, chicks: chicks.map((c) => c.id) });
    }
  }
  // They have eaten with the others, so they give no extra work.
  for (const a of grown) a.left = ANIMALS[a.kind].grazes ? fleeceLeft(g, a) : roundLeft(g, a);
  for (const kind of new Set(grown.map((a) => a.kind))) ev.push({ type: 'grown', kind, animals: grown.filter((a) => a.kind === kind).map((a) => a.id) });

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
/** Every other chick or lamb has the mixed colours, the others look like their mother. */
function youngOf(g: GameState, mother: Animal, i: number, mix: Record<string, string>): Animal {
  const c = newAnimal(g.nextId++, mother.kind, i % 2 ? mother.colour : mix[mother.colour] ?? mother.colour);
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
function ripeTogether(g: GameState, crop: string, watered: boolean): number {
  // What the sprinkler waters from the first moment has the whole bonus already.
  const seconds = CROPS[crop].seconds * (sprinkles(g) ? 1 - WATER_BONUS : 1), speed = growth(g, { kind: crop, watered });
  if (!speed) return seconds;
  let best = seconds, d = FIELD_JOIN;
  for (const { crop: c } of g.things) {
    if (!c || c.left <= 0) continue;
    const wait = c.left / growth(g, c), off = Math.abs(wait - seconds / speed);
    if (off <= d) { d = off; best = wait * speed; }
  }
  return best;
}

/** Does the sprinkler water the fields now? Always, except while they rest in winter. */
const sprinkles = (g: GameState) => has(g, SPRINKLER) && !fieldsRest(g);
/** It waters what is sown at once, see `sow()`. This is for what grew before it was bought, or was sown in winter. */
function sprinkle(g: GameState): GameEvent[] {
  if (!sprinkles(g)) return [];
  const dry = g.things.filter((t) => t.crop && t.crop.left > 0 && !t.crop.watered);
  for (const t of dry) waterCrop(t.crop!);
  return dry.map((t) => ({ type: 'watered', thing: t.id }));
}

function waterCrop(c: Crop): void {
  c.watered = true;
  c.dry = 0;
  c.left *= 1 - WATER_BONUS;
}

function sow(g: GameState, plot: Thing, crop: string, drill: boolean): GameEvent[] {
  const seed = seedFrom(g, crop), first = firstRound(g, crop);
  if (!seed) return [{ type: 'noseed', crop }];
  const ev: GameEvent[] = seed === 'own' ? [store(g, crop, -CROPS[crop].ownSeed!, plot.id)] : [];
  if (seed === 'bought') g.coins -= CROPS[crop].seedCost;
  g.flags.sown = true;
  if (!first) g.flags.resown = true;
  const watered = !!plot.wet || sprinkles(g), total = first ? FIRST_CROP_SECONDS : ripeTogether(g, crop, watered);
  plot.crop = { kind: crop, left: total, total, watered };
  delete plot.next;
  return [{ type: 'sown', thing: plot.id, crop, seed, drill }, ...ev];
}

/**
 * The farmer works on a plot: sows a bare one, waters a growing one, harvests a ripe one. After the harvest the soil is
 * bare, but the seed drill sows it at once. `seed` is the seed chosen by the girls, or null for "the same as before".
 */
export function workPlot(g: GameState, id: number, seed: string | null): GameEvent[] {
  const plot = g.things.find((t) => t.id === id && t.kind === 'plot');
  if (!plot) return [];
  const wish = [seed, plot.next].find((k) => k && cropUnlocked(g, k));
  if (!plot.crop) return sow(g, plot, wish ?? 'wheat', false);
  const c = plot.crop;
  if (c.left > 0) {
    if (c.pests !== undefined) { delete c.pests; return [{ type: 'ladybirds', thing: id }]; }
    if (c.watered || fieldsRest(g)) return [];
    waterCrop(c);
    // Once is enough for the whole dry spell.
    if (specialDays(g) === 'dry') plot.wet = true;
    return [{ type: 'watered', thing: id }];
  }
  const amount = harvestOf(g, c);
  if (room(g, c.kind) < amount) return [{ type: 'full', good: c.kind }];
  add(g.made, c.kind, amount);
  const ev: GameEvent[] = [{ type: 'gain', good: c.kind, amount, thing: id }, store(g, c.kind, amount, id)];
  plot.crop = null;
  // The field remembers, so that the same is sown again unless the girls choose something else.
  plot.next = wish ?? c.kind;
  if (hasDrill(g)) ev.push(...sow(g, plot, plot.next, true));
  return ev;
}

/** Another crop has been chosen for a field that still grows. */
export const toReplace = (plot: Thing) => !!plot.crop && plot.crop.left > 0 && !!plot.next && plot.next !== plot.crop.kind;
/** What grows there makes room for the chosen crop. Without coins for the seed it stays. */
export function replaceCrop(g: GameState, plot: Thing): GameEvent[] {
  return toReplace(plot) ? sow(g, plot, plot.next!, false) : [];
}

// --- the harvester ---------------------------------------------------------------
export const hasHarvester = (g: GameState) => has(g, HARVESTER.item) && hasDrill(g);
/** What is sown here next, by hand or by the seed drill, unless the girls choose something else: the same as before. Undefined for a field where nothing has grown yet. */
export const sownNext = (plot: Thing): string | undefined => plot.next ?? plot.crop?.kind;
/** Chooses that. With the harvester a field is not ripe for long, so it can be chosen at any time. */
export function chooseNext(plot: Thing, crop: string): void {
  if (plot.crop?.kind === crop) delete plot.next; else plot.next = crop;
}
/** Can the harvester do this field? It leaves a ripe one alone while there is no room for the harvest or no coins for the seed. Nothing is lost. */
const canReap = (g: GameState, t: Thing) => t.kind === 'plot' && !!t.crop && t.crop.left <= 0 && room(g, t.crop.kind) >= harvestOf(g, t.crop) && !!seedFrom(g, sownNext(t)!);
/** It drives along the rows, so a field on the same row is nearer than one below. */
const drive = (g: GameState, t: Thing) => Math.abs(t.x - g.harvester.x) + 2.5 * Math.abs(t.y - g.harvester.y);
function reap(g: GameState, dt: number): GameEvent[] {
  if (!hasHarvester(g)) return [];
  const h = g.harvester;
  const go = (wait: number): void => {
    const next = g.things.filter((t) => canReap(g, t)).reduce<Thing | null>((a, b) => (a && drive(g, a) <= drive(g, b) ? a : b), null);
    h.field = next?.id ?? null;
    // While it waits there is time enough to drive there from wherever it stands.
    h.left = next ? HARVESTER.seconds + (wait || Math.max(0, Math.hypot(next.x - h.x, next.y - h.y) - 2) * HARVESTER.way) : 0;
  };
  const t = g.things.find((q) => q.id === h.field);
  // The girls may have been faster.
  if (!t || !canReap(g, t)) { go(t ? 0 : HARVESTER.waits); return []; }
  if ((h.left -= dt) > 0) return [];
  const ev = workPlot(g, t.id, null).map((e): GameEvent => (e.type === 'gain' ? { ...e, machine: true } : e));
  h.x = t.x; h.y = t.y;
  go(0);
  return ev;
}

/** What tapping a plot would do right now. Null means nothing to do. */
export function plotJob(g: GameState, plot: Thing): 'sow' | 'water' | 'ladybirds' | 'harvest' | null {
  if (!plot.crop) return 'sow';
  if (plot.crop.left <= 0) return 'harvest';
  if (plot.crop.pests !== undefined) return 'ladybirds';
  return plot.crop.watered || fieldsRest(g) ? null : 'water';
}

export const applesReady = (g: GameState, tree: Thing) =>
  calendar(g).season === APPLES.season && (tree.picked == null || g.time - tree.picked >= APPLES.seconds);

export function pickApples(g: GameState, id: number): GameEvent[] {
  const tree = g.things.find((t) => t.id === id && bearsApples(t.kind));
  if (!tree || !applesReady(g, tree)) return [];
  if (room(g, APPLES.good) < APPLES.yield) return [{ type: 'full', good: APPLES.good }];
  add(g.made, APPLES.good, APPLES.yield);
  tree.picked = g.time;
  return [{ type: 'gain', good: APPLES.good, amount: APPLES.yield, thing: id }, store(g, APPLES.good, APPLES.yield, id)];
}

/** What the farmer would do at a thing right now, null means nothing. */
export function jobAt(g: GameState, t: Thing): 'sow' | 'water' | 'harvest' | 'collect' | 'feed' | 'shear' | 'milk' | 'stock' | 'ladybirds' | 'mend' | null {
  if (t.damaged || t.loose) return 'mend';
  if (t.kind === 'plot') return plotJob(g, t);
  if (bearsApples(t.kind)) return applesReady(g, t) ? 'harvest' : null;
  if (t.shop) return stallJob(g, t) ? 'stock' : null;
  if (t.mill) return millJob(g, t) ? 'stock' : null;
  if (t.oven) return ovenJob(g, t) ? 'stock' : null;
  if (t.kind === 'trough') return troughFill(g) > 0 ? 'feed' : null;
  if (t.manger) return toFetch(g, t.kind) ? (grazerOf(t).good === 'milk' ? 'milk' : 'shear') : mangerFill(g, t) > 0 ? 'feed' : null;
  return toFetch(g, t.kind) || (troughCalls(g) && troughFill(g) > 0) ? 'collect' : null;
}
/** `most` is what the button has promised to use: the girl never puts more than that into the mill, the oven, the trough or the manger. */
export function workAt(g: GameState, t: Thing, seed: string | null, most = Infinity): GameEvent[] {
  if (t.damaged || t.loose) {
    const type = t.damaged ? 'mended' : 'boarded';
    delete t.damaged; delete t.loose;
    // She does what else there is to do on the same visit.
    return [{ type, thing: t.id }, ...(jobAt(g, t) ? workAt(g, t, seed, most) : [])];
  }
  if (t.kind === 'plot') return workPlot(g, t.id, seed);
  if (t.shop) return workStall(g, t.id);
  if (t.mill) return workMill(g, t.id, most);
  if (t.oven) return workOven(g, t.id, most);
  if (t.kind === 'trough') return fillTrough(g, most);
  if (t.manger) return workFold(g, t.id, most);
  return bearsApples(t.kind) ? pickApples(g, t.id) : workHome(g, t.id, most);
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

/** Every hungry animal that has room for more goods eats from the trough, as long as there is something in it. */
function eat(g: GameState): GameEvent[] {
  const trough = troughOf(g), ate: number[] = [], closer: number[] = [];
  if (!trough) return [];
  for (const a of g.animals) {
    if (!eatsHere(a) || a.left! > 0) continue;
    const { feedAmount } = ANIMALS[a.kind];
    if (a.waiting >= NEST_ROUNDS) { a.left = 0; continue; }
    a.left = null;
    if (trough.feed! < feedAmount) continue;
    trough.feed! -= feedAmount;
    a.left = joinRound(g, a.kind);
    const before = hearts(a);
    a.trust += TRUST_FEED;
    if (hearts(a) > before) closer.push(a.id);
    ate.push(a.id);
  }
  return [...(ate.length ? [{ type: 'ate' as const, thing: trough.id, animals: ate }] : []), ...closer.map((animal) => ({ type: 'heart' as const, animal }))];
}

/** A girl puts wheat in the trough, as much as there is room for or as much as there is. */
export function fillTrough(g: GameState, most = Infinity): GameEvent[] {
  const trough = troughOf(g);
  if (!trough) return [];
  const amount = Math.min(most, troughFill(g));
  if (!amount) return troughCalls(g) ? [{ type: 'hungry' }] : [];
  const own = Math.min(amount, g.stock[TROUGH_GOOD] ?? 0);
  trough.feed! += amount;
  g.flags.troughFilled = true;
  return [{ type: 'fed', thing: trough.id, amount, gift: amount - own }, ...(own ? [store(g, TROUGH_GOOD, -own, trough.id)] : []), ...eat(g)];
}

export const hasFeeder = (g: GameState) => has(g, FEEDER);
/** The feeder lets wheat into the trough before the hens go hungry, one portion at a time. When only the seed is left at home it stops, and the trough calls for a girl. */
function feeder(g: GameState): GameEvent[] {
  const trough = troughOf(g), ev: GameEvent[] = [];
  if (!trough || !hasFeeder(g)) return ev;
  // Many hens may eat all of the first portion at once.
  for (let n = 0; n < 2 && troughCalls(g); n++) {
    const amount = Math.min(feedPortion(g), oneRound(g) * FEED_ROUNDS - trough.feed!, (g.stock[TROUGH_GOOD] ?? 0) - seedReserve(g));
    if (trough.feed! + amount < oneRound(g)) break;
    trough.feed! += amount;
    ev.push({ type: 'fed', thing: trough.id, amount, gift: 0, machine: true }, store(g, TROUGH_GOOD, -amount, trough.id), ...eat(g));
  }
  return ev;
}

/** How much lies ready from an animal in the next round, or `later` rounds after it, with the extra one for five hearts. */
const laid = (a: Animal, later = 0) => ANIMALS[a.kind].yield + (hearts(a) === MAX_TRUST && (ANIMALS[a.kind].grazes || (a.collected + later + 1) % FULL_TRUST_BONUS_EVERY === 0) ? 1 : 0);

/** How many eggs `workHome()` brings home now: all that lie in the straw, as far as there is room. */
export function eggsToFetch(g: GameState): number {
  const { good, yield: n, home } = ANIMALS.hen;
  let left = room(g, good), eggs = 0;
  for (const a of g.animals) if (ANIMALS[a.kind]?.home === home) for (let i = 0; i < a.waiting && left >= n; i++) {
    const got = Math.min(left, laid(a, i));
    eggs += got; left -= got;
  }
  return eggs;
}

/** Fetches everything that the animals of the house have ready, and fills the trough if it is empty. */
export function workHome(g: GameState, id: number, most = Infinity): GameEvent[] {
  const home = g.things.find((t) => t.id === id);
  if (!home) return [];
  const ev: GameEvent[] = fetchGoods(g, home);
  ev.push(...eat(g));
  // She does not walk past an empty trough, so one tap is enough for the whole round.
  if (troughCalls(g)) ev.push(...fillTrough(g, Math.min(most, feedOnTheWay(g))));
  return ev;
}
/** Everything that the animals of a house have ready goes into the storage, as far as there is room. */
function fetchGoods(g: GameState, home: Thing, only?: number): GameEvent[] {
  const known = recipes(g);
  const { id } = home, ev: GameEvent[] = [];
  const got: Record<string, number> = {};
  const golden: number[] = [];
  let full = '';
  for (const a of g.animals) {
    const k = ANIMALS[a.kind];
    if (k?.home !== home.kind || k.keepsIn === calendar(g).season || (only !== undefined && a.id !== only)) continue;
    const before = a.waiting;
    while (a.waiting > 0) {
      if (room(g, k.good) < k.yield) { full = k.good; break; }
      const n = Math.min(room(g, k.good), laid(a));
      add(g.stock, k.good, n);
      add(g.made, k.good, n);
      add(got, k.good, n);
      if (n > k.yield && !k.grazes) golden.push(a.id);
      a.collected++;
      a.waiting--;
    }
    // The wool grows from the beginning again, so the whole flock can be shorn together next time too.
    if (k.grazes && !a.waiting && before) { a.left = k.seconds; a.trust += TRUST_FEED; }
  }
  for (const good in got) ev.push({ type: 'gain', good, amount: got[good], thing: id }, { type: 'stock', good, amount: got[good], thing: id });
  if (full) ev.push({ type: 'full', good: full });
  // The first milk is all that was missing for the cinnamon buns.
  const oven = g.things.find((t) => t.oven);
  if (oven && got.milk) for (const good of recipes(g)) if (!known.includes(good)) ev.push({ type: 'recipe', thing: oven.id, good });
  for (const animal of golden) { ev.push({ type: 'golden', animal, thing: id, first: !g.flags.golden }); g.flags.golden = true; }
  return ev;
}

// --- animals that graze -------------------------------------------------------------
/** What is written in ANIMALS about those who live in this house. */
export const grazerOf = (home: Thing) => Object.values(ANIMALS).find((k) => k.home === home.kind)!;
export const hasMilker = (g: GameState) => has(g, MILKER.item);
/** So many rounds of goods have room before the animal waits. */
const roundsHeld = (g: GameState, a: Animal) => (a.kind === 'cow' && hasMilker(g) ? MILKER.rounds : NEST_ROUNDS);
/** What the animals of a house eat in one meal in winter. Lambs and calves drink milk. */
const oneMeal = (g: GameState, home: Thing) => g.animals.reduce((n, a) => n + (works(a) && ANIMALS[a.kind].home === home.kind ? ANIMALS[a.kind].feedAmount : 0), 0);
/** What they need for the rest of the winter, or for all of the winter that comes next. */
export function mangerNeed(g: GameState, home: Thing): number {
  const { season, part } = calendar(g), left = season === GRAZING.fed ? Math.max(0, SEASON_SECONDS * (1 - part) - home.manger!.left) : SEASON_SECONDS;
  // Nobody is called for the last second of the winter.
  return oneMeal(g, home) * Math.max(0, Math.ceil((left - 1) / GRAZING.meal));
}
/** How many meals lie in the manger. */
export const mealsLeft = (g: GameState, home: Thing) => (home.manger!.feed <= 0 ? 0 : Math.ceil(home.manger!.feed / Math.max(1, oneMeal(g, home))));
/** The animals are hungry, or will be before the winter is over. */
export const mangerCalls = (g: GameState, home: Thing) => calendar(g).season === GRAZING.fed && home.manger!.feed < Math.min(oneMeal(g, home), mangerNeed(g, home));
/** Wheat to keep for the winter food that is not in the manger yet. */
export function winterFeed(g: GameState, good: string): number {
  const { season } = calendar(g);
  if (season !== GRAZING.fed && season !== GRAZING.ready) return 0;
  return g.things.reduce((n, t) => n + (t.manger && Object.values(ANIMALS).some((k) => k.home === t.kind && k.feed === good) ? Math.max(0, mangerNeed(g, t) - t.manger.feed) : 0), 0);
}
/** In a winter when nothing grows, the neighbour gives what is missing for the next meal, as for the hens. */
const mangerGift = (g: GameState, home: Thing) => {
  const missing = oneMeal(g, home) - home.manger!.feed;
  return fieldsRest(g) && mangerCalls(g, home) && (g.stock[TROUGH_GOOD] ?? 0) < missing ? missing : 0;
};
/** How much a girl would put in the manger now. The next meal comes first, the rest leaves the wheat for the hens and to sow. */
export function mangerFill(g: GameState, home: Thing): number {
  const { season } = calendar(g), { feed } = home.manger!, have = g.stock[TROUGH_GOOD] ?? 0;
  if (season !== GRAZING.fed && season !== GRAZING.ready) return 0;
  const now = mangerCalls(g, home) ? Math.min(have, oneMeal(g, home) - feed) : 0;
  return Math.max(mangerGift(g, home), 0, Math.min(mangerNeed(g, home) - feed, Math.max(now, have - feedNeeded(g, TROUGH_GOOD, 1) - seedReserve(g))));
}
/** Shears every sheep that has a full fleece, or milks every cow, and lays out food for the winter: one visit does it all. */
export function workFold(g: GameState, id: number, most = Infinity): GameEvent[] {
  const home = g.things.find((t) => t.id === id);
  if (!home?.manger) return [];
  const ev = fetchGoods(g, home), amount = Math.min(most, mangerFill(g, home));
  if (amount > 0) {
    const own = Math.min(amount, g.stock[TROUGH_GOOD] ?? 0);
    home.manger.feed += amount;
    g.flags.mangerFilled = true;
    ev.push({ type: 'fed', thing: id, amount, gift: amount - own });
    if (own) ev.push(store(g, TROUGH_GOOD, -own, id));
  }
  return ev;
}
/** Shorn not long ago, so she has only short wool. */
export const isShorn = (a: Animal) => a.kind === 'sheep' && a.grow === null && !a.waiting && a.left! > ANIMALS[a.kind].seconds / 2;
/** Can this sheep be shorn now, or this cow be milked? */
export const shearable = (g: GameState, a: Animal) => !!ANIMALS[a.kind]?.grazes && a.waiting > 0 && ANIMALS[a.kind].keepsIn !== calendar(g).season;
/** The girls shear one sheep or milk one cow themselves, from near. Milking by hand gives a little more. */
export function shear(g: GameState, id: number): GameEvent[] {
  const a = g.animals.find((x) => x.id === id), home = a && g.things.find((t) => t.kind === homeOf(a.kind));
  if (!home || !shearable(g, a)) return [];
  const ev = fetchGoods(g, home, id), { good } = ANIMALS[a.kind], more = good === 'milk' ? Math.min(HAND_MILK, room(g, good)) : 0, got = ev.find((e) => e.type === 'gain');
  if (got?.type !== 'gain' || !more) return ev;
  got.amount += more;
  add(g.made, good, more);
  return [...ev, store(g, good, more, home.id)];
}
/** Is a trip to the sheepfold or the cowshed worth it? Not for a single animal: at least half of them can be shorn or milked, or they are hungry. */
export function foldCalls(g: GameState, home: Thing): 'goods' | 'feed' | null {
  if (mangerCalls(g, home)) return 'feed';
  const all = g.animals.filter((a) => works(a) && ANIMALS[a.kind].home === home.kind);
  // The milk in the tank can wait until it is nearly full.
  const ready = (a: Animal) => a.waiting >= Math.max(1, roundsHeld(g, a) - 1);
  return all.length && toFetch(g, home.kind) && all.filter(ready).length >= all.length * SHEAR_CALLS ? 'goods' : null;
}
/** Meals in winter. Gives back for which houses the animals have had enough: hungry ones wait, and nothing else happens. */
function graze(g: GameState, dt: number, ev: GameEvent[]): (home: string) => boolean {
  const hungry = new Set<string>();
  if (calendar(g).season !== GRAZING.fed) for (const t of g.things) { if (t.manger) t.manger.left = 0; }
  else for (const t of g.things) if (t.manger) {
    const m = t.manger, meal = oneMeal(g, t);
    if ((m.left = Math.max(0, m.left - dt)) || !meal) continue;
    if (m.feed < meal) { hungry.add(t.kind); continue; }
    m.feed -= meal;
    m.left = GRAZING.meal;
    for (const a of g.animals) if (works(a) && ANIMALS[a.kind].home === t.kind) {
      const before = hearts(a);
      a.trust += TRUST_FEED;
      if (hearts(a) > before) ev.push({ type: 'heart', animal: a.id });
    }
  }
  return (home) => !hungry.has(home);
}
/** Seconds until a new one of the flock can be shorn: together with the others if there are any. */
function fleeceLeft(g: GameState, a: Animal): number {
  const others = g.animals.filter((o) => o !== a && o.kind === a.kind && works(o)).map((o) => o.left ?? 0);
  return Math.max(0, ...others) || ANIMALS[a.kind].seconds * NEW_FLEECE;
}
const mothersOf = (g: GameState, kind: string) => g.animals.filter((a) => a.kind === kind && works(a));
/** How many lambs can be born now. */
export const lambRoom = (g: GameState) => Math.min(LAMBS.most, freePlaces(g, 'sheepfold'), mothersOf(g, 'sheep').length);
export const calfRoom = (g: GameState) => Math.min(CALVES.most, freePlaces(g, 'cowshed'), mothersOf(g, 'cow').length);
/** Once every spring, when there is a ram and room. */
function lambing(g: GameState, dt: number): GameEvent[] {
  const lambs = g.animals.some((a) => a.kind === 'ram') ? births(g, dt, g.lambs, LAMBS.after, 'sheep', lambRoom(g), LAMB_MIX) : [];
  return lambs.length ? [{ type: 'lambs', lambs }] : [];
}
/** Once every spring, when there is room. */
function calving(g: GameState, dt: number): GameEvent[] {
  const calves = births(g, dt, g.calves, CALVES.after, 'cow', calfRoom(g), CALF_MIX);
  return calves.length ? [{ type: 'calves', calves }] : [];
}
/** Up to `n` young ones, when the time in `next` is over. */
function births(g: GameState, dt: number, next: GameState['lambs'], after: number, kind: string, n: number, mix: Record<string, string>): number[] {
  const { season, year } = calendar(g);
  if (season !== 'spring' || next.year >= year || !n || (next.left -= dt) > 0) return [];
  Object.assign(next, { year, left: after });
  // Those who trust the girls most, and who had the fewest before.
  const mothers = mothersOf(g, kind).sort((a, b) => a.hatched - b.hatched || b.trust - a.trust).slice(0, n);
  return mothers.map((m, i) => { m.hatched++; return youngOf(g, m, i, mix).id; });
}

/** One of the animals, or the horse. */
export const animalOf = (g: GameState, id: number): Animal | undefined => (id === g.horse.id ? g.horse : g.animals.find((a) => a.id === id));

export function pet(g: GameState, id: number): boolean {
  const a = animalOf(g, id);
  // The cock will not have it, and the ram only plays.
  if (!a || !(ANIMALS[a.kind] || isPet(a.kind) || a === g.horse) || a.petRest > 0) return false;
  a.trust += TRUST_PET * (calendar(g).season === 'winter' ? WINTER_PET : 1);
  a.petRest = PET_REST;
  if (a.ill?.cared) a.ill.left *= ILL.stroke;
  return true;
}

export function rename(g: GameState, id: number, name: string): void {
  const a = animalOf(g, id);
  if (a) a.name = name.trim().slice(0, 16);
}

/** A chick that still follows its mother. */
export const isSmall = (a: Animal) => a.grow !== null && a.grow > BROOD.growing * (1 - BROOD.chick);
/** Can this animal move to the neighbour? 'ill' has to get well first, 'young' is not full grown, 'family' has eggs or small chicks to look after. */
export function sale(g: GameState, a: Animal): 'ok' | 'ill' | 'young' | 'family' {
  if (a.ill) return 'ill';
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
  const ev: GameEvent[] = [], coins = animalPrice(a), thing = g.things.find((t) => t.kind === (homeOf(a.kind) ?? 'house'))?.id ?? 0;
  if (a.waiting > 0) {
    // Her eggs stay on the farm, also when the storage is full.
    const { good } = ANIMALS[a.kind];
    let amount = 0;
    for (; a.waiting > 0; a.waiting--) { amount += laid(a); a.collected++; }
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
export interface Kept { animals: number; seed: number; all: number }
/** How much of a good stays at home, and what for. The mill, the oven, the stall and "Allt" at the market all leave this much. */
export function kept(g: GameState, good: string): Kept {
  const animals = feedNeeded(g, good, feedRounds(g)) + winterFeed(g, good), seed = CROPS[good]?.ownSeed ? seedReserve(g) : 0;
  return { animals, seed, all: animals + seed };
}
/** How many of a good may leave the storage for the stall, the mill or the oven. */
export const spare = (g: GameState, good: string) => Math.max(0, (g.stock[good] ?? 0) - kept(g, good).all);
const refill = (g: GameState, t: Thing, good: string) => Math.max(0, Math.min(houseStep(t)!.room - (t.shop!.goods[good] ?? 0), spare(g, good)));
const unwanted = (t: Thing) => Object.keys(t.shop!.goods).filter((k) => t.shop!.goods[k] > 0 && !t.shop!.shelves.includes(k));

/** What a girl would put out at the stall now. */
export const stallUses = (g: GameState, t: Thing): Record<string, number> => Object.fromEntries(t.shop!.shelves.map((k) => [k, refill(g, t, k)] as const).filter(([, n]) => n > 0));
/** Are there goods to put out at the stall, or to take home? */
export const stallRefill = (g: GameState, t: Thing) => unwanted(t).length > 0 || t.shop!.shelves.some((k) => refill(g, t, k) > 0);
/** Is there anything for a girl to do at the stall? */
export const stallJob = (g: GameState, t: Thing) => t.shop!.box > 0 || stallRefill(g, t);

/**
 * Is a trip to the stall worth it? Not for every coin and every carrot, so that it does not call all the time:
 * the counter is nearly empty and there are plenty of coins, or nothing is left and there is something worth putting out,
 * or at least a handful of coins to fetch.
 */
export function stallCalls(g: GameState, t: Thing): 'choose' | 'coins' | 'goods' | null {
  const s = t.shop!, left = Object.values(s.goods).reduce((n, v) => n + v, 0), full = s.shelves.length * houseStep(t)!.room;
  if (!s.shelves.length) return 'choose';
  const sum = (each: (k: string) => number) => s.shelves.reduce((n, k) => n + refill(g, t, k) * each(k), 0);
  if (left === 0 && (sum(() => 1) >= STALL_CALLS.goods || sum((k) => GOODS[k].price) >= STALL_CALLS.worth)) return 'goods';
  return left <= full * STALL_CALLS.left && s.box >= (left ? STALL_CALLS.coins : STALL_CALLS.last) ? 'coins' : null;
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

// --- the mill --------------------------------------------------------------------
/** How much wheat could be poured in now. */
export const millFill = (g: GameState, t: Thing) => Math.min(MILL.holds - t.mill!.wheat, spare(g, MILL.from));
/** Is there anything for a girl to do at the mill? */
export const millJob = (g: GameState, t: Thing) => t.mill!.flour > 0 || millFill(g, t) > 0;
/** Is a trip to the mill worth it? Only when it stands still: the flour of the whole batch is ready, or there is a good load of wheat. */
export function millCalls(g: GameState, t: Thing): 'flour' | 'wheat' | null {
  if (t.mill!.wheat) return null;
  return t.mill!.flour ? 'flour' : millFill(g, t) >= MILL.calls ? 'wheat' : null;
}

/** One visit does it all: takes the flour home and pours in more wheat, but never more than `most`. */
export function workMill(g: GameState, id: number, most = Infinity): GameEvent[] {
  const t = g.things.find((q) => q.id === id), m = t?.mill;
  if (!t || !m) return [];
  const ev: GameEvent[] = [], amount = Math.min(m.flour, room(g, MILL.to));
  if (amount) {
    m.flour -= amount;
    add(g.made, MILL.to, amount);
    ev.push({ type: 'gain', good: MILL.to, amount, thing: id }, store(g, MILL.to, amount, id));
  }
  // The rest waits at the mill. Until there is room for it, no more wheat is needed.
  if (m.flour) return [...ev, { type: 'full', good: MILL.to }];
  const wheat = Math.min(most, millFill(g, t));
  if (wheat > 0) {
    m.wheat += wheat;
    ev.push({ type: 'milling', thing: id, amount: wheat, first: !g.flags.milled }, store(g, MILL.from, -wheat, id));
    g.flags.milled = true;
  }
  return ev;
}

// --- the oven --------------------------------------------------------------------
/** What can be baked by now, in the order of RECIPES. */
export const recipes = (g: GameState) => Object.keys(RECIPES).filter((k) => Object.entries(RECIPES[k].needs).every(([good, n]) => (g.made[good] ?? 0) >= n));
/** How much of a good may go into the oven. What a neighbour has wished for stays at home. */
export const forBaking = (g: GameState, good: string) =>
  Math.max(0, spare(g, good) - g.things.reduce((n, t) => n + (t.shop?.wish?.good === good && !t.shop.wish.packed ? t.shop.wish.amount : 0), 0));
/** How many of a kind there is room for in the oven. Different kinds are never in it together. */
export const ovenRoom = (t: Thing, good: string) => OVEN.holds - (!t.oven!.dough ? 0 : t.oven!.kind === good ? t.oven!.dough : OVEN.holds);
/** How many of a kind could be put in now. */
export const ovenFill = (g: GameState, t: Thing, good = t.oven!.choice) =>
  Math.min(ovenRoom(t, good), ...Object.entries(RECIPES[good].uses).map(([k, n]) => Math.floor(forBaking(g, k) / n)));
/** Is there anything for a girl to do at the bakehouse? */
export const ovenJob = (g: GameState, t: Thing) => t.oven!.ready > 0 || ovenFill(g, t) > 0;
/** Is a trip to the bakehouse worth it? Only when the oven is empty: everything is ready, or there is enough at home for a good batch. */
export function ovenCalls(g: GameState, t: Thing): string | null {
  const { dough, ready, kind } = t.oven!;
  if (dough) return null;
  return ready ? kind : recipes(g).some((k) => ovenFill(g, t, k) >= OVEN.calls) ? 'flour' : null;
}
/** Chooses what to bake from now on. A girl fills the oven later, see workOven. */
export function chooseRecipe(g: GameState, t: Thing, good: string): boolean {
  if (!t.oven || !recipes(g).includes(good)) return false;
  t.oven.choice = good;
  return true;
}

/** One visit does it all: takes home what is ready and fills the oven again, but never with more than `most`. */
export function workOven(g: GameState, id: number, most = Infinity): GameEvent[] {
  const t = g.things.find((q) => q.id === id), o = t?.oven;
  if (!t || !o) return [];
  const ev: GameEvent[] = [], amount = Math.min(o.ready, room(g, o.kind)), known = recipes(g);
  if (amount) {
    o.ready -= amount;
    add(g.made, o.kind, amount);
    ev.push({ type: 'gain', good: o.kind, amount, thing: id }, store(g, o.kind, amount, id));
    for (const good of recipes(g)) if (!known.includes(good)) ev.push({ type: 'recipe', thing: id, good });
  }
  // The rest waits on the table until there is room for it.
  if (o.ready) return [...ev, { type: 'full', good: o.kind }];
  const n = Math.min(most, ovenFill(g, t));
  if (n > 0) {
    o.kind = o.choice;
    o.dough += n;
    ev.push({ type: 'baking', thing: id, good: o.kind, amount: n, first: !g.flags.baked });
    for (const [k, each] of Object.entries(RECIPES[o.kind].uses)) ev.push(store(g, k, -n * each, id));
    g.flags.baked = true;
  }
  return ev;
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
    // Only what the farm can make. Apples, and cakes with apples, are only wished for when they are ripe.
    const apples = (k: string) => k === APPLES.good || !!RECIPES[k]?.uses[APPLES.good];
    const can = WISHES.goods.filter((k) => (g.made[k] ?? 0) > 0 && (!apples(k) || calendar(g).season === APPLES.season));
    if (can.length) {
      const good = can[Math.min(can.length - 1, Math.floor(dice() * can.length))], amount = between(WISHES.few[good] ?? WISHES.amount, dice);
      s.wish = { good, amount, coins: Math.round(amount * GOODS[good].price * WISHES.pays), packed: false };
      ev.push({ type: 'wish', thing: t.id, good, amount });
    }
  }
  return ev;
}

/** Is everything at home that a neighbour wishes for? Not any more once a girl is on her way with it. */
export const wishReady = (g: GameState, t: Thing) => !!t.shop?.wish && !t.shop.wish.packed && (g.stock[t.shop.wish.good] ?? 0) >= t.shop.wish.amount;
/** A girl puts what was wished for into her basket, so that nothing else can use it before she is there. */
export function packWish(g: GameState, id: number): GameEvent[] {
  const t = g.things.find((q) => q.id === id), wish = t?.shop?.wish;
  if (!t || !wish || !wishReady(g, t)) return [];
  wish.packed = true;
  return [store(g, wish.good, -wish.amount, id)];
}
/** Gives the neighbour what they wished for, out of the basket, or straight from the storage. */
export function grantWish(g: GameState, id: number): GameEvent[] {
  const t = g.things.find((q) => q.id === id), wish = t?.shop?.wish;
  if (!t || !wish) return [];
  const ev = packWish(g, id);
  if (!wish.packed) return [];
  g.coins += wish.coins;
  g.earned += wish.coins;
  t.shop!.wish = null;
  return [...ev, { type: 'coins', amount: wish.coins, thing: id }];
}

/** 'full' means that there is no room for another one: no place in the house, or no free land. */
export type ShopStatus = 'ready' | 'poor' | 'later' | 'locked' | 'soldout' | 'full';
export function shopStatus(g: GameState, item: string): ShopStatus {
  const { gives, many, fromSeason, needs, after } = SHOP[item];
  // An animal that has been sold can be bought again.
  if (!many && (gives.kind === 'animal' ? g.animals.some((a) => a.kind === gives.id) : has(g, item))) return 'soldout';
  // A house that is being built for the first time has no places yet.
  const home = gives.kind === 'animal' && homeOf(gives.id);
  if (home && !places(g, home)) return seasonIndex(g) < fromSeason ? 'later' : 'locked';
  if (gives.kind === 'animal' && ANIMALS[gives.id] && !freePlaces(g, ANIMALS[gives.id].home)) return 'full';
  if (seasonIndex(g) < fromSeason) return 'later';
  if (Object.entries(needs).some(([k, v]) => (g.made[k] ?? 0) < v) || (after && !has(g, after))) return 'locked';
  if (many && gives.kind === 'building' && !hasLand(g, gives.id)) return 'full';
  return g.coins >= SHOP[item].cost ? 'ready' : 'poor';
}

/** Whoever stands where something has just been put steps aside. */
const stepAside = (g: GameState) => { for (const f of g.farmers) Object.assign(f, standing(g.things, f)); };

/** The next hen or sheep gets the look that the fewest have. */
export function nextColour(g: GameState, kind = 'hen'): string {
  const count = (c: string) => g.animals.filter((a) => a.kind === kind && a.colour === c).length;
  return LOOKS[kind].reduce((best, c) => (count(c) < count(best) ? c : best));
}

/** Buys an item. Buildings need the place where they should stand. */
export function buy(g: GameState, item: string, at?: { x: number; y: number }): Thing | Animal | true | null {
  if (shopStatus(g, item) !== 'ready') return null;
  const gives = SHOP[item].gives, cost = SHOP[item].cost;
  let result: Thing | Animal | true = true;
  if (gives.kind === 'building') {
    if (!at || placeProblem(g, gives.id, at.x, at.y)) return null;
    const t = newThing(g.nextId++, gives.id, at.x, at.y);
    if (!inSeason(g, t.kind)) t.away = true;
    if (HOUSES[t.kind]) t.building = HOUSES[t.kind][0].seconds || null;
    g.things.push(t);
    stepAside(g);
    if (t.kind === 'henhouse') addTrough(g);
    result = t;
  } else if (gives.kind === 'animal') {
    const a = newAnimal(g.nextId++, gives.id, ANIMALS[gives.id] ? nextColour(g, gives.id) : gives.id);
    if (ANIMALS[gives.id]?.grazes) a.left = fleeceLeft(g, a);
    g.animals.push(a);
    result = a;
  }
  g.coins -= cost;
  add(g.bought, item, 1);
  if (g.savingFor === item) g.savingFor = null;
  return result;
}

/** The best place for the trough near a henhouse. Only when the whole yard is full it stands somewhere else. */
function troughSpot(g: GameState, home: Thing, ignore?: number) {
  const s = sizeOf(home.kind, home.level), near = { x: home.x + s.w + 1, y: home.y + s.h - 0.5 };
  const spot = suggestSpot(g, 'trough', near, ignore);
  return placeProblem(g, 'trough', spot.x, spot.y, ignore) ? suggestSpot(g, 'trough', near, ignore, 1, true) : spot;
}
/** The henhouse has moved or grown: the trough comes along to the same side of it, or steps aside. */
function followHome(g: GameState, home: Thing, from: { x: number; y: number }): void {
  const t = troughOf(g);
  if (!t) return;
  const fits = (p: { x: number; y: number }) => placeProblem(g, 'trough', p.x, p.y, t.id) === null;
  const same = { x: t.x + home.x - from.x, y: t.y + home.y - from.y };
  Object.assign(t, fits(same) ? same : fits(t) ? { x: t.x, y: t.y } : troughSpot(g, home, t.id));
}
/** The trough comes with the henhouse. A farm from the time before it gets one too, on free ground, full for the hens that live there. */
export function addTrough(g: GameState): void {
  const home = g.things.find((t) => t.kind === 'henhouse');
  if (!home || troughOf(g)) return;
  const at = troughSpot(g, home), t = newThing(g.nextId++, 'trough', at.x, at.y);
  t.feed = oneRound(g) * FEED_ROUNDS;
  g.things.push(t);
  stepAside(g);
}

export function move(g: GameState, id: number, x: number, y: number): boolean {
  const t = g.things.find((q) => q.id === id);
  if (!t || sizeOf(t.kind).fixed || placeProblem(g, t.kind, x, y, id)) return false;
  const from = { x: t.x, y: t.y };
  t.x = x; t.y = y;
  if (t.kind === 'henhouse') followHome(g, t, from);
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
  const from = { x: t.x, y: t.y };
  t.x = at.x; t.y = at.y;
  t.level = level;
  delete t.damaged; delete t.loose;
  if (t.kind === 'henhouse') followHome(g, t, from);
  t.building = step.seconds;
  stepAside(g);
  return true;
}
