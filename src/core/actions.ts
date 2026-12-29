import { ANIMALS, APPLES, CROPS, FEED_ROUNDS, GOODS, GRAZING, MILL, RECIPES } from '../data/balance';
import { applesReady, calendar, cropUnlocked, fieldsRest, forBaking, grazerOf, harvestOf, hasDrill, houseStep, kept, mangerFill, mangerNeed, millFill, ovenFill, ovenRoom, plotJob, portionOf, recipes, room, roundsLeft, seedFrom, spare, stallJob, stallRefill, stallUses, toFetch, troughCalls, troughFill, troughOf, wishReady, type SeedFrom } from './rules';
import type { GameState, Thing } from './state';

/** Why something can not be done now. The texts are in sv.ring. */
export type Why = 'busy' | 'poor' | 'unripe' | 'watered' | 'rests' | 'full' | 'noHens' | 'noEggs' | 'enough' | 'noWheat' | 'keepWheat' | 'later' | 'soon' | 'counterFull' | 'noGoods' | 'noShelves' | 'wishFew' | 'noFlour' | 'grinding' | 'millFull' | 'millWheat' | 'kept' | 'noSheep' | 'noWool' | 'keepsWool' | 'grass' | 'noCows' | 'noMilk' | 'baking' | 'ovenOther' | 'ovenFull' | 'forWish' | `lack.${string}`;

/** One button of the ring that opens at a thing. */
export interface Action {
  id: 'mend' | 'board' | 'ladybirds' | 'sow' | 'swap' | 'water' | 'harvest' | 'eggs' | 'feed' | 'pick' | 'stock' | 'coins' | 'choose' | 'grant' | 'flour' | 'grind' | 'shear' | 'winterFeed' | 'milk' | 'feedCows' | 'take' | 'bake' | 'portion';
  /** Where the girl goes. The henhouse also offers to fill the trough. */
  target: number;
  /** What is sown, baked or given away. */
  good?: string;
  amount?: number;
  /** What it takes from the storage. */
  uses?: Record<string, number>;
  /** The girl who goes there puts in this many at most, so that what the button says is what happens. */
  most?: number;
  coins?: number;
  seed?: SeedFrom;
  /** What a second tap does, if there is a choice between things of the same kind. */
  usual?: true;
  /** Not possible now, and why. */
  no?: Why;
  /** With `kept`: how much of which good stays at home. */
  keeps?: { good: string; amount: number };
}
const keeps = (g: GameState, good: string) => ({ no: 'kept' as const, keeps: { good, amount: Math.min(g.stock[good] ?? 0, kept(g, good).all) } });
/** What a girl takes along of the food that she gives the animals. The neighbour may give the rest. */
const food = (g: GameState, good: string, amount: number) => { const own = Math.min(amount, g.stock[good] ?? 0); return amount > 0 ? { most: amount, ...(own && { uses: { [good]: own } }) } : {}; };
/** How much goes into the mill or the oven on one visit. A tap changes it. */
const portion = (t: Thing): Action => ({ id: 'portion', target: t.id, amount: portionOf(t) });

/** These things have a ring. The house, the barn and the cart open their panel at once, because there is only one thing to do. */
export const hasRing = (t: Thing) => ['plot', 'henhouse', 'trough', 'appletree'].includes(t.kind) || !!t.shop || !!t.mill || !!t.manger || !!t.oven;

/** Jobs that a finger has already asked for at a thing and that are not done yet. */
export type Queued = (thing: number) => string[];

function plotActions(g: GameState, t: Thing, queued: string[]): Action[] {
  const kinds = Object.keys(CROPS).filter((k) => cropUnlocked(g, k)), drill = hasDrill(g);
  const seeds = (id: 'sow' | 'swap', not?: string): Action[] => kinds.filter((k) => k !== not).map((good) => {
    const seed = seedFrom(g, good);
    return { id, target: t.id, good, ...(seed ? { seed } : { no: 'poor' as const }), ...(seed === 'own' ? { amount: CROPS[good].ownSeed } : seed === 'gift' ? {} : { coins: CROPS[good].seedCost }) };
  });
  const busy = (all: Action[]) => all.map((a): Action => (queued.length ? { ...a, no: 'busy' } : a));
  // A field that waits for the harvest can already be sown: that is done right after it.
  if (queued.length && !drill && queued.every((q) => q === 'harvest')) return seeds('sow');
  if (!t.crop) return busy(seeds('sow'));
  if (plotJob(g, t) === 'harvest') {
    const { kind } = t.crop, amount = harvestOf(g, t.crop);
    const full = room(g, kind) < amount ? { no: 'full' as const } : {};
    // The seed drill sows the same again, unless the girls choose something else.
    return busy([{ id: 'harvest', target: t.id, ...full }, ...(drill ? seeds('swap', kind).map((a) => ({ ...a, ...full })) : [])]);
  }
  const no: Why | null = queued.length ? 'busy' : fieldsRest(g) ? 'rests' : t.crop.watered ? 'watered' : null;
  if (t.crop.pests !== undefined) return [{ id: 'ladybirds', target: t.id, ...(queued.length && { no: 'busy' as const }) }, { id: 'harvest', target: t.id, no: 'unripe' }];
  return [{ id: 'water', target: t.id, ...(no && { no }) }, { id: 'harvest', target: t.id, no: 'unripe' }];
}

