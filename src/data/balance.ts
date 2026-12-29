/**
 * All numbers of the game: prices, times and unlocks.
 *
 * RULE: ids in this file end up in the girls' saves. Never rename or remove an id.
 * An item that should disappear from the game gets `retired: true` instead.
 */

export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
export type Season = (typeof SEASONS)[number];
export const SEASON_SECONDS = 300;

/**
 * How fast crops grow in each season, 1 = the time in CROPS. `all` counts for every crop without its own number.
 * Every season gives something special, so a slow winter is made up for by a quick spring.
 */
export const GROWTH: Record<Season, Record<string, number>> = {
  spring: { all: 1.25 },
  summer: { all: 1, flower: 1.25 },
  autumn: { all: 1 },
  winter: { all: 0.6 },
};
/** Extra goods from every harvested plot. */
export const HARVEST_EXTRA: Partial<Record<Season, Record<string, number>>> = { autumn: { wheat: 1, carrot: 1 } };
/** Apple trees carry fruit in this season. New apples ripen after a while. */
export const APPLES = { season: 'autumn' as Season, good: 'apple', yield: 4, seconds: 75 };
/** Animals like company in winter: petting counts this many times. */
export const WINTER_PET = 2;

/** Good days at the market. `from` and `to` are parts of the season, `prices` replace the usual ones. */
export interface Market { season: Season; from: number; to: number; prices: Record<string, number> }
export const MARKETS: Record<string, Market> = {
  midsummer: { season: 'summer', from: 0.35, to: 0.75, prices: { flower: 12 } },
  harvest: { season: 'autumn', from: 0.5, to: 0.9, prices: { wheat: 3, carrot: 7, apple: 6 } },
  christmas: { season: 'winter', from: 0.2, to: 0.6, prices: { wheat: 3, egg: 9, apple: 8 } },
};
/** Every second summer, never the first, ends with dry weather. Plots without water grow slowly then, nothing withers. */
export const DRY = { season: 'summer' as Season, from: 0.75, to: 1, everyYears: 2, growth: 0.5 };

/**
 * In a full winter the fields rest under the snow until spring. It needs work to do indoors, so it only comes
 * from this year on and when one of these shop items is owned. Add the mill, the oven and so on when they are built.
 */
export const FULL_WINTER_FROM_YEAR = 2;
export const INDOOR_WORK: string[] = [];

export interface Good { price: number; icon: string }
export const GOODS: Record<string, Good> = {
  wheat: { price: 2, icon: 'icon.wheat' },
  carrot: { price: 5, icon: 'icon.carrot' },
  flower: { price: 8, icon: 'icon.flower' },
  egg: { price: 6, icon: 'icon.egg' },
  apple: { price: 4, icon: 'icon.apple' },
};

export interface Crop { seconds: number; yield: number; needs?: string }
export const CROPS: Record<string, Crop> = {
  wheat: { seconds: 20, yield: 2 },
  carrot: { seconds: 45, yield: 2, needs: 'carrots' },
  flower: { seconds: 60, yield: 2, needs: 'flowers' },
};
/** The very first sowing ripens faster, so the game starts moving at once. */
export const FIRST_CROP_SECONDS = 10;
/** Watering takes away this share of the time that is left. */
export const WATER_BONUS = 0.25;

export interface AnimalKind { seconds: number; good: string; yield: number; feed: string; feedAmount: number; home: string }
export const ANIMALS: Record<string, AnimalKind> = {
  hen: { seconds: 40, good: 'egg', yield: 1, feed: 'wheat', feedAmount: 1, home: 'henhouse' },
};
export const HEN_COLOURS = ['white', 'brown', 'black'] as const;
export const MAX_TRUST = 5;
/** Trust points needed for each heart. One stroke session or one feeding gives points. */
export const TRUST_PER_HEART = 10;
export const TRUST_FEED = 1;
export const TRUST_PET = 5;
/** Seconds before petting the same animal raises trust again. */
export const PET_REST = 60;
/** An animal with full trust gives one extra product every this many times. */
export const FULL_TRUST_BONUS_EVERY = 5;

export interface Building { w: number; h: number; solid: boolean; fixed?: boolean }
/** Everything that stands on the grid. Sizes are in squares. */
export const BUILDINGS: Record<string, Building> = {
  house: { w: 6, h: 2, solid: true, fixed: true },
  cart: { w: 2, h: 1, solid: true, fixed: true },
  henhouse: { w: 3, h: 2, solid: true },
  plot: { w: 2, h: 2, solid: false },
  barn: { w: 5, h: 3, solid: true },
  stall: { w: 3, h: 2, solid: true },
  flagpole: { w: 1, h: 1, solid: true },
  appletree: { w: 1, h: 1, solid: true },
  laundry: { w: 3, h: 1, solid: true },
  woodpile: { w: 2, h: 1, solid: true },
};

