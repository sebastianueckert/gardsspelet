/**
 * All numbers of the game: prices, times and unlocks.
 *
 * RULE: ids in this file end up in the girls' saves. Never rename or remove an id.
 * An item that should disappear from the game gets `retired: true` instead.
 */

export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
export type Season = (typeof SEASONS)[number];
/**
 * How fast the clock of the farm goes: 1 second for the girls is this much on the farm. Every time in this file is farm time,
 * so a season of 300 takes 375 seconds and a year 25 minutes. The girls, their animals and the music move as fast as ever.
 * To make the whole game calmer or quicker, change only this number: prices and times keep their balance, and so do the saves.
 */
export const CLOCK = 0.8;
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
export const HARVEST_EXTRA: Partial<Record<Season, Record<string, number>>> = { autumn: { wheat: 2, carrot: 2 } };
/** Apple trees carry fruit in this season, the two old ones and those that are bought. New apples ripen after a while. */
export const APPLES = { season: 'autumn' as Season, good: 'apple', yield: 8, seconds: 150 };
/** Animals like company in winter: petting counts this many times. */
export const WINTER_PET = 2;

/** Good days at the market. `from` and `to` are parts of the season, `prices` replace the usual ones. */
export interface Market { season: Season; from: number; to: number; prices: Record<string, number> }
export const MARKETS: Record<string, Market> = {
  midsummer: { season: 'summer', from: 0.35, to: 0.75, prices: { flower: 12 } },
  harvest: { season: 'autumn', from: 0.5, to: 0.9, prices: { wheat: 3, carrot: 7, apple: 6 } },
  christmas: { season: 'winter', from: 0.2, to: 0.6, prices: { wheat: 3, egg: 9, apple: 8, flour: 8, bread: 26, carrotcake: 52, applecake: 50, cinnamonbun: 58, wool: 15 } },
};
/**
 * Every second summer, never the first, ends with a dry spell. Plots without water grow slowly then, and the plants droop.
 * After `patience` seconds without water they look withered and give `loses` less. Watering makes them as good as new.
 */
export const DRY = { season: 'summer' as Season, from: 0.75, to: 1, everyYears: 2, growth: 0.5, patience: 30, loses: 2 };
/**
 * Small setbacks: at most one in a season, never in year 1 and never in winter, when food may be scarce. Nobody has to hurry,
 * everything can be put right, and nothing new comes while something old still waits. A summer with a dry spell has no other.
 */
export const TROUBLE = {
  fromYear: 2,
  /** What can go wrong in each season. */
  kinds: { spring: ['ill', 'pests', 'fox'], summer: ['ill', 'pests'], autumn: ['ill', 'storm', 'fox'], winter: [] } as Record<Season, string[]>,
  /** How likely a season is to have one, and in which part of the season it comes. */
  chance: 0.6, from: 0.15, to: 0.5,
};
/** An animal that is poorly lies down and gives nothing. It waits for medicine, which is free, then it rests and is well again. */
export const ILL = {
  /** Seconds of rest after the medicine. */
  rest: 60,
  /** Stroking leaves this share of the rest. */
  stroke: 0.5,
  /** Trust points for being nursed: a whole heart. */
  trust: 10,
};
/** Aphids on at most so many fields. After `patience` seconds the plants look nibbled and give `loses` less. Ladybirds put it right until the harvest. */
export const PESTS = { fields: 3, patience: 40, loses: 2 };
/**
 * A storm blows for so many seconds. The rain waters all the fields, and then there is a hole in the roof of one of these houses.
 * Everything works as before, and mending is free.
 */
export const STORM = { blows: 20, hits: ['henhouse', 'sheepfold', 'cowshed', 'stall', 'mill', 'bakery'] };
/**
 * A fox sneaks round the henhouse for so many seconds, and then it has worked a board loose. It never gets in, but the hens
 * are scared: until the board is mended, which is free, their eggs come only this fast.
 */
export const FOX = { sneaks: 20, lays: 0.5 };
/** Shop items that help: a sprinkler that waters every field as by hand, also in a dry spell, and medicine that needs only this share of the rest. */
export const SPRINKLER = 'sprinkler';
/** It can be seen on a field until so much of the crop has grown, and all through a dry spell. */
export const SPRINKLER_SEEN = 0.15;
export const MEDICINE = { item: 'medicine', rest: 0.5 };

/**
 * In a full winter the fields rest under the snow until spring. It needs work to do indoors, so it only comes
 * from this year on and when one of these shop items is owned.
 */
export const FULL_WINTER_FROM_YEAR = 2;
export const INDOOR_WORK: string[] = ['mill', 'bakery'];

