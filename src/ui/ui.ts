import { ANIMALS, BROOD, COMPANIONS, DECOR, DRY, GOODS, GOODS_IN_ORDER, GROUPS, homeOf, HOUSES, ILL, isFestive, MARKETS, RARE, SHOP, SEASONS, MAX_TRUST } from '../data/balance';
import { sv, type TameWords } from '../data/sv';
import { canWish, entries, isNew, isSecret, news, savingFor, sections, type Entry } from '../core/catalogue';
import { animalPrice, calendar, capacity, clutch, feedNeeded, feedRounds, fieldsRest, hearts, houseStatus, houseStep, kept, lambRoom, living, loadValue, nextColour, places, price, room, sale, salesOf, seedReserve, shearable, specialDays, stallPrice, stockNote, winterFeed, winterRests, wishReady } from '../core/rules';
import type { Animal, GameState, Thing } from '../core/state';
import { isUntouched, type Kept } from '../save/store';
import { ageOf, animalPicture, pictureOf, type Art } from '../view/art';
import { Book, type Card } from './book';
import { h, num, type Child } from './dom';
import { Messages, type Message } from './messages';
import { Sign } from './sign';
import { StockRow } from './stock';

export { h };

/** A loudspeaker in the same big pixels as the other pictures, with waves or a cross. */
const speaker = (on: boolean) => {
  const body = 'M1 5h3v4H1zM4 4h1v6H4zM5 3h1v8H5zM6 2h1v10H6z';
  const more = on ? 'M9 5h1v4H9zM11 3h1v1h1v6h-1v1h-1v-1h1V4h-1z' : 'M8 4h2v1H8zM12 4h2v1h-2zM9 5h2v1H9zM11 5h2v1h-2zM10 6h2v2h-2zM9 8h4v1H9zM8 9h2v1H8zM12 9h2v1h-2z';
  return `<svg viewBox="0 0 14 14" width="28" height="28" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="${body}"/><path fill="${on ? 'currentColor' : 'var(--red)'}" d="${more}"/></svg>`;
};

/** Two bars, in the same big pixels. */
const bars = '<svg viewBox="0 0 14 14" width="28" height="28" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="M2 2h4v10H2zM8 2h4v10H8z"/></svg>';

/** Panels to read or choose in. Time stands still behind them, so that nobody has to hurry. An animal and the stall are watched live. */
const CALM = ['market', 'catalogue', 'plans', 'storage', 'seasons', 'sale', 'menu'];

