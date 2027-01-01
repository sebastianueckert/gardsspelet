# Liv på ängen

A calm farming game in Swedish for two children, 8 and 11, on a Pixel Tablet. Offline web app: TypeScript, PixiJS, Vite.

- `src/data/` prices, times, unlocks (`balance.ts`) and every text (`sv.ts`)
  The pace of the whole farm is `CLOCK`: times in `balance.ts` are farm time, and only `main.ts` turns real seconds into it. What moves on the screen takes real seconds.
  A new farm (`START`) has coins but no henhouse. The girls build it, and the trough comes with it. Tests that need a farm with a henhouse use `settled()` in `tests/helpers.ts`.
- `src/core/` the rules, no graphics, no browser. `tick()` moves time, the other functions are what the farmer does.
  Animals that graze (`grazes` in `ANIMALS`, now the sheep and the cows) need no feed until winter; then they eat from the `manger` of their house. What is said about each kind is in `sv.animals`. Lambs and calves are born in spring (`LAMBS`, `CALVES`).
  Every change of `stock` needs a `stock` event (`store()` in `rules.ts`), so that the farm screen can show where goods go (`src/ui/stock.ts`).
  That display shows every good, seven in a row, with room for 14 in two rows. A new good needs a `group`; it and the panels that list goods use `GOODS_IN_ORDER` and `grouped()` in `ui.ts`.
  How much stays at home: `kept()` in `rules.ts`, the same for the mill, the oven, the stall and "Allt" at the market. Each tap puts one `portion` into the mill or the oven, or `feedPortion()` into the trough; more taps are added to the same trip (`crew.order()`).
  Machines that take over work: the feeder (`feeder()`) and the harvester (`reap()`), which run in `tick()` and never use what `seedReserve()` keeps. The harvester does every ripe field that has room in the storage; `chooseNext()` sets what is sown after it. `src/view/harvester.ts` only follows it. A shop item that needs another one has `after`.
  The sprinkler gives every field the bonus of watering by hand, except while the fields rest: what is sown in `sow()`, the rest in `sprinkle()`.
  Small setbacks: `TROUBLE`, `DRY`, `ILL`, `PESTS`, `STORM` and `FOX`. At most one in a season, from year 2, never in winter; what goes wrong waits until it is put right. Tests that let seasons pass need the dice `calm`.