/** One step of a house that can be improved. `room` is places for animals, or how much of each kind of goods it holds. */
export interface HouseStep {
  w: number; h: number; room: number;
  cost: number;
  /** Lifetime production needed before it can be built. */
  needs: Record<string, number>;
  /** How long building takes. The house works as before meanwhile. */
  seconds: number;
}
/**
 * Houses that can be improved. The first step is the house as it is bought, with the size from BUILDINGS.
 * A step may never have less room or be smaller than the one before. Pictures are called `henhouse`, `henhouse.2`, `henhouse.3`.
 */
export const HOUSES: Record<string, HouseStep[]> = {
  henhouse: [
    { w: 3, h: 2, room: 4, cost: 0, needs: {}, seconds: 0 },
    { w: 5, h: 2, room: 7, cost: 150, needs: { egg: 10 }, seconds: 20 },
    { w: 6, h: 3, room: 10, cost: 500, needs: { egg: 60 }, seconds: 40 },
  ],
  barn: [
    { w: 5, h: 3, room: 150, cost: 0, needs: {}, seconds: 0 },
    { w: 6, h: 3, room: 300, cost: 450, needs: { carrot: 40 }, seconds: 20 },
    { w: 7, h: 3, room: 600, cost: 1200, needs: { carrot: 120 }, seconds: 40 },
  ],
};

export interface ShopItem {
  /** Price of the first copy, the second copy and so on. More animals cost the last price: only their house limits them. */
  costs: number[];
  /** Seasons since the start of the game: 0 is spring of year 1. */
  fromSeason: number;
  /** Lifetime production needed before it can be bought. */
  needs: Record<string, number>;
  gives: { kind: 'building'; id: string } | { kind: 'animal'; id: string } | { kind: 'upgrade' };
  icon: string;
}
export const SHOP: Record<string, ShopItem> = {
  plot: { costs: [25, 40, 60, 90, 250, 300, 350, 400], fromSeason: 0, needs: {}, gives: { kind: 'building', id: 'plot' }, icon: 'icon.plot' },
  hen: { costs: [40, 60, 90, 130], fromSeason: 0, needs: { wheat: 10 }, gives: { kind: 'animal', id: 'hen' }, icon: 'hen.white.idle' },
  carrots: { costs: [80], fromSeason: 1, needs: { wheat: 30 }, gives: { kind: 'upgrade' }, icon: 'icon.carrot' },
  flowers: { costs: [120], fromSeason: 1, needs: { egg: 5 }, gives: { kind: 'upgrade' }, icon: 'icon.flower' },
  barn: { costs: [250], fromSeason: 2, needs: { carrot: 10 }, gives: { kind: 'building', id: 'barn' }, icon: 'barn' },
  stall: { costs: [350], fromSeason: 3, needs: { egg: 25 }, gives: { kind: 'building', id: 'stall' }, icon: 'stall' },
};
export const STALL_BONUS = 0.1;

/** Room for each kind of goods without a barn. */
export const STORAGE_BASE = 40;

export const CART_SECONDS = 6;

export const WORLD = { w: 40, h: 26 };
/** Squares nothing can stand on: the lake and the trees round the edge. */
export function isWild(x: number, y: number): boolean {
  if (x < 2 || y < 2 || x >= WORLD.w - 2 || y >= WORLD.h - 1) return true;
  return x >= 31 && y >= 20;
}

/** The painted sand path. Allowed to build on, but not where a new thing is suggested first. */
export const onPath = (x: number, y: number) => x >= 13 && x <= 18 && y >= 7;

export const START = {
  coins: 0,
  farmers: [{ x: 15, y: 10, look: 'a' }, { x: 17, y: 11, look: 'b' }],
  things: [
    { kind: 'house', x: 11, y: 5 },
    { kind: 'henhouse', x: 6, y: 9 },
    { kind: 'cart', x: 17, y: 16 },
    { kind: 'flagpole', x: 18, y: 8 },
    { kind: 'appletree', x: 8, y: 7 },
    { kind: 'appletree', x: 5, y: 7 },
    { kind: 'laundry', x: 20, y: 7 },
    { kind: 'woodpile', x: 9, y: 6 },
    { kind: 'plot', x: 20, y: 11 },
    { kind: 'plot', x: 22, y: 11 },
    { kind: 'plot', x: 20, y: 13 },
    { kind: 'plot', x: 22, y: 13 },
  ],
};