/** Where a good comes from. The storage, the market and the stall show them in these groups, always in this order. */
export const GROUPS = ['harvest', 'animals', 'kitchen'] as const;
export type Group = (typeof GROUPS)[number];
export interface Good { group: Group; price: number; icon: string }
export const GOODS: Record<string, Good> = {
  wheat: { group: 'harvest', price: 2, icon: 'icon.wheat' },
  carrot: { group: 'harvest', price: 5, icon: 'icon.carrot' },
  flower: { group: 'harvest', price: 8, icon: 'icon.flower' },
  egg: { group: 'animals', price: 6, icon: 'icon.egg' },
  apple: { group: 'harvest', price: 4, icon: 'icon.apple' },
  flour: { group: 'kitchen', price: 6, icon: 'icon.flour' },
  bread: { group: 'kitchen', price: 20, icon: 'icon.bread' },
  carrotcake: { group: 'kitchen', price: 40, icon: 'icon.carrotcake' },
  applecake: { group: 'kitchen', price: 38, icon: 'icon.applecake' },
  wool: { group: 'animals', price: 12, icon: 'icon.wool' },
  milk: { group: 'animals', price: 10, icon: 'icon.milk' },
  cinnamonbun: { group: 'kitchen', price: 45, icon: 'icon.cinnamonbun' },
};
/** All goods, group by group. */
export const GOODS_IN_ORDER: string[] = GROUPS.flatMap((g) => Object.keys(GOODS).filter((k) => GOODS[k].group === g));

/**
 * The pace is calm: a lot at a time, not often. The times of crops and animals are multiples of the shortest one, so that
 * things get ready together and one round over the farm is enough. tests/pace.test.ts counts how often there is work to do.
 */
export interface Crop {
  seconds: number; yield: number; needs?: string;
  /** Coins for the seed of one field. */
  seedCost: number;
  /** Seed can be taken from the harvest: this many of the good itself. Then it is only bought when there is none left. */
  ownSeed?: number;
}
/** One of the six is worth as much as the seed, so five are left to earn on. */
export const CROPS: Record<string, Crop> = {
  wheat: { seconds: 50, yield: 6, seedCost: 3, ownSeed: 1 },
  carrot: { seconds: 100, yield: 6, seedCost: 5, needs: 'carrots' },
  flower: { seconds: 150, yield: 6, seedCost: 8, needs: 'flowers' },
};
/** The shop item that sows a field again as soon as it is harvested. */
export const SEED_DRILL = 'seeddrill';
/**
 * The harvester drives over the ripe fields by itself, one after the other. It needs the seed drill, which sows behind it. It
 * sets off `waits` seconds after something is ripe, so that the girls can be first when they want to, and needs `seconds` for
 * each field and `way` more for every square that it has to drive in between.
 */
export const HARVESTER = { item: 'harvester', waits: 5, seconds: 1.5, way: 0.15 };
/** The feeder lets a portion of wheat run into the trough of the hens as soon as it is nearly empty. */
export const FEEDER = 'feeder';
/** "Allt" at the market leaves wheat for sowing every field, but not more than this share of the storage. */
export const SEED_KEPT = 0.25;
/** The very first sowing ripens faster, so the game starts moving at once. */
export const FIRST_CROP_SECONDS = 8;
/** A field that would be ready this many seconds before or after another one is ready together with it, for fewer rounds. Long enough for a stroke over about twenty fields. */
export const FIELD_JOIN = 25;
/** Watering takes away this share of the time that is left. */
export const WATER_BONUS = 0.25;

export interface AnimalKind {
  seconds: number; good: string; yield: number; feed: string; feedAmount: number; home: string;
  /** Finds its own food on the meadow from spring to autumn, and is only fed in winter, see GRAZING. */
  grazes?: true;
  /** Its goods are not fetched in this season. They wait, and nothing is lost. */
  keepsIn?: Season;
}
export const ANIMALS: Record<string, AnimalKind> = {
  hen: { seconds: 100, good: 'egg', yield: 2, feed: 'wheat', feedAmount: 2, home: 'henhouse' },
  // Shorn about once a season, all of them in one visit. In winter they need their wool themselves.
  sheep: { seconds: SEASON_SECONDS, good: 'wool', yield: 4, feed: 'wheat', feedAmount: 2, home: 'sheepfold', grazes: true, keepsIn: 'winter' },
  // Milked all together in one visit, also in winter.
  cow: { seconds: 200, good: 'milk', yield: 6, feed: 'wheat', feedAmount: 4, home: 'cowshed', grazes: true },
};
/**
 * Animals that make no goods and need no feed, and where they live. They take no place there. A pet has the whole yard for
 * a home and likes to be stroked. It gives no work: it is never poorly and never asks for anything, see `Pet` in farmer.ts.
 */
