import { GOODS } from '../data/balance';
import { sv } from '../data/sv';
import type { Action } from '../core/actions';
import { SignRows, type Group, type Row, type View } from '../core/sign';
import type { Art } from '../view/art';
import { h, num, type Child } from './dom';

export interface Spot { x: number; y: number }
export interface Box { x0: number; y0: number; x1: number; y1: number }
export type Side = 'below' | 'above' | 'right' | 'left';

/** Between the thing and the sign, where the point is. */
const GAP = 13, EDGE = 10;
/** Room that stays free round the place that was tapped, so that a second tap there hits the farm and not the sign. */
const FREE = 34;
/** The point stays this far from the corners of the sign. */
const CORNER = 18;
/** Room beside the sign for "✓ 5 på väg". */
const FLAG = 96;
/** A second tap this near and this soon means the same thing, also when a hen has walked under the finger. */
const NEAR = 30, SOON_MS = 1500;
/** Nobody reads a row and taps it in less time than this. */
const BLIND_MS = 500;
/** After the rows have been swapped for others, a quick second tap does nothing. */
const TURN_MS = 350;
/** How long a sign stays on which nothing can be done. */
const READ_MS = 7000;
/** After a tap that can be repeated, the sign stays this long for one more. */
const MORE_MS = 4000;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const over = (a: Box, b: Box) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

/**
 * Where the sign stands: close to the thing, on the first of the `sides` where it fits. It is always inside the view and
 * never where the finger was, and it slides along the thing to leave what is in `avoid` free.
 */
export function signSpot(size: { w: number; h: number }, thing: Box, tap: Spot, view: Box, avoid: Box[] = [], sides: Side[] = ['below', 'above', 'right', 'left']): Spot & { side: Side } {
  const finger = { x0: tap.x - FREE, y0: tap.y - FREE, x1: tap.x + FREE, y1: tap.y + FREE };
  const box = { x0: Math.min(thing.x0, finger.x0 + GAP), y0: Math.min(thing.y0, finger.y0 + GAP), x1: Math.max(thing.x1, finger.x1 - GAP), y1: Math.max(thing.y1, finger.y1 - GAP) };
  const { w, h: high } = size, mid = { x: (thing.x0 + thing.x1) / 2, y: (thing.y0 + thing.y1) / 2 };
  let best: Spot & { side: Side } = { x: 0, y: 0, side: sides[0] }, least = Infinity;
  for (const [i, side] of sides.entries()) {
    const flat = side === 'below' || side === 'above', long = flat ? w : high;
    for (let slide = -long; slide <= long; slide += 10) {
      const x = Math.round(clamp(flat ? mid.x - w / 2 + slide : side === 'right' ? box.x1 + GAP : box.x0 - GAP - w, view.x0 + EDGE, view.x1 - EDGE - w));
      const y = Math.round(clamp(!flat ? mid.y - high / 2 + slide : side === 'below' ? box.y1 + GAP : box.y0 - GAP - high, view.y0 + EDGE, view.y1 - EDGE - high));
      const at = { x0: x, y0: y, x1: x + w, y1: y + high };
      const bad = over(at, finger) * 1e4 + avoid.reduce((n, a) => n + over(at, a), 0) * 100 + over(at, thing) + Math.abs(slide) * 5 + i * 500;
      if (bad < least) { least = bad; best = { x, y, side }; }
    }
  }
  return best;
}