/** A tap counts one. As long as the finger stays it goes on, slowly at first and then in bigger steps. `f` gets how many. */
const HOLD_ON_MS = 450, AGAIN_MS = 110, FAST_AFTER = 8;
function held(b: HTMLElement, f: (n: number) => void): HTMLElement {
  let timer = 0, times = 0;
  const again = () => { if (!b.isConnected || (b as HTMLButtonElement).disabled) return stop(); f(++times > FAST_AFTER ? 5 : 1); timer = window.setTimeout(again, AGAIN_MS); };
  const stop = () => { clearTimeout(timer); timer = 0; };
  b.addEventListener('pointerdown', () => { stop(); times = 0; timer = window.setTimeout(again, HOLD_ON_MS); });
  for (const type of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(type, stop);
  // The click after a long press does not count once more.
  b.addEventListener('click', () => { if (!times) f(1); times = 0; });
  b.addEventListener('contextmenu', (e) => e.preventDefault());
  return b;
}

/** How long a button that can not be undone has to be held. */
const HOLD_MS = 1200;

export interface Actions {
  buy(item: string): void;
  improve(id: number): void;
  /** Chooses what to save up for, or stops saving for it. */
  saveFor(id: string): void;
  sell(load: Record<string, number>): boolean;
  choose(id: number, good: string): void;
  grant(id: number): void;
  pet(id: number): boolean;
  /** The girls have shorn a sheep or milked a cow themselves. */
  shear(id: number): boolean;
  /** Gives a poorly animal its medicine. */
  nurse(id: number): boolean;
  /** The answer to a hen who would like to sit on her eggs. */
  letSit(id: number, yes: boolean): void;
  rename(id: number, name: string): void;
  /** To the neighbour, who comes and fetches it. */
  sellAnimal(id: number): void;
  changed(): unknown;
  confirmPlace(): void;
  cancelPlace(): void;
  exportSave(): void;
  importSave(text: string): void;
  /** The farms that are kept beside this one. */
  farms(): Kept[];
  readonly farmsFull: boolean;
  /** Both keep the farm that is played now, and start the game again. */
  newFarm(): void;
  openFarm(id: string): void;
  readonly muted: boolean;
  mute(off: boolean): void;
  readonly music: boolean;
  playMusic(on: boolean): void;
  /** The pause begins: the farm is saved. */
  paused(): void;
  readonly canUpdate: boolean;
  update(): void;
}

export class UI {
  private root = document.getElementById('ui')!;
  readonly stock: StockRow;
  private when = h('span');
  private coins = h('span', { class: 'coins' });
  private sun = h('i', { class: 'daypart' }, h('img', { alt: '' }));
  /** What is going on now, such as the Christmas market. */
  private days = h('span', { class: 'days' });
  private catalogueButton: HTMLElement;
  private updateButton: HTMLElement;
  private soundButton: HTMLElement;
  private placeBar = h('div', { class: 'placebar box' });
  private hint = h('div', { class: 'hint box' });
  private toasts = h('div', { class: 'toasts' });
  private messages = new Messages();
  private boxes = new Map<Message, HTMLElement>();
  private sheet: HTMLElement | null = null;
  private openKind = '';
  /** The sign at a field or a house. */
  readonly sign: Sign;
  private last = '';

  constructor(private g: GameState, private art: Art, private act: Actions) {
    const button = (text: string, open: () => void, cls = '') => h('button', { class: `box ${cls}`, onclick: open }, text);
    this.sign = new Sign(art, () => [...this.root.querySelectorAll('.top .corner > *, .bottom > *')].map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0).map((r) => ({ x0: r.left, y0: r.top, x1: r.right, y1: r.bottom })));
    this.catalogueButton = button(sv.catalogue, () => this.catalogue(), 'red');
    this.updateButton = button(sv.newVersion, () => this.askUpdate(), 'green');
    this.updateButton.hidden = true;
    const drawSound = () => {
      this.soundButton.innerHTML = speaker(!act.muted);
      this.soundButton.setAttribute('aria-pressed', act.muted ? 'false' : 'true');
    };
    this.soundButton = h('button', { class: 'box sound', 'aria-label': sv.sound, onclick: () => { act.mute(!act.muted); drawSound(); this.answer(act.muted ? sv.soundOff : sv.soundOn); } });
    drawSound();
    const pause = h('button', { class: 'box sound', 'aria-label': sv.pause, onclick: () => this.pause() });
    pause.innerHTML = bars;
    this.stock = new StockRow(g, art, () => this.storage());
    this.root.replaceChildren(
      h('div', { class: 'top' },
        h('div', { class: 'corner' }, h('button', { class: 'box status', 'aria-haspopup': 'dialog', onclick: () => this.seasons() }, this.sun, h('span', { class: 'when' }, this.when, this.days), h('i', { class: 'line' }), this.icon('icon.coin'), this.coins), this.stock.el),
        h('div', { class: 'corner right' }, h('div', { class: 'buttons' }, this.updateButton, button(sv.storage, () => this.storage()), button(sv.market, () => this.market()), this.catalogueButton, pause, this.soundButton, button('≡', () => this.menu(), 'small')), this.saving)),
      this.stock.air, this.toasts, h('div', { class: 'bottom' }, this.hint, this.placeBar), this.sign.el);
    this.root.querySelector('.small')!.setAttribute('aria-label', sv.menu);
    this.placeBar.hidden = this.hint.hidden = true;
    this.refresh();
  }

  private icon(name: string, cls = 'icon') { return h('img', { class: cls, src: this.art.url(name), alt: '', draggable: 'false' }); }
  get isOpen() { return !!this.sheet; }
  get isStall() { return this.openKind === 'stall'; }
  get isPaused() { return this.openKind === 'pause'; }
  /** No time passes on the farm. */
  get isStill() {
    // Whoever waits at the market for the cart must see it come home.
    return this.isPaused || !(this.openKind === 'market' && this.g.cart) && CALM.includes(this.openKind);
  }
  /** The market is open and there is something to send. */
  get isLoading() { return this.openKind === 'market' && Object.values(this.g.stock).some((n) => n > 0); }

  /** Called every frame, only touches the page when something changed. */
  refresh() {
    this.stock.refresh();
    this.sign.refresh();
    const c = calendar(this.g), days = specialDays(this.g);
    const key = `${days}|${c.season}${c.year}|${this.g.coins}|${Math.floor(c.part * 20)}`;
    if (key !== this.last) {
      this.last = key;
      this.when.textContent = `${sv.seasons[c.season]}, ${sv.year(c.year)}`;
      this.days.textContent = days ? sv.days[days][0] : '';
      this.days.hidden = !days;
      this.coins.textContent = num(this.g.coins);
      this.sun.style.setProperty('--part', String(c.part));
      this.sun.dataset.season = c.season;
      this.sun.firstElementChild!.setAttribute('src', this.art.url(this.art.has(`icon.season.${c.season}`) ? `icon.season.${c.season}` : 'icon.coin'));
      this.catalogueButton.classList.toggle('new', entries(this.g).some((e) => isNew(this.g, e)));
    }
  }

  private takenText(home: string, room: number) {
    const eggs = this.g.animals.some((a) => a.brood && ANIMALS[a.kind]?.home === home);
    return sv.taken(living(this.g, home), room) + (eggs ? `, ${sv.withEggs}` : '');
  }

  /** Opens the plans for a house. Null when it has all its steps. */
  private improveButton(t: Thing): HTMLElement | null {
    const st = houseStatus(this.g, t);
    if (st === 'done') return null;
    return h('button', { class: `box ${st === 'ready' ? 'green' : ''}`, onclick: () => this.plans(t) }, st === 'building' ? sv.improving : sv.improve);
  }

  /** The steps of a house: what each gives and what the next one costs. */
  plans(t: Thing) {
    const text = sv.houses[t.kind], st = houseStatus(this.g, t), level = t.level ?? 1;
    this.open('plans', text.name, h('div', { class: 'cards' }, ...HOUSES[t.kind].map((s, i) => {
      const n = i + 1, next = n === level + 1 && st !== 'building';
      let foot: Child = h('p', { class: 'dim' }, n < level || (n === level && st !== 'building') ? sv.haveIt : n === level ? sv.improving : sv.laterStep);
      if (next && st === 'later') foot = h('p', { class: 'dim' }, this.whenIs(s.fromSeason!));
      else if (next && st === 'locked') foot = h('p', { class: 'dim' }, ...Object.entries(s.needs).map(([k, v]) => sv.needs(v, Math.min(v, this.g.made[k] ?? 0), sv.goods[k])));
      else if (next) foot = h('button', { class: `box ${st === 'ready' ? 'green' : ''}`, disabled: st !== 'ready', onclick: () => { this.close(); this.act.improve(t.id); } }, this.icon('icon.coin'), ` ${num(s.cost)}`);
      return h('article', { class: `card ${n === level ? 'now' : ''}`, 'aria-current': n === level && 'true' }, h('div', { class: 'pic' }, this.icon(pictureOf(t.kind, n), 'art')),
        h('h3', {}, text.steps[i]), h('p', {}, text.room(s.room), text.more && h('br'), text.more?.[i]), next && st === 'poor' && h('p', { class: 'dim' }, sv.missing(s.cost - this.g.coins)), foot);
    })));
    this.plansOf = t;
  }
  private plansOf: Thing | null = null;

  setHint(text: string | null) {
    this.hint.hidden = !text || this.isOpen || !this.placeBar.hidden;
    if (text && this.hint.textContent !== text) this.hint.textContent = text;
  }
  /** News from the farm. */
  toast(text: string) { this.messages.add(text); this.drawMessages(); }
  /** The reply to what a finger has just done, such as why something is not possible. */
  answer(text: string) { this.messages.add(text, true); this.drawMessages(); }
  /** Nobody reads the messages behind a panel, so they wait until it is closed. */
  readMessages(seconds: number) { if (!this.isOpen) { this.messages.update(seconds); this.drawMessages(); } }
  /** Whether a tap meant a message, which then goes. Fingers pass through it, so that a stroke or the view can begin under it. */
  tapMessage(x: number, y: number): boolean {
    const m = this.messageAt(x, y);
    if (m) { this.messages.close(m); this.drawMessages(); }
    return !!m;
  }
  messageAt(x: number, y: number): Message | undefined {
    for (const [m, el] of this.boxes) { const r = el.getBoundingClientRect(); if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return m; }
  }
  private drawMessages() {
    const { shown } = this.messages;
    for (const [m, el] of this.boxes) if (!shown.includes(m)) { el.remove(); this.boxes.delete(m); }
    shown.forEach((m, i) => {
      if (this.boxes.has(m)) return;
      const el = h('div', { class: 'box toast', role: 'status' }, m.text, h('i', { 'aria-hidden': 'true' }, '×'));
      this.boxes.set(m, el);
      this.toasts.insertBefore(el, this.toasts.children[i] ?? null);
    });
  }

  // --- panels --------------------------------------------------------------
  private open(kind: string, title: string, ...body: Child[]) {
    this.close();
    this.sign.close();
    this.openKind = kind;
    this.sheet = h('div', { class: 'veil', onclick: (e: Event) => { if (e.target === this.sheet) this.close(); } },
      h('section', { class: `box sheet ${kind}`, role: 'dialog', 'aria-label': title },
        h('header', {}, h('h2', {}, title), h('button', { class: 'box close', 'aria-label': sv.close, onclick: () => this.close() }, '×')), ...body));
    this.root.append(this.sheet);
  }
  close() { this.sheet?.remove(); this.sheet = null; this.book = null; this.openKind = ''; }

  /** Everything stands still until the big button is pressed. A tap beside it does nothing. */
  pause() {
    this.close();
    this.sign.close();
    this.openKind = 'pause';
    const cat = this.art.anim('cat.sleep'), pic = this.icon(cat.ids[0], 'cat');
    let i = 0;
    const breathe = () => { if (i && !pic.isConnected) return; pic.setAttribute('src', this.art.url(cat.ids[i++ % cat.ids.length])); setTimeout(breathe, cat.ms * 2); };
    const goOn = h('button', { class: 'box green', onclick: () => this.close() }, sv.goOn);
    this.sheet = h('div', { class: 'veil still' }, h('section', { class: 'box sheet pause', role: 'dialog', 'aria-label': sv.paused },
      h('h2', {}, sv.paused), pic, h('p', {}, sv.pausedText), goOn));
    this.root.append(this.sheet);
    breathe();
    goOn.focus({ preventScroll: true });
    this.act.paused();
  }

  /** What is special about a season on this farm. */
  seasonNews(season: string): string[] {
    const news = [...sv.seasonNews[season]];
    if (winterRests(this.g)) {
      if (season === 'winter') news.splice(0, 1, sv.winterRest, sv.winterMill, ...(this.g.bought.bakery ? [sv.winterOven] : []));
      else if (season === 'autumn') news.push(sv.beforeWinter);
    }
    const [sheep, cows] = ['sheep', 'cow'].map((kind) => this.g.animals.some((a) => a.kind === kind));
    if (sheep && cows && sv.bothNews[season]) news.push(sv.bothNews[season]);
    else news.push(...[sheep && sv.sheepNews[season], cows && sv.cowNews[season]].filter((s): s is string => !!s));
    if (season === DRY.season && calendar(this.g).year >= DRY.everyYears) news.push(sv.summerDry);
    return news;
  }

  /** The whole year, so the girls can plan ahead. */
  seasons() {
    const now = calendar(this.g).season;
    this.open('seasons', sv.aboutSeasons, h('div', { class: 'cards' }, ...SEASONS.map((s) => {
      const market = Object.keys(MARKETS).find((m) => MARKETS[m].season === s);
      return h('article', { class: `card season ${s === now ? 'now' : ''}`, 'aria-current': s === now && 'true' },
        this.icon(`icon.season.${s}`, 'big'), h('h3', {}, sv.seasons[s]), ...this.seasonNews(s).map((t) => h('p', {}, t)),
        market && h('div', { class: 'fair' }, h('b', {}, sv.days[market][0]), h('span', {}, sv.betterPaid),
          h('div', {}, ...Object.keys(MARKETS[market].prices).map((k) => {
            const pic = this.icon(GOODS[k].icon, 'big');
            pic.setAttribute('alt', sv.goods[k]);
            return pic;
          }))));
    })));
  }

  /** What is said about the part of a good that stays at home. */
  private keptText(good: string) {
    const k = kept(this.g, good), n = Math.min(this.g.stock[good] ?? 0, k.all);
    return n ? sv.kept(n, k.animals > 0, k.seed > 0) : '';
  }

  storage() {
    const goods = GOODS_IN_ORDER.filter((k) => (this.g.stock[k] ?? 0) > 0 || (this.g.made[k] ?? 0) > 0);
    const cap = capacity(this.g), part = (n: number) => `width:${Math.min(100, (n / cap) * 100)}%`;
    this.open('storage', sv.storage, goods.length ? this.grouped(goods, (k) => {
      const n = this.g.stock[k] ?? 0, note = stockNote(this.g, k), stays = Math.min(n, kept(this.g, k).all);
      return h('div', { class: 'row', 'data-note': note ?? undefined }, this.icon(GOODS[k].icon, 'big'),
        h('span', { class: 'col' }, h('span', {}, sv.goods[k], note && h('small', {}, sv.stockNote[note])), h('span', { class: 'bar' }, h('i', { style: part(n) }), stays > 0 && h('i', { class: 'stays', style: part(stays) })),
          stays > 0 && h('small', { class: 'dim' }, this.keptText(k))), h('b', {}, num(n)));
    }) : h('p', {}, sv.empty), h('p', { class: 'dim' }, sv.storageHint(cap)));
  }

  /** The goods under the heading of their group, side by side when there are many. The same everywhere, so that a good is easy to find. */
  private grouped(goods: string[], row: (good: string) => HTMLElement): HTMLElement {
    const groups = GROUPS.map((group) => ({ group, own: goods.filter((k) => GOODS[k].group === group) })).filter((q) => q.own.length);
    return h('div', { class: `groups ${goods.length > 5 && groups.length > 1 ? 'many' : ''}`, 'data-groups': groups.length },
      ...groups.map(({ group, own }) => h('section', {}, groups.length > 1 && h('h3', {}, sv.groups[group]), ...own.map(row))));
  }

  /** What the neighbours can buy at the stall, what they pay and what one of them wishes for. */
  stall(t: Thing) {
    const s = t.shop!, kinds = salesOf(t).kinds, full = houseStep(t)!.room, name = sv.houses[t.kind].steps[(t.level ?? 1) - (t.building ? 2 : 1)];
    const goods = GOODS_IN_ORDER.filter((k) => s.shelves.includes(k) || (s.goods[k] ?? 0) > 0 || (this.g.stock[k] ?? 0) > 0 || (this.g.made[k] ?? 0) > 0);
    const { wish } = s;
    this.open('stall', name,
      wish && h('div', { class: 'row wish' }, this.icon(GOODS[wish.good].icon, 'big'),
        h('span', { class: 'grow' }, sv.stall.wish(wish.amount, sv.goods[wish.good], sv.stall.uses[wish.good] ?? ''), h('small', {}, wish.packed ? sv.stall.coming : sv.stall.have(Math.min(wish.amount, this.g.stock[wish.good] ?? 0), wish.amount))),
        h('button', { class: `box ${wishReady(this.g, t) ? 'green' : ''}`, disabled: !wishReady(this.g, t), onclick: () => this.act.grant(t.id) }, `${sv.stall.give} `, this.icon('icon.coin'), ` ${num(wish.coins)}`)),
      goods.length ? this.grouped(goods, (k) => {
        const on = s.shelves.includes(k), n = s.goods[k] ?? 0, no = !on && s.shelves.length >= kinds;
        return h('div', { class: 'row' }, this.icon(GOODS[k].icon, 'big'),
          h('span', { class: 'grow' }, sv.goods[k], h('small', {}, this.icon('icon.coin'), ` ${stallPrice(this.g, t, k)} (${sv.stall.village(price(this.g, k))})`)),
          (on || n > 0) && h('span', { class: 'bar' }, h('i', { style: `width:${Math.min(100, (n / full) * 100)}%` })), (on || n > 0) && h('b', {}, `${n}`),
          h('button', { class: `box choice ${on ? '' : 'green'}`, 'aria-pressed': on ? 'true' : 'false', disabled: no, onclick: () => this.act.choose(t.id, k) }, on ? sv.stall.takeIn : no ? sv.stall.noRoom : sv.stall.putOut));
      }) : h('p', {}, sv.empty),
      h('footer', {}, h('p', { class: 'dim' }, sv.stall.choose(kinds)), this.icon('icon.coin', 'big'), h('b', {}, sv.stall.box(s.box))));
    this.stallOf = t;
  }
  private stallOf: Thing | null = null;
  /** From the market to the stall, so that it is easy to decide what goes where. */
  private toStall() {
    const t = this.g.things.find((q) => q.shop);
    return t && h('button', { class: 'box', onclick: () => this.stall(t) }, sv.houses.stall.name);
  }

  /** What lies on the cart. */
  private load: Record<string, number> = {};
  /** `load` is what was chosen before, when something else on the farm has changed. */
  market(load: Record<string, number> = {}) {
    this.load = load;
    if (this.g.cart) { this.open('market', sv.market, h('p', {}, sv.cartAway), h('footer', {}, this.toStall())); return; }
    for (const k in load) load[k] = Math.min(load[k], this.g.stock[k] ?? 0);
    const goods = GOODS_IN_ORDER.filter((k) => (this.g.stock[k] ?? 0) > 0);
    const total = h('b', {}), send = h('button', {
      class: 'box green wide', onclick: () => { if (this.act.sell(load)) this.close(); },
    }, sv.send) as HTMLButtonElement;
    const feed = h('p', { class: 'dim' }, sv.keepFeed);
    const draws: (() => void)[] = [];
    // Nothing grows in a full winter, so the hens' wheat has to last until spring.
    const rest = fieldsRest(this.g), eaten = feedNeeded(this.g, 'wheat', rest ? feedRounds(this.g) : 1);
    const sheep = winterFeed(this.g, 'wheat');
    const [flock, herd] = ['sheepfold', 'cowshed'].map((kind) => this.g.things.some((t) => t.kind === kind)), keepGrazers = flock && herd ? sv.keepGrazers : herd ? sv.keepCows : sv.keepSheep;
    /** "Allt" leaves what stays at home. The girls can still send that too, with the plus button. */
    const stays = (k: string) => Math.min(this.g.stock[k] ?? 0, kept(this.g, k).all);
    const sum = () => {
      const v = loadValue(this.g, load);
      total.textContent = num(v);
      send.disabled = v <= 0;
      const left = (this.g.stock.wheat ?? 0) - (load.wheat ?? 0), seed = Math.min(this.g.stock.wheat ?? 0, seedReserve(this.g));
      feed.style.visibility = (load.wheat ?? 0) > 0 && left < eaten + seed + sheep ? 'visible' : 'hidden';
      feed.textContent = rest && sheep ? sv.keepWinterAll : sheep && left >= seed + (rest ? 0 : eaten) ? keepGrazers : rest && eaten ? sv.keepWinter : left >= seed && eaten ? sv.keepFeed : eaten ? sv.keepBoth : sv.keepSeed;
      draws.forEach((d) => d());
    };
    const set = (k: string, n: number) => { load[k] = Math.max(0, Math.min(this.g.stock[k] ?? 0, n)); sum(); };
    const row = (k: string) => {
      const n = h('b', { class: 'count' });
      draws.push(() => { n.textContent = `${load[k] ?? 0} / ${this.g.stock[k] ?? 0}`; });
      const b = (t: string, sign: number, label: string) => held(h('button', { class: 'box step', 'aria-label': `${sv.goods[k]} ${label}` }, t), (n) => set(k, (load[k] ?? 0) + sign * n));
      return h('div', { class: 'row' }, this.icon(GOODS[k].icon, 'big'), h('span', { class: 'grow' }, sv.goods[k], h('small', {}, this.icon('icon.coin'), ` ${price(this.g, k)}`, price(this.g, k) > GOODS[k].price && h('em', {}, sv.days[specialDays(this.g)!][0])), stays(k) > 0 && h('small', {}, this.keptText(k))),
        b('−', -1, '−1'), n, b('+', 1, '+1'),
        h('button', { class: 'box step', disabled: stays(k) >= this.g.stock[k], onclick: () => { const all = this.g.stock[k] - stays(k); set(k, (load[k] ?? 0) >= all ? 0 : all); } }, sv.loadAll));
    };
    if (!goods.length) { this.open('market', sv.market, h('p', {}, sv.empty), h('footer', {}, this.toStall())); return; }
    this.open('market', sv.market, this.grouped(goods, row), h('footer', {}, this.toStall(), feed, this.icon('icon.coin', 'big'), total, send));
    sum();
  }

  private whenIs(season: number) { return sv.notYet(sv.seasons[SEASONS[season % 4]], Math.floor(season / 4) + 1); }
  /** What is missing before something can be bought, apart from coins. */
  private wantsText(e: Entry): string[] {
    if (e.status === 'coming') return [sv.comingSoon];
    if (e.status === 'later') return [this.whenIs(e.fromSeason)];
    const gives = SHOP[e.id]?.gives, home = !e.step && gives?.kind === 'animal' ? homeOf(gives.id) : undefined;
    if (home && !places(this.g, home)) return [this.g.things.some((t) => t.kind === home) ? sv.improving : sv.needsHome[home]];
    const first = !e.step && SHOP[e.id]?.after;
    if (first && !this.g.bought[first]) return [sv.needsFirst[e.id]];
    return Object.entries(e.needs).map(([k, v]) => sv.needs(v, Math.min(v, this.g.made[k] ?? 0), sv.goods[k]));
  }
  private nameOf(e: Entry) { return e.step ? sv.houses[e.step.thing.kind].steps[e.step.n - 1] : e.status === 'coming' ? sv.coming[e.id] : sv.shop[e.id][0]; }
  /** The picture on a card, and the one that moves if there is one. */
  private pictureOf(e: Entry): string {
    if (e.step) return pictureOf(e.step.thing.kind, e.step.n);
    if (e.status === 'coming') return `icon.${e.id}`;
    const { gives, icon } = SHOP[e.id];
    return gives.kind === 'animal' && ANIMALS[gives.id] ? `${gives.id}.${nextColour(this.g, gives.id)}.idle` : icon;
  }

  /** The catalogue is a book, see book.ts. It opens at the news, or where the girls were when there is nothing new. */
  catalogue(at?: string) {
    const all = entries(this.g);
    const section = at ?? (all.some((e) => isNew(this.g, e)) ? 'news' : this.lastSection);
    const book = new Book({
      art: this.art, season: calendar(this.g).season,
      sections: () => ['news', ...sections(entries(this.g))],
      cards: (s) => {
        const list = entries(this.g);
        return (s === 'news' ? news(this.g, list) : list.filter((e) => e.section === s)).map((e) => this.card(e));
      },
      plate: (s) => this.plate(s),
      marked: (s) => this.fresh.has(s),
      shown: (s, ids) => {
        this.lastSection = s;
        this.fresh.delete(s);
        const unseen = ids.filter((id) => !this.g.seen.includes(id) && entries(this.g).some((e) => e.id === id && isNew(this.g, e)));
        if (!unseen.length) return;
        this.g.seen.push(...unseen);
        this.last = '';
        this.act.changed();
      },
    });
    this.fresh = new Set(all.filter((e) => isNew(this.g, e)).map((e) => e.section));
    this.newCards = new Set(all.filter((e) => isNew(this.g, e)).map((e) => e.id));
    this.open('catalogue', sv.catalogue, book.el);
    this.sheet!.addEventListener('click', book.guard, true);
    this.book = book;
    this.bookKey = this.catalogueKey();
    book.go(section);
  }
  private book: Book | null = null;
  private lastSection = 'news';
  /** Sections with something new that have not been opened yet, and the cards that were new when the catalogue was opened. */
  private fresh = new Set<string>();
  private newCards = new Set<string>();
  private bookKey = '';
  private catalogueKey() { return `${this.g.coins}|${this.g.savingFor}|${entries(this.g).map((e) => e.id + e.status).join()}`; }

  /** The picture page of a section. The front page also shows what the girls save for. */
  private plate(section: string): HTMLElement[] {
    const c = calendar(this.g), [name, text] = sv.sections[section];
    const title = h('div', { class: 'title' }, h('h2', {}, name), h('p', {}, section === 'news' ? `${sv.seasons[c.season]}, ${sv.year(c.year)}` : text));
    if (section !== 'news') return [title];
    const e = savingFor(this.g);
    return [title, h('div', { class: 'title low' }, ...(e ? this.savingRow(e) : [h('p', {}, sv.saveHint)]))];
  }

  private card(e: Entry): Card {
    const name = this.nameOf(e), secret = isSecret(e), saving = savingFor(this.g)?.id === e.id, step = e.step;
    const home = !step && SHOP[e.id]?.gives.kind === 'animal' ? ANIMALS[(SHOP[e.id].gives as { id: string }).id]?.home : undefined;
    let foot: Child, text: Child[];
    const price = [this.icon('icon.coin'), ` ${num(e.cost)}`];
    if (secret) foot = h('p', { class: 'dim' }, ...this.wantsText(e).flatMap((t, i) => (i ? [h('br'), t] : [t])));
    else if (step) foot = e.status === 'building' ? h('p', { class: 'dim' }, sv.improving)
      : h('button', { class: `box ${e.status === 'ready' ? 'green' : ''}`, onclick: () => this.plans(step.thing) }, `${sv.improve} `, ...price);
    else if (e.status === 'soldout') foot = h('p', { class: 'dim' }, COMPANIONS[e.id] ? sv.livesHere : isFestive(e.id) ? sv.decor.owned : sv.soldOut);
    else if (e.status === 'full') {
      // The way to more places is to improve the house.
      const house = home && this.g.things.find((t) => t.kind === home && houseStatus(this.g, t) !== 'done');
      foot = house ? this.improveButton(house) : null;
    } else foot = h('button', { class: `box ${e.status === 'ready' ? 'green' : ''}`, disabled: e.status !== 'ready', onclick: () => { this.close(); this.act.buy(e.id); } }, ...price);

    if (step) {
      const words = sv.houses[step.thing.kind];
      text = [words.room(HOUSES[step.thing.kind][step.n - 1].room), words.more && h('br'), words.more?.[step.n - 1]];
    } else text = [e.status === 'coming' ? '' : e.status !== 'full' ? sv.shop[e.id][1] : home ? sv.homeFull[home] : DECOR[e.id] ? sv.decor.full : sv.landFull];

    const anim = this.art.anim(this.pictureOf(e)), pic = h('img', { class: 'art', src: this.art.url(anim.ids[0]), alt: '', draggable: 'false' });
    if (anim.ids.length > 1 && !secret) {
      // Animals look around on the page.
      let i = 0;
      const live = () => { if (i && !pic.isConnected) return; pic.setAttribute('src', this.art.url(anim.ids[i++ % anim.ids.length])); setTimeout(live, anim.ms); };
      setTimeout(live, 100);
    }
    const star = canWish(e) && h('button', { class: `star ${saving ? 'on' : ''}`, 'aria-pressed': saving ? 'true' : 'false', 'aria-label': sv.saveFor(name), onclick: () => this.act.saveFor(e.id) }, this.icon('icon.star', 'big'));
    return { id: e.id, el: h('article', { class: `card ${secret ? 'shadowed' : ''}` }, this.newCards.has(e.id) && h('b', { class: 'ribbon' }, sv.isNew), star,
      h('div', { class: 'pic' }, pic), h('h3', {}, name), h('p', {}, ...text),
      e.status === 'poor' && h('p', { class: 'dim places' }, sv.missing(e.cost - this.g.coins)),
      home && !secret && h('p', { class: 'dim places' }, this.takenText(home, places(this.g, home))), foot) };
  }

  /** Picture, name and how far the coins reach. */
  private savingRow(e: Entry): HTMLElement[] {
    const have = Math.min(this.g.coins, e.cost), enough = have >= e.cost;
    const home = e.status === 'full' && SHOP[e.id]?.gives.kind === 'animal' ? sv.homeFull[ANIMALS[(SHOP[e.id].gives as { id: string }).id].home] : DECOR[e.id] ? sv.decor.full : sv.landFull;
    return [this.icon(this.pictureOf(e), 'thing'), h('span', { class: 'col' }, h('b', {}, this.nameOf(e)),
      h('span', { class: 'bar' }, h('i', { style: `width:${(have / e.cost) * 100}%` })),
      h('small', {}, ...(e.status === 'full' ? [home] : !enough ? [this.icon('icon.coin'), ` ${num(have)} / ${num(e.cost)}`] : e.status === 'ready' ? [sv.enough] : [this.wantsText(e).join(' ')])))];
  }

  /** Looks a few times a second if anything in the catalogue has changed. */
  look() {
    const key = this.catalogueKey();
    if (this.openKind === 'catalogue' && key !== this.bookKey && this.book!.refresh()) this.bookKey = key;
    const e = savingFor(this.g), now = e ? `${key}|${e.fromSeason}|${this.wantsText(e)}` : '';
    if (now === this.savingKey) return;
    this.savingKey = now;
    this.saving.hidden = !e;
    if (!e) { this.wasSaving = null; return; }
    if (e.status === 'ready' && this.wasSaving?.id === e.id && this.wasSaving.status !== 'ready') this.toast(sv.enoughFor(this.nameOf(e)));
    this.wasSaving = e;
    this.saving.classList.toggle('ready', e.status === 'ready');
    this.saving.setAttribute('aria-label', `${sv.savingFor}: ${this.nameOf(e)}`);
    this.saving.replaceChildren(...this.savingRow(e));
  }
  /** On the farm screen: how near the thing is that the girls save for. */
  private saving = h('button', { class: 'box saving', hidden: true, onclick: () => this.catalogue(savingFor(this.g)?.section) });
  private savingKey = '';
  private wasSaving: Entry | null = null;

  private words(a: Animal): TameWords { return a === this.g.horse ? sv.horse : sv.animals[a.kind]; }

  /** An animal from near. The cock and the ram are too proud to be stroked. */
  animal(a: Animal, naming = false) {
    const words = this.words(a), proud = !!words.no, chick = ageOf(a) === 'chick', young = a.grow !== null ? words.young : undefined;
    const names = words.names, noName = (young ?? words).noName;
    const input = h('input', { value: a.name, maxlength: '16', placeholder: noName, 'aria-label': sv.nameLabel, autocomplete: 'off', enterkeyhint: 'done' }) as HTMLInputElement;
    const store = () => this.act.rename(a.id, input.value);
    input.addEventListener('input', store);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') input.blur(); });
    const suggest = h('button', {
      class: 'box', onclick: () => {
        const used = [...this.g.animals, this.g.horse].map((x) => x.name), free = names.filter((n) => !used.includes(n));
        input.value = free[Math.floor(Math.random() * free.length)] ?? names[0];
        store();
      },
    }, sv.suggest);
    const heartRow = h('div', { class: 'hearts', hidden: proud });
    const text = chick && young ? young : words;
    const ill = !!a.ill, restHint = () => (a.ill?.cared ? sv.ill.given : sv.ill.hint);
    const say = h('p', {}, ill ? restHint() : a.petRest > 0 && !proud ? text.rest : text.hint);
    const does = h('div', { class: 'does', hidden: proud || chick });
    const drawHearts = () => {
      const n = hearts(a), now = words.hearts?.[n], next = words.hearts?.[n + 1];
      does.replaceChildren(...(now ? [h('p', {}, now)] : []), ...(next ? [h('p', { class: 'dim' }, h('b', {}, sv.nextHeart), ` ${next[0].toLowerCase()}${next.slice(1)}`)] : []));
      heartRow.replaceChildren(...Array.from({ length: MAX_TRUST }, (_, i) => this.icon(i < hearts(a) ? 'icon.heart' : 'icon.heart.empty', 'big')));
    };
    drawHearts();
    let look = animalPicture(a, true);
    const pic = this.icon(`${look}.close`, this.closeClass(a));
    // The close-up blinks and looks around, and closes its eyes when it is stroked. The cock beats his wings and the ram butts.
    let happy = 0, step = 0, shearing = false;
    const live = () => {
      if (!pic.isConnected && step) return;
      // Poorly or well again while the girls look at her.
      if (ill !== !!a.ill) return this.animal(a);
      if (shearing) { setTimeout(live, 200); return; }
      const anim = this.art.anim(`${look}.close.${happy-- > 0 || ill ? (proud ? 'flap' : 'happy') : 'idle'}`);
      if (a.ill) { nursing.hidden = !a.ill.cared; gauge.style.width = `${Math.max(0, Math.min(1, 1 - a.ill.left / ILL.rest)) * 100}%`; }
      pic.setAttribute('src', this.art.url(anim.ids[step++ % anim.ids.length]));
      setTimeout(live, ill ? 600 : anim.ms);
    };
    /** How far she is on the way to being well. */
    const gauge = h('i'), nursing = h('div', { class: 'news', hidden: true }, h('p', {}, sv.ill.rests), h('span', { class: 'bar' }, gauge));
    if (ill) pic.classList.add('ill');
    live();
    const stage = h('div', { class: 'stage' }, pic);
    let way = 0, no = Math.floor(Math.random() * (words.no?.length ?? 1)), upset = false;
    /** He flaps or struts out of the picture, and comes back when he feels like it. */
    const refuse = () => {
      if (upset) return;
      upset = true;
      no++;
      say.textContent = words.no![no % words.no!.length];
      const strut = no % 2 === 1;
      if (strut) pic.classList.add('strut'); else happy = 8;
      setTimeout(() => { upset = false; pic.classList.remove('strut'); }, strut ? 3600 : 1500);
    };
    stage.addEventListener('pointermove', (e) => {
      if (shearing || (!(e.buttons & 1) && e.pointerType === 'mouse')) return;
      way += Math.hypot(e.movementX, e.movementY);
      if (proud) { if (way > 60) { way = 0; refuse(); } return; }
      pic.style.transform = `rotate(${Math.sin(way / 40) * 3}deg) scaleY(${1 - Math.abs(Math.sin(way / 60)) * 0.04})`;
      if (way < 350) return;
      way = 0;
      happy = 8;
      const before = hearts(a);
      if (this.act.pet(a.id)) {
        say.textContent = hearts(a) > before && !chick ? sv.newHeart : ill ? sv.ill.better : text.happy;
        for (let i = 0; i < 5; i++) {
          const heart = this.icon('icon.heart', 'float');
          heart.style.cssText = `left:${20 + i * 14}%;animation-delay:${i * 90}ms`;
          stage.append(heart);
          setTimeout(() => heart.remove(), 1700);
        }
      } else if (!ill && say.textContent !== text.happy && say.textContent !== sv.newHeart) say.textContent = text.rest;
      drawHearts();
    });
    const milk = ANIMALS[a.kind]?.good === 'milk', own = milk ? sv.milking : sv.shear;
    /** By hand: the wool falls off where the finger goes, or the milk squirts into the pail. */
    const cut = h('button', { class: 'box shears', hidden: naming || ill || !shearable(this.g, a), onclick: () => {
      const { good, yield: n } = ANIMALS[a.kind];
      if (room(this.g, good) < n) { say.textContent = sv.full(sv.goods[good]); return; }
      shearing = true;
      cut.style.visibility = 'hidden';
      say.textContent = own.hint;
      pic.style.transform = '';
      const done = () => {
        shearing = false; happy = 8;
        if (this.act.shear(a.id)) say.textContent = own.done;
        look = animalPicture(a, true);
        drawHearts();
      };
      if (milk) this.pail(stage, done); else this.fleece(stage, pic, look, done);
    } }, this.icon(milk ? 'icon.pail' : 'icon.shears'), ` ${own.start}`);
    const care = h('button', { class: 'box green shears', hidden: !ill || a.ill!.cared, onclick: () => {
      if (!this.act.nurse(a.id)) return;
      care.hidden = true; nursing.hidden = false;
      say.textContent = sv.ill.given;
    } }, this.icon('icon.medicine'), ` ${sv.ill.give}`);
    this.open('animal', naming ? words.naming : a.name || noName, h('div', { class: 'two' }, stage,
      h('div', { class: 'col' }, h('div', { class: 'naming' }, input, suggest), heartRow, !ill && does, say, care, cut, ill ? nursing : this.familyNews(a), h('div', { class: 'ends' },
        !(a.broody && clutch(this.g)) && h('button', { class: `box ${ill ? '' : 'green'}`, onclick: () => this.close() }, sv.done),
        !naming && !ill && a.grow === null && a !== this.g.horse && h('button', { class: 'box', onclick: () => this.sellAnimal(a) }, sv.sale.open)))));
  }
  private closeClass(a: Animal) { return `closeup ${ageOf(a) === 'chick' ? ({ hen: 'chick', sheep: 'lamb', cow: 'calf' }[a.kind] ?? '') : a.kind}`; }

  /** Lays the thick wool over the shorn sheep. It comes off in tufts under the finger, and `done` is called when nearly all of it is gone. */
  private fleece(stage: HTMLElement, pic: HTMLElement, look: string, done: () => void) {
    const CELL = 6, ENOUGH = 0.8, REACH = 1.6;
    const thick = this.art.canvas(`${look}.close.idle.0`), thin = this.art.canvas(`${look}.shorn.close.idle.0`), { width: w, height: hh } = thick;
    const top = h('canvas', { class: pic.className, width: w, height: hh }) as HTMLCanvasElement, draw = top.getContext('2d')!;
    draw.drawImage(thick, 0, 0);
    pic.setAttribute('src', this.art.url(`${look}.shorn.close.idle.0`));
    stage.append(top);
    // The squares in which the two pictures are not the same are the wool.
    const [a, b] = [thick, thin].map((c) => c.getContext('2d')!.getImageData(0, 0, w, hh).data), wool = new Set<number>(), cols = Math.ceil(w / CELL);
    for (let i = 0; i < a.length; i += 4) if (a[i + 3] !== b[i + 3] || a[i] !== b[i]) { const n = i / 4; wool.add(Math.floor(Math.floor(n / w) / CELL) * cols + Math.floor((n % w) / CELL)); }
    const all = wool.size;
    const over = (e: PointerEvent) => {
      if (!(e.buttons & 1) && e.pointerType === 'mouse') return;
      const r = top.getBoundingClientRect(), k = Math.min(r.width / w, r.height / hh);
      const x = (e.clientX - r.x - (r.width - w * k) / 2) / k / CELL, y = (e.clientY - r.y - (r.height - hh * k) / 2) / k / CELL;
      let cut = 0;
      for (const n of wool) if (Math.hypot((n % cols) + 0.5 - x, Math.floor(n / cols) + 0.5 - y) < REACH) {
        wool.delete(n); cut++;
        draw.clearRect((n % cols) * CELL, Math.floor(n / cols) * CELL, CELL, CELL);
      }
      if (cut) {
        const s = stage.getBoundingClientRect(), tuft = this.icon('icon.wool', 'tuft');
        tuft.style.cssText = `left:${e.clientX - s.x - 16}px;top:${e.clientY - s.y - 16}px`;
        stage.append(tuft);
        setTimeout(() => tuft.remove(), 900);
      }
      if (wool.size > all * (1 - ENOUGH)) return;
      stage.removeEventListener('pointermove', over); stage.removeEventListener('pointerdown', over);
      top.remove();
      done();
    };
    stage.addEventListener('pointermove', over); stage.addEventListener('pointerdown', over);
  }

  /** A pail under the udder. Every stroke downwards, or every tap, gives a squirt of milk, and `done` is called when it is full. */
  private pail(stage: HTMLElement, done: () => void) {
    const SQUIRTS = 12, STROKE = 40;
    const pail = this.icon('pail.0', 'milkpail');
    stage.append(pail);
    let n = 0, way = 0;
    const squirt = () => {
      if (n >= SQUIRTS) return;
      way = 0;
      pail.setAttribute('src', this.art.url(`pail.${Math.max(1, Math.floor((++n / SQUIRTS) * 4))}`));
      const s = stage.getBoundingClientRect(), p = pail.getBoundingClientRect(), jet = h('i', { class: 'squirt' });
      jet.style.cssText = `left:${p.x - s.x + p.width * (n % 2 ? 0.42 : 0.55)}px;top:${p.y - s.y - 34}px`;
      stage.append(jet);
      setTimeout(() => jet.remove(), 400);
      if (n < SQUIRTS) return;
      stage.removeEventListener('pointermove', pull); stage.removeEventListener('pointerdown', squirt);
      setTimeout(() => { pail.remove(); done(); }, 700);
    };
    const pull = (e: PointerEvent) => {
      if (!(e.buttons & 1) && e.pointerType === 'mouse') return;
      if (e.movementY > 0 && (way += e.movementY) >= STROKE) squirt();
    };
    stage.addEventListener('pointermove', pull); stage.addEventListener('pointerdown', squirt);
  }

  /** Asks before an animal is sold. A quick tap is not enough for yes, because it can not be undone. */
  private sellAnimal(a: Animal) {
    const words = sv.sale, own = sv.animals[a.kind].sale, can = sale(this.g, a), title = words.ask(a.name || own.ask);
    const pic = this.icon(`${animalPicture(a, true)}.close`, this.closeClass(a));
    const ask = (...body: Child[]) => this.open('sale', title, h('div', { class: 'two' }, h('div', { class: 'stage' }, pic), h('div', { class: 'col' }, ...body)));
    if (can !== 'ok') return ask(h('p', {}, can === 'ill' ? sv.ill.stays : a.brood ? words.eggs : own.family), h('button', { class: 'box green', onclick: () => this.close() }, sv.done));
    ask(h('p', {}, own.home), RARE[a.kind]?.includes(a.colour) && h('p', {}, words.rare),
      h('p', { class: 'pays' }, this.icon('icon.coin'), ` ${words.pays(animalPrice(a))}`), !!ANIMALS[a.kind] && hearts(a) < MAX_TRUST && h('p', { class: 'dim' }, words.hearts),
      h('button', { class: 'box green', onclick: () => this.close() }, own.keep),
      this.holdButton(words.hold, () => { this.close(); this.act.sellAnimal(a.id); }));
  }
  /** A button that has to be held down until it is full. */
  private holdButton(text: string, done: () => void) {
    const b = h('button', { class: 'box holds' }, h('i'), h('span', {}, text));
    let timer = 0;
    const stop = () => { clearTimeout(timer); b.classList.remove('held'); };
    const start = () => { stop(); b.classList.add('held'); timer = window.setTimeout(() => { if (b.isConnected) done(); }, HOLD_MS); };
    b.style.setProperty('--hold', `${HOLD_MS}ms`);
    b.addEventListener('pointerdown', start);
    for (const type of ['pointerup', 'pointerleave', 'pointercancel', 'keyup', 'blur']) b.addEventListener(type, stop);
    b.addEventListener('keydown', (e) => { if (!e.repeat && (e.key === 'Enter' || e.key === ' ')) start(); });
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    return b;
  }
  /** What goes on with eggs, young ones, wool and milk. */
  private familyNews(a: Animal): Child {
    const { helps, waits, young } = this.words(a);
    if (helps) return h('p', { class: 'dim' }, (a.kind === 'cock' ? clutch(this.g) || this.g.animals.some((q) => q.brood) : lambRoom(this.g)) ? helps : waits);
    const eggs = clutch(this.g);
    if (a.broody && eggs) {
      const answer = (yes: boolean) => { this.close(); this.act.letSit(a.id, yes); };
      return h('div', { class: 'news' }, h('p', {}, sv.broodyAsk(eggs)), h('div', { class: 'naming' },
        h('button', { class: 'box green', onclick: () => answer(true) }, sv.letSit), h('button', { class: 'box', onclick: () => answer(false) }, sv.notNow)));
    }
    const bar = (text: string, part: number) => h('div', { class: 'news' }, h('p', {}, text), h('span', { class: 'bar' }, h('i', { style: `width:${Math.round(part * 100)}%` })));
    if (a.brood) return bar(sv.sitting(a.brood.eggs), 1 - a.brood.left / BROOD.seconds);
    if (a.grow !== null) return bar(young!.growing, 1 - a.grow / BROOD.growing);
    if (!ANIMALS[a.kind]?.grazes || shearable(this.g, a)) return null;
    return ANIMALS[a.kind].keepsIn === calendar(this.g).season ? h('p', { class: 'dim' }, sv.shear.warm) : bar(a.kind === 'cow' ? sv.milking.wait : sv.shear.wait, 1 - a.left! / ANIMALS[a.kind].seconds);
  }

  menu() {
    const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true }) as HTMLInputElement;
    file.addEventListener('change', async () => {
      const f = file.files?.[0];
      if (!f) return;
      const text = await f.text();
      this.open('menu', sv.importSave, h('p', {}, sv.importAsk), h('div', { class: 'choices' },
        h('button', { class: 'box green', onclick: () => { this.close(); this.act.importSave(text); } }, sv.yes), h('button', { class: 'box', onclick: () => this.close() }, sv.no)));
    });
    const music = h('button', { class: 'box', onclick: () => { this.act.playMusic(!this.act.music); drawMusic(); } });
    const drawMusic = () => { music.textContent = this.act.music ? sv.musicOff : sv.musicOn; };
    drawMusic();
    this.open('menu', sv.menu, h('div', { class: 'choices' }, music,
      this.act.farms().length > 0 && h('button', { class: 'box', onclick: () => this.otherFarms() }, sv.farms.others),
      h('button', { class: 'box', onclick: () => this.newFarm() }, sv.farms.fresh),
      h('button', { class: 'box', onclick: () => this.act.exportSave() }, sv.exportSave),
      h('button', { class: 'box', onclick: () => file.click() }, sv.importSave),
      this.act.canUpdate && h('button', { class: 'box green', onclick: () => this.askUpdate() }, sv.update), file),
    h('p', { class: 'dim' }, sv.version(__APP_VERSION__), h('br'), sv.soundsBy));
  }

  /** What a farm looks like in the list, so that it can be recognised. */
  private farmRow(g: GameState, when: string, button?: Child) {
    const c = calendar(g);
    return h('div', { class: 'row' }, this.icon(`icon.season.${c.season}`, 'big'),
      h('span', { class: 'grow' }, `${sv.seasons[c.season]}, ${sv.year(c.year)}`, h('small', {}, this.icon('icon.coin'), ` ${num(g.coins)}, ${sv.farms.animals(g.animals.length)}`), h('small', {}, when)), button);
  }

  /** Asks before the girls begin again. The farm they have is kept, but a quick tap is still not enough. */
  private newFarm() {
    const words = sv.farms, back = (text: string) => h('button', { class: 'box green', onclick: () => this.close() }, text);
    if (isUntouched(this.g)) return this.open('menu', words.ask, h('p', {}, words.isNew), h('div', { class: 'choices' }, back(sv.done)));
    if (this.act.farmsFull) return this.open('menu', words.ask, h('p', {}, words.full), h('div', { class: 'choices' }, back(sv.done)));
    this.open('menu', words.ask, h('p', {}, words.begins), this.farmRow(this.g, words.now), h('p', {}, words.kept), h('div', { class: 'choices' },
      back(words.stay), this.holdButton(words.hold, () => { this.close(); this.act.newFarm(); })));
  }

  private otherFarms() {
    const words = sv.farms, day = (iso: string) => { const d = new Date(iso); return isNaN(+d) ? '' : words.played(d.toLocaleDateString('sv-SE', { day: 'numeric', month: 'long' })); };
    this.open('menu', words.others, h('p', {}, isUntouched(this.g) ? words.notKept : words.swap), h('div', { class: 'rows' }, ...this.act.farms().map((f) => (f.state
      ? this.farmRow(f.state, day(f.savedAt), h('button', { class: 'box green', onclick: () => { this.close(); this.act.openFarm(f.id); } }, words.open))
      : h('div', { class: 'row' }, h('span', { class: 'grow' }, words.unreadable, h('small', {}, day(f.savedAt))))))));
  }

  /** The button stays until the update is done, so nobody has to stop in the middle of something. */
  updateReady() {
    if (this.updateButton.hidden) this.toast(sv.updateReady);
    this.updateButton.hidden = false;
  }
  private askUpdate() {
    this.open('menu', sv.update, h('p', {}, sv.updateAsk), h('div', { class: 'choices' },
      h('button', { class: 'box green', onclick: () => { this.close(); this.act.update(); } }, sv.updateNow),
      h('button', { class: 'box', onclick: () => this.close() }, sv.later)));
  }

  /** Replaces an open panel when what it shows has changed under it. */
  redraw() {
    const at = this.sheet?.firstElementChild?.scrollTop ?? 0;
    if (this.openKind === 'stall') this.stall(this.stallOf!);
    else if (this.openKind === 'market') this.market(this.load);
    else if (this.openKind === 'storage') this.storage();
    else if (this.openKind === 'plans') this.plans(this.plansOf!);
    // Whoever has scrolled down stays there.
    if (at) this.sheet?.firstElementChild?.scrollTo(0, at);
  }

  showPlace(name: string) {
    this.close();
    this.sign.close();
    this.placeBar.replaceChildren(h('span', { class: 'ask' }, sv.place(name)),
      h('button', { class: 'box green ok', 'aria-label': sv.yes, onclick: () => this.act.confirmPlace() }, '✓'), h('button', { class: 'box no', 'aria-label': sv.no, onclick: () => this.act.cancelPlace() }, '×'));
    this.placeBar.hidden = false;
    this.root.classList.add('placing');
  }
  placeProblem(problem: string | null, ask: string) {
    this.placeBar.querySelector('.ask')!.textContent = problem ? sv.placeProblem[problem] : ask;
    (this.placeBar.querySelector('.ok') as HTMLButtonElement).disabled = !!problem;
  }
  hidePlace() { this.placeBar.hidden = true; this.root.classList.remove('placing'); }

  static stop(text: string, ...extra: Child[]) {
    document.getElementById('ui')!.replaceChildren(h('div', { class: 'veil' }, h('section', { class: 'box sheet stop' }, h('h2', {}, sv.title), h('p', {}, text), ...extra)));
  }
}