export const COMPANIONS: Record<string, { home?: string; pet?: true }> = { cock: { home: 'henhouse' }, ram: { home: 'sheepfold' }, cat: { pet: true }, dog: { pet: true } };
export const isPet = (kind: string) => !!COMPANIONS[kind]?.pet;
export const homeOf = (kind: string): string | undefined => ANIMALS[kind]?.home ?? COMPANIONS[kind]?.home;
/**
 * The trough beside the henhouse. The hens eat from it by themselves whenever they start on their next eggs. It holds
 * food for this many rounds, for as many hens as there are, so that a single hen does not swallow the whole harvest.
 */
export const FEED_ROUNDS = 4;
/** So much wheat goes into the trough for each tap, or enough for one round when there are many hens. */
export const FEED_PORTION = 20;
/**
 * Animals that graze (`grazes` in ANIMALS). Their house has a manger, which the girls fill with sheaves of wheat for the
 * winter. It holds enough until spring, so that is one visit a year. The food is laid out in the autumn or when it is needed.
 */
export const GRAZING = {
  /** The season without grass. */
  fed: 'winter' as Season,
  /** The season before it, when the manger can already be filled. */
  ready: 'autumn' as Season,
  /** Seconds between two meals. Every animal eats `feedAmount` each time. */
  meal: 100,
};
/** So many rounds of eggs, or so many thick fleeces, have room. A hen with more than that waits until the eggs are fetched. */
export const NEST_ROUNDS = 2;
/** The first eggs on a farm are called out one round at a time, until this many have been fetched. */
export const FIRST_EGGS = 10;
/** The trough stands in the hen yard: at most this many squares from the henhouse. */
export const TROUGH_NEAR = 3;
/** An animal that is fed joins the round of the others when at least this share of their time is left. */
export const ROUND_JOIN = 0.5;
/** As many as there are places in the largest henhouse, so every hen can have her own look. */
export const HEN_COLOURS = ['white', 'brown', 'black', 'golden', 'flowery', 'grey', 'striped', 'chestnut', 'collar', 'dotted'] as const;
/** Looks that cannot be bought, only hatched: the mother's colours mixed with the cock's. */
export const HATCH_COLOURS = ['cream', 'copper', 'dusk', 'gilded', 'speckled'] as const;
/** The mixed look that the chicks of each hen can have. */
export const MIX: Record<string, string> = {
  white: 'cream', brown: 'speckled', black: 'copper', golden: 'gilded', flowery: 'speckled',
  grey: 'dusk', striped: 'gilded', chestnut: 'copper', collar: 'cream', dotted: 'dusk',
  cream: 'gilded', gilded: 'speckled', speckled: 'cream', copper: 'dusk', dusk: 'copper',
};
/**
 * Chicks. With a cock on the farm, one hen at a time would like to sit on her eggs. Nothing happens until the girls
 * say yes, and the chicks need no care, so hatching gives no extra work. Hatching is cheap but slow; buying is quick.
 */
export const BROOD = {
  /** Seconds until the first hen would like to sit, after a cock has come. */
  first: 40,
  /** Seconds from one hatching, or a no, until the next hen would like to. `speed` is how fast that time goes. */
  rest: 100,
  speed: { spring: 1, summer: 0.25, autumn: 0.15, winter: 0 } as Record<Season, number>,
  /** Eggs in the nest, or fewer when the house has less room. */
  eggs: 3,
  /** As long as laying takes. */
  seconds: 100,
  /** From chick to hen: one season. */
  growing: SEASON_SECONDS,
  /** The part of that time in which it is a small chick that follows its mother. After that it is a young hen. */
  chick: 0.5,
};
/** The looks of the sheep that can be bought, and those of lambs that only are born here. */
export const SHEEP_COLOURS = ['white', 'darkface', 'grey', 'black', 'brown', 'patched'] as const;
export const LAMB_COLOURS = ['honey', 'freckled'] as const;
export const LAMB_MIX: Record<string, string> = {
  white: 'honey', darkface: 'freckled', grey: 'freckled', black: 'freckled', brown: 'honey', patched: 'freckled', honey: 'freckled', freckled: 'honey',
};
/** The same for the cows and their calves. */
export const COW_COLOURS = ['rust', 'black', 'mountain', 'fawn', 'grey', 'belted'] as const;
export const CALF_COLOURS = ['honey', 'starry'] as const;
export const CALF_MIX: Record<string, string> = {
  rust: 'honey', black: 'starry', mountain: 'starry', fawn: 'honey', grey: 'starry', belted: 'starry', honey: 'starry', starry: 'honey',
};
/** The looks of each kind that is sold in the catalogue, and what the first of two young ones looks like. */
export const LOOKS: Record<string, readonly string[]> = { hen: HEN_COLOURS, sheep: SHEEP_COLOURS, cow: COW_COLOURS };
export const RARE: Record<string, readonly string[]> = { hen: HATCH_COLOURS, sheep: LAMB_COLOURS, cow: CALF_COLOURS };
/**
 * Lambs. With a ram on the farm some of the sheep have a lamb each, once every spring and by themselves, as long as
 * there are places in the sheepfold. They grow as long as chicks do (BROOD.growing) and need no care.
 */