const ICONS = { mend: 'icon.hammer', board: 'icon.hammer', ladybirds: 'icon.ladybird', water: 'icon.water', harvest: 'icon.sickle', eggs: 'icon.egg', feed: 'icon.feed', pick: 'icon.apple', stock: 'icon.basket', coins: 'icon.coin', choose: 'icon.stall', flour: 'icon.flour', grind: 'icon.mill', take: 'icon.basket', shear: 'icon.shears', winterFeed: 'icon.feed', milk: 'icon.pail', feedCows: 'icon.feed' };
/** The most kinds of goods that have room under the words. */
const MOST_USES = 3;
/** The very short reason on a grey row. */
export const whyText = (a: Action) => (a.keeps ? sv.sign.keeps(a.keeps.amount, sv.goods[a.keeps.good]) : sv.sign.why[a.no!]);
const chevron = (back: boolean) => {
  const el = h('i', { class: 'chevron', 'aria-hidden': 'true' });
  el.innerHTML = `<svg viewBox="0 0 5 9" width="15" height="27" shape-rendering="crispEdges"><path fill="currentColor" d="${back ? 'M4 0h1v2H4zM3 1h1v2H3zM2 2h1v2H2zM1 3h1v3H1zM0 4h1v1H0zM2 5h1v2H2zM3 6h1v2H3zM4 7h1v2H4z' : 'M0 0h1v2H0zM1 1h1v2H1zM2 2h1v2H2zM3 3h1v3H3zM4 4h1v1H4zM2 5h1v2H2zM1 6h1v2H1zM0 7h1v2H0z'}"/></svg>`;
  return el;
};

export interface Open {
  thing: number;
  box: Box;
  tap: Spot;
  /** Where the sign stands best, the best side first. */
  sides?: Side[];
  /** Null when the thing is gone. */
  actions(): Action[] | null;
  best(all: Action[]): Action | undefined;
  /** `again` means that the girls tapped a second time instead of choosing a row. */
  choose(a: Action, again: boolean): void;
}

/** The sign beside a field or a house: what can be done there now, one row for each job. */
export class Sign {
  readonly el = h('div', { class: 'sign', role: 'group', 'aria-label': sv.sign.what, hidden: true });
  private point = h('i', { class: 'point', 'aria-hidden': 'true' });
  private now: Open | null = null;
  private rows!: SignRows;
  private since = 0;
  /** When the rows were last swapped for others. */
  private turned = 0;
  /** When there was last something to do. */
  private idle = 0;
  private key = '';
  /** Which rows are on the page, and what each of them says. */
  private drawn: { group: Group | null; keys: string; buttons: HTMLElement[]; says: string[] } | null = null;
  private size = { w: 0, h: 0 };
  /** When the sign closes by itself, 0 = not. */
  private until = 0;

  /** `keepFree` are the parts of the screen that the sign does not cover. */
  constructor(private art: Art, private keepFree: () => Box[]) {}

  get thing(): number | null { return this.now?.thing ?? null; }
  private view(): View | null { const all = this.now?.actions(); return all?.length ? this.rows.view(all) : null; }
  /** Is there something that a second tap would do? */
  get canRepeat() { return !!this.view()?.best; }
  get canAct() { return !!this.view()?.canAct; }

  open(what: Open): void {
    this.close();
    const all = what.actions();
    if (!all?.length) return;
    this.now = what;
    this.rows = new SignRows((some) => what.best(some));
    this.since = performance.now();
    this.el.hidden = false;
    // The place is chosen for the largest view, so that it is the same for all of them.
    for (const { group } of this.rows.view(all).rows) if (group) {
      this.rows.turn(group, all);
      this.draw(this.rows.view(all));
      this.measure();
      this.rows.turn(null, all);
    }
    this.refresh();
  }
  /** Stays open for a moment, so that the same row can be tapped again. */
  linger(): void { this.until = performance.now() + MORE_MS; }
  close(): void {
    this.until = 0;
    if (!this.now) return;
    this.now = this.drawn = null;
    this.key = '';
    this.size = { w: 0, h: 0 };
    this.el.hidden = true;
    this.el.removeAttribute('style');
    this.el.replaceChildren();
  }
  /** Is this the second of two quick taps on the same place? */
  again(x: number, y: number): boolean {
    return !!this.now && performance.now() - this.since < SOON_MS && Math.hypot(x - this.now.tap.x, y - this.now.tap.y) < NEAR;
  }
  /** The second tap: does the yellow row, or says why there is none. */
  repeat(): void {
    if (performance.now() - this.turned < TURN_MS) return;
    const view = this.view();
    if (!view) return this.close();
    const row = view.best ?? view.rows.find((r) => !r.group && r.action.no);
    if (row) this.press(row, true);
  }

