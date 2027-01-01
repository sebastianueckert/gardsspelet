import '@fontsource/pixelify-sans/latin-500.css';
import '@fontsource/pixelify-sans/latin-600.css';
import './ui/style.css';
import { Application } from 'pixi.js';
import { ANIMALS, APPLES, bearsApples, BUILDINGS, CLOCK, CROPS, DECOR, GOODS, HENHOUSE_AT, isFestive, isPet, MILL, RECIPES, SHOP, SPRINKLER } from './data/balance';
import { sv } from './data/sv';
import { actionsAt, hasSign, suggested, type Action } from './core/actions';
import { animalOf, buy, chooseGood, chooseNext, chooseRecipe, grazerOf, has, nurse, nextStep, houseStep, improve, kept, freePlaces, improvements, letSit, move, pet, mangerFill, mangerNeed, rename, seedFrom, sell, sellAnimal, shear, shopStatus, sownNext, stallJob, tick, toFetch, troughCalls, winterRests, type GameEvent } from './core/rules';
import { toggleSaving } from './core/catalogue';
import { growSpot, placeProblem, sizeOf, suggestSpot } from './core/grid';
import { newGame, type Animal, type GameState, type Thing } from './core/state';
import { Store } from './save/store';
import { Art } from './view/art';
import { Crew, type Job, type Task } from './view/farmer';
import { Scene, TILE } from './view/scene';
import { touch } from './view/touch';
import { UI, h } from './ui/ui';
import { FarmSounds } from './sound/farm';
import { Music } from './sound/music';
import { Player } from './sound/player';
import { watchUpdates, type Updates } from './updates';

const store = new Store(localStorage, __APP_VERSION__);
let updates: Updates | null = null;

/** Two open windows would overwrite each other's farm, so only one may run. */
async function onlyOne(): Promise<boolean> {
  if (!navigator.locks) return true;
  return new Promise((ok) => {
    void navigator.locks.request('liv-pa-angen', { ifAvailable: true }, (lock) => {
      ok(!!lock);
      return lock ? new Promise<void>(() => {}) : undefined;
    });
  });
}

function download(text: string) {
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: `liv-pa-angen-${new Date().toISOString().slice(0, 10)}.json` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.getAttribute('href')!), 10_000);
}

