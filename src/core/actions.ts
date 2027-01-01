import { ANIMALS, APPLES, bearsApples, CROPS, FEED_ROUNDS, GOODS, GRAZING, MILL, OVEN, RECIPES } from '../data/balance';
import { applesReady, calendar, cropUnlocked, eggsToFetch, feedOnTheWay, feedPortion, fieldsRest, forBaking, grazerOf, harvestOf, hasDrill, houseStep, kept, mangerFill, mangerNeed, millFill, oneRound, ovenFill, ovenRoom, plotJob, recipes, room, seedFrom, spare, stallJob, stallRefill, stallUses, sownNext, toFetch, troughCalls, troughFill, troughOf, wishReady, type SeedFrom } from './rules';
import type { GameState, Thing } from './state';

/** Why something can not be done now. The texts are in sv.sign. */
export type Why = 'busy' | 'poor' | 'unripe' | 'watered' | 'rests' | 'full' | 'noHens' | 'noEggs' | 'enough' | 'noWheat' | 'keepWheat' | 'later' | 'soon' | 'counterFull' | 'noGoods' | 'noShelves' | 'wishFew' | 'noFlour' | 'grinding' | 'millFull' | 'millWheat' | 'kept' | 'noSheep' | 'noWool' | 'keepsWool' | 'grass' | 'noCows' | 'noMilk' | 'baking' | 'ovenOther' | 'ovenFull' | 'forWish' | 'done' | `lack.${string}`;

/** One job on the sign that opens at a thing. */
export interface Action {
  id: 'mend' | 'board' | 'ladybirds' | 'sow' | 'swap' | 'water' | 'harvest' | 'eggs' | 'feed' | 'pick' | 'stock' | 'coins' | 'choose' | 'grant' | 'flour' | 'grind' | 'shear' | 'winterFeed' | 'milk' | 'feedCows' | 'take' | 'bake';
  /** Where the girl goes. The henhouse also offers to fill the trough. */
  target: number;
  /** What is sown, baked or given away. */
  good?: string;
  /** How much of it, or how many eggs are fetched. */
  amount?: number;
  /** What it takes from the storage. */
  uses?: Record<string, number>;
  /** The girl who goes there puts in this many at most, so that what the button says is what happens. */
  most?: number;
  /** So many are on their way already, from earlier taps. */
  ordered?: number;
  coins?: number;
  seed?: SeedFrom;
  /** The one that was chosen last, of several of the same kind. A second tap does it. */
  usual?: true;
  /** Not possible now, and why. */
  no?: Why;
  /** With `kept`: how much of which good stays at home. */
  keeps?: { good: string; amount: number };
}
const keeps = (g: GameState, good: string) => ({ no: 'kept' as const, keeps: { good, amount: Math.min(g.stock[good] ?? 0, kept(g, good).all) } });
/** What a girl takes along of the food that she gives the animals. The neighbour may give the rest. */
const food = (g: GameState, good: string, amount: number) => { const own = Math.min(amount, g.stock[good] ?? 0); return amount > 0 ? { most: amount, ...(own && { uses: { [good]: own } }) } : {}; };

/** These things have a sign. The house, the barn and the cart open their panel at once, because there is only one thing to do. */
export const hasSign = (t: Thing) => ['plot', 'henhouse', 'trough'].includes(t.kind) || bearsApples(t.kind) || !!t.shop || !!t.mill || !!t.manger || !!t.oven;

/** Jobs that a finger has already asked for at a thing and that are not done yet. */
export type Queued = (thing: number) => string[];

function plotActions(g: GameState, t: Thing, queued: string[]): Action[] {
  const kinds = Object.keys(CROPS).filter((k) => cropUnlocked(g, k)), drill = hasDrill(g);
  const seeds = (id: 'sow' | 'swap', not?: string): Action[] => kinds.filter((k) => k !== not).map((good) => {
    const seed = seedFrom(g, good);
    return { id, target: t.id, good, ...(seed ? { seed } : { no: 'poor' as const }), ...(seed === 'own' ? { amount: CROPS[good].ownSeed } : seed === 'gift' ? {} : { coins: CROPS[good].seedCost }) };
  });
  // Another crop can be chosen at any time. What is ripe is harvested first, what still grows is replaced at once.
  const growing = plotJob(g, t) !== 'harvest' && t.crop, coming = queued.includes('sow');
  const others = seeds('swap', growing && !coming ? (t.next ? undefined : growing.kind) : sownNext(t)), busy = queued.length > 0 && { no: 'busy' as const };
  // A field that waits for the harvest can already be sown: that is done right after it.
  if (busy && !drill && queued.every((q) => q === 'harvest')) return seeds('sow');
  if (!t.crop) return busy ? [...seeds('sow').filter((a) => a.good === sownNext(t)).map((a): Action => ({ ...a, ...busy })), ...others] : seeds('sow');
  if (!growing) {
    const full = room(g, t.crop.kind) < harvestOf(g, t.crop) && { no: 'full' as const };
    return [{ id: 'harvest', target: t.id, ...full, ...busy }, ...others.map((a) => ({ ...a, ...full }))];
  }
  const unripe: Action = { id: 'harvest', target: t.id, no: 'unripe' };
  if (t.crop.pests !== undefined) return [{ id: 'ladybirds', target: t.id, ...busy }, unripe, ...others];
  const no: Why | null = busy ? 'busy' : fieldsRest(g) ? 'rests' : t.crop.watered ? 'watered' : null;
  return [{ id: 'water', target: t.id, ...(no && { no }) }, unripe, ...others];
}

