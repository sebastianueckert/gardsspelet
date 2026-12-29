import { GOODS } from '../data/balance';
import { sv } from '../data/sv';
import type { Action } from '../core/actions';
import type { Art } from '../view/art';
import { h, num, type Child } from './dom';

export interface Spot { x: number; y: number }
export interface Box { x0: number; y0: number; x1: number; y1: number }

/**
 * Room for a small card and the words under it, the same size as in style.css. The card is much smaller than a field.
 * Wide enough for the longest word ("morotskakor") and high enough for three lines.
 */
export const BUTTON = { w: 114, h: 118 };
const GAP = 6, EDGE = 12, BEND = 16;
/** Room that stays free round the place that was tapped, so that a second tap there hits the farm and not a button. */
const FREE = 34;
/** A second tap this near and this soon means the same thing, also when a hen has walked under the finger. */
const NEAR = 30, SOON_MS = 1500;
/** Nobody reads a button and taps it in less time than this. */
const BLIND_MS = 500;
/** How long a ring stays in which nothing can be done. */
const READ_MS = 4000;
/** After a tap that can be repeated, the ring stays this long for one more. */
const MORE_MS = 4000;

/**
 * Where the buttons go, by their middles: in a bow over the thing, or on another side when there is no room.
 * They are always inside the view, and beside the thing whenever that is possible.
 */
export function ringSpots(n: number, thing: Box, tap: Spot, view: Box): Spot[] {
  const box = { x0: Math.min(thing.x0, tap.x - FREE), y0: Math.min(thing.y0, tap.y - FREE), x1: Math.max(thing.x1, tap.x + FREE), y1: Math.max(thing.y1, tap.y + FREE) };
  const bend = n > 2 ? BEND : 0, mid = { x: (thing.x0 + thing.x1) / 2, y: (thing.y0 + thing.y1) / 2 };
  const row = { w: n * BUTTON.w + (n - 1) * GAP, h: BUTTON.h + bend }, col = { w: BUTTON.w + bend, h: n * BUTTON.h + (n - 1) * GAP };
  const sides = [
    { ...row, x: mid.x - row.w / 2, y: box.y0 - GAP - row.h, out: -1, flat: true },
    { ...row, x: mid.x - row.w / 2, y: box.y1 + GAP, out: 1, flat: true },
    { ...col, x: box.x1 + GAP, y: mid.y - col.h / 2, out: 1, flat: false },
    { ...col, x: box.x0 - GAP - col.w, y: mid.y - col.h / 2, out: -1, flat: false },
  ];
  const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
  let best = sides[0], least = Infinity;
  for (const s of sides) {
    s.x = clamp(s.x, view.x0 + EDGE, view.x1 - EDGE - s.w);
    s.y = clamp(s.y, view.y0 + EDGE, view.y1 - EDGE - s.h);
    const over = (b: Box) => Math.max(0, Math.min(s.x + s.w, b.x1) - Math.max(s.x, b.x0)) * Math.max(0, Math.min(s.y + s.h, b.y1) - Math.max(s.y, b.y0));
    const tight = s.x + s.w > view.x1 || s.y + s.h > view.y1;
    const bad = (tight ? 1e9 : 0) + over({ x0: tap.x - FREE, y0: tap.y - FREE, x1: tap.x + FREE, y1: tap.y + FREE }) * 1e4 + over(thing);
    if (bad < least) { least = bad; best = s; }
  }
  return Array.from({ length: n }, (_, i) => {
    // The ones in the middle are a little farther out.
    const k = n > 2 ? 1 - ((2 * i) / (n - 1) - 1) ** 2 : 0, off = bend * (best.out > 0 ? k : 1 - k);
    return best.flat ? { x: best.x + BUTTON.w / 2 + i * (BUTTON.w + GAP), y: best.y + BUTTON.h / 2 + off } : { x: best.x + BUTTON.w / 2 + off, y: best.y + BUTTON.h / 2 + i * (BUTTON.h + GAP) };
  });
}

const ICONS = { mend: 'icon.hammer', board: 'icon.hammer', ladybirds: 'icon.ladybird', water: 'icon.water', harvest: 'icon.sickle', eggs: 'icon.egg', feed: 'icon.feed', pick: 'icon.apple', stock: 'icon.basket', coins: 'icon.coin', choose: 'icon.stall', flour: 'icon.flour', grind: 'icon.mill', take: 'icon.basket', shear: 'icon.shears', winterFeed: 'icon.feed', milk: 'icon.pail', feedCows: 'icon.feed' };
/** The most kinds of goods that have room under the words. */
const MOST_USES = 3;
/** The very short reason on a grey button. */
export const whyText = (a: Action) => (a.keeps ? sv.ring.keeps(a.keeps.amount, sv.goods[a.keeps.good]) : sv.ring.why[a.no!]);

export interface Open {
  thing: number;
  box: Box;
  tap: Spot;
  /** Null when the thing is gone. */
  actions(): Action[] | null;
  best(all: Action[]): Action | undefined;
  /** `again` means that the girls tapped a second time instead of choosing a button. */
  choose(a: Action, again: boolean): void;
}