async function start() {
  // Changes nothing while playing: a new version waits until the game is closed or the girls say yes.
  if (import.meta.env.PROD) updates = watchUpdates(() => ui?.updateReady());
  if (!(await onlyOne())) return UI.stop(sv.blocked.twice);

  const loaded = store.load();
  if (loaded.kind === 'blocked') {
    const file = h('input', { type: 'file', accept: '.json,application/json' }) as HTMLInputElement;
    file.addEventListener('change', async () => {
      try { store.import(await file.files![0].text()); location.reload(); } catch { alertBad.hidden = false; }
    });
    const alertBad = h('p', { hidden: true }, sv.importBad);
    return UI.stop(sv.blocked[loaded.reason], loaded.reason === 'broken' && h('div', {}, file, alertBad));
  }
  const g: GameState = loaded.kind === 'ok' ? loaded.state : newGame();

  const app = new Application();
  const [art] = await Promise.all([
    Art.load(),
    app.init({ resizeTo: window, resolution: window.devicePixelRatio || 1, autoDensity: true, antialias: false, background: 0x6f9e4c, preference: 'webgl' }),
    document.fonts.load('600 20px "Pixelify Sans"'),
    document.fonts.load('600 20px "Figures"', '0'),
  ]);
  document.body.prepend(app.canvas);

  let saveFailed = false, replaced = false;
  function save(): boolean {
    if (replaced) return true;
    try { store.save(g); saveFailed = false; return true; } catch (e) {
      console.error(e);
      if (!saveFailed) ui?.toast(sv.saveFailed);
      saveFailed = true;
      return false;
    }
  }

  /** The game starts again with the other farm. If the change fails, this one just goes on. */
  function changeFarm(change: () => void) {
    if (replaced) return;
    try { change(); } catch (e) { console.error(e); return ui!.answer(sv.farms.failed); }
    replaced = true;
    location.reload();
  }

  /** The seed for fields where nothing has grown yet: the one that was chosen last. All others get the same again. */
  let sowing = 'wheat';
  const usualSeed = (t: Thing) => sownNext(t) ?? sowing;
  /** Another crop than before. It counts for the next strokes too, and after a while every field gets the same again. `bare` was chosen at a bare field, so it does not change what the seed drill sows. */
  let swap: { seed: string; until: number; bare: boolean } | null = null;
  const SWAP_MS = 15_000;
  const chosenSeed = () => { if (swap && performance.now() > swap.until) swap = null; return swap; };
  // What the girls sow is noted at each field, see chooseNext().
  const crew = new Crew(g, () => null, onEvents, () => ui!.answer(sv.noWay));
  const scene = new Scene(app, art, g, crew);
  crew.greeted = (id) => scene.greeting(id);
  const player = new Player(localStorage), sounds = new FarmSounds(player, g, scene, crew), music = new Music(player, localStorage);
  scene.cluck = (kind, x, y) => sounds.cluck(kind, x, y);

  /** What is said at the sheepfold or the cowshed. */
  const foldWords = (t: Thing): Record<string, string> => (t.kind === 'cowshed' ? sv.shed : sv.fold);
  const nameOfHen = (id: number) => g.animals.find((a) => a.id === id)?.name || sv.aHen;
  const calledBy = (id: number) => { const a = g.animals.find((q) => q.id === id)!; return a.name || sv.animals[a.kind].sale.The; };
  function onEvents(events: GameEvent[]) {
    sounds.heard(events);
    for (const e of events) {
      if (e.type === 'stock') { const c = scene.center(e.thing); ui!.stock.moved(e.good, e.amount, scene.toScreen(c.x, c.y)); }
      else if (e.type === 'gain') { const c = scene.center(e.thing); scene.burst(GOODS[e.good].icon, e.amount, c.x, c.y); }
      else if (e.type === 'watered') { const c = scene.center(e.thing); scene.drops(c.x, c.y, 0x7fc4e8); }
      else if (e.type === 'sown') {
        const c = scene.center(e.thing);
        if (e.drill) scene.drill(e.thing); else scene.drops(c.x, c.y, 0xf0d58a);
        // The girls should know when the seed does not come from their own harvest.
        if (e.seed === 'gift') ui!.toast(sv.seedGift);
        else if (e.seed === 'bought' && CROPS[e.crop].ownSeed) ui!.toast(sv.seedBought(CROPS[e.crop].seedCost));
      }
      else if (e.type === 'noseed') ui!.toast(sv.seedPoor(sv.seeds[e.crop], CROPS[e.crop].seedCost));
      else if (e.type === 'golden') { scene.goldenEgg(e.animal); if (e.first) ui!.toast(sv.goldenEgg(nameOfHen(e.animal))); }
      else if (e.type === 'heart') scene.hearts(e.animal);
      else if (e.type === 'full') ui!.toast(sv.full(sv.goods[e.good]));
      else if (e.type === 'fed') {
        const t = g.things.find((q) => q.id === e.thing)!;
        if (e.machine) scene.pour();
        if (e.gift) ui!.toast(t.manger ? foldWords(t).gift : sv.feedGift);
        else if (t.manger && t.manger.feed >= mangerNeed(g, t)) ui!.toast(foldWords(t).fed);
      }
      else if (e.type === 'milling') { const c = scene.center(e.thing); scene.burst(GOODS[MILL.from].icon, 4, c.x, c.y); if (e.first) ui!.toast(sv.mill.first); }
      else if (e.type === 'baking') { const c = scene.center(e.thing); for (const k in RECIPES[e.good].uses) scene.burst(GOODS[k].icon, 2, c.x, c.y); if (e.first) ui!.toast(sv.oven.first); }
      else if (e.type === 'recipe') ui!.toast(sv.oven.recipe(sv.goods[e.good]));
      else if (e.type === 'ate') scene.eat(e.animals);
      else if (e.type === 'hungry') ui!.toast(sv.hungry);
      else if (e.type === 'season') { ui!.toast(sv.newSeason(sv.seasons[e.season], e.year)); ui!.toast(ui!.seasonNews(e.season)[0]); if (e.season === 'autumn' && winterRests(g)) ui!.toast(sv.beforeWinter); if (e.season === 'spring' && g.animals.some((a) => a.kind === 'ram') && !freePlaces(g, 'sheepfold')) ui!.toast(sv.noLambRoom); if (e.season === 'spring' && g.animals.some((a) => a.kind === 'cow')) ui!.toast(sv.cowsOut); if (e.season === 'spring' && g.things.some((t) => t.kind === 'cowshed' && nextStep(t) && !t.building) && !freePlaces(g, 'cowshed')) ui!.toast(sv.noCalfRoom); }
      else if (e.type === 'days') { if (e.days) ui!.toast(e.days === 'dry' && has(g, SPRINKLER) ? sv.sprinkling : sv.days[e.days][1]); }
      else if (e.type === 'pests') { ui!.toast(sv.pests); save(); }
      else if (e.type === 'ladybirds') { scene.ladybirds(e.thing); ui!.toast(sv.ladybirds); }
      else if (e.type === 'storm') ui!.toast(sv.storm);
      else if (e.type === 'damaged') { scene.dust(e.thing); ui!.toast(sv.damaged(sv.roofs[g.things.find((q) => q.id === e.thing)!.kind])); save(); }
      else if (e.type === 'mended') { scene.dust(e.thing); ui!.toast(sv.mended); save(); }
      else if (e.type === 'fox') ui!.toast(sv.fox);
      else if (e.type === 'loose') { scene.dust(e.thing); scene.scare(); ui!.toast(sv.loose); save(); }
      else if (e.type === 'boarded') { scene.dust(e.thing); ui!.toast(sv.boarded); save(); }
      else if (e.type === 'ill') { ui!.toast(sv.ill.now(calledBy(e.animal))); save(); }
      else if (e.type === 'well') { scene.hearts(e.animal); ui!.toast(sv.ill.well(calledBy(e.animal))); save(); }
      else if (e.type === 'broody') ui!.toast(sv.broody(nameOfHen(e.animal)));
      else if (e.type === 'hatched') { scene.hearts(e.animal); ui!.toast(sv.hatched(e.chicks.length)); save(); }
      else if (e.type === 'lambs') { for (const id of e.lambs) scene.hearts(g.animals.find((a) => a.id === id)!.mother!); ui!.toast(sv.lambs(e.lambs.length)); save(); }
      else if (e.type === 'calves') { for (const id of e.calves) scene.hearts(g.animals.find((a) => a.id === id)!.mother!); ui!.toast(sv.calves(e.calves.length)); save(); }
      else if (e.type === 'grown') { ui!.toast(sv.animals[e.kind].young!.grown(e.animals.length)); save(); }
      else if (e.type === 'built') {
        const t = g.things.find((q) => q.id === e.thing)!;
        scene.dust(t.id);
        ui!.toast(sv.houses[t.kind].built(houseStep(t)!.room));
        save();
      }
      // It may stand where a girl or a neighbour was going to walk.
      else if (e.type === 'festive') { crew.rethink(); scene.neighbours.rethink(); scene.dust(e.thing); save(); }
      else if (e.type === 'bought') { scene.neighbours.served(e.thing, true); const c = scene.center(e.thing); scene.burst('icon.coin', 1, c.x, c.y); }
      else if (e.type === 'waved') scene.neighbours.served(e.thing, false);
      else if (e.type === 'stocked') { const c = scene.center(e.thing); scene.burst(GOODS[e.good].icon, 3, c.x, c.y); }
      else if (e.type === 'wish') ui!.toast(sv.stall.wish(e.amount, sv.goods[e.good], sv.stall.uses[e.good] ?? ''));
      else if (e.type === 'coins') { const c = scene.center(e.thing); scene.burst('icon.coin', 5, c.x, c.y); save(); }
    }
    // A neighbour does not change what the girls are loading on the cart.
    if (events.some((e) => ui!.isStall || !['bought', 'waved', 'wish'].includes(e.type))) ui!.redraw();
  }

  // --- placing and moving -------------------------------------------------------
  /** `grow` means that an improved house needs a new place. */
  let placing: { item?: string; id?: number; name: string; ask: string; grow?: boolean } | null = null;
  const nameOf = (kind: string) => sv.shop[kind]?.[0] ?? sv.things[kind] ?? kind;
  function startPlacing(kind: string, item?: string, id?: number, grow = false, next?: { x: number; y: number }) {
    // New fields start next to the old ones, everything else near the middle of the screen.
    const field = kind === 'plot' ? g.things.filter((t) => t.kind === 'plot') : [];
    const near = field.length
      ? { x: field.reduce((a, t) => a + t.x + 1, 0) / field.length, y: field.reduce((a, t) => a + t.y + 1, 0) / field.length }
      // The mill is tall, so it starts lower down on the open meadow, where it hides nothing.
      : kind === 'henhouse' ? { x: HENHOUSE_AT.x + 1.5, y: HENHOUSE_AT.y + 1 }
      : kind === 'mill' ? { x: scene.camX / TILE - 6, y: scene.camY / TILE + 6 } : { x: scene.camX / TILE, y: scene.camY / TILE };
    const old = g.things.find((t) => t.id === id), level = (old?.level ?? 1) + (grow ? 1 : 0);
    const from = !old ? (next && !placeProblem(g, kind, next.x, next.y) ? next : suggestSpot(g, kind, next ? { x: next.x + 0.5, y: next.y + 0.5 } : near)) : grow ? suggestSpot(g, kind, { x: old.x + sizeOf(kind, old.level).w / 2, y: old.y + sizeOf(kind, old.level).h }, id, level) : old;
    scene.ghost = { kind, level, x: from.x, y: from.y, id };
    placing = { item, id, name: nameOf(kind), ask: next ? sv.decor.more(SHOP[item!].cost) : sv.place(nameOf(kind)), grow };
    ui!.showPlace(placing.name);
    checkGhost();
  }
  function checkGhost() {
    const q = scene.ghost!;
    ui!.placeProblem(placeProblem(g, q.kind, q.x, q.y, q.id, q.level), placing!.ask);
  }
  /** The decoration that was placed last, to see which way a row goes. */
  let row: { kind: string; x: number; y: number } | null = null;
  function stopPlacing() { scene.ghost = null; placing = null; ui!.hidePlace(); }

  function startBuilding(id: number, at: { x: number; y: number }) {
    if (!improve(g, id, at)) return;
    const t = g.things.find((q) => q.id === id)!;
    ui!.toast(sv.houses[t.kind].started);
    crew.rethink(); scene.neighbours.rethink(); save();
  }

  ui = new UI(g, art, {
    buy(item) {
      const gives = SHOP[item].gives;
      if (gives.kind === 'building') return startPlacing(gives.id, item);
      const got = buy(g, item);
      if (!got) return;
      save();
      if (gives.kind === 'animal') ui!.animal(got as Animal, true);
      else ui!.toast(sv.bought[item] ?? sv.shop[item][0]);
    },
    improve(id) {
      const t = g.things.find((q) => q.id === id);
      if (!t) return;
      const spot = growSpot(g, t, (t.level ?? 1) + 1);
      if (spot) return startBuilding(id, spot);
      ui!.answer(sv.tight);
      startPlacing(t.kind, undefined, id, true);
    },
    saveFor(id) { if (toggleSaving(g, id)) { ui!.look(); save(); } },
    sell(load) { const sent = sell(g, load); if (sent) { sounds.sent(); onEvents(sent); save(); } return !!sent; },
    choose(id, good) {
      const t = g.things.find((q) => q.id === id);
      if (!t || !chooseGood(t, good)) return;
      if (stallJob(g, t)) crew.send(id);
      ui!.redraw(); save();
    },
    // The panel closes, so that one can see them meet.
    grant(id) { if (crew.give(id)) { ui!.close(); save(); } },
    pet(id) { const ok = pet(g, id); if (ok) { const a = animalOf(g, id)!; sounds.stroked(a.kind, a.grow !== null); save(); } return ok; },
    shear(id) { const got = shear(g, id); onEvents(got); if (got.length) save(); return got.some((e) => e.type === 'gain'); },
    nurse(id) { const ok = nurse(g, id); if (ok) { sounds.stroked(g.animals.find((q) => q.id === id)!.kind, false); save(); } return ok; },
    letSit(id, yes) { if (letSit(g, id, yes)) { if (yes) ui!.toast(sv.sits); save(); } },
    sellAnimal(id) {
      const a = g.animals.find((q) => q.id === id), got = a && sellAnimal(g, id);
      if (!got) return;
      ui!.toast(sv.sale.gone(a.name || sv.animals[a.kind].sale.The));
      scene.farewell(a);
      onEvents(got);
      save();
    },
    rename(id, name) { rename(g, id, name); save(); },
    changed: save,
    confirmPlace() {
      const q = scene.ghost;
      if (!q || !placing) return;
      if (placing.grow) {
        if (placeProblem(g, q.kind, q.x, q.y, q.id, q.level)) return checkGhost();
        const id = placing.id!;
        stopPlacing();
        return startBuilding(id, q);
      }
      const ok = placing.item ? buy(g, placing.item, q) : move(g, placing.id!, q.x, q.y);
      if (!ok) return checkGhost();
      const placed = ok as Thing, { item } = placing, isNew = !!item;
      stopPlacing(); crew.rethink(); scene.neighbours.rethink(); save();
      if (DECOR[placed.kind] && isNew) {
        if (isFestive(placed.kind)) { if (placed.away) ui!.toast(sv.decor.later[placed.kind]); }
        else if (!g.flags.knowsMove) { g.flags.knowsMove = true; ui!.toast(sv.decor.move); }
        // A fence and a row of pots are many of the same, so the next one is ready to be placed, further on in the same direction.
        if (SHOP[item!].many && shopStatus(g, item!) === 'ready') {
          const on = row && row.kind === placed.kind && Math.abs(placed.x - row.x) + Math.abs(placed.y - row.y) === 1 ? { x: placed.x - row.x, y: placed.y - row.y } : { x: 1, y: 0 };
          row = { kind: placed.kind, x: placed.x, y: placed.y };
          startPlacing(placed.kind, item, undefined, false, { x: placed.x + on.x, y: placed.y + on.y });
        }
      }
      if (placed.kind === 'henhouse' && isNew) ui!.toast(sv.building);
      if (placed.shop) ui!.stall(placed);
      if (placed.mill) ui!.toast(sv.mill.ready);
      if (placed.oven) ui!.toast(sv.oven.ready);
      if (placed.manger && isNew) ui!.toast(foldWords(placed).ready);
    },
    cancelPlace: stopPlacing,
    exportSave() { save(); download(store.export(g)); },
    importSave(text) {
      try { save(); store.import(text); replaced = true; location.reload(); } catch { ui!.answer(sv.importBad); }
    },
    farms: () => store.farms(),
    get farmsFull() { return store.isFull; },
    newFarm() { changeFarm(() => store.startNew(g, newGame())); },
    openFarm(id) { changeFarm(() => store.open(id, g)); },
    get muted() { return player.muted; },
    mute(off) { player.muted = off; },
    get music() { return music.on; },
    playMusic(on) { music.on = on; },
    paused() { save(); },
    get canUpdate() { return !!updates?.ready; },
    update() {
      // Without a fresh save the old version keeps running.
      if (save()) updates!.apply();
      else ui!.answer(sv.saveFailed);
    },
  });
  if (loaded.kind === 'ok' && loaded.rescued) ui.toast(sv.rescued);
  if (updates?.ready) ui.updateReady();

  // --- fingers ----------------------------------------------------------------------
  let swipeJob: Job | null = null;
  /** What the finger has given the girls since it landed. */
  let task: Task | null = null;
  let grab = { x: 0, y: 0 };
  /** The hen under the finger when it landed. She may walk on before it is lifted. */
  let hen: Animal | undefined;
  const plotAt = (sx: number, sy: number) => { const t = scene.thingAt(scene.toWorld(sx, sy)); return t?.kind === 'plot' ? t : undefined; };
  function sendToPlot(sx: number, sy: number) {
    const t = plotAt(sx, sy);
    if (!t) return;
    const other = chosenSeed(), poor = (seed: string) => ui!.answer(sv.seedPoor(sv.seeds[seed], CROPS[seed].seedCost));
    const job = crew.wish(t);
    // One swipe does one kind of work, so harvesting does not water the neighbours. Watering only starts where the finger lands.
    if (!job || (swipeJob ? job !== swipeJob : job === 'water')) return;
    if (job === 'sow') {
      const seed = other?.seed ?? usualSeed(t);
      if (!seedFrom(g, seed)) return poor(seed);
      chooseNext(t, seed);
      if (other) other.until = performance.now() + SWAP_MS;
    }
    swipeJob = job;
    // Only what is ripe. A stroke never takes away what still grows.
    if (job === 'harvest' && other && !other.bare && seedFrom(g, other.seed)) { chooseNext(t, other.seed); other.until = performance.now() + SWAP_MS; }
    task = crew.send(t.id, task);
  }
  /** The sign with everything that can be done at a thing. */
  function openSign(t: Thing, tap: { x: number; y: number }) {
    scene.picked = t.id;
    ui!.sign.open({
      thing: t.id, box: scene.boxOf(t.id), tap,
      // Above a field there is mostly another field or the meadow, below it the sign would hide what is going to be done next.
      sides: t.kind === 'plot' ? ['above', 'below', 'right', 'left'] : undefined,
      actions: () => (g.things.includes(t) ? actionsAt(g, t, (id) => crew.queued(id), (id) => crew.ordered(id)) : null),
      best: (all) => suggested(all, usualSeed(t)),
      choose: (a, again) => { if (!a.no) { learnSign(again); return act(t, a); } ui!.answer(whyNot(a)); if (!ui!.sign.canAct) ui!.sign.close(); },
    });
    ui!.setHint(hint());
  }
  function act(t: Thing, a: Action) {
    // Each tap is one portion. The sign stays open for more, and the girl takes it all on one trip.
    if (['flour', 'grind', 'take', 'bake', 'feed'].includes(a.id)) {
      if (a.id === 'bake') chooseRecipe(g, t, a.good!);
      ui!.sign.linger();
      return crew.order(a.target, a.most ?? 0);
    }
    ui!.sign.close();
    if (a.id === 'choose') return ui!.stall(t);
    if (a.id === 'grant') { if (crew.give(t.id)) save(); return; }
    if (a.id === 'sow' || a.id === 'swap') sowing = a.good!;
    if (a.id === 'swap') {
      swap = { seed: a.good!, until: performance.now() + SWAP_MS, bare: !t.crop };
      chooseNext(t, a.good!); save();
      return crew.replace(a.target);
    }
    else if (a.id === 'sow') {
      swap = a.good === usualSeed(t) ? null : { seed: a.good!, until: performance.now() + SWAP_MS, bare: true };
      chooseNext(t, a.good!);
    }
    else if (a.id === 'harvest') swap = null;
    crew.send(a.target, null, a.most);
  }
  /** The hint about the second tap stays until they have done it, or have chosen a row a few times. */
  let pressed = 0;
  function learnSign(again: boolean) { if (again || ++pressed >= 5) g.flags.knowsRing = true; }
  /** The row has a very short reason, this is the longer one. */
  function whyNot({ no, good, keeps }: Action): string {
    const t = g.things.find((q) => q.id === ui!.sign.thing), fold = t?.manger && foldWords(t)[no!];
    if (fold) return fold;
    if (no === 'poor') return sv.seedPoor(sv.seeds[good!], CROPS[good!].seedCost);
    if (keeps) return sv.keptWhy(sv.goods[keeps.good], kept(g, keeps.good));
    if (no?.startsWith('lack.')) return sv.oven.uses[good!];
    if (no === 'full') return sv.full(sv.goods[fullGood()]);
    const long: Record<string, string> = { noHens: sv.noHens, noWheat: sv.hungry, enough: sv.troughFull, keepWheat: sv.troughSaves, rests: sv.fieldRests, later: sv.applesLater, soon: sv.applesSoon,
      noFlour: sv.mill.noFlour, grinding: sv.mill.grinding, millFull: sv.mill.full, millWheat: sv.mill.noWheat,
      baking: sv.oven.baking(sv.goods[good!] ?? ''), ovenOther: sv.oven.other, ovenFull: sv.oven.full, forWish: sv.oven.wish, noGoods: sv.stall.soldOut };
    const short = sv.sign.why[no!];
    return long[no!] ?? `${short[0].toUpperCase()}${short.slice(1)}.`;
  }
  /** What there is no room for at the thing with the sign. */
  function fullGood(): string {
    const t = g.things.find((q) => q.id === ui!.sign.thing);
    if (t?.mill) return MILL.to;
    if (t?.manger) return grazerOf(t).good;
    if (t?.oven) return t.oven.kind;
    return t?.crop?.kind ?? (t && bearsApples(t.kind) ? APPLES.good : ANIMALS.hen.good);
  }
  const moveGhost = (sx: number, sy: number) => {
    const p = scene.toWorld(sx, sy), q = scene.ghost!;
    const x = Math.round(p.x / TILE - grab.x), y = Math.round(p.y / TILE - grab.y);
    if (x !== q.x || y !== q.y) { q.x = x; q.y = y; checkGhost(); }
  };
  touch(app.canvas, {
    down(x, y) {
      const q = scene.ghost;
      task = null;
      // Hens crowd round the trough, but when it needs wheat a finger on it means the trough.
      // The second of two quick taps means the sign, whoever walks past.
      hen = q || ui!.sign.again(x, y) || (scene.troughAt(scene.toWorld(x, y)) && troughCalls(g)) ? undefined : scene.henAt(scene.toWorld(x, y));
      if (q) {
        const p = scene.toWorld(x, y), s = sizeOf(q.kind, q.level);
        grab = { x: p.x / TILE - q.x, y: p.y / TILE - q.y };
        // Touching beside it moves it under the finger.
        if (grab.x < -0.5 || grab.y < -1.5 || grab.x > s.w + 0.5 || grab.y > s.h + 0.5) { grab = { x: s.w / 2, y: s.h / 2 }; moveGhost(x, y); }
        return 'drag';
      }
      const plot = plotAt(x, y);
      swipeJob = plot ? crew.wish(plot) : null;
      return plot ? 'swipe' : 'pan';
    },
    drag: (x, y) => { if (scene.ghost) moveGhost(x, y); },
    swipe(x, y) { ui!.sign.close(); sendToPlot(x, y); },
    pan(dx, dy) { ui!.sign.close(); scene.pan(dx, dy); },
    zoom(f, x, y) { ui!.sign.close(); scene.zoomBy(f, x, y); },
    settle: () => scene.settleZoom(),
    tap(x, y) {
      const { sign } = ui!;
      if (!sign.again(x, y) && ui!.tapMessage(x, y)) return;
      if (hen) return ui!.animal(hen);
      if (!sign.again(x, y) && scene.tapFox(scene.toWorld(x, y))) { sign.close(); return; }
      const t = scene.thingAt(scene.toWorld(x, y));
      if (sign.again(x, y) || (t && t.id === sign.thing)) return sign.repeat();
      sign.close();
      if (!t) return;
      if (hasSign(t)) openSign(t, { x, y });
      else if (t.kind === 'cart') ui!.market();
      else if (t.kind === 'barn') ui!.storage();
      else if (t.kind === 'house') ui!.menu();
    },
    hold(x, y) {
      // The other hand may have opened a panel or begun a pause.
      if (ui!.isOpen || ui!.messageAt(x, y)) return false;
      // A slow tap on a hen is still a tap, also when she stands by her house or a field.
      if (hen) return false;
      const t = scene.thingAt(scene.toWorld(x, y));
      if (!t || BUILDINGS[t.kind]?.fixed || scene.ghost) return false;
      navigator.vibrate?.(30);
      startPlacing(t.kind, undefined, t.id);
      const p = scene.toWorld(x, y);
      grab = { x: p.x / TILE - t.x, y: p.y / TILE - t.y };
      return true;
    },
  });

  function hint(): string | null {
    if (ui!.sign.thing !== null) return !g.flags.knowsRing && ui!.sign.canRepeat ? sv.hints.sign : null;
    const plots = g.things.filter((t) => t.kind === 'plot'), bare = plots.some((p) => !p.crop);
    // Also for farms from the time when the fields sowed themselves.
    const again = bare && g.made.wheat > 0 && !g.flags.resown ? sv.hints.again : null;
    // The first steps on a new farm: sow, build the henhouse while the wheat grows, and buy a hen.
    if (bare && !g.flags.sown) return sv.hints.sow;
    if (shopStatus(g, 'henhouse') === 'ready') return sv.hints.build;
    if (!g.bought.hen && shopStatus(g, 'hen') === 'ready') return sv.hints.hens;
    if (!g.flags.troughFilled && troughCalls(g)) return sv.hints.trough;
    if (!g.earned) {
      if (g.cart) return again;
      if (again && !plots.some((p) => p.crop?.left === 0)) return again;
      if ((g.stock.wheat ?? 0) >= 8) return sv.hints.sell;
      if (plots.some((p) => p.crop?.left === 0)) return sv.hints.harvest;
      if (bare) return sv.hints.sow;
      return sv.hints.wait;
    }
    if (again) return again;
    if (!g.bought.plot && !g.bought.hen && shopStatus(g, 'plot') === 'ready') return sv.hints.shop;
    if (!g.made.egg && toFetch(g, 'henhouse')) return sv.hints.hen;
    if (!g.made.wool && toFetch(g, 'sheepfold')) return sv.hints.shear;
    if (!g.made.milk && toFetch(g, 'cowshed')) return sv.hints.milk;
    const empty = !g.flags.mangerFilled && g.things.find((t) => t.manger && mangerFill(g, t) > 0);
    if (empty) return empty.kind === 'cowshed' ? sv.hints.cowManger : sv.hints.manger;
    // The cat of an older farm, until they have named or stroked her.
    const nameless = g.animals.find((a) => isPet(a.kind) && !a.name && !a.trust);
    if (nameless) return nameless.kind === 'dog' ? sv.hints.dog : sv.hints.cat;
    if (!g.horse.name && !g.horse.trust) return sv.hints.horse;
    return null;
  }

  let announced = new Set(Object.keys(SHOP).filter((i) => ['ready', 'poor', 'soldout', 'full'].includes(shopStatus(g, i))));
  for (const q of improvements(g)) if (q.open) announced.add(q.id);
  let sinceSave = 0, sinceLook = 1;
  app.ticker.add((t) => {
    if (document.hidden) return;
    const dt = Math.min(0.25, t.deltaMS / 1000);
    player.hush(ui!.isPaused);
    const still = ui!.isStill;
    if (still && swap) swap.until += t.deltaMS;
    if (ui!.isPaused) return;
    ui!.readMessages(dt);
    if (!still) onEvents(tick(g, dt * CLOCK));
    // At the market the girls load the cart, though no time passes.
    if (!still || ui!.isLoading) {
      crew.update(dt, ui!.isLoading);
      scene.loading = ui!.isLoading;
      scene.picked = ui!.sign.thing;
      scene.update(dt);
    }
    sounds.update(dt);
    music.update(dt);
    ui!.refresh();
    if ((sinceLook += dt) > 0.4) {
      sinceLook = 0;
      ui!.setHint(hint());
      ui!.look();
      for (const i in SHOP) if (!announced.has(i) && ['ready', 'poor'].includes(shopStatus(g, i))) { announced.add(i); if (SHOP[i].section !== 'decor' || isFestive(i)) ui!.toast(sv.newInShop(sv.shop[i][0])); }
      for (const q of improvements(g)) if (q.open && !announced.has(q.id)) { announced.add(q.id); ui!.toast(sv.newInShop(sv.houses[q.thing.kind].steps[q.thing.level ?? 1])); }
    }
    if ((sinceSave += dt) > 5) { sinceSave = 0; save(); }
  });
  window.addEventListener('resize', () => ui!.sign.close());
  document.addEventListener('visibilitychange', () => { if (document.hidden) { player.sleep(); save(); } else player.wake(); });
  window.addEventListener('pagehide', () => { player.sleep(); save(); });
  // Browsers allow sound from the first tap on. Android may also take it away for a phone call, so every tap asks again.
  for (const type of ['pointerup', 'click', 'keydown']) window.addEventListener(type, () => { if (!player.ready) player.wake(); }, true);
  // Asks Android not to clear the farm when space runs low.
  void navigator.storage?.persist?.();
  if (import.meta.env.DEV) Object.assign(window, { game: { g, scene, crew, ui, art, player, sounds, music } });
}

let ui: UI | null = null;
void start().catch((e) => { console.error(e); UI.stop(String(e)); });