export const LAMBS = {
  /** Seconds of spring until they are born, so that there is time to see that spring has come. */
  after: 40,
  /** Not more than this many in one spring. */
  most: 3,
};
/** Calves are born once every spring too. The bull lives with the neighbour, so none has to be bought. */
export const CALVES = { after: 90, most: 2 };
/** Whoever milks a cow herself, from near, gets so much more milk. */
export const HAND_MILK = 1;
/** With the milking machine every cow is milked by herself, and the tank has room for this many rounds of milk. */
export const MILKER = { item: 'milkmachine', rounds: 4 };
/** A sheep that is bought alone already has some wool: this share of the time is left until it can be shorn. */
export const NEW_FLEECE = 0.5;
/** The sheepfold only calls when at least this share of the sheep can be shorn, and the cowshed when so many can be milked. */
export const SHEAR_CALLS = 0.5;
/**
 * What the neighbour pays for a grown animal, one price for each heart. Always less than a new one costs in SHOP, so
 * buying and selling is no way to earn coins. Animals without hearts have one price.
 */
export const ANIMAL_PRICES: Record<string, number[]> = { hen: [30, 34, 38, 42, 46], cock: [60], sheep: [76, 83, 90, 97, 104], ram: [100], cat: [100], dog: [170], cow: [190, 205, 220, 235, 250] };
export const MAX_TRUST = 5;
/** Trust points needed for each heart. One stroke session or one feeding gives points. */
export const TRUST_PER_HEART = 10;
export const TRUST_FEED = 2;
export const TRUST_PET = 5;
/** Seconds before petting the same animal raises trust again. */
export const PET_REST = 60;
/**
 * An animal with full trust gives one extra product every this many times. A hen lays two eggs each time, so this is
 * one golden brown egg to six others. It is only a special look: it goes into the storage with the rest.
 */
export const FULL_TRUST_BONUS_EVERY = 3;

export interface Building { w: number; h: number; solid: boolean; fixed?: boolean }
/** Everything that stands on the grid. Sizes are in squares. */
export const BUILDINGS: Record<string, Building> = {
  house: { w: 6, h: 2, solid: true, fixed: true },
  cart: { w: 2, h: 1, solid: true, fixed: true },
  henhouse: { w: 3, h: 2, solid: true },
  trough: { w: 2, h: 1, solid: true },
  plot: { w: 2, h: 2, solid: false },
  barn: { w: 5, h: 3, solid: true },
  stall: { w: 3, h: 2, solid: true },
  mill: { w: 3, h: 2, solid: true },
  sheepfold: { w: 4, h: 2, solid: true },
  cowshed: { w: 5, h: 3, solid: true },
  bakery: { w: 4, h: 2, solid: true },
  flagpole: { w: 1, h: 1, solid: true },
  appletree: { w: 1, h: 1, solid: true },
  laundry: { w: 3, h: 1, solid: true },
  woodpile: { w: 2, h: 1, solid: true },
  pot: { w: 1, h: 1, solid: true },
  rosebush: { w: 1, h: 1, solid: true },
  lilac: { w: 1, h: 1, solid: true },
  fence: { w: 1, h: 1, solid: true },
  picketfence: { w: 1, h: 1, solid: true },
  scarecrow: { w: 1, h: 1, solid: true },
  lantern: { w: 1, h: 1, solid: true },
  bench: { w: 2, h: 1, solid: true },
  maypole: { w: 2, h: 1, solid: true },
  christmastree: { w: 2, h: 1, solid: true },
  strawgoat: { w: 1, h: 1, solid: true },
  snowman: { w: 1, h: 1, solid: true },
  orchardtree: { w: 1, h: 1, solid: true },
  birch: { w: 1, h: 1, solid: true },
  flowerbed: { w: 1, h: 1, solid: true },
  stonewall: { w: 1, h: 1, solid: true },
  birdhouse: { w: 1, h: 1, solid: true },
  well: { w: 2, h: 1, solid: true },
  flowerbarrow: { w: 2, h: 1, solid: true },
  swing: { w: 2, h: 1, solid: true },
};

/**
 * Things that are only there to look nice. They never ask for anything, and nobody has to reach them, except when they
 * bear `fruit`: those are picked like the `appletree`. `pictures` are the
 * looks they can have, taken in turn. `joins` is for pieces that grow together with those beside them.
 * Festive things are bought once and put themselves up every year: on these `days` (an id in MARKETS) or in this `season`.
 */
