/** What the girls read about one kind of animal. `hen` is also the pattern for the next one. */
export interface TameWords {
  /** Asked when a new one has come, and shown until she has a name. */
  naming: string; noName: string; names: string[];
  /** When a finger may stroke her, when she likes it, and when she has had enough. */
  hint: string; happy: string; rest: string;
  /** The same for a small one. */
  young?: { noName: string; hint: string; happy: string; rest: string; growing: string; grown: (n: number) => string };
  /** What she does with this many hearts. */
  hearts?: Record<number, string>;
  /** Only for the proud ones: what happens instead of stroking, and what he is good for. */
  no?: string[]; helps?: string; waits?: string;
}
/** And about those that can move to the neighbour. */
export interface AnimalWords extends TameWords {
  sale: { ask: string; The: string; home: string; keep: string; family?: string };
}

/** Every text in the game. Ids match src/data/balance.ts. */
export const sv = {
  title: 'Liv på ängen',
  seasons: { spring: 'Vår', summer: 'Sommar', autumn: 'Höst', winter: 'Vinter' } as Record<string, string>,
  year: (n: number) => `år ${n}`,
  storage: 'Förråd', market: 'Marknad', catalogue: 'Katalog', menu: 'Meny', close: 'Stäng',
  goods: { wheat: 'Vete', carrot: 'Morötter', flower: 'Blommor', egg: 'Ägg', apple: 'Äpplen', flour: 'Mjöl', bread: 'Bröd', carrotcake: 'Morotskakor', applecake: 'Äppelkakor', wool: 'Ull', milk: 'Mjölk', cinnamonbun: 'Kanelbullar' } as Record<string, string>,
  /** Headings over the goods, see GROUPS. */
  groups: { harvest: 'Skörd', animals: 'Från djuren', kitchen: 'Kvarn och ugn' } as Record<string, string>,
  shop: {
    plot: ['Åkerlapp', 'Plats för mer att odla'],
    hen: ['Höna', 'Äter vete och värper ägg'],
    seeddrill: ['Såmaskin', 'Sår åkern igen så fort du har skördat'],
    cock: ['Tupp', 'Med en tupp kan hönorna få kycklingar'],
    carrots: ['Morötter', 'En ny gröda att så'],
    flowers: ['Blommor', 'En ny gröda att så'],
    henhouse: ['Hönshus', 'Här kan hönorna bo'],
    barn: ['Lada', 'Mycket mer plats i förrådet'],
    stall: ['Gårdsstånd', 'Grannar köper och betalar bra'],
    mill: ['Väderkvarn', 'Maler vete till mjöl'],
    bakery: ['Bagarstuga', 'Bakar bröd och kakor av mjölet'],
    sheepfold: ['Fårhus', 'Här kan får och lamm bo'],
    sheep: ['Får', 'Betar på ängen och ger ull'],
    ram: ['Bagge', 'Med en bagge föds det lamm på våren'],
    cat: ['Katt', 'Sover i solen och vill bli klappad'],
    dog: ['Hund', 'En glad vän som viftar på svansen'],
    cowshed: ['Kostall', 'Här kan kor och kalvar bo'],
    cow: ['Ko', 'Betar på ängen och ger mjölk'],
    sprinkler: ['Vattenspridare', 'Vattnar åkrarna åt dig, så att allt växer fortare'],
    medicine: ['Medicinskåp', 'Djur som mår dåligt blir friska fortare'],
    milkmachine: ['Mjölkmaskin', 'Mjölkar korna åt dig och samlar mjölken i en tank'],
    feeder: ['Foderautomat', 'Fyller hönornas tråg med vete åt dig'],
    harvester: ['Skördemaskin', 'Skördar de mogna åkrarna åt dig'],
    pot: ['Blomkruka', 'Röda, gula och blå blommor'],
    rosebush: ['Rosenbuske', 'Blommar hela sommaren'],
    lilac: ['Syrenbuske', 'Luktar gott på våren'],
    fence: ['Gärdsgård', 'En bit i taget. Bitarna sitter ihop'],
    picketfence: ['Vitt staket', 'En bit i taget. Bitarna sitter ihop'],
    scarecrow: ['Fågelskrämma', 'Fin att ha vid åkern'],
    lantern: ['Lykta', 'Fin vid huset eller stigen'],
    bench: ['Bänk', 'Fin under ett träd'],
    maypole: ['Midsommarstång', 'Kommer fram varje midsommar'],
    christmastree: ['Julgran', 'Kommer fram varje jul och glittrar'],
    strawgoat: ['Julbock', 'Kommer fram varje jul'],
    snowman: ['Snögubbe', 'Kommer fram varje vinter'],
    orchardtree: ['Äppelträd', 'Blommar på våren och ger äpplen på hösten'],
    birch: ['Björk', 'Ljusgrön på våren, gul på hösten'],
    flowerbed: ['Blomrabatt', 'Nya blommor varje årstid'],
    stonewall: ['Stenmur', 'En bit i taget. Bitarna sitter ihop'],
    birdhouse: ['Fågelholk', 'Småfåglar kommer och hälsar på'],
    well: ['Brunn', 'En gammal brunn av sten'],
    flowerbarrow: ['Skottkärra', 'Full av blommor'],
    swing: ['Gunga', 'Ibland gungar en av flickorna'],
  } as Record<string, [string, string]>,
  coming: {} as Record<string, string>,
  /** The catalogue: the name and a line for each section, and what stands on the empty places. */
  sections: {
    news: ['Nyheter', '', ''],
    fields: ['Odling', 'Åkrar, frön och äppelträd', 'Fler grödor kommer'],
    animals: ['Djur', 'Nya vänner till gården', 'Fler djur kommer'],
    houses: ['Byggnader', 'Bygg nytt och bygg ut', 'Fler hus kommer'],
    machines: ['Maskiner', 'Hjälp med det tunga arbetet', 'Fler maskiner kommer'],
    decor: ['Pynt', 'Gör gården fin', 'Mer pynt kommer'],
  } as Record<string, [string, string, string]>,
  isNew: 'Nytt!', nextPage: 'Nästa sida', lastPage: 'Förra sidan',
  saveFor: (name: string) => `Spara till ${name.toLowerCase()}`, savingFor: 'Vi sparar till', saveHint: 'Tryck på en stjärna och börja spara!',
  enough: 'Nu räcker det!', enoughFor: (name: string) => `Nu räcker mynten till ${name.toLowerCase()}!`,
  things: { henhouse: 'Hönshus', trough: 'Tråg', flagpole: 'Flaggstång', appletree: 'Äppelträd', laundry: 'Tvättlina', woodpile: 'Vedtrave' } as Record<string, string>,
  /** Decorations. The first text is for a festive thing that is bought before its days. */
  decor: {
    later: { maypole: 'Midsommarstången är din! Den kommer fram till midsommar.', christmastree: 'Julgranen är din! Den kommer fram till jul.', strawgoat: 'Julbocken är din! Den kommer fram till jul.', snowman: 'Snögubben är din! Den kommer fram i vinter.' } as Record<string, string>,
    owned: 'Den är din', move: 'Vill du flytta det? Håll fingret på det en stund.',
    more: (cost: number) => `En till för ${cost} mynt?`, full: 'Gården är full av pynt. Du kan flytta det du har.',
  },
  comingSoon: 'Kommer längre fram',
  buy: 'Köp', soldOut: 'Finns på gården', notYet: (season: string, year: number) => `Kommer i ${season.toLowerCase()}, år ${year}`,
  needs: (n: number, have: number, good: string) => `${good}: ${have} av ${n}`,
  missing: (n: number) => `${n} mynt till`,
  storageHint: (n: number) => `Förrådet rymmer ${n} av varje sak.`,
  /** Beside a good in the storage. On the farm screen there is only a colour. */
  stockNote: { full: 'fullt', nearly: 'snart fullt', low: 'för lite' } as Record<string, string>,
  empty: 'Här är det tomt än så länge.',
  loadAll: 'Allt', send: 'Skicka vagnen', cartAway: 'Vagnen är på väg till byn och kommer snart tillbaka.',
  keepFeed: 'Spara lite vete till hönorna!', keepSeed: 'Spara lite vete att så!', keepBoth: 'Spara lite vete till hönorna och att så!',
  keepWinter: 'Inget växer i vinter. Spara vete till hönorna!',
  /** How much of a good stays at home, and why. Very short. */
  kept: (n: number, animals: boolean, seed: boolean) => `${n} ${animals && seed ? 'sparas till djuren och att så' : animals ? 'sparas till djuren' : 'sparas att så'}`,
  /** The same in a whole sentence. `good` is the name of the good. */
  keptWhy: (good: string, k: { animals: number; seed: number; all: number }) =>
    `Vi sparar ${k.all} ${good.toLowerCase()}: ${[k.animals && `${k.animals} till djuren`, k.seed && `${k.seed} att så`].filter(Boolean).join(' och ')}.`,
  keepSheep: 'Spara vete till fåren i vinter!', keepCows: 'Spara vete till korna i vinter!', keepGrazers: 'Spara vete till fåren och korna i vinter!', keepWinterAll: 'Inget växer i vinter. Spara vete till djuren!',
  landFull: 'Resten av ängen sparar vi till djur och hus.',
  homeFull: { henhouse: 'Hönshuset är fullt', sheepfold: 'Fårhuset är fullt', cowshed: 'Kostallet är fullt' } as Record<string, string>,
  /** For what needs another item first, see `after` in SHOP. */
  needsFirst: { harvester: 'Köp en såmaskin först' } as Record<string, string>,
  /** Before the house of an animal stands on the farm. */
  needsHome: { henhouse: 'Bygg ett hönshus först', sheepfold: 'Bygg ett fårhus först', cowshed: 'Bygg ett kostall först' } as Record<string, string>,
  /** Houses that can be improved, one name for each step. */
  houses: {
    henhouse: {
      name: 'Hönshuset', steps: ['Hönshus', 'Hönshus med hönsgård', 'Hönshus med torn'],
      room: (n) => `Plats för ${n} hönor`, started: 'Nu bygger vi! Hönorna värper som vanligt.', built: (n) => `Hönshuset är klart! Här får ${n} hönor plats.`,
    },
    sheepfold: {
      name: 'Fårhuset', steps: ['Fårhus', 'Fårhus med höloft', 'Stort fårhus'],
      room: (n) => `Plats för ${n} får`, started: 'Nu bygger vi! Fåren betar som vanligt.', built: (n) => `Fårhuset är klart! Här får ${n} får plats.`,
    },
    cowshed: {
      name: 'Kostallet', steps: ['Kostall', 'Kostall med höloft', 'Stort kostall'],
      room: (n) => `Plats för ${n} kor`, started: 'Nu bygger vi! Korna betar som vanligt.', built: (n) => `Kostallet är klart! Här får ${n} kor plats.`,
    },
    barn: {
      name: 'Ladan', steps: ['Lada', 'Lada med skjul', 'Storlada'],
      room: (n) => `Rymmer ${n} av varje sak`, started: 'Nu bygger vi!', built: (n) => `Ladan är klar! Den rymmer ${n} av varje sak.`,
    },
    stall: {
      name: 'Gårdsståndet', steps: ['Gårdsstånd', 'Gårdsbod', 'Gårdsbutik'],
      room: (n) => `Rymmer ${n} av varje vara`, started: 'Nu bygger vi! Grannarna handlar som vanligt.', built: () => 'Nu är det klart! Fler varor får plats, och fler grannar kommer.',
      more: ['2 sorters varor', '3 sorters varor, fler grannar', '12 sorters varor, bäst betalt'],
    },
  } as Record<string, { name: string; steps: string[]; room: (n: number) => string; started: string; built: (n: number) => string; /** What else each step gives. */ more?: string[] }>,
  stall: {
    box: (n: number) => (n ? `${n} mynt i lådan` : 'Lådan är tom'), village: (n: number) => `i byn: ${n}`,
    choose: (n: number) => `Välj ${n} sorters varor som grannarna får köpa. Tryck på ståndet för att fylla på och hämta mynten.`,
    putOut: 'Ställ fram', takeIn: 'Ta in', noRoom: 'Fullt',
    wish: (n: number, good: string, use: string) => `En granne vill gärna ha ${n} ${good.toLowerCase()} ${use}.`,
    uses: { carrot: 'till en soppa', flower: 'till ett kalas', egg: 'till en tårta', apple: 'till en paj', flour: 'till pannkakor', bread: 'till frukosten', carrotcake: 'till en fika', applecake: 'till söndagsfikat', wool: 'till en tröja', milk: 'till gröten', cinnamonbun: 'till ett kafferep' } as Record<string, string>,
    have: (n: number, of: number) => `Du har ${n} av ${of}. Det är ingen brådska.`, give: 'Ge',
    soldOut: 'Varorna du har valt är slut hemma. Tryck på ”Välj varor” om du vill sälja något annat.',
  },
  building: 'Nu bygger vi!', improve: 'Bygg ut', improving: 'Bygger …', haveIt: 'Klart', laterStep: 'Sedan',
  taken: (n: number, room: number) => `${n} av ${room} platser`,
  tight: 'Här är det för trångt. Välj en ny plats för huset.',
  place: (name: string) => `Ställ ${name.toLowerCase()} här?`,
  placeProblem: {
    wild: 'Här går det inte att bygga', taken: 'Här står redan något', stuck: 'Då kommer man inte fram', yard: 'Tråget ska stå nära hönshuset', road: 'Här går hästen och vagnen',
  } as Record<string, string>,
  /** The sign at a field or a house. Each row says what happens: a verb and what it is about. Short, because the rows are small. */
  sign: {
    mend: 'Laga taket', board: 'Laga brädan', ladybirds: 'Släpp ut nyckelpigor', water: 'Vattna', harvest: 'Skörda', eggs: 'Hämta ägg', feed: 'Mata hönorna', pick: 'Plocka äpplen', stock: 'Fyll på varor', coins: 'Hämta mynt', choose: 'Välj varor',
    flour: 'Hämta mjöl', grind: 'Mal vete', shear: 'Klipp fåren', winterFeed: 'Mata fåren', milk: 'Mjölka korna', feedCows: 'Mata korna',
    /** When she feeds the animals on the same visit. */
    andFeed: { eggs: 'Hämta ägg och mata', shear: 'Klipp och mata', milk: 'Mjölka och mata' } as Record<string, string>,
    take: (good: string) => `Hämta ${good.toLowerCase()}`, bake: (good: string) => `Baka ${good.toLowerCase()}`,
    sow: (good: string) => `Så ${good.toLowerCase()}`, swap: (good: string) => `Byt till ${good.toLowerCase()}`, grant: (n: number, good: string) => `Ge ${n} ${good.toLowerCase()}`,
    keeps: (n: number, good: string) => `${n} ${good.toLowerCase()} sparas`, takes: (what: string) => `tar ${what}`, manyGoods: (n: number) => `−${n} varor`,
    /** How many are on their way after a few taps. */
    ordered: (n: number) => `${n} på väg`,
    /** Rows that open a submenu, and its heading. */
    group: { bake: 'Baka', swap: 'Byt gröda' }, back: 'tillbaka',
    free: 'gratis', what: 'Vad vill du göra?',
    why: {
      busy: 'på gång', poor: 'för få mynt', unripe: 'inte moget än', watered: 'redan vattnat', rests: 'vilar i vinter', full: 'förrådet är fullt', noHens: 'inga hönor',
      noEggs: 'inga ägg än', enough: 'maten räcker', noWheat: 'för lite vete', keepWheat: 'vetet sparas', later: 'mogna i höst', soon: 'fler kommer snart',
      counterFull: 'disken är full', noGoods: 'valda varor är slut', noShelves: 'välj varor först', wishFew: 'för få än',
      noFlour: 'inget mjöl än', grinding: 'mjölet mals nu', millFull: 'kvarnen är full', millWheat: 'för lite vete', kept: 'sparas hemma',
      noSheep: 'inga får', noWool: 'ullen växer', keepsWool: 'ullen värmer', grass: 'de äter gräs', noCows: 'inga kor', noMilk: 'ingen mjölk än',
      baking: 'gräddas nu', ovenOther: 'ugnen är upptagen', ovenFull: 'ugnen är full', forWish: 'sparas till en granne', done: 'klart',
      'lack.flour': 'för lite mjöl', 'lack.egg': 'för få ägg', 'lack.carrot': 'för få morötter', 'lack.apple': 'för få äpplen', 'lack.milk': 'för lite mjölk',
    } as Record<string, string>,
  },
  seeds: { wheat: 'Vetefrön', carrot: 'Morotsfrön', flower: 'Blomfrön' } as Record<string, string>,
  /** With the harvester: what is sown on a field that is still growing. */
  sownNext: (good: string) => `Efter skörden blir det ${good.toLowerCase()} här.`,
  seedGift: 'Grannen ger dig vete att så.',
  seedBought: (n: number) => `Ditt vete är slut. Nya vetefrön kostar ${n} mynt per åker.`,
  seedPoor: (seed: string, n: number) => `${seed} kostar ${n} mynt per åker. Sälj något först, eller så vete.`,
  bought: { sprinkler: 'Nu vattnas åkrarna av sig själva, och allt växer fortare!', medicine: 'Nu blir djuren friska dubbelt så fort!', seeddrill: 'Nu sår maskinen åt dig när du har skördat!', carrots: 'Nu kan du så morötter! Tryck på en tom eller mogen åker.', flowers: 'Nu kan du så blommor! Tryck på en tom eller mogen åker.', milkmachine: 'Nu mjölkar maskinen korna! Hämta mjölken när bubblan syns.', feeder: 'Nu får hönorna mat av sig själva så länge det finns vete!', harvester: 'Nu skördar maskinen åt dig! Tryck på en åker om du vill byta gröda.' } as Record<string, string>,
  full: (good: string) => `Förrådet är fullt: ${good.toLowerCase()}. Dags att sälja!`,
  mill: {
    ready: 'Kvarnen är på plats! Tryck på den och mal ditt vete.', first: 'Nu mal kvarnen av sig själv! Kom tillbaka när bubblan syns.',
    noWheat: 'Kvarnen behöver vete. Skörda mer först.', full: 'Kvarnen är full och maler för fullt.', grinding: 'Kvarnen maler. Snart finns det mjöl.', noFlour: 'Häll i vete, så blir det mjöl.',
  },
  fold: {
    ready: 'Fårhuset är klart! Får finns i katalogen.', noSheep: 'Fårhuset är tomt. Får finns i katalogen.',
    noWool: 'Ullen växer. Klipp fåren när bubblan syns.', keepsWool: 'I vinter behöver fåren sin ull. Klipp dem i vår.',
    grass: 'Fåren äter gräs på ängen. De behöver bara vete på vintern.', enough: 'Maten räcker hela vintern.', noWheat: 'Fåren behöver vete. Skörda mer först.', keepWheat: 'Resten av vetet behövs till hönorna och att så.',
    fed: 'Nu har fåren mat hela vintern!', gift: 'Grannen ger fåren lite vete.',
  },
  /** The same words for the cowshed. */
  shed: {
    ready: 'Kostallet är klart! Kor finns i katalogen.', noCows: 'Kostallet är tomt. Kor finns i katalogen.',
    noMilk: 'Korna har ingen mjölk just nu. Mjölka dem när bubblan syns.',
    grass: 'Korna äter gräs på ängen. De behöver bara vete på vintern.', enough: 'Maten räcker hela vintern.', noWheat: 'Korna behöver vete. Skörda mer först.', keepWheat: 'Resten av vetet behövs till hönorna och att så.',
    fed: 'Nu har korna mat hela vintern!', gift: 'Grannen ger korna lite vete.',
  },
  /** Milking one cow from near. */
  milking: { start: 'Mjölka själv', hint: 'Dra fingret nedåt vid juvret, om och om igen.', done: 'Hinken är full! Lite extra mjölk blev det också.', wait: 'Hon får snart mjölk igen.' },
  cowsOut: 'Korna släpps ut på grönbete och skuttar av glädje!',
  noCalfRoom: 'Det finns ingen plats för kalvar i vår. Bygg ut kostallet, så kommer de!',
  calves: (n: number) => (n === 1 ? 'En kalv har fötts!' : `${n} kalvar har fötts!`),
  /** Shearing one sheep from near. */
  shear: { start: 'Klipp ullen', hint: 'Dra saxen över ullen.', done: 'Så skönt! Nu är hon lätt och fin.', wait: 'Hennes ull växer.', warm: 'Hon behåller sin varma ull i vinter.' },
  noLambRoom: 'Det finns ingen plats för lamm i vår. Bygg ut fårhuset, så kommer de!',
  lambs: (n: number) => (n === 1 ? 'Ett lamm har fötts!' : `${n} lamm har fötts!`),
  oven: {
    ready: 'Bagarstugan är på plats! Tryck på den och baka bröd av mjölet.', first: 'Nu gräddas brödet av sig självt! Kom tillbaka när bubblan syns.',
    recipe: (good: string) => `Nytt recept! Nu kan vi baka ${good.toLowerCase()}.`,
    uses: {
      bread: 'Till ett bröd behövs 2 mjöl.', carrotcake: 'Till en morotskaka behövs 2 mjöl, 1 ägg och 1 morot.', applecake: 'Till en äppelkaka behövs 2 mjöl, 1 ägg och 1 äpple.',
      cinnamonbun: 'Till kanelbullar behövs 2 mjöl och 1 mjölk.',
    } as Record<string, string>,
    baking: (good: string) => `Snart är det klart: ${good.toLowerCase()}.`, other: 'Något annat gräddas nu. Vänta tills det är klart.', full: 'Ugnen är full och bakar för fullt.', wish: 'Det sparas till en granne som har önskat det.',
  },
  feedGift: 'Grannen ger hönorna lite vete.',
  hungry: 'Hönorna är hungriga. De äter vete.',
  troughFull: 'Det finns gott om mat i tråget.', troughSaves: 'Resten av vetet sparar vi att så.',
  noHens: 'Hönshuset är tomt. Hönor finns i katalogen.',
  henHappy: 'Hönorna mår bra och värper.',
  noWay: 'Dit kommer man inte just nu.',
  newInShop: (name: string) => `Nytt i katalogen: ${name.toLowerCase()}`,
  newSeason: (season: string, year: number) => `${season}, år ${year}`,
  /** What is special about each season, the most important first. */
  seasonNews: {
    spring: ['Allt växer fortare.', 'Med en tupp på gården vill hönorna gärna ruva.'],
    summer: ['Blommorna växer fortare.'],
    autumn: ['Skördetid! Du får mer vete och fler morötter.', 'Äpplena mognar. Tryck på träden.'],
    winter: ['Det är kallt, så allt växer långsammare.', 'Djuren tycker extra mycket om att bli klappade.'],
  } as Record<string, string[]>,
  /** Only with sheep on the farm. */
  sheepNews: { spring: 'Fåren kan klippas igen. Med en bagge föds det lamm.', autumn: 'Lägg fram vete till fåren innan vintern kommer.', winter: 'Fåren behåller sin varma ull.' } as Record<string, string>,
  /** Only with cows. `both` is for a farm that has sheep too. */
  cowNews: { spring: 'Korna släpps ut och skuttar av glädje! I vår kan det födas kalvar.', autumn: 'Lägg fram vete till korna innan vintern kommer.', winter: 'Korna ger mjölk hela vintern.' } as Record<string, string>,
  bothNews: { autumn: 'Lägg fram vete till fåren och korna innan vintern kommer.' } as Record<string, string>,
  winterRest: 'Åkrarna vilar under snön till våren.', winterMill: 'Kvarnen maler vete hela vintern.', winterOven: 'Ugnen i bagarstugan är varm hela vintern.',
  beforeWinter: 'I vinter vilar åkrarna. Spara vete till kvarnen och hönorna!',
  summerDry: 'Ibland blir det torrt och plantorna slokar. Vattna dem, så reser de sig igen.',
  pests: 'Bladlöss knaprar på plantorna! Släpp ut nyckelpigor, de älskar bladlöss.', ladybirds: 'Mums! Nyckelpigorna äter upp bladlössen.',
  storm: 'Mörka moln och blåst! Nu kommer en höststorm. Regnet vattnar åkrarna.',
  damaged: (house: string) => `Stormen är över, men taket på ${house} gick sönder. Det går lätt att laga!`, mended: 'Taket är helt igen. Bra jobbat!',
  fox: 'Titta, en räv! Den smyger runt hönshuset och är nyfiken.', loose: 'Räven har petat loss en bräda! Hönorna är rädda och värper långsamt. Laga brädan, så går räven hem.',
  boarded: 'Brädan sitter fast. Räven springer hem till skogen, och hönorna är lugna igen.',
  /** The houses with "på" before them. */
  roofs: { henhouse: 'hönshuset', sheepfold: 'fårhuset', cowshed: 'kostallet', stall: 'gårdsståndet', mill: 'kvarnen', bakery: 'bagarstugan' } as Record<string, string>,
  sprinkling: 'Det är torrt, men vattenspridaren vattnar åkrarna åt er.',
  /** An animal that is poorly. `name` begins a sentence. */
  ill: {
    now: (name: string) => `${name} mår inte bra. Tryck på henne, så kan ni hjälpa henne!`,
    well: (name: string) => `${name} är frisk igen och tycker ännu mer om er!`,
    hint: 'Hon är trött och vill inte äta. Lite medicin och vila hjälper.', give: 'Ge medicin',
    given: 'Bra! Nu vilar hon. Klappa henne, så blir hon frisk fortare.', better: 'Det känns bättre när ni är här.',
    rests: 'Hon vilar och blir snart frisk', stays: 'Hon mår inte bra just nu. Hjälp henne att bli frisk först.',
  },
  fieldRests: 'Åkern vilar under snön. I vår växer den igen.',
  applesSoon: 'Det kommer snart fler äpplen.', applesLater: 'Äpplena blir mogna i höst.',
  aboutSeasons: 'Årstiderna', betterPaid: 'bättre betalt för',
  /** Name and message. */
  days: {
    midsummer: ['Midsommar', 'Glad midsommar! Alla vill köpa blommor.'],
    harvest: ['Skördemarknad', 'Skördemarknad! Vete, morötter och äpplen ger mer betalt.'],
    christmas: ['Julmarknad', 'Julmarknad! Vete, mjöl, ägg, äpplen, ull och allt bakat ger mer betalt.'],
    dry: ['Torka', 'Det är torrt och plantorna slokar. Vattna dem, så reser de sig igen!'],
  } as Record<string, [string, string]>,
  nameLabel: 'Namn', suggest: 'Föreslå', done: 'Klar',
  nextHeart: 'Nästa hjärta:', newHeart: 'Hon har fått ett nytt hjärta!',
  goldenEgg: (name: string) => `${name} tycker så mycket om er att hon har värpt ett extra ägg, alldeles guldbrunt!`,
  animals: {
    hen: {
      naming: 'Vad ska hönan heta?', noName: 'Höna utan namn', names: ['Pärla', 'Majros', 'Saffran', 'Kanel', 'Lakrits', 'Doris', 'Snöflinga', 'Kackelina', 'Blenda', 'Sigrid', 'Tuva', 'Dagny'],
      hint: 'Stryk hönan med fingret.', happy: 'Hon kluckar nöjt!', rest: 'Hon är nöjd just nu.',
      young: { noName: 'Kyckling utan namn', hint: 'Stryk kycklingen försiktigt med fingret.', happy: 'Pip, pip! Den myser.', rest: 'Den är nöjd just nu.', growing: 'Växer upp till en höna', grown: (n) => (n === 1 ? 'Kycklingen har blivit en stor höna.' : 'Kycklingarna har blivit stora hönor.') },
      hearts: { 2: 'Hon tittar upp och kluckar när vi kommer.', 3: 'Hon springer fram och hälsar på oss.', 4: 'Hon följer med oss en stund.', 5: 'Ibland värper hon ett extra ägg som är guldbrunt.' },
      sale: { ask: 'hönan', The: 'Hönan', home: 'Hon flyttar till grannens gård och får det bra där. Hon kommer inte tillbaka.', keep: 'Nej, hon stannar', family: 'Hennes kycklingar är små och behöver henne. Hon kan flytta när de har blivit lite större.' },
    },
    cock: {
      naming: 'Vad ska tuppen heta?', noName: 'Tupp utan namn', names: ['Kungen', 'Tuppe', 'Baronen', 'Gustav', 'Maestro', 'Kapten Kam', 'Sixten', 'Greven', 'Tage'],
      hint: 'Han vill inte bli klappad. Eller?', happy: '', rest: '',
      no: ['Hallå! Inte röra fjädrarna!', 'Han har viktigare saker för sig.', 'Kuckeli-nej!', 'Han låtsas att han inte såg dig.', 'En tupp går sin egen väg.', 'Akta frisyren!'],
      helps: 'Nu kan hönorna få kycklingar.', waits: 'Hönshuset är fullt. När det finns plats kan hönorna få kycklingar.',
      sale: { ask: 'tuppen', The: 'Tuppen', home: 'Han flyttar till grannens gård och får det bra där. Han kommer inte tillbaka.', keep: 'Nej, han stannar' },
    },
    sheep: {
      naming: 'Vad ska fåret heta?', noName: 'Får utan namn', names: ['Ulla', 'Bulla', 'Molly', 'Tussan', 'Vanilj', 'Ljunga', 'Wilma', 'Bomull', 'Krusan', 'Dimma', 'Rosa', 'Stickan'],
      hint: 'Stryk fåret med fingret.', happy: 'Bää! Hon lutar sig mot dig.', rest: 'Hon är nöjd just nu.',
      young: { noName: 'Lamm utan namn', hint: 'Stryk lammet försiktigt med fingret.', happy: 'Bä! Lammet viftar på svansen.', rest: 'Det är nöjt just nu.', growing: 'Växer upp till ett får', grown: (n) => (n === 1 ? 'Lammet har blivit ett stort får.' : 'Lammen har blivit stora får.') },
      hearts: { 2: 'Hon tittar upp och bräker när vi kommer.', 3: 'Hon springer fram och hälsar på oss.', 4: 'Hon följer med oss en stund.', 5: 'Hon ger lite extra ull varje gång.' },
      sale: { ask: 'fåret', The: 'Fåret', home: 'Hon flyttar till grannens gård och får det bra där. Hon kommer inte tillbaka.', keep: 'Nej, hon stannar', family: 'Hennes lamm är litet och behöver henne. Hon kan flytta när det har blivit lite större.' },
    },
    ram: {
      naming: 'Vad ska baggen heta?', noName: 'Bagge utan namn', names: ['Bosse', 'Ragnar', 'Knut', 'Rulle', 'Hugo', 'Bamse', 'Kruse', 'Torsten'],
      hint: 'Han vill hellre leka än bli klappad.', happy: '', rest: '',
      no: ['Han buffar på dig!', 'Bää! En gång till!', 'Han visar sina fina horn.', 'Han låtsas att han är jättestark.', 'Hoppsan! Han vill brottas.', 'Han skuttar i väg och kommer tillbaka.'],
      helps: 'I vår föds det lamm.', waits: 'När det finns får och plats i fårhuset föds det lamm på våren.',
      sale: { ask: 'baggen', The: 'Baggen', home: 'Han flyttar till grannens gård och får det bra där. Han kommer inte tillbaka.', keep: 'Nej, han stannar' },
    },
    cow: {
      naming: 'Vad ska kon heta?', noName: 'Ko utan namn', names: ['Stjärna', 'Dagros', 'Lilja', 'Gullan', 'Krona', 'Blomma', 'Sommargull', 'Rödlin', 'Docka', 'Bjällra', 'Kullan', 'Vitsippa'],
      hint: 'Stryk kon med fingret.', happy: 'Mu! Hon slickar dig på handen.', rest: 'Hon är nöjd just nu.',
      young: { noName: 'Kalv utan namn', hint: 'Stryk kalven försiktigt med fingret.', happy: 'Mu! Kalven buffar mjukt på dig.', rest: 'Den är nöjd just nu.', growing: 'Växer upp till en ko', grown: (n) => (n === 1 ? 'Kalven har blivit en stor ko.' : 'Kalvarna har blivit stora kor.') },
      hearts: { 2: 'Hon tittar upp och råmar när vi kommer.', 3: 'Hon kommer fram och hälsar på oss.', 4: 'Hon följer med oss en stund.', 5: 'Hon ger lite extra mjölk varje gång.' },
      sale: { ask: 'kon', The: 'Kon', home: 'Hon flyttar till grannens gård och får det bra där. Hon kommer inte tillbaka.', keep: 'Nej, hon stannar', family: 'Hennes kalv är liten och behöver henne. Hon kan flytta när den har blivit lite större.' },
    },
    cat: {
      naming: 'Vad ska katten heta?', noName: 'Katt utan namn', names: ['Misse', 'Tigris', 'Ingefära', 'Aprikos', 'Sotnos', 'Mumma', 'Morran', 'Tussilago', 'Lussekatt', 'Kola', 'Mjauline', 'Solstråle'],
      hint: 'Stryk katten med fingret.', happy: 'Mjau! Hon blundar och spinner.', rest: 'Hon är nöjd just nu.',
      hearts: { 2: 'Hon lägger sig gärna nära oss.', 3: 'Hon springer fram och hälsar på oss.', 4: 'Hon följer med oss en stund.', 5: 'Hon följer med oss länge. Vi är bästa vänner!' },
      sale: { ask: 'katten', The: 'Katten', home: 'Hon flyttar till grannens gård och får det bra där. Hon kommer inte tillbaka.', keep: 'Nej, hon stannar' },
    },
    dog: {
      naming: 'Vad ska hunden heta?', noName: 'Hund utan namn', names: ['Tassa', 'Voffsan', 'Fläcka', 'Smulan', 'Raska', 'Lufsa', 'Pricka', 'Busan', 'Nosan', 'Skutta', 'Kexet', 'Svansa'],
      hint: 'Stryk hunden med fingret.', happy: 'Voff! Hon viftar på svansen.', rest: 'Hon är nöjd just nu.',
      hearts: { 2: 'Hon lägger sig gärna nära oss.', 3: 'Hon springer fram och hälsar på oss.', 4: 'Hon följer med oss en stund.', 5: 'Hon följer med oss länge. Vi är bästa vänner!' },
      sale: { ask: 'hunden', The: 'Hunden', home: 'Hon flyttar till grannens gård och får det bra där. Hon kommer inte tillbaka.', keep: 'Nej, hon stannar' },
    },
  } as Record<string, AnimalWords>,
  /** She pulls the cart and always stays on the farm. */
  horse: {
    naming: 'Vad ska hästen heta?', noName: 'Häst utan namn', names: ['Bläsa', 'Kastanj', 'Hasselnöt', 'Silvermane', 'Havregull', 'Trava', 'Vilda', 'Brunöga', 'Ljungeld', 'Pepparkaka', 'Mysan', 'Vinda'],
    hint: 'Stryk hästen med fingret.', happy: 'Hon blundar och frustar mjukt.', rest: 'Hon är nöjd just nu.',
    hearts: { 2: 'Hon tittar upp och gnäggar när vi kommer.', 3: 'Hon kommer fram och hälsar på oss.', 4: 'Hon betar gärna nära oss.', 5: 'Hon hälsar på oss ofta. Vi är bästa vänner!' },
  } as TameWords,
  aHen: 'En höna',
  /** Selling an animal to the neighbour. */
  sale: {
    open: 'Sälj', ask: (name: string) => `Sälja ${name}?`,
    rare: 'Hennes färger finns inte i katalogen.',
    pays: (n: number) => `Grannen betalar ${n} mynt.`, hearts: 'Fler hjärtan ger mer betalt.', hold: 'Håll in för att sälja',
    eggs: 'Hon ruvar just nu. Hon kan flytta när kycklingarna har kläckts och blivit lite större.',
    gone: (name: string) => `${name} flyttar till grannen. Hej då!`,
  },
  /** Hatching. */
  broody: (name: string) => `${name} vill ruva på sina ägg. Tryck på henne!`,
  broodyAsk: (n: number) => `Hon vill ruva på ${n === 1 ? 'ett ägg' : `${n} ägg`}. Då värper hon inte förrän ${n === 1 ? 'kycklingen' : 'kycklingarna'} har kläckts.`,
  letSit: 'Låt henne ruva', notNow: 'Inte nu',
  sitting: (n: number) => `Hon ruvar på ${n === 1 ? 'ett ägg' : `${n} ägg`}`,
  sits: 'Nu ruvar hon. Snart kommer det kycklingar!',
  hatched: (n: number) => (n === 1 ? 'En kyckling har kläckts!' : `${n} kycklingar har kläckts!`),
  withEggs: 'med äggen i redet',
  livesHere: 'Bor redan här',
  hints: {
    sign: 'Välj på skylten. Eller tryck en gång till på samma ställe, så görs det gula.',
    sow: 'Tryck på en åker och så vete. Du kan också dra fingret över flera åkrar.',
    again: 'Åkern är tom. Dra fingret över den för att så igen. Det går åt 1 vete till varje åker.',
    build: 'Hönor behöver ett hus. Öppna katalogen och bygg ett hönshus!',
    hens: 'Hönshuset är tomt. Öppna katalogen och köp en höna!',
    wait: 'Vetet växer. Tryck på en åker och vattna, så går det fortare.',
    harvest: 'Vetet är moget! Dra fingret över åkern för att skörda.',
    sell: 'Tryck på vagnen vid vägen för att sälja vetet.',
    shop: 'Nu räcker mynten till något nytt. Öppna katalogen!',
    trough: 'Tryck på hönshuset och välj Mata hönorna, så fylls tråget med vete.',
    hen: 'Hönorna har värpt! Tryck på hönshuset och hämta äggen.',
    shear: 'Fåren har tjock ull! Tryck på fårhuset, eller på ett får och klipp själv.',
    milk: 'Korna har mjölk! Tryck på kostallet, eller på en ko och mjölka själv.',
    cat: 'Katten på gården har inget namn. Tryck på henne!', dog: 'Hunden på gården har inget namn. Tryck på henne!',
    horse: 'Hästen på gården har inget namn. Tryck på henne!',
    cowManger: 'Snart är det vinter. Tryck på kostallet och lägg fram vete till korna.',
    manger: 'Snart är det vinter. Tryck på fårhuset och lägg fram vete till fåren.',
  },
  exportSave: 'Spara en säkerhetskopia', importSave: 'Öppna en säkerhetskopia',
  importAsk: 'Gården på surfplattan byts ut mot den i filen. Den gamla sparas som reserv. Vill du fortsätta?',
  yes: 'Ja', no: 'Nej', imported: 'Gården är hämtad.', importBad: 'Filen gick inte att läsa. Inget har ändrats.',
  /** Beginning again, and going back to a farm that was kept. */
  farms: {
    fresh: 'Börja om med en ny gård', others: 'Öppna en annan gård', open: 'Öppna',
    ask: 'Börja en ny gård?', begins: 'Då börjar du från början, på våren år 1.', now: 'Din gård just nu',
    kept: 'Gården du har nu sparas. Du hittar den i menyn och kan öppna den igen när du vill.',
    stay: 'Nej, stanna här', hold: 'Håll in för att börja om',
    isNew: 'Den här gården är redan alldeles ny.',
    full: 'Det finns inte plats för fler gårdar. Du kan öppna en av de andra i menyn.',
    swap: 'Gården du har nu sparas, så du kan byta tillbaka när du vill.',
    notKept: 'Gården du har nu är alldeles ny. Den sparas inte när du byter.',
    animals: (n: number) => (n ? `${n} djur` : 'inga djur'), played: (day: string) => `Spelades senast ${day}`,
    unreadable: 'Den här gården går inte att öppna just nu. Den finns kvar.',
    failed: 'Det gick inte att byta gård. Inget har ändrats.',
  },
  newVersion: 'Ny version!', updateReady: 'Det finns en ny version av spelet.',
  updateAsk: 'Gården sparas först. Sedan startar spelet om, och allt finns kvar.', updateNow: 'Uppdatera nu', later: 'Senare',
  update: 'Uppdatera spelet', version: (v: string) => `Version ${v}`,
  pause: 'Pausa', paused: 'Paus', pausedText: 'Gården vilar. Allt står still tills du kommer tillbaka.', goOn: 'Fortsätt',
  sound: 'Ljud', soundOn: 'Ljudet är på.', soundOff: 'Ljudet är av.', musicOn: 'Sätt på musiken', musicOff: 'Stäng av musiken',
  soundsBy: 'Ljud och musik: Wildfire Games (0 A.D., CC BY-SA 3.0), Kenney, OpenGameArt och Freesound',
  rescued: 'Den senaste sparningen var skadad, så reservkopian används.',
  saveFailed: 'Det gick inte att spara. Säkerhetskopiera gården i menyn!',
  blocked: {
    newer: 'Gården är sparad med en nyare version av spelet. Stäng spelet och öppna det igen med internet på.',
    broken: 'Gården gick inte att öppna. Inget har raderats. Be en vuxen öppna en säkerhetskopia.',
    twice: 'Spelet är redan öppet i ett annat fönster. Stäng det andra fönstret först.',
  },
};
