import { ANIMALS, BROOD, CROPS, DRY, GOODS, HOUSES, MARKETS, SHOP, SEASONS, MAX_TRUST } from '../data/balance';
import { sv } from '../data/sv';
import { calendar, capacity, clutch, cropUnlocked, hasDrill, hearts, houseStatus, houseStep, improvements, living, loadValue, nextColour, places, price, salesOf, seedFrom, seedReserve, shopStatus, specialDays, stallPrice, winterRests, wishReady, works } from '../core/rules';
import type { Animal, GameState, Thing } from '../core/state';
import { ageOf, animalPicture, pictureOf, type Art } from '../view/art';

type Child = Node | string | null | false | undefined;
export function h(tag: string, props: Record<string, any> = {}, ...kids: Child[]): HTMLElement {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids) if (c) el.append(c);
  return el;
}
const num = (n: number) => n.toLocaleString('sv-SE');

export interface Actions {
  buy(item: string): void;
  improve(id: number): void;
  sell(load: Record<string, number>): boolean;
  choose(id: number, good: string): void;
  grant(id: number): void;
  pet(id: number): boolean;
  /** The answer to a hen who would like to sit on her eggs. */
  letSit(id: number, yes: boolean): void;
  rename(id: number, name: string): void;
  changed(): unknown;
  confirmPlace(): void;
  cancelPlace(): void;
  exportSave(): void;
  importSave(text: string): void;
  readonly canUpdate: boolean;
  update(): void;
}

export class UI {
  private root = document.getElementById('ui')!;
  private when = h('span');
  private coins = h('span', { class: 'coins' });
  private sun = h('i', { class: 'daypart' }, h('img', { alt: '' }));
  /** What is going on now, such as the Christmas market. */
  private days = h('span', { class: 'days' });
  private catalogueButton: HTMLElement;
  private updateButton: HTMLElement;
  private seeds = h('div', { class: 'seeds' });
  private placeBar = h('div', { class: 'placebar box' });
  private hint = h('div', { class: 'hint box' });
  private toasts = h('div', { class: 'toasts' });
  private sheet: HTMLElement | null = null;
  private openKind = '';
  /** The seed for the next sowing. Null means the same as before, which only the seed drill can do. */
  seed: string | null = 'wheat';
  private last = '';
  private seedKey = '';
  private hadDrill = false;

  constructor(private g: GameState, private art: Art, private act: Actions) {
    const button = (text: string, open: () => void, cls = '') => h('button', { class: `box ${cls}`, onclick: open }, text);
    if (hasDrill(g)) this.seed = null;
    this.catalogueButton = button(sv.catalogue, () => this.catalogue(), 'red');
    this.updateButton = button(sv.newVersion, () => this.askUpdate(), 'green');
    this.updateButton.hidden = true;
    this.root.replaceChildren(
      h('div', { class: 'top' },
        h('button', { class: 'box status', 'aria-haspopup': 'dialog', onclick: () => this.seasons() }, this.sun, h('span', { class: 'when' }, this.when, this.days), h('i', { class: 'line' }), this.icon('icon.coin'), this.coins),
        h('div', { class: 'buttons' }, this.updateButton, button(sv.storage, () => this.storage()), button(sv.market, () => this.market()), this.catalogueButton, button('≡', () => this.menu(), 'small'))),
      this.toasts, h('div', { class: 'bottom' }, this.hint, this.placeBar, this.seeds));
    this.root.querySelector('.small')!.setAttribute('aria-label', sv.menu);
    this.placeBar.hidden = this.hint.hidden = true;
    this.refresh();
  }

  private icon(name: string, cls = 'icon') { return h('img', { class: cls, src: this.art.url(name), alt: '', draggable: 'false' }); }
  get isOpen() { return !!this.sheet; }
  get isStall() { return this.openKind === 'stall'; }
  /** The market is open and there is something to send. */
  get isLoading() { return this.openKind === 'market' && Object.values(this.g.stock).some((n) => n > 0); }

