import type { Art } from '../view/art';
import { sv } from '../data/sv';
import { h } from './dom';

/** A card on a page, with the id it has in the catalogue. */
export interface Card { id: string; el: HTMLElement }
export interface BookContent {
  art: Art;
  season: string;
  sections(): string[];
  cards(section: string): Card[];
  /** What is printed on the picture page of a section. */
  plate(section: string): HTMLElement[];
  /** Is there something new in it? */
  marked(section: string): boolean;
  /** Called when a spread is opened. */
  shown(section: string, ids: string[]): void;
}
/** Two pages side by side. The first one of a section has a picture on the left and room for fewer cards. */
interface Spread { section: string; part: number; from: number; to: number }
const FIRST = 4, NEXT = 8;

const TABS: Record<string, string> = { news: 'icon.star', fields: 'icon.wheat', animals: 'icon.hen', houses: 'icon.house', machines: 'seeddrill', decor: 'icon.flower' };

/** The pictures of the sections, 300 x 345 pixels, from the back to the front. The title covers the top. */
const SCENES: Record<string, { from: [number, number]; things: [string, number, number][] }> = {
  news: { from: [182, 0], things: [
    ['birch.0', 40, 178], ['birch.1', 268, 184], ['house', 154, 214], ['flagpole', 246, 236], ['bush.lilac', 66, 214], ['letterbox', 214, 262],
    ['farmer.a.idle.down.0', 190, 266], ['farmer.b.cheer.0', 164, 272], ['cat.sit.0', 128, 262], ['hen.white.peck.0', 60, 262], ['hen.brown.idle.0', 84, 274]] },
  fields: { from: [430, 170], things: [
    ['spruce.0', 28, 160], ['birch.0', 262, 164],
    ...[60, 112, 164, 216].flatMap((x, i): [string, number, number][] => [['soil.dry', x - 12, 158], [`crop.flower.${Math.min(4, 2 + i)}`, x + 12, 206]]),
    ['scarecrow', 272, 214],
    ...[60, 112, 164, 216].flatMap((x): [string, number, number][] => [['soil.wet', x - 12, 212], ['crop.carrot.4', x + 12, 260]]),
    ...[60, 112, 164, 216].flatMap((x, i): [string, number, number][] => [['soil.dry', x - 12, 266], [`crop.wheat.${i < 3 ? 4 : 3}`, x + 12, 314]]),
    ['farmer.b.harvest.1', 268, 306], ['wheelbarrow', 30, 300]] },
  animals: { from: [90, 160], things: [
    ['birch.1', 256, 170], ['bush.rose', 30, 190], ['henhouse.2', 132, 214], ['trough.full', 236, 222],
    ['cock.idle.0', 204, 246], ['hen.white.idle.0', 70, 250], ['hen.copper.peck.0', 116, 256], ['hen.black.walk.1', 160, 264], ['hen.golden.peck.1', 244, 268],
    ['chick.yellow.idle.0', 88, 262], ['chick.brown.idle.0', 100, 268], ['chick.yellow.walk.0', 82, 272], ['farmer.a.feed.2', 40, 276], ['sheep.darkface.peck.0', 246, 300], ['lamb.white.idle.0', 212, 304], ['cow.rust.peck.0', 168, 306], ['cat.sleep.0', 92, 298]] },
  houses: { from: [380, 200], things: [
    ['spruce.0', 30, 176], ['spruce.1', 274, 180], ['barn', 104, 236], ['well', 190, 214], ['stall.2', 230, 270], ['bales', 40, 262], ['woodpile', 150, 256],
    ['farmer.b.walk.right.1', 160, 292], ['farmer.a.carry.down.0', 112, 288], ['churns', 52, 300]] },
  machines: { from: [200, 240], things: [
    ['spruce.1', 36, 170], ['barn', 208, 230], ['bales', 60, 226], ['cart', 100, 272], ['seeddrill', 214, 272], ['farmer.a.idle.down.0', 160, 280], ['churns', 262, 262], ['cat.sit.0', 58, 292]] },
  decor: { from: [120, 260], things: [
    ['birch.0', 46, 180], ['bush.rose', 250, 190], ['maypole', 152, 226], ['beehive', 238, 236], ['bench', 72, 250], ['birdhouse', 208, 214], ['pot.red', 110, 278], ['pot.yellow', 134, 284], ['pot.blue', 158, 280],
    ['farmer.b.idle.down.0', 204, 284], ['cat.sleep.0', 72, 284]] },
};

/** An old mail-order catalogue: tabs along the top, pages to turn by a swipe or with the arrows. */
export class Book {
  readonly el: HTMLElement;
  private tabs = h('nav', { class: 'tabs' });
  private pages = h('div', { class: 'pages' });
  private spreads: Spread[] = [];
  private at = 0;
  private left!: HTMLElement;
  private right!: HTMLElement;
  /** Puts the pages in place at once, when one is being turned. */
  private finish: (() => void) | null = null;
  private down: { id: number; x: number; y: number } | null = null;
  private swiped = false;