  private turn(group: Group | null): void {
    this.rows.turn(group, this.now!.actions() ?? []);
    this.turned = this.idle = performance.now();
    this.until = 0;
    this.refresh();
  }
  private press(row: Row, again: boolean): void {
    this.idle = performance.now();
    if (row.group) return this.turn(row.group);
    if (!row.action.no) this.rows.chosen(row.action);
    this.now?.choose(row.action, again);
  }

  /** Called every frame, only touches the page when something changed. */
  refresh(): void {
    if (!this.now) return;
    const view = this.view();
    if (!view || (this.until && performance.now() > this.until)) return this.close();
    // Rows that can do nothing are only there to be read, so they do not stay in the way.
    if (view.canAct) this.idle = performance.now();
    else if (performance.now() - Math.max(this.idle, this.since) > READ_MS) return this.close();
    const key = JSON.stringify([view.group, view.rows, view.best?.key]);
    if (key === this.key) return;
    this.key = key;
    this.draw(view);
    if (this.measure()) this.place();
    else this.pointAt();
  }

  /** The sign may grow while it is open, but it never shrinks. */
  private measure(): boolean {
    // Without the width it was given, so that a longer text makes it wider.
    const { style } = this.el, set = style.width;
    style.width = '';
    const w = Math.max(this.size.w, this.el.offsetWidth), high = Math.max(this.size.h, this.el.offsetHeight);
    style.width = set;
    if (w === this.size.w && high === this.size.h) return false;
    this.size = { w, h: high };
    return true;
  }
  private spot: Spot & { side: Side } = { x: 0, y: 0, side: 'below' };
  private place(): void {
    const { box, tap, sides } = this.now!, placed = !!this.el.dataset.side && this.el.style.width !== '';
    this.spot = signSpot(this.size, box, tap, { x0: 0, y0: 72, x1: innerWidth, y1: innerHeight }, this.keepFree(), placed ? [this.spot.side] : sides);
    const { x, y, side } = this.spot, { style, dataset } = this.el;
    dataset.side = side;
    dataset.flag = side === 'left' || x + this.size.w + FLAG > innerWidth ? 'left' : 'right';
    style.left = `${x}px`; style.width = `${this.size.w}px`;
    // Above a thing the sign stands on its lower edge, so that a short view does not float.
    if (side === 'above') { style.top = 'auto'; style.bottom = `${Math.round(innerHeight - y - this.size.h)}px`; } else style.top = `${y}px`;
    this.pointAt();
  }
  /** The point is where the middle of the thing is, or as near as it can be. */
  private pointAt(): void {
    const { box } = this.now!, { x, y, side } = this.spot, flat = side === 'below' || side === 'above';
    const at = flat ? clamp((box.x0 + box.x1) / 2 - x, CORNER, this.size.w - CORNER) : clamp((box.y0 + box.y1) / 2 - y, CORNER, this.el.offsetHeight - CORNER);
    this.point.style.cssText = flat ? `left:${Math.round(at)}px` : `top:${Math.round(at)}px`;
    // It has the colour of the row that it grows out of.
    const all = this.el.querySelectorAll('button'), row = side === 'below' ? all[0] : side === 'above' ? all[all.length - 1] : undefined;
    this.point.className = `point ${row?.classList.contains('best') ? 'best' : row?.hasAttribute('aria-disabled') ? 'off' : ''}`;
  }