export interface Decoration { pictures: string[]; joins?: true; fruit?: true; days?: string; season?: Season }
export const DECOR: Record<string, Decoration> = {
  pot: { pictures: ['pot.red', 'pot.yellow', 'pot.blue'] },
  rosebush: { pictures: ['bush.rose'] },
  lilac: { pictures: ['bush.lilac'] },
  fence: { pictures: ['fence'], joins: true },
  picketfence: { pictures: ['picket'], joins: true },
  scarecrow: { pictures: ['scarecrow'] },
  lantern: { pictures: ['lantern'] },
  bench: { pictures: ['bench'] },
  maypole: { pictures: ['maypole'], days: 'midsummer' },
  christmastree: { pictures: ['julgran'], days: 'christmas' },
  strawgoat: { pictures: ['julbock'], days: 'christmas' },
  snowman: { pictures: ['snowman'], season: 'winter' },
  // The apple tree from the catalogue, smaller than the `appletree` that stands there from the start.
  orchardtree: { pictures: ['orchard.0', 'orchard.1'], fruit: true },
  birch: { pictures: ['birch.0', 'birch.1'] },
  flowerbed: { pictures: ['flowerbed.0', 'flowerbed.1', 'flowerbed.2'] },
  stonewall: { pictures: ['wall'], joins: true },
  birdhouse: { pictures: ['birdhouse'] },
  well: { pictures: ['well'] },
  flowerbarrow: { pictures: ['flowerbarrow'] },
  swing: { pictures: ['swing'] },
};
export const bearsApples = (kind: string) => kind === 'appletree' || !!DECOR[kind]?.fruit;
export const isFestive = (kind: string) => !!(DECOR[kind]?.days || DECOR[kind]?.season);
/** So many squares can have small decorations. They have their own land, so that they never take the place of a field. */
export const DECOR_LAND = 120;

/** One step of a house that can be improved. `room` is places for animals, or how much of each kind of goods it holds. */
export interface HouseStep {
  w: number; h: number; room: number;
  cost: number;
  /** Seasons since the start of the game, as in SHOP. */
  fromSeason?: number;
  /** Lifetime production needed before it can be built. */
  needs: Record<string, number>;
  /** How long building takes. The house works as before meanwhile. */
  seconds: number;
}
/**
 * Houses that can be improved. The first step is the house as it is bought, with the size from BUILDINGS. Its cost is in SHOP,
 * and with `seconds` the girls see it being built.
 * A step may never have less room or be smaller than the one before. Pictures are called `henhouse`, `henhouse.2`, `henhouse.3`.
 */
export const HOUSES: Record<string, HouseStep[]> = {
  henhouse: [
    { w: 3, h: 2, room: 4, cost: 0, needs: {}, seconds: 8 },
    { w: 5, h: 2, room: 7, cost: 150, needs: { egg: 10 }, seconds: 20 },
    { w: 6, h: 3, room: 10, cost: 500, needs: { egg: 60 }, seconds: 40 },
  ],
  barn: [
    { w: 5, h: 3, room: 150, cost: 0, needs: {}, seconds: 0 },
    { w: 6, h: 3, room: 300, cost: 450, needs: { carrot: 40 }, seconds: 20 },
    { w: 7, h: 3, room: 600, cost: 1200, needs: { carrot: 120 }, seconds: 40 },
  ],
  sheepfold: [
    { w: 4, h: 2, room: 3, cost: 0, needs: {}, seconds: 0 },
    { w: 5, h: 2, room: 5, cost: 600, needs: { wool: 16 }, seconds: 20 },
    { w: 6, h: 3, room: 8, cost: 1500, needs: { wool: 60 }, seconds: 40 },
  ],
  cowshed: [
    { w: 5, h: 3, room: 2, cost: 0, needs: {}, seconds: 0 },
    { w: 6, h: 3, room: 4, cost: 1200, needs: { milk: 40 }, seconds: 20 },
    { w: 7, h: 3, room: 6, cost: 2600, needs: { milk: 200 }, seconds: 40 },
  ],
  // What each step sells and to how many is in SALES.
  stall: [
    { w: 3, h: 2, room: 30, cost: 0, needs: {}, seconds: 0 },
    { w: 4, h: 2, room: 40, cost: 600, fromSeason: 4, needs: { egg: 80 }, seconds: 20 },
    { w: 6, h: 3, room: 60, cost: 2000, fromSeason: 6, needs: { egg: 200 }, seconds: 40 },
  ],
};

/** How the stall sells, one entry for each step in HOUSES. */
export interface Sales {
  /** How many kinds of goods can be put out. */
  kinds: number;
  /** Seconds between two neighbours. */
  every: number;
  /** How much one neighbour takes, from and to. */
  takes: [number, number];
  /** The price, as a multiple of what the village pays. */
  pays: number;
}
/**
 * The stall sells slowly and well, a thing or two at a time, so that the girls can watch the shelves empty little by
 * little. The cart sells everything at once. One filling lasts for several minutes and the
 * box is never full, so the stall never needs to be looked after in a hurry. tests/pace.test.ts checks this.
 */