  /** Called every frame, only touches the page when something changed. */
  refresh() {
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
      const fresh = Object.keys(SHOP).filter((i) => ['ready', 'poor'].includes(shopStatus(this.g, i)) && !this.g.seen.includes(i));
      this.catalogueButton.classList.toggle('new', fresh.length > 0 || improvements(this.g).some((q) => q.open && !this.g.seen.includes(q.id)));
    }
    const drill = hasDrill(this.g);
    if (drill && !this.hadDrill) this.seed = null;
    this.hadDrill = drill;
    const seedKey = Object.keys(CROPS).map((s) => cropUnlocked(this.g, s) && seedFrom(this.g, s)).join() + this.seed + drill;
    if (seedKey !== this.seedKey) { this.seedKey = seedKey; this.drawSeeds(); }
  }

  private takenText(home: string, room: number) {
    const eggs = this.g.animals.some((a) => a.brood && ANIMALS[a.kind]?.home === home);
    return sv.taken(living(this.g, home), room) + (eggs ? `, ${sv.withEggs}` : '');
  }

  private drawSeeds() {
    const kinds = Object.keys(CROPS).filter((s) => cropUnlocked(this.g, s));
    const one = (seed: string | null, label: string, pic: HTMLElement, cost?: HTMLElement) => h('button', {
      class: `box seed ${this.seed === seed ? 'on' : ''}`, 'aria-pressed': this.seed === seed ? 'true' : 'false',
      onclick: () => { this.seed = seed; },
    }, pic, h('span', {}, label), cost);
    // What the seed for one field takes: some of the harvest, or coins.
    const cost = (k: string) => {
      const from = seedFrom(this.g, k), own = from === 'own';
      return h('small', { class: from ? '' : 'poor' }, ...(from === 'gift' ? [sv.seedFree] : [this.icon(own ? GOODS[k].icon : 'icon.coin'), ` ${own ? CROPS[k].ownSeed : CROPS[k].seedCost}`]));
    };
    this.seeds.setAttribute('role', 'group');
    this.seeds.setAttribute('aria-label', sv.sowWhat);
    this.seeds.replaceChildren(...(hasDrill(this.g) ? [one(null, sv.seedSame, h('b', { class: 'again' }, '↻'))] : []), ...kinds.map((k) => one(k, sv.goods[k], this.icon(`icon.seeds.${k}`), cost(k))));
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
  toast(text: string) {
    if ([...this.toasts.children].some((t) => t.textContent === text)) return;
    const t = h('div', { class: 'box toast', role: 'status' }, text);
    this.toasts.append(t);
    while (this.toasts.children.length > 3) this.toasts.firstChild!.remove();
    setTimeout(() => t.remove(), 3800);
  }

  // --- panels --------------------------------------------------------------
  private open(kind: string, title: string, ...body: Child[]) {
    this.close();
    this.openKind = kind;
    this.sheet = h('div', { class: 'veil', onclick: (e: Event) => { if (e.target === this.sheet) this.close(); } },
      h('section', { class: `box sheet ${kind}`, role: 'dialog', 'aria-label': title },
        h('header', {}, h('h2', {}, title), h('button', { class: 'box close', 'aria-label': sv.close, onclick: () => this.close() }, '×')), ...body));
    this.root.append(this.sheet);
  }
  close() { this.sheet?.remove(); this.sheet = null; this.openKind = ''; }

  /** What is special about a season on this farm. */
  seasonNews(season: string): string[] {
    const news = [...sv.seasonNews[season]];
    if (season === 'winter' && winterRests(this.g)) news[0] = sv.winterRest;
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

  storage() {
    const goods = Object.keys(GOODS).filter((k) => (this.g.stock[k] ?? 0) > 0 || (this.g.made[k] ?? 0) > 0);
    const cap = capacity(this.g);
    this.open('storage', sv.storage, goods.length ? h('div', { class: 'rows' }, ...goods.map((k) => {
      const n = this.g.stock[k] ?? 0;
      return h('div', { class: 'row' }, this.icon(GOODS[k].icon, 'big'), h('span', { class: 'grow' }, sv.goods[k]),
        h('span', { class: 'bar' }, h('i', { style: `width:${Math.min(100, (n / cap) * 100)}%` })), h('b', {}, `${n}`));
    })) : h('p', {}, sv.empty), h('p', { class: 'dim' }, sv.storageHint(cap)));
  }

  /** What the neighbours can buy at the stall, what they pay and what one of them wishes for. */
  stall(t: Thing) {
    const s = t.shop!, kinds = salesOf(t).kinds, full = houseStep(t)!.room, name = sv.houses[t.kind].steps[(t.level ?? 1) - (t.building ? 2 : 1)];
    const goods = Object.keys(GOODS).filter((k) => s.shelves.includes(k) || (s.goods[k] ?? 0) > 0 || (this.g.stock[k] ?? 0) > 0 || (this.g.made[k] ?? 0) > 0);
    const { wish } = s;
    this.open('stall', name,
      wish && h('div', { class: 'row wish' }, this.icon(GOODS[wish.good].icon, 'big'),
        h('span', { class: 'grow' }, sv.stall.wish(wish.amount, sv.goods[wish.good], sv.stall.uses[wish.good] ?? ''), h('small', {}, sv.stall.have(Math.min(wish.amount, this.g.stock[wish.good] ?? 0), wish.amount))),
        h('button', { class: `box ${wishReady(this.g, t) ? 'green' : ''}`, disabled: !wishReady(this.g, t), onclick: () => this.act.grant(t.id) }, `${sv.stall.give} `, this.icon('icon.coin'), ` ${num(wish.coins)}`)),
      goods.length ? h('div', { class: 'rows' }, ...goods.map((k) => {
        const on = s.shelves.includes(k), n = s.goods[k] ?? 0, no = !on && s.shelves.length >= kinds;
        return h('div', { class: 'row' }, this.icon(GOODS[k].icon, 'big'),
          h('span', { class: 'grow' }, sv.goods[k], h('small', {}, this.icon('icon.coin'), ` ${stallPrice(this.g, t, k)} (${sv.stall.village(price(this.g, k))})`)),
          (on || n > 0) && h('span', { class: 'bar' }, h('i', { style: `width:${Math.min(100, (n / full) * 100)}%` })), (on || n > 0) && h('b', {}, `${n}`),
          h('button', { class: `box choice ${on ? '' : 'green'}`, 'aria-pressed': on ? 'true' : 'false', disabled: no, onclick: () => this.act.choose(t.id, k) }, on ? sv.stall.takeIn : no ? sv.stall.noRoom : sv.stall.putOut));
      })) : h('p', {}, sv.empty),
      h('p', { class: 'dim' }, sv.stall.choose(kinds)),
      h('footer', {}, this.icon('icon.coin', 'big'), h('b', {}, sv.stall.box(s.box))));
    this.stallOf = t;
  }
  private stallOf: Thing | null = null;
  /** From the market to the stall, so that it is easy to decide what goes where. */
  private toStall() {
    const t = this.g.things.find((q) => q.shop);
    return t && h('button', { class: 'box', onclick: () => this.stall(t) }, sv.houses.stall.name);
  }

  market() {
    if (this.g.cart) { this.open('market', sv.market, h('p', {}, sv.cartAway), h('footer', {}, this.toStall())); return; }
    const load: Record<string, number> = {};
    const goods = Object.keys(GOODS).filter((k) => (this.g.stock[k] ?? 0) > 0);
    const total = h('b', {}), send = h('button', {
      class: 'box green wide', onclick: () => { if (this.act.sell(load)) this.close(); },
    }, sv.send) as HTMLButtonElement;
    const feed = h('p', { class: 'dim' }, sv.keepFeed);
    const draws: (() => void)[] = [];
    const eaten = this.g.animals.reduce((n, a) => n + (works(a) ? ANIMALS[a.kind].feedAmount : 0), 0);
    /** "Allt" leaves some wheat to sow. The girls can still send that too, with the plus button. */
    const kept = (k: string) => (CROPS[k]?.ownSeed ? Math.min(this.g.stock[k] ?? 0, seedReserve(this.g)) : 0);
    const sum = () => {
      const v = loadValue(this.g, load);
      total.textContent = num(v);
      send.disabled = v <= 0;
      const left = (this.g.stock.wheat ?? 0) - (load.wheat ?? 0), seed = kept('wheat');
      feed.style.visibility = (load.wheat ?? 0) > 0 && left < eaten + seed ? 'visible' : 'hidden';
      feed.textContent = left >= seed ? sv.keepFeed : eaten ? sv.keepBoth : sv.keepSeed;
      draws.forEach((d) => d());
    };
    const set = (k: string, n: number) => { load[k] = Math.max(0, Math.min(this.g.stock[k] ?? 0, n)); sum(); };
    const rows = goods.map((k) => {
      const n = h('b', { class: 'count' });
      draws.push(() => { n.textContent = `${load[k] ?? 0} / ${this.g.stock[k] ?? 0}`; });
      const b = (t: string, f: () => void, label: string) => h('button', { class: 'box step', 'aria-label': `${sv.goods[k]} ${label}`, onclick: f }, t);
      return h('div', { class: 'row' }, this.icon(GOODS[k].icon, 'big'), h('span', { class: 'grow' }, sv.goods[k], h('small', {}, this.icon('icon.coin'), ` ${price(this.g, k)}`, price(this.g, k) > GOODS[k].price && h('em', {}, sv.days[specialDays(this.g)!][0])), kept(k) > 0 && h('small', {}, sv.keptSeed(kept(k)))),
        b('−', () => set(k, (load[k] ?? 0) - 1), '−1'), n, b('+', () => set(k, (load[k] ?? 0) + 1), '+1'),
        h('button', { class: 'box step', disabled: kept(k) >= this.g.stock[k], onclick: () => { const all = this.g.stock[k] - kept(k); set(k, (load[k] ?? 0) >= all ? 0 : all); } }, sv.loadAll));
    });
    if (!rows.length) { this.open('market', sv.market, h('p', {}, sv.empty), h('footer', {}, this.toStall())); return; }
    this.open('market', sv.market, h('div', { class: 'rows' }, ...rows), feed, h('footer', {}, this.toStall(), h('i', { class: 'grow' }), this.icon('icon.coin', 'big'), total, send));
    sum();
  }

  private whenIs(season: number) { return sv.notYet(sv.seasons[SEASONS[season % 4]], Math.floor(season / 4) + 1); }

  catalogue() {
    const cards = Object.entries(SHOP).map(([id, s]) => {
      const st = shopStatus(this.g, id), cost = s.cost, [name, text] = sv.shop[id];
      const home = s.gives.kind === 'animal' ? ANIMALS[s.gives.id]?.home : null;
      const hidden = st === 'later' || st === 'locked';
      let foot: Child;
      if (st === 'soldout') foot = h('p', { class: 'dim' }, id === 'cock' ? sv.cockHere : sv.soldOut);
      else if (st === 'full' && home) {
        // The way to more places is to improve the house.
        const house = this.g.things.find((t) => t.kind === home && houseStatus(this.g, t) !== 'done');
        foot = house && this.improveButton(house);
      } else if (st === 'full') foot = null;
      else if (st === 'later') foot = h('p', { class: 'dim' }, this.whenIs(s.fromSeason));
      else if (st === 'locked') foot = h('p', { class: 'dim' }, ...Object.entries(s.needs).map(([k, v]) => sv.needs(v, Math.min(v, this.g.made[k] ?? 0), sv.goods[k])));
      else foot = h('button', { class: `box ${st === 'ready' ? 'green' : ''}`, disabled: st !== 'ready', onclick: () => { this.close(); this.act.buy(id); } },
        this.icon('icon.coin'), ` ${num(cost)}`);
      const isNew = ['ready', 'poor'].includes(st) && !this.g.seen.includes(id);
      const pic = home ? `hen.${nextColour(this.g)}.idle` : s.icon;
      return h('article', { class: `card ${hidden ? 'shadowed' : ''} ${isNew ? 'new' : ''}` }, h('div', { class: 'pic' }, this.icon(pic, 'art')),
        h('h3', {}, name), h('p', {}, st === 'poor' ? sv.missing(cost - this.g.coins) : st !== 'full' ? text : home ? sv.homeFull[home] : sv.landFull),
        home && !hidden && h('p', { class: 'dim places' }, this.takenText(home, places(this.g, home))), foot);
    });
    for (const { id, thing, open } of improvements(this.g)) {
      const n = (thing.level ?? 1) + (thing.building ? 0 : 1), step = HOUSES[thing.kind][n - 1], text = sv.houses[thing.kind];
      const wait = !open && !thing.building;
      cards.push(h('article', { class: `card ${wait ? 'shadowed' : ''} ${open && !this.g.seen.includes(id) ? 'new' : ''}` }, h('div', { class: 'pic' }, this.icon(pictureOf(thing.kind, n), 'art')),
        h('h3', {}, text.steps[n - 1]), h('p', {}, text.room(step.room), text.more && h('br'), text.more?.[n - 1]),
        houseStatus(this.g, thing) === 'later' ? h('p', { class: 'dim' }, this.whenIs(step.fromSeason!)) : wait ? h('p', { class: 'dim' }, ...Object.entries(step.needs).map(([k, v]) => sv.needs(v, Math.min(v, this.g.made[k] ?? 0), sv.goods[k]))) : this.improveButton(thing)));
    }
    for (const id in sv.coming) cards.push(h('article', { class: 'card shadowed' }, h('div', { class: 'pic q' }, '?'), h('h3', {}, sv.coming[id]), h('p', { class: 'dim' }, sv.comingSoon)));
    this.open('catalogue', sv.catalogue, h('div', { class: 'cards' }, ...cards));
    for (const id in SHOP) if (['ready', 'poor'].includes(shopStatus(this.g, id)) && !this.g.seen.includes(id)) this.g.seen.push(id);
    for (const q of improvements(this.g)) if (q.open && !this.g.seen.includes(q.id)) this.g.seen.push(q.id);
    this.last = '';
    this.act.changed();
  }

  /** A hen, a chick or the cock from near. */
  animal(a: Animal, naming = false) {
    const cock = a.kind === 'cock', chick = ageOf(a) === 'chick';
    const names = cock ? sv.cockNames : sv.henNames, noName = cock ? sv.noNameCock : a.grow !== null ? sv.nameChick : sv.noName;
    const input = h('input', { value: a.name, maxlength: '16', placeholder: noName, 'aria-label': sv.nameLabel, autocomplete: 'off', enterkeyhint: 'done' }) as HTMLInputElement;
    const store = () => this.act.rename(a.id, input.value);
    input.addEventListener('input', store);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') input.blur(); });
    const suggest = h('button', {
      class: 'box', onclick: () => {
        const used = this.g.animals.map((x) => x.name), free = names.filter((n) => !used.includes(n));
        input.value = free[Math.floor(Math.random() * free.length)] ?? names[0];
        store();
      },
    }, sv.suggest);
    const heartRow = h('div', { class: 'hearts', hidden: cock });
    const text = chick ? { hint: sv.petChickHint, happy: sv.petChickHappy, rest: sv.petChickRest } : { hint: sv.petHint, happy: sv.petHappy, rest: sv.petRest };
    const say = h('p', {}, cock ? sv.cockHint : a.petRest > 0 ? text.rest : text.hint);
    const drawHearts = () => heartRow.replaceChildren(...Array.from({ length: MAX_TRUST }, (_, i) => this.icon(i < hearts(a) ? 'icon.heart' : 'icon.heart.empty', 'big')));
    drawHearts();
    const look = animalPicture(a, true);
    const pic = this.icon(`${look}.close`, `closeup ${cock ? 'cock' : chick ? 'chick' : ''}`);
    // The close-up blinks and looks around, and closes its eyes when it is stroked. The cock beats his wings.
    let happy = 0, step = 0;
    const live = () => {
      if (!pic.isConnected && step) return;
      const anim = this.art.anim(`${look}.close.${happy-- > 0 ? (cock ? 'flap' : 'happy') : 'idle'}`);
      pic.setAttribute('src', this.art.url(anim.ids[step++ % anim.ids.length]));
      setTimeout(live, anim.ms);
    };
    live();
    const stage = h('div', { class: 'stage' }, pic);
    let way = 0, no = Math.floor(Math.random() * sv.cockNo.length), upset = false;
    /** He flaps or struts out of the picture, and comes back when he feels like it. */
    const refuse = () => {
      if (upset) return;
      upset = true;
      no++;
      say.textContent = sv.cockNo[no % sv.cockNo.length];
      const strut = no % 2 === 1;
      if (strut) pic.classList.add('strut'); else happy = 8;
      setTimeout(() => { upset = false; pic.classList.remove('strut'); }, strut ? 3600 : 1500);
    };
    stage.addEventListener('pointermove', (e) => {
      if (!(e.buttons & 1) && e.pointerType === 'mouse') return;
      way += Math.hypot(e.movementX, e.movementY);
      if (cock) { if (way > 60) { way = 0; refuse(); } return; }
      pic.style.transform = `rotate(${Math.sin(way / 40) * 3}deg) scaleY(${1 - Math.abs(Math.sin(way / 60)) * 0.04})`;
      if (way < 350) return;
      way = 0;
      happy = 8;
      if (this.act.pet(a.id)) {
        say.textContent = text.happy;
        for (let i = 0; i < 5; i++) {
          const heart = this.icon('icon.heart', 'float');
          heart.style.cssText = `left:${20 + i * 14}%;animation-delay:${i * 90}ms`;
          stage.append(heart);
          setTimeout(() => heart.remove(), 1700);
        }
      } else if (say.textContent !== text.happy) say.textContent = text.rest;
      drawHearts();
    });
    this.open('animal', naming ? (cock ? sv.nameCock : sv.nameHen) : a.name || noName, h('div', { class: 'two' }, stage,
      h('div', { class: 'col' }, h('div', { class: 'naming' }, input, suggest), heartRow, say, this.familyNews(a), !(a.broody && clutch(this.g)) && h('button', { class: 'box green', onclick: () => this.close() }, sv.done))));
  }
  /** What goes on with eggs and chicks. */
  private familyNews(a: Animal): Child {
    if (a.kind === 'cock') return h('p', { class: 'dim' }, clutch(this.g) || this.g.animals.some((q) => q.brood) ? sv.cockHelps : sv.cockWaits);
    const eggs = clutch(this.g);
    if (a.broody && eggs) {
      const answer = (yes: boolean) => { this.close(); this.act.letSit(a.id, yes); };
      return h('div', { class: 'news' }, h('p', {}, sv.broodyAsk(eggs)), h('div', { class: 'naming' },
        h('button', { class: 'box green', onclick: () => answer(true) }, sv.letSit), h('button', { class: 'box', onclick: () => answer(false) }, sv.notNow)));
    }
    const bar = (text: string, part: number) => h('div', { class: 'news' }, h('p', {}, text), h('span', { class: 'bar' }, h('i', { style: `width:${Math.round(part * 100)}%` })));
    if (a.brood) return bar(sv.sitting(a.brood.eggs), 1 - a.brood.left / BROOD.seconds);
    return a.grow !== null && bar(sv.growing, 1 - a.grow / BROOD.growing);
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
    this.open('menu', sv.menu, h('div', { class: 'choices' },
      h('button', { class: 'box', onclick: () => this.act.exportSave() }, sv.exportSave),
      h('button', { class: 'box', onclick: () => file.click() }, sv.importSave),
      this.act.canUpdate && h('button', { class: 'box green', onclick: () => this.askUpdate() }, sv.update), file),
    h('p', { class: 'dim' }, sv.version(__APP_VERSION__)));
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
    if (this.openKind === 'stall') this.stall(this.stallOf!);
    else if (this.openKind === 'market') this.market();
    else if (this.openKind === 'storage') this.storage();
    else if (this.openKind === 'plans') this.plans(this.plansOf!);
  }

  showPlace(name: string) {
    this.close();
    this.placeBar.replaceChildren(h('span', { class: 'ask' }, sv.place(name)),
      h('button', { class: 'box green ok', 'aria-label': sv.yes, onclick: () => this.act.confirmPlace() }, '✓'), h('button', { class: 'box no', 'aria-label': sv.no, onclick: () => this.act.cancelPlace() }, '×'));
    this.placeBar.hidden = false;
    this.root.classList.add('placing');
  }
  placeProblem(problem: string | null, name: string) {
    this.placeBar.querySelector('.ask')!.textContent = problem ? sv.placeProblem[problem] : sv.place(name);
    (this.placeBar.querySelector('.ok') as HTMLButtonElement).disabled = !!problem;
  }
  hidePlace() { this.placeBar.hidden = true; this.root.classList.remove('placing'); }

  static stop(text: string, ...extra: Child[]) {
    document.getElementById('ui')!.replaceChildren(h('div', { class: 'veil' }, h('section', { class: 'box sheet stop' }, h('h2', {}, sv.title), h('p', {}, text), ...extra)));
  }
}