/** The ring of buttons at a field or a house: what can be done there now. */
export class Ring {
  readonly el = h('div', { class: 'ring', role: 'group', 'aria-label': sv.ring.what });
  private now: Open | null = null;
  private since = 0;
  /** When there was last something to do. */
  private idle = 0;
  private key = '';
  /** When the ring closes by itself, 0 = not. */
  private until = 0;

  constructor(private art: Art) {}

  get thing(): number | null { return this.now?.thing ?? null; }
  /** Is there something that a second tap would do? */
  get canRepeat() { return !!this.now && !!this.now.best(this.now.actions() ?? []); }

  open(what: Open): void {
    this.close();
    this.now = what;
    this.since = performance.now();
    this.refresh();
  }
  /** Stays open for a moment, so that the same button can be tapped again. */
  linger(): void { this.until = performance.now() + MORE_MS; }
  close(): void {
    this.until = 0;
    if (!this.now) return;
    this.now = null;
    this.key = '';
    this.el.replaceChildren();
  }
  /** Is this the second of two quick taps on the same place? */
  again(x: number, y: number): boolean {
    return !!this.now && performance.now() - this.since < SOON_MS && Math.hypot(x - this.now.tap.x, y - this.now.tap.y) < NEAR;
  }
  /** The second tap: does the yellow one, or says why there is none. */
  repeat(): void {
    const all = this.now?.actions();
    if (!all?.length) return this.close();
    this.now!.choose(this.now!.best(all) ?? all[0], true);
  }

  /** Called every frame, only touches the page when something changed. */
  refresh(): void {
    if (!this.now) return;
    const all = this.now.actions();
    if (!all?.length || (this.until && performance.now() > this.until)) return this.close();
    const best = this.now.best(all);
    // Buttons that can do nothing are only there to be read, so they do not stay in the way.
    if (best) this.idle = performance.now();
    else if (performance.now() - Math.max(this.idle, this.since) > READ_MS) return this.close();
    const key = JSON.stringify([all, best?.id, best?.good]);
    if (key === this.key) return;
    this.key = key;
    const spots = ringSpots(all.length, this.now.box, this.now.tap, { x0: 0, y0: 72, x1: innerWidth, y1: innerHeight });
    this.el.replaceChildren(...all.map((a, i) => this.button(a, a === best, spots[i])));
  }

  private icon(name: string) { return h('img', { src: this.art.url(name), alt: '', draggable: 'false' }); }

  private button(a: Action, best: boolean, at: Spot): HTMLElement {
    const words = sv.ring, good = a.good ? sv.goods[a.good] : '';
    // Several of the same kind lie side by side, so a grey one also says which one it is.
    const which = a.id === 'sow' || a.id === 'swap' || a.id === 'bake';
    const icon = a.id === 'sow' || a.id === 'swap' ? `icon.seeds.${a.good}` : a.id === 'grant' || a.id === 'bake' ? GOODS[a.good!].icon : ICONS[a.id];
    const text = a.id === 'sow' || a.id === 'swap' || a.id === 'take' || a.id === 'bake' ? words[a.id](good) : a.id === 'grant' ? words.grant(a.amount!, good) : words[a.id];
    // What it costs or gives.
    const note: Child[] = a.no && a.no !== 'poor' ? [] : a.coins ? [this.icon('icon.coin'), ` ${a.id === 'sow' || a.id === 'swap' ? '' : '+'}${num(a.coins)}`] : a.seed === 'gift' ? [words.free] : a.seed === 'own' ? [this.icon(GOODS[a.good!].icon), ` ${a.amount}`] : a.amount && ['flour', 'grind', 'take', 'bake'].includes(a.id) ? [this.icon(GOODS[a.good!].icon), ` +${a.amount}`] : [];
    const uses = Object.entries(a.uses ?? {}), all = uses.reduce((n, [, v]) => n + v, 0);
    // What it takes from the storage.
    const takes = uses.length > 0 && h('em', { 'aria-label': words.takes(uses.map(([k, n]) => `${n} ${sv.goods[k].toLowerCase()}`).join(', ')) },
      ...(uses.length > MOST_USES ? [words.manyGoods(all)] : uses.map(([k, n]) => h('i', {}, `−${n}`, this.icon(GOODS[k].icon)))));
    return h('button', {
      class: best ? 'best' : undefined, style: `left:${Math.round(at.x)}px;top:${Math.round(at.y)}px`, 'aria-disabled': a.no && 'true', 'aria-label': a.no ? `${text}: ${whyText(a)}` : undefined,
      onclick: (e: MouseEvent) => {
        this.idle = performance.now();
        // At the edge of the screen a button may lie where the finger already was.
        if (e.detail && performance.now() - this.since < BLIND_MS && this.again(e.clientX, e.clientY)) return this.repeat();
        this.now?.choose(a, false);
      },
    }, h('i', { class: 'box' }, this.icon(icon), note.length > 0 && h('small', {}, ...note), !!a.ordered && h('small', { class: 'ordered', 'aria-label': words.ordered(a.ordered) }, `✓ ${a.ordered}`)),
    // The words say what happens. On a grey one there is only room for why it can not be done.
    h('span', {}, ...(a.no ? [which && h('b', {}, good), whyText(a)] : [text, takes])));
  }
}