/** Every tap puts in one portion, and more taps are added to the same trip as at the mill. */
function feed(g: GameState, queued: Queued, ordered: (thing: number) => number): Action[] {
  const trough = troughOf(g);
  if (!trough) return [];
  const wheat = g.stock[ANIMALS.hen.feed] ?? 0, has = ordered(trough.id), more = Math.max(0, Math.min(feedPortion(g), troughFill(g) - has));
  const no: Why | null = !g.animals.some((a) => ANIMALS[a.kind]?.home === 'henhouse') ? 'noHens' : queued(trough.id).length && !has ? 'busy' : more > 0 ? null
    : troughCalls(g) && !has ? 'noWheat' : wheat > has && trough.feed! + has < oneRound(g) * FEED_ROUNDS ? 'keepWheat' : 'enough';
  return [{ id: 'feed', target: trough.id, ...(has && { ordered: has }), ...(no ? { no } : food(g, ANIMALS.hen.feed, more)) }];
}

function henhouseActions(g: GameState, t: Thing, queued: Queued, ordered: (thing: number) => number): Action[] {
  const { good, yield: n } = ANIMALS.hen;
  const no: Why | null = !g.animals.some((a) => ANIMALS[a.kind]?.home === t.kind) ? 'noHens' : !toFetch(g, t.kind) ? 'noEggs' : queued(t.id).length ? 'busy' : room(g, good) < n ? 'full' : null;
  // She also fills a trough that is nearly empty, and then the button says so.
  return [{ id: 'eggs', target: t.id, ...(no ? { no } : { amount: eggsToFetch(g), ...food(g, ANIMALS.hen.feed, feedOnTheWay(g)) }) }, ...feed(g, queued, ordered)];
}

function treeAction(g: GameState, t: Thing, queued: string[]): Action {
  const no: Why | null = calendar(g).season !== APPLES.season ? 'later' : !applesReady(g, t) ? 'soon' : queued.length ? 'busy' : room(g, APPLES.good) < APPLES.yield ? 'full' : null;
  return { id: 'pick', target: t.id, ...(no && { no }) };
}

function stallActions(g: GameState, t: Thing, all: string[]): Action[] {
  // While one girl hands over a wish, the other one can fill the counter.
  const queued = all.filter((q) => q !== 'give');
  const s = t.shop!, out: Action[] = [], coins = s.box ? { coins: s.box } : {}, goods = stallRefill(g, t);
  const saved = s.shelves.find((k) => (s.goods[k] ?? 0) < houseStep(t)!.room && (g.stock[k] ?? 0) > 0);
  // One visit does both: fetches the coins and fills the counter.
  if (stallJob(g, t)) out.push({ id: goods ? 'stock' : 'coins', target: t.id, ...coins, ...(goods && !queued.length && { uses: stallUses(g, t) }), ...(queued.length ? { no: 'busy' as const } : {}) });
  else if (saved) out.push({ id: 'stock', target: t.id, ...keeps(g, saved) });
  else out.push({ id: 'stock', target: t.id, no: !s.shelves.length ? 'noShelves' : s.shelves.every((k) => (s.goods[k] ?? 0) >= houseStep(t)!.room) ? 'counterFull' : 'noGoods' });
  out.push({ id: 'choose', target: t.id });
  if (s.wish && GOODS[s.wish.good]) out.push({ id: 'grant', target: t.id, good: s.wish.good, amount: s.wish.amount, coins: s.wish.coins, ...(s.wish.packed ? { no: 'busy' as const } : wishReady(g, t) ? {} : { no: 'wishFew' as const }) });
  return out;
}

/**
 * To fetch the flour uses nothing. To grind pours in one portion for every tap, and takes home the flour that is ready on
 * the same visit. More taps before the girl has done it are added to the same trip. `ordered` is what she carries already.
 */