  private draw({ group, rows, best }: View): void {
    const keys = rows.map((r) => r.key).join();
    if (this.drawn?.group !== group || this.drawn.keys !== keys) {
      const buttons = rows.map((_, i) => h('button', {
        onclick: (e: MouseEvent) => {
          // At the edge of the screen a row may lie where the finger already was.
          if (e.detail && performance.now() - this.since < BLIND_MS && this.again(e.clientX, e.clientY)) return this.repeat();
          if (e.detail && performance.now() - this.turned < TURN_MS) return;
          const row = this.view()?.rows[i];
          if (row) this.press(row, false);
        },
      }));
      const back = group && h('button', { class: 'back', 'aria-label': `${sv.sign.group[group]}: ${sv.sign.back}`, onclick: (e: MouseEvent) => { if (!e.detail || performance.now() - this.turned >= TURN_MS) this.turn(null); } }, chevron(true), h('b', {}, sv.sign.group[group]));
      this.el.replaceChildren(this.point, h('div', { class: 'rows' }, back, ...buttons));
      this.drawn = { group, keys, buttons, says: [] };
    }
    // The buttons themselves stay, so that a tap counts also when a number changes under the finger.
    for (const [i, row] of rows.entries()) {
      const says = JSON.stringify([row, row === best]);
      if (this.drawn.says[i] === says) continue;
      this.drawn.says[i] = says;
      this.fill(this.drawn.buttons[i], row, row === best, !!group);
    }
  }

  private icon(name: string) { return h('img', { src: this.art.url(name), alt: '', draggable: 'false' }); }

  private fill(el: HTMLElement, { action: a, group }: Row, best: boolean, inGroup: boolean): void {
    const words = sv.sign, good = a.good ? sv.goods[a.good] : '';
    const icon = a.id === 'sow' || a.id === 'swap' ? `icon.seeds.${a.good}` : a.id === 'grant' || a.id === 'bake' ? GOODS[a.good!].icon : ICONS[a.id];
    const text = group ? words.group[group] : a.id === 'sow' || a.id === 'swap' || a.id === 'take' || a.id === 'bake' ? words[a.id](good) : a.id === 'grant' ? words.grant(a.amount!, good) : a.uses && words.andFeed[a.id] || words[a.id];
    const uses = Object.entries(a.uses ?? {}), pays = a.id === 'sow' || a.id === 'swap';
    // What it takes and what it gives, under the words.
    const notes: Child[] = [];
    const note = (n: number, pic: string) => notes.push(h('i', {}, `${n < 0 ? '−' : '+'}${num(Math.abs(n))}`, this.icon(pic)));
    if (!group && (!a.no || a.no === 'poor')) {
      if (uses.length > MOST_USES) notes.push(h('i', {}, words.manyGoods(uses.reduce((n, [, v]) => n + v, 0)))); else for (const [k, n] of uses) note(-n, GOODS[k].icon);
      if (a.seed === 'gift') notes.push(h('i', {}, words.free));
      if (a.seed === 'own') note(-a.amount!, GOODS[a.good!].icon);
      if (a.coins) note(pays ? -a.coins : a.coins, 'icon.coin');
      if (a.amount && ['flour', 'grind', 'take'].includes(a.id)) note(a.amount, GOODS[a.good!].icon);
      if (a.amount && a.id === 'eggs') note(a.amount, ICONS.eggs);
    }
    if (!group && a.no) notes.push(h('i', {}, whyText(a)));
    const label = [text, !group && a.no && whyText(a), !group && uses.length > 0 && words.takes(uses.map(([k, n]) => `${n} ${sv.goods[k].toLowerCase()}`).join(', ')), a.ordered && words.ordered(a.ordered)].filter(Boolean).join(', ');
    el.className = best ? 'best' : '';
    el.setAttribute('aria-label', label);
    if (a.no && !group) el.setAttribute('aria-disabled', 'true'); else el.removeAttribute('aria-disabled');
    if (group) el.setAttribute('aria-expanded', 'false');
    el.replaceChildren(this.icon(icon),
      // In the submenu the heading already says "Baka". What comes out stands beside the name, because the picture shows it.
      h('span', {}, h('b', {}, inGroup ? good : text, a.id === 'bake' && !group && !a.no && !!a.amount && h('small', {}, `+${a.amount}`)), notes.length > 0 && h('em', {}, ...notes)));
    if (group) el.append(chevron(false));
    if (a.ordered) el.append(h('i', { class: 'ordered' }, `✓ ${words.ordered(a.ordered)}`));
  }
}
