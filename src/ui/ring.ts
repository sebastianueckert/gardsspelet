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
/** More buttons than this stand in a circle. */
const MOST_IN_BOW = 3;
/** How far a circle may reach in over the thing, and how much wider than the tightest one it may get. */
const LAP = { x: 26, y: 12 }, WIDEST = 120;
/** The circle may stand a little beside the middle of the thing if it has no room otherwise, the smallest step first. */
const SHIFTS = [-60, -40, -20, 0, 20, 40, 60].flatMap((x) => [-60, -40, -20, 0, 20, 40, 60].map((y) => [x, y])).sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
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

const around = (p: Spot, r = FREE): Box => ({ x0: p.x - r, y0: p.y - r, x1: p.x + r, y1: p.y + r });
const over = (a: Box, b: Box) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
const cell = (s: Spot): Box => ({ x0: s.x - BUTTON.w / 2, y0: s.y - BUTTON.h / 2, x1: s.x + BUTTON.w / 2, y1: s.y + BUTTON.h / 2 });

/**
 * Where the buttons go, by their middles. Up to three stand in a bow beside the thing, more in a circle round it.
 * At the edge of the screen the circle is open on that side, and in a corner the buttons stand close together beside the thing.
 * They are always inside the view, and never where the finger was.
 */
export function ringSpots(n: number, thing: Box, tap: Spot, view: Box): Spot[] {
  return (n > MOST_IN_BOW && circle(n, thing, tap, view)) || beside(n, thing, tap, view);
}

/** The tightest even circle, or part of one, in which no button covers another one or the tapped place. */
function circle(n: number, thing: Box, tap: Spot, view: Box): Spot[] | null {
  const mid = { x: (thing.x0 + thing.x1) / 2, y: (thing.y0 + thing.y1) / 2 }, finger = around(tap);
  // The cards are narrower than the words, so the buttons may reach in over the edge of the thing a little.
  const rx = (thing.x1 - thing.x0 + BUTTON.w) / 2 - LAP.x, ry = (thing.y1 - thing.y0 + BUTTON.h) / 2 - LAP.y;
  /** The buttons at even steps, or null as soon as one of them has no room. */
  const place = (out: number, from: number, step: number, dx = 0, dy = 0): Spot[] | null => {
    const all: Spot[] = [];
    for (let i = 0; i < n; i++) {
      const s = { x: mid.x + dx + (rx + out) * Math.cos(from + i * step), y: mid.y + dy + (ry + out) * Math.sin(from + i * step) }, c = cell(s);
      if (c.x0 < view.x0 + EDGE || c.x1 > view.x1 - EDGE || c.y0 < view.y0 || c.y1 > view.y1 - EDGE || over(c, finger)) return null;
      if (all.some((q) => Math.abs(s.x - q.x) < BUTTON.w && Math.abs(s.y - q.y) < BUTTON.h)) return null;
      all.push(s);
    }
    return all;
  };
  const turn = Math.PI * 2;
  for (let out = 0; out <= WIDEST; out += 6) for (const [dx, dy] of SHIFTS) for (const half of [0, 0.5]) {
    // The first one is at the top, or the first two.
    const all = place(out, -turn / 4 - (half * turn) / n, turn / n, dx, dy);
    if (all) return all;
  }
  for (let out = 0; out <= WIDEST; out += 6) for (let part = 0.8; part > 0.24; part -= 0.05) for (let k = 0; k < 16; k++) {
    const all = place(out, (turn * k) / 16 - (part * turn) / 2, (part * turn) / (n - 1));
    if (all) return all[0].x + all[0].y > all[n - 1].x + all[n - 1].y ? all.reverse() : all;
  }
  return null;
}

/** Together on the side of the thing where they cover least: a few in a bow, many in short rows. */
function beside(n: number, thing: Box, tap: Spot, view: Box): Spot[] {
  const finger = around(tap), mid = { x: (thing.x0 + thing.x1) / 2, y: (thing.y0 + thing.y1) / 2 };
  const box = { x0: Math.min(thing.x0, finger.x0), y0: Math.min(thing.y0, finger.y0), x1: Math.max(thing.x1, finger.x1), y1: Math.max(thing.y1, finger.y1) };
  const bow = n <= MOST_IN_BOW, bend = n === MOST_IN_BOW ? BEND : 0;
  const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
  let best: { x: number; y: number; cols: number; out: number; flat: boolean } | null = null, least = Infinity;
  for (const [side, out] of [['y', -1], ['y', 1], ['x', 1], ['x', -1]] as const) for (const cols of bow ? [side === 'y' ? n : 1] : [2, 3, 4]) {
    const flat = side === 'y', rows = Math.ceil(n / cols);
    const w = cols * (BUTTON.w + GAP) - GAP + (flat ? 0 : bend), h = rows * (BUTTON.h + GAP) - GAP + (flat ? bend : 0);
    const x = clamp(flat ? mid.x - w / 2 : out > 0 ? box.x1 + GAP : box.x0 - GAP - w, view.x0 + EDGE, view.x1 - EDGE - w);
    const y = clamp(!flat ? mid.y - h / 2 : out > 0 ? box.y1 + GAP : box.y0 - GAP - h, view.y0 + EDGE, view.y1 - EDGE - h);
    const all = { x0: x, y0: y, x1: x + w, y1: y + h };
    const bad = (all.x1 > view.x1 || all.y1 > view.y1 ? 1e9 : 0) + over(all, finger) * 1e4 + over(all, thing) + (bow ? 0 : w + h);
    if (bad < least) { least = bad; best = { x, y, cols, out, flat }; }
  }
  const { x, y, cols, out, flat } = best!;
  return Array.from({ length: n }, (_, i) => {
    // The one in the middle is a little farther out.
    const k = bend && i === 1 ? 1 : 0, off = bend * (out > 0 ? k : 1 - k), row = Math.floor(i / cols);
    // The last row may be shorter. It stands in the middle.
    const short = Math.max(0, (row + 1) * cols - n) / 2;
    return { x: x + BUTTON.w / 2 + ((i % cols) + short) * (BUTTON.w + GAP) + (flat ? 0 : off), y: y + BUTTON.h / 2 + row * (BUTTON.h + GAP) + (flat ? off : 0) };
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
    const text = a.id === 'sow' || a.id === 'swap' || a.id === 'take' || a.id === 'bake' ? words[a.id](good) : a.id === 'grant' ? words.grant(a.amount!, good) : a.uses && words.andFeed[a.id] || words[a.id];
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