- `src/save/` versioned saves, spare copies, backups, export
- `src/view/` drawing (PixiJS), the animals, the two girls who share the work (`farmer.ts`), what the hearts of the hens lead to (`bond.ts`), the neighbours who buy at the stall and fetch sold animals (`neighbours.ts`), the fox (`fox.ts`), fingers. `src/ui/` menus (plain HTML), with the catalogue in `book.ts`. A new shop item needs a `section`; what is on which page is in `src/core/catalogue.ts`
- How fast the girls walk and how long each job takes: `SPEED`, `LONGEST_WALK` and `WORK_SECONDS` in `farmer.ts`. Work is drawn from its first picture to its last (`progress`). If that changes, look at `FIELD_JOIN` too: what one girl sows in a stroke should ripen together.
- A tap on a field, henhouse, trough, apple tree, stall, mill, bakehouse, sheepfold or cowshed opens a small sign beside it, one row for each job (`src/ui/sign.ts`). What it offers, what is yellow for the second tap and why something is not possible: `src/core/actions.ts`. Which jobs share a submenu (`GROUPS`), and that rows and yellow keep their places while the sign is open: `src/core/sign.ts`. A new thing with work to do needs its actions there. `uses` is what a row takes from the storage and `most` holds the girl to it: what a row says must be what happens. Swiping over fields works without the sign.
- Every field gets the same crop again, by hand and with the seed drill, unless the girls choose another: `sownNext()` and `chooseNext()` in `rules.ts` (`Thing.next`). Another crop can be chosen on the sign at any time: a ripe field is harvested first, what still grows is replaced at once (`replaceCrop()`, `crew.replace()`). It also counts for the strokes of the next seconds (`swap` in `main.ts`), but a stroke never takes away what still grows.
- A wish at the stall is handed over in person: `crew.give()` packs it (`packWish()`, `wish.packed`, out of the storage at once), a girl with the job `give` meets the neighbour (`Guest` in `neighbours.ts`, `Crew.host`), and `grantWish()` pays when it has changed hands. A packed wish always gets a girl, also after the game was closed.
- Messages over the farm (`src/ui/messages.ts`): `ui.toast()` for news, `ui.answer()` for the reply to a tap. Only the uppermost counts down, as long as an 8-year-old needs for its text; the others wait, also behind a panel. A tap closes one, strokes pass under it.
- Pets: the cat and the dog (`pet` in `COMPANIONS`). They are in `animals` like the others, with name, trust and hearts, but have no house and never give work. `Pet` in `farmer.ts` moves them and does what their hearts lead to, `syncPets()` in `scene.ts` draws them, `tools/art/pets.py` makes the pictures. Farms from before save version 21 got the cat as a gift.
- The horse: `horse` in the state, an `Animal` outside `animals`, because she always stays and takes no place. Use `animalOf()` for an id that may be hers. She has a name, trust and hearts like the pets (`sv.horse`). `Outfit` in `outfit.ts` moves her and does what her hearts lead to; the cart always comes first. `tools/art/horse.py` draws her, also from near.
- Decorations: `DECOR` in `balance.ts`, section `decor` in the shop. Except for the apple tree they never give work: no bubble, no sign, no reminder. They have their own land (`DECOR_LAND`), may not stand on `onRoad()`, and nobody has to reach them. Festive ones are `away` until their days: then nothing stands on their square, and `festive()` in `rules.ts` puts them up, beside it when it is taken. The special days do not depend on them.
  One of them gives something: the apple tree from the catalogue (`orchardtree`, `fruit` in `DECOR`) is picked in autumn like the old `appletree` (`bearsApples()`). It is sold with the fields, one bubble is enough for all of them, and it has to be reachable (`cutOff()` in `grid.ts`), unless it was fenced in before it gave apples. What moves at them is only for looks and not saved: the girl on the swing (`stroll()` in `farmer.ts`), the birds at the birdhouse (`birds.ts`).
- Pause: `ui.pause()`. The loop in `main.ts` stops everything while `ui.isPaused`, and the time of the farm while `ui.isStill` (panels to read in, `CALM` in `ui.ts`). A new panel to read in belongs in `CALM`.
- `src/sound/` `farm.ts` decides what can be heard, `player.ts` plays it, `music.ts` plays the background music (`public/music/`, made by `tools/sound/music.py`). How loud and how often: `src/data/sounds.ts`. Files: `public/sounds/`, cut by `tools/sound/make.py`; every new one needs a free licence and a line in `CREDITS.txt`.
- `public/art/` finished sprites, made by `tools/art/`. Import new ones with `node scripts/import-art.mjs <folder>`. A missing picture is drawn as a coloured box.

`npm run dev`, `npm test`, `npm run build`. In dev mode `window.game` gives access to the running farm.

## Saves: the children must never lose progress
- Never rename or remove an id in `balance.ts`. Never change the web address, the manifest id or the `lpa.` storage keys.
- A changed save shape needs a higher `SAVE_VERSION`, a step in `src/save/migrations.ts` and a new example in `tests/saves/`. Never edit or delete old steps or examples.
- Several farms: `lpa.save` is the one that is played, the others wait untouched under `lpa.farm.` (`startNew()` and `open()` in `store.ts`). Never clear one away.
- `src/updates.ts` looks for new versions while the game is open. Nothing may reload without a tap, and only after a successful save.
- Raise `version` in `package.json` for every release. A new version makes a backup before it touches the save.

## Rules of the game
- Relaxing: no setbacks in year 1, neglected plants only give a smaller harvest, animals never die, trust never falls, time stands still while the game is closed.
- Texts are Swedish, short and right for an 8-year-old. No personal names or family details in this public repository.