export const SALES: Sales[] = [
  { kinds: 2, every: 15, takes: [1, 2], pays: 1.5 },
  { kinds: 3, every: 12, takes: [1, 2], pays: 1.6 },
  { kinds: 12, every: 8, takes: [1, 2], pays: 1.75 },
];
/** Seconds until the first neighbour comes to a new stall. */
export const FIRST_NEIGHBOUR = 15;
/**
 * Now and then a neighbour wishes for something special. The wish waits until the girls have it, however long it takes.
 * `chance` is for each neighbour who comes, `pays` a multiple of what the village pays.
 */
export const WISHES = {
  chance: 0.055, goods: ['carrot', 'flower', 'egg', 'apple', 'flour', 'bread', 'carrotcake', 'applecake', 'wool', 'milk', 'cinnamonbun'], amount: [6, 10] as [number, number], pays: 2.5,
  /** Fewer of what is worth much. */
  few: { bread: [3, 6], carrotcake: [2, 3], applecake: [2, 3], cinnamonbun: [3, 5] } as Record<string, [number, number]>,
};
/**
 * The stall asks for a girl when this share of the goods is left and there are this many coins. An empty one asks sooner:
 * to put out this many `goods`, or fewer that are `worth` this much in the village (four cakes), or for the `last` coins.
 * Goods of that worth bring in more than `last`, so in the end their coins are called for as well.
 */
export const STALL_CALLS = { left: 0.2, coins: 400, goods: 30, worth: 160, last: 100 };
/** The stall leaves enough feed at home for this many rounds. */
export const KEEP_FEED_ROUNDS = 2;
/**
 * The mill grinds by itself, one sack after the other, so one visit is enough for several minutes. One wheat gives one
 * flour. A girl who comes takes the flour home and pours in all the wheat that is not needed for the hens and the fields.
 */
export const MILL = {
  from: 'wheat', to: 'flour',
  /** How much wheat it holds. */
  holds: 100,
  /** Seconds for each flour. A full mill works for as long as five rounds of wheat need to grow. */
  seconds: 2.5,
  /** An empty mill asks for wheat when there is at least this much to pour in. */
  calls: 30,
  /** So much wheat goes in for each tap. The mill works on it for as long as one round of wheat needs to grow. */
  portion: 20,
};

/**
 * What the oven in the bakehouse can make. `uses` is for one loaf or cake, which is always worth more than what goes into
 * it, also on market days. `needs` is lifetime production, so that the recipes come one after the other.
 */
export interface Recipe { uses: Record<string, number>; needs: Record<string, number> }
export const RECIPES: Record<string, Recipe> = {
  bread: { uses: { flour: 2 }, needs: {} },
  carrotcake: { uses: { flour: 2, egg: 1, carrot: 1 }, needs: { bread: 20, carrot: 1 } },
  applecake: { uses: { flour: 2, egg: 1, apple: 1 }, needs: { bread: 40, apple: 1 } },
  cinnamonbun: { uses: { flour: 2, milk: 1 }, needs: { bread: 20, milk: 1 } },
};
/**
 * The oven bakes by itself, one after the other, like the mill. A full oven takes as long as a full mill and uses half
 * of its flour, so both are looked after on the same round. It goes on with the same recipe until another one is chosen.
 */
export const OVEN = {
  /** How many loaves or cakes it is filled with. */
  holds: 25,
  /** Seconds for each. */
  seconds: 10,
  /** An empty oven asks for a girl when there is enough at home for this many. */
  calls: 8,
  /** So many loaves or cakes for each tap, which takes as long as at the mill. */
  portion: 5,
};