  constructor(private c: BookContent) {
    this.el = h('div', { class: 'book' }, this.tabs, this.pages);
    this.pages.addEventListener('pointerdown', (e) => { this.down = { id: e.pointerId, x: e.clientX, y: e.clientY }; this.swiped = false; });
    this.pages.addEventListener('pointercancel', () => { this.down = null; });
    this.el.addEventListener('pointermove', (e) => {
      const d = this.down;
      if (!d || d.id !== e.pointerId || !e.buttons) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      this.down = null;
      this.swiped = true;
      this.turn(dx < 0 ? 1 : -1);
    });
  }

  /** The finger is lifted after a swipe: that is not a tap on a button, or beside the book. */
  guard = (e: Event) => {
    this.down = null;
    if (!this.swiped) return;
    this.swiped = false;
    e.stopImmediatePropagation();
    e.preventDefault();
  };

  private plan() {
    this.spreads = this.c.sections().flatMap((section) => {
      const n = this.c.cards(section).length, out: Spread[] = [{ section, part: 0, from: 0, to: FIRST }];
      for (let from = FIRST, part = 1; from < n; from += NEXT, part++) out.push({ section, part, from, to: from + NEXT });
      return out;
    });
  }

  /** Opens a section at its first page. */
  go(section: string) {
    this.plan();
    this.show(Math.max(0, this.spreads.findIndex((s) => s.section === section)));
  }
  private turn(by: number) { if (this.spreads[this.at + by]) this.show(this.at + by); }

  /** Prints the open pages again. False while a page or a finger is moving, then it has to wait. */
  refresh(): boolean {
    if (this.finish || this.down) return false;
    const { section, part } = this.spreads[this.at], scroll = [this.left, this.right].map((p) => p.firstElementChild!.scrollTop);
    this.plan();
    const same = this.spreads.findIndex((s) => s.section === section && s.part === part);
    this.at = same >= 0 ? same : Math.max(0, this.spreads.findIndex((s) => s.section === section));
    this.print();
    this.pages.replaceChildren(this.left, this.right);
    [this.left, this.right].forEach((p, i) => { p.firstElementChild!.scrollTop = scroll[i]; });
    this.drawTabs();
    return true;
  }

  private show(to: number) {
    this.finish?.();
    const from = this.at, oldLeft = this.left, oldRight = this.right;
    this.at = to;
    const { section } = this.spreads[to], ids = this.print();
    this.c.shown(section, ids);
    this.drawTabs();
    const done = () => { this.finish = null; this.pages.replaceChildren(this.left, this.right); };
    if (!oldLeft || from === to || matchMedia('(prefers-reduced-motion: reduce), (max-width: 900px)').matches) return done();
    // The leaf that turns has an old page on one side and a new one on the other.
    const on = to > from;
    const leaf = h('div', { class: `leaf ${on ? 'on' : 'back'}` }, on ? oldRight : oldLeft, on ? this.left : this.right);
    this.pages.replaceChildren(on ? oldLeft : this.left, on ? this.right : oldRight, leaf);
    const timer = setTimeout(done, 520);
    this.finish = () => { clearTimeout(timer); done(); };
  }

  /** Makes the two pages. Gives back which cards are on them. */
  private print(): string[] {
    const s = this.spreads[this.at], all = this.c.cards(s.section), cards = all.slice(s.from, s.to);
    const grid = (list: Card[], note: boolean) => h('div', { class: 'cards' }, ...list.map((c) => c.el), note && h('p', { class: 'note' }, sv.sections[s.section][2]));
    const page = (side: string, body: HTMLElement) => {
      const by = side === 'left' ? -1 : 1, more = !!this.spreads[this.at + by];
      return h('div', { class: `page ${side}`, 'data-section': s.section }, body, h('footer', {},
        h('span', {}, `${this.at * 2 + (by > 0 ? 2 : 1)}`),
        more && h('button', { class: 'box arrow', 'aria-label': by > 0 ? sv.nextPage : sv.lastPage, onclick: () => this.turn(by) }, by > 0 ? '›' : '‹')));
    };
    const half = s.part ? Math.ceil((s.to - s.from) / 2) : 0;
    const free = s.section !== 'news' && cards.length < s.to - s.from;
    let first: HTMLElement;
    if (s.part) first = grid(cards.slice(0, half), free && cards.length < half);
    else {
      const { from, things } = SCENES[s.section];
      first = h('div', { class: 'plate' }, h('img', { alt: '', draggable: 'false', src: this.c.art.scene(s.section, this.c.season, 300, 345, from, things) }), ...this.c.plate(s.section));
    }
    this.left = page('left', first);
    this.right = page('right', grid(cards.slice(half), free && cards.length >= half));
    return cards.map((c) => c.id);
  }

  private drawTabs() {
    const now = this.spreads[this.at].section;
    this.tabs.replaceChildren(...this.c.sections().map((s) => h('button', {
      class: `tab ${this.c.marked(s) && s !== now ? 'new' : ''}`, 'data-section': s, 'aria-current': s === now && 'page', onclick: () => this.go(s),
    }, h('img', { class: 'icon', src: this.c.art.url(TABS[s]), alt: '', draggable: 'false' }), sv.sections[s][0])));
  }
}