function feed(g: GameState, queued: Queued): Action[] {
  const trough = troughOf(g);
  if (!trough) return [];
  const wheat = g.stock[ANIMALS.hen.feed] ?? 0;
  const no: Why | null = !g.animals.some((a) => ANIMALS[a.kind]?.home === 'henhouse') ? 'noHens' : queued(trough.id).length ? 'busy' : troughFill(g) > 0 ? null
    : troughCalls(g) ? 'noWheat' : wheat > 0 && roundsLeft(g, trough.feed!) < FEED_ROUNDS ? 'keepWheat' : 'enough';
  return [{ id: 'feed', target: trough.id, ...(no ? { no } : food(g, ANIMALS.hen.feed, troughFill(g))) }];
}

function henhouseActions(g: GameState, t: Thing, queued: Queued): Action[] {
  const { good, yield: n } = ANIMALS.hen;
  const no: Why | null = !g.animals.some((a) => ANIMALS[a.kind]?.home === t.kind) ? 'noHens' : !toFetch(g, t.kind) ? 'noEggs' : queued(t.id).length ? 'busy' : room(g, good) < n ? 'full' : null;
  // She also fills a trough that is nearly empty.
  return [{ id: 'eggs', target: t.id, ...(no ? { no } : troughCalls(g) ? food(g, ANIMALS.hen.feed, troughFill(g)) : {}) }, ...feed(g, queued)];
}

function treeAction(g: GameState, t: Thing, queued: string[]): Action {
  const no: Why | null = calendar(g).season !== APPLES.season ? 'later' : !applesReady(g, t) ? 'soon' : queued.length ? 'busy' : room(g, APPLES.good) < APPLES.yield ? 'full' : null;
  return { id: 'pick', target: t.id, ...(no && { no }) };
}

function stallActions(g: GameState, t: Thing, queued: string[]): Action[] {
  const s = t.shop!, out: Action[] = [], coins = s.box ? { coins: s.box } : {}, goods = stallRefill(g, t);
  const saved = s.shelves.find((k) => (s.goods[k] ?? 0) < houseStep(t)!.room && (g.stock[k] ?? 0) > 0);
  // One visit does both: fetches the coins and fills the counter.
  if (stallJob(g, t)) out.push({ id: goods ? 'stock' : 'coins', target: t.id, ...coins, ...(goods && !queued.length && { uses: stallUses(g, t) }), ...(queued.length ? { no: 'busy' as const } : {}) });
  else if (saved) out.push({ id: 'stock', target: t.id, ...keeps(g, saved) });
  else out.push({ id: 'stock', target: t.id, no: !s.shelves.length ? 'noShelves' : s.shelves.every((k) => (s.goods[k] ?? 0) >= houseStep(t)!.room) ? 'counterFull' : 'noGoods' });
  out.push({ id: 'choose', target: t.id });
  if (s.wish && GOODS[s.wish.good]) out.push({ id: 'grant', target: t.id, good: s.wish.good, amount: s.wish.amount, coins: s.wish.coins, ...(wishReady(g, t) ? {} : { no: 'wishFew' as const }) });
  return out;
}

/** Whichever is chosen, one visit does both: fetches the flour and pours in more wheat. */
function millActions(g: GameState, t: Thing, queued: string[]): Action[] {
  const { wheat, flour } = t.mill!, more = millFill(g, t), full = room(g, MILL.to) < 1;
  const noFlour: Why | null = !flour ? (wheat ? 'grinding' : 'noFlour') : queued.length ? 'busy' : full ? 'full' : null;
  const noWheat: Why | null = wheat >= MILL.holds ? 'millFull' : more <= 0 ? (g.stock[MILL.from] ? 'kept' : 'millWheat') : queued.length ? 'busy' : flour > room(g, MILL.to) ? 'full' : null;
  // No wheat is poured in while flour has to stay in the mill.
  const pour = Math.max(0, flour > room(g, MILL.to) ? 0 : more), takes = { most: pour, ...(pour && { uses: { [MILL.from]: pour } }) };
  return [
    { id: 'flour', target: t.id, good: MILL.to, ...(flour ? { amount: flour } : {}), ...(noFlour ? { no: noFlour } : takes) },
    { id: 'grind', target: t.id, good: MILL.to, ...(more > 0 ? { amount: more } : {}), ...(noWheat === 'kept' ? keeps(g, MILL.from) : noWheat ? { no: noWheat } : takes) },
    portion(t),
  ];
}