function millActions(g: GameState, t: Thing, queued: string[], ordered: number): Action[] {
  const { wheat, flour } = t.mill!, blocked = flour > room(g, MILL.to), busy = queued.length > 0;
  const more = Math.max(0, Math.min(MILL.portion, millFill(g, t) - ordered));
  const noFlour: Why | null = !flour ? (wheat ? 'grinding' : 'noFlour') : busy ? 'busy' : room(g, MILL.to) < 1 ? 'full' : null;
  const noWheat: Why | null = wheat + ordered >= MILL.holds ? 'millFull' : !more ? ((g.stock[MILL.from] ?? 0) > ordered ? 'kept' : 'millWheat') : blocked ? 'full' : null;
  // No wheat is poured in while flour has to stay in the mill.
  const pour = blocked ? 0 : more, takes = { most: pour, ...(pour && { uses: { [MILL.from]: pour } }) };
  return [
    { id: 'flour', target: t.id, good: MILL.to, ...(flour ? { amount: flour } : {}), ...(noFlour ? { no: noFlour } : { most: 0 }) },
    { id: 'grind', target: t.id, good: MILL.to, ...(more ? { amount: more } : {}), ...(ordered && { ordered }), ...(noWheat === 'kept' ? keeps(g, MILL.from) : noWheat ? { no: noWheat } : takes) },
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

/** To fetch what is ready, and one button for each recipe. To fetch uses nothing. To bake puts in one portion, and takes home what is ready on the same visit. More taps are added as at the mill. */
function ovenActions(g: GameState, t: Thing, queued: string[], ordered: number): Action[] {
  const { choice, kind, dough, ready } = t.oven!, full = ready > room(g, kind), busy = queued.length > 0;
  /** What she carries already of this kind. */
  const carried = (good: string) => (good === choice ? ordered : 0);
  const next = (good: string) => Math.max(0, Math.min(OVEN.portion, ovenFill(g, t, good) - carried(good)));
  const takes = (good: string) => {
    const n = full ? 0 : next(good);
    return { most: n, ...(n && { uses: Object.fromEntries(Object.entries(RECIPES[good].uses).map(([k, each]) => [k, n * each])) }) };
  };
  const bake = recipes(g).map((good): Action => {
    const n = next(good), has = carried(good), missing = Object.entries(RECIPES[good].uses).find(([k, each]) => forBaking(g, k) < each * (has + 1));
    const lack = (): Why => {
      const [k, each] = missing!, need = each * (has + 1);
      return (g.stock[k] ?? 0) < need ? `lack.${k}` : spare(g, k) < need ? 'kept' : 'forWish';
    };
    const no: Why | null = dough && kind !== good ? 'ovenOther' : ovenRoom(t, good) <= has ? 'ovenFull' : ordered && !has ? 'busy' : missing ? lack() : full ? 'full' : null;
    return { id: 'bake', target: t.id, good, ...(n ? { amount: n } : {}), ...(has && { ordered: has }), ...(good === choice ? { usual: true as const } : {}), ...(no === 'kept' ? keeps(g, missing![0]) : no ? { no } : takes(good)) };
  });
  if (!dough && !ready) return bake;
  const no: Why | null = !ready ? 'baking' : busy ? 'busy' : room(g, kind) < 1 ? 'full' : null;
  return [{ id: 'take', target: t.id, good: kind, ...(ready ? { amount: ready } : {}), ...(no ? { no } : { most: 0 }) }, ...bake];
}

/** What the girls can do at a thing now, and what they can not do yet. */
export function actionsAt(g: GameState, t: Thing, queued: Queued = () => [], ordered: (thing: number) => number = () => 0): Action[] {
  // Whatever is chosen at a damaged house, she mends it on the same visit. Mending alone uses nothing at the mill and the oven.
  if (t.damaged || t.loose) return [{ id: t.damaged ? 'mend' : 'board', target: t.id, ...((t.mill || t.oven) && { most: 0 }), ...(queued(t.id).length && { no: 'busy' as const }) }, ...usualActions(g, t, queued, ordered)];
  return usualActions(g, t, queued, ordered);
}
function usualActions(g: GameState, t: Thing, queued: Queued, ordered: (thing: number) => number): Action[] {
  if (t.kind === 'plot') return plotActions(g, t, queued(t.id));
  if (t.kind === 'henhouse') return henhouseActions(g, t, queued, ordered);
  if (t.kind === 'trough') return feed(g, queued, ordered);
  if (bearsApples(t.kind)) return [treeAction(g, t, queued(t.id))];
  if (t.manger) return foldActions(g, t, queued(t.id));
  if (t.mill) return millActions(g, t, queued(t.id), ordered(t.id));
  if (t.oven) return ovenActions(g, t, queued(t.id), ordered(t.id));
  return t.shop ? stallActions(g, t, queued(t.id)) : [];
}

/** The action that a second tap does: the most useful one that is possible. `seed` is what grew on the field before. */
export function suggested(all: Action[], seed: string): Action | undefined {
  // Another crop is only for those who look for it, never for a quick second tap.
  const can = all.filter((a) => !a.no && a.id !== 'swap');
  return can.find((a) => a.id === 'mend' || a.id === 'board') ?? can.find((a) => a.id === 'grant') ?? can.find((a) => a.id === 'sow' && a.good === seed) ?? can.find((a) => a.id === 'take') ?? can.find((a) => a.usual) ?? can[0];
}