/** The parts of the catalogue, in the order of the tabs. One without anything in it does not show. */
export const SECTIONS = ['fields', 'animals', 'houses', 'machines', 'decor'] as const;
export type Section = (typeof SECTIONS)[number];
export interface ShopItem {
  section: Section;
  /** Every copy costs the same. */
  cost: number;
  /** Can be bought again as long as there is room: animals in their house, buildings on the land. Everything else is bought once. */
  many?: true;
  /** Seasons since the start of the game: 0 is spring of year 1. */
  fromSeason: number;
  /** Lifetime production needed before it can be bought. */
  needs: Record<string, number>;
  /** Another item that has to be bought before it. */
  after?: string;
  gives: { kind: 'building'; id: string } | { kind: 'animal'; id: string } | { kind: 'upgrade' };
  icon: string;
}
export const SHOP: Record<string, ShopItem> = {
  plot: { section: 'fields', cost: 90, many: true, fromSeason: 0, needs: {}, gives: { kind: 'building', id: 'plot' }, icon: 'icon.plot' },
  hen: { section: 'animals', cost: 50, many: true, fromSeason: 0, needs: { wheat: 10 }, gives: { kind: 'animal', id: 'hen' }, icon: 'hen.white.idle' },
  seeddrill: { section: 'machines', cost: 120, fromSeason: 1, needs: { wheat: 40 }, gives: { kind: 'upgrade' }, icon: 'seeddrill' },
  cock: { section: 'animals', cost: 80, fromSeason: 1, needs: { egg: 10 }, gives: { kind: 'animal', id: 'cock' }, icon: 'cock.idle' },
  carrots: { section: 'fields', cost: 80, fromSeason: 1, needs: { wheat: 30 }, gives: { kind: 'upgrade' }, icon: 'icon.carrot' },
  flowers: { section: 'fields', cost: 120, fromSeason: 1, needs: { egg: 5 }, gives: { kind: 'upgrade' }, icon: 'icon.flower' },
  // Two harvests each autumn: it takes two or three years to pay for itself, so that fields stay the better way to earn coins.
  orchardtree: { section: 'fields', cost: 200, many: true, fromSeason: 2, needs: {}, gives: { kind: 'building', id: 'orchardtree' }, icon: 'orchard.0.autumn' },
  // The first thing the girls build. START has enough coins for it, a hen and a little more.
  henhouse: { section: 'houses', cost: 100, fromSeason: 0, needs: {}, gives: { kind: 'building', id: 'henhouse' }, icon: 'henhouse' },
  barn: { section: 'houses', cost: 250, fromSeason: 2, needs: { carrot: 10 }, gives: { kind: 'building', id: 'barn' }, icon: 'barn' },
  stall: { section: 'houses', cost: 350, fromSeason: 3, needs: { egg: 25 }, gives: { kind: 'building', id: 'stall' }, icon: 'stall' },
  mill: { section: 'houses', cost: 800, fromSeason: 4, needs: { wheat: 200 }, gives: { kind: 'building', id: 'mill' }, icon: 'mill' },
  bakery: { section: 'houses', cost: 1000, fromSeason: 5, needs: { flour: 60 }, gives: { kind: 'building', id: 'bakery' }, icon: 'bakery' },
  sheepfold: { section: 'houses', cost: 500, fromSeason: 5, needs: { egg: 100 }, gives: { kind: 'building', id: 'sheepfold' }, icon: 'sheepfold' },
  sheep: { section: 'animals', cost: 120, many: true, fromSeason: 5, needs: {}, gives: { kind: 'animal', id: 'sheep' }, icon: 'sheep.white.idle' },
  ram: { section: 'animals', cost: 150, fromSeason: 5, needs: { wool: 8 }, gives: { kind: 'animal', id: 'ram' }, icon: 'ram.idle' },
  // Only for company. Farms from before 0.36.0 have the cat already.
  cat: { section: 'animals', cost: 150, fromSeason: 1, needs: {}, gives: { kind: 'animal', id: 'cat' }, icon: 'cat.sit' },
  dog: { section: 'animals', cost: 250, fromSeason: 2, needs: {}, gives: { kind: 'animal', id: 'dog' }, icon: 'dog.sit' },
  cowshed: { section: 'houses', cost: 1200, fromSeason: 8, needs: { wheat: 300 }, gives: { kind: 'building', id: 'cowshed' }, icon: 'cowshed' },
  cow: { section: 'animals', cost: 300, many: true, fromSeason: 8, needs: {}, gives: { kind: 'animal', id: 'cow' }, icon: 'cow.rust.idle' },
  sprinkler: { section: 'machines', cost: 700, fromSeason: 5, needs: { wheat: 250 }, gives: { kind: 'upgrade' }, icon: 'sprinkler' },
  medicine: { section: 'animals', cost: 300, fromSeason: 5, needs: { egg: 60 }, gives: { kind: 'upgrade' }, icon: 'medicine' },
  milkmachine: { section: 'machines', cost: 1500, fromSeason: 9, needs: { milk: 60 }, gives: { kind: 'upgrade' }, icon: 'milktank' },
  feeder: { section: 'machines', cost: 1200, fromSeason: 8, needs: { egg: 150 }, gives: { kind: 'upgrade' }, icon: 'feeder.full' },
  harvester: { section: 'machines', cost: 3500, fromSeason: 10, needs: { wheat: 400 }, after: SEED_DRILL, gives: { kind: 'upgrade' }, icon: 'harvester' },
  // Decorations: something to spend coins on that gives no work, see DECOR. The id is also the building.
  pot: { section: 'decor', cost: 50, many: true, fromSeason: 1, needs: {}, gives: { kind: 'building', id: 'pot' }, icon: 'pot.red' },
  rosebush: { section: 'decor', cost: 80, many: true, fromSeason: 2, needs: {}, gives: { kind: 'building', id: 'rosebush' }, icon: 'bush.rose' },
  lilac: { section: 'decor', cost: 120, many: true, fromSeason: 4, needs: {}, gives: { kind: 'building', id: 'lilac' }, icon: 'bush.lilac' },
  fence: { section: 'decor', cost: 20, many: true, fromSeason: 2, needs: {}, gives: { kind: 'building', id: 'fence' }, icon: 'fence.h' },
  picketfence: { section: 'decor', cost: 25, many: true, fromSeason: 3, needs: {}, gives: { kind: 'building', id: 'picketfence' }, icon: 'picket.h' },
  scarecrow: { section: 'decor', cost: 100, fromSeason: 2, needs: {}, gives: { kind: 'building', id: 'scarecrow' }, icon: 'scarecrow' },
  lantern: { section: 'decor', cost: 120, fromSeason: 3, needs: {}, gives: { kind: 'building', id: 'lantern' }, icon: 'lantern' },
  bench: { section: 'decor', cost: 150, fromSeason: 2, needs: {}, gives: { kind: 'building', id: 'bench' }, icon: 'bench' },
  maypole: { section: 'decor', cost: 500, fromSeason: 1, needs: {}, gives: { kind: 'building', id: 'maypole' }, icon: 'maypole' },
  christmastree: { section: 'decor', cost: 500, fromSeason: 2, needs: {}, gives: { kind: 'building', id: 'christmastree' }, icon: 'julgran.twinkle' },
  strawgoat: { section: 'decor', cost: 300, fromSeason: 3, needs: {}, gives: { kind: 'building', id: 'strawgoat' }, icon: 'julbock.winter' },
  snowman: { section: 'decor', cost: 300, fromSeason: 3, needs: {}, gives: { kind: 'building', id: 'snowman' }, icon: 'snowman.winter' },
  birch: { section: 'decor', cost: 150, many: true, fromSeason: 1, needs: {}, gives: { kind: 'building', id: 'birch' }, icon: 'birch.0' },
  flowerbed: { section: 'decor', cost: 40, many: true, fromSeason: 1, needs: {}, gives: { kind: 'building', id: 'flowerbed' }, icon: 'flowerbed.0' },
  stonewall: { section: 'decor', cost: 30, many: true, fromSeason: 3, needs: {}, gives: { kind: 'building', id: 'stonewall' }, icon: 'wall.h' },
  birdhouse: { section: 'decor', cost: 80, many: true, fromSeason: 2, needs: {}, gives: { kind: 'building', id: 'birdhouse' }, icon: 'birdhouse' },
  well: { section: 'decor', cost: 250, fromSeason: 3, needs: {}, gives: { kind: 'building', id: 'well' }, icon: 'well' },
  flowerbarrow: { section: 'decor', cost: 120, many: true, fromSeason: 2, needs: {}, gives: { kind: 'building', id: 'flowerbarrow' }, icon: 'flowerbarrow' },
  swing: { section: 'decor', cost: 300, fromSeason: 3, needs: {}, gives: { kind: 'building', id: 'swing' }, icon: 'swing' },
};