/** Shearing or milking, and winter food. Whichever is chosen, one visit does both. */
function foldActions(g: GameState, t: Thing, queued: string[]): Action[] {
  const { good, yield: n, keepsIn, feed } = grazerOf(t), cows = good === 'milk', { season } = calendar(g), flock = g.animals.some((a) => ANIMALS[a.kind]?.home === t.kind && a.grow === null);
  const fetch = toFetch(g, t.kind), more = mangerFill(g, t);
  const none = cows ? 'noCows' : 'noSheep';
  const noWool: Why | null = !flock ? none : season === keepsIn ? 'keepsWool' : !fetch ? (cows ? 'noMilk' : 'noWool') : queued.length ? 'busy' : room(g, good) < n ? 'full' : null;
  const noFeed: Why | null = !flock ? none : season !== GRAZING.fed && season !== GRAZING.ready ? 'grass' : t.manger!.feed >= mangerNeed(g, t) ? 'enough'
    : more <= 0 ? ((g.stock[feed] ?? 0) > 0 ? 'keepWheat' : 'noWheat') : queued.length ? 'busy' : null;
  return [
    { id: cows ? 'milk' : 'shear', target: t.id, ...(noWool ? { no: noWool } : food(g, feed, more)) },
    { id: cows ? 'feedCows' : 'winterFeed', target: t.id, ...(noFeed ? { no: noFeed } : food(g, feed, more)) },
  ];
}

/** To fetch what is ready, and one button for each recipe. All of them fetch, and fill the oven with what was chosen last. */
function ovenActions(g: GameState, t: Thing, queued: string[]): Action[] {
  const { choice, kind, dough, ready } = t.oven!, full = ready > room(g, kind);
  const takes = (good: string) => {
    const n = full ? 0 : Math.max(0, ovenFill(g, t, good));
    return { most: n, ...(n && { uses: Object.fromEntries(Object.entries(RECIPES[good].uses).map(([k, each]) => [k, n * each])) }) };
  };
  const bake = recipes(g).map((good): Action => {
    const n = ovenFill(g, t, good), missing = Object.entries(RECIPES[good].uses).find(([k, each]) => forBaking(g, k) < each);
    const no: Why | null = dough && kind !== good ? 'ovenOther' : !ovenRoom(t, good) ? 'ovenFull' : missing ? ((g.stock[missing[0]] ?? 0) < missing[1] ? `lack.${missing[0]}` : spare(g, missing[0]) < missing[1] ? 'kept' : 'forWish') : queued.length ? 'busy' : full ? 'full' : null;
    return { id: 'bake', target: t.id, good, ...(n > 0 ? { amount: n } : {}), ...(good === choice && !ready ? { usual: true as const } : {}), ...(no === 'kept' ? keeps(g, missing![0]) : no ? { no } : takes(good)) };
  });
  if (!dough && !ready) return [...bake, portion(t)];
  const no: Why | null = !ready ? 'baking' : queued.length ? 'busy' : room(g, kind) < 1 ? 'full' : null;
  return [{ id: 'take', target: t.id, good: kind, ...(ready ? { amount: ready, usual: true as const } : {}), ...(no ? { no } : takes(choice)) }, ...bake, portion(t)];
}

/** What the girls can do at a thing now, and what they can not do yet. */
export function actionsAt(g: GameState, t: Thing, queued: Queued = () => []): Action[] {
  // Whatever is chosen at a damaged house, she mends it on the same visit.
  if (t.damaged || t.loose) return [{ id: t.damaged ? 'mend' : 'board', target: t.id, ...(queued(t.id).length && { no: 'busy' as const }) }, ...usualActions(g, t, queued)];
  return usualActions(g, t, queued);
}
function usualActions(g: GameState, t: Thing, queued: Queued): Action[] {
  if (t.kind === 'plot') return plotActions(g, t, queued(t.id));
  if (t.kind === 'henhouse') return henhouseActions(g, t, queued);
  if (t.kind === 'trough') return feed(g, queued);
  if (t.kind === 'appletree') return [treeAction(g, t, queued(t.id))];
  if (t.manger) return foldActions(g, t, queued(t.id));
  if (t.mill) return millActions(g, t, queued(t.id));
  if (t.oven) return ovenActions(g, t, queued(t.id));
  return t.shop ? stallActions(g, t, queued(t.id)) : [];
}

/** The action that a second tap does: the most useful one that is possible. `seed` is what was sown last. */
export function suggested(all: Action[], seed: string): Action | undefined {
  const can = all.filter((a) => !a.no && a.id !== 'portion');
  return can.find((a) => a.id === 'mend' || a.id === 'board') ?? can.find((a) => a.id === 'grant') ?? can.find((a) => a.id === 'sow' && a.good === seed) ?? can.find((a) => a.usual) ?? can[0];
}