/** Shown as shadows in the catalogue, because they are not in the game yet. */
export const COMING: Record<string, Section> = {};

/** Room for each kind of goods without a barn. */
export const STORAGE_BASE = 60;
/** The farm screen says that a good is nearly full when this share of the room, or less, is left. */
export const NEARLY_FULL = 0.1;

export const CART_SECONDS = 6;

export const WORLD = { w: 40, h: 26 };
/** Squares nothing can stand on: the lake and the trees round the edge. */
export function isWild(x: number, y: number): boolean {
  if (x < 2 || y < 2 || x >= WORLD.w - 2 || y >= WORLD.h - 1) return true;
  return x >= 31 && y >= 20;
}

/** Fields may not take the last of the meadow: this many squares stay free for animals and houses. */
export const KEEP_FREE = 450;

/** The painted sand path. Allowed to build on, but not where a new thing is suggested first. */
export const onPath = (x: number, y: number) => x >= 13 && x <= 18 && y >= 7;

/** Where the horse is harnessed and pulls the cart down to the village. Decorations may not stand there. */
export const onRoad = (x: number, y: number) => (x >= 14 && x <= 16 && y >= 15 && y <= 17) || (x >= 16 && x <= 18 && y >= 17);

/** Where the henhouse is suggested on a new farm: left of the farmhouse, with room for the hens in front of it. */
export const HENHOUSE_AT = { x: 6, y: 9 };

export const START = {
  /** Enough for the henhouse (100) and the first hen (50), and 50 for another hen or towards a field. */
  coins: 200,
  farmers: [{ x: 15, y: 10, look: 'a' }, { x: 17, y: 11, look: 'b' }],
  things: [
    { kind: 'house', x: 11, y: 5 },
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
