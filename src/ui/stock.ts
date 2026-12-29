import { GOODS, GOODS_IN_ORDER, ROW_GOODS } from '../data/balance';
import { sv } from '../data/sv';
import { stockNote } from '../core/rules';
import type { GameState } from '../core/state';
import type { Art } from '../view/art';
import { h, num } from './dom';

/** Changes of a good that follow each other within this time are added up to one number. */
const TOGETHER_MS = 1800;
const FLIGHT_MS = 750;
/** Not more than this many pictures are in the air, however long the swipe was. */
const MAX_FLIGHTS = 8;

/** A good that was just gained or used keeps its place for at least so long. */
const BUSY_MS = 4000;

/** What decides if a good is worth a place in the row. */
export interface Claim {
  id: string;
  note: ReturnType<typeof stockNote>;
  /** It is being gained or used right now. */
  busy: boolean;
  /** When that last happened since the game was opened, 0 = not yet. */
  used: number;
  /** How much the farm has made of it, 0 when there is none left. Only counts for goods that were not used yet. */
  made: number;
}
const rank = (c: Claim) => (c.busy ? 4 : c.note ? { low: 3, full: 2, nearly: 1 }[c.note] : 0);

/**
 * Which goods are in the row. First what is being gained or used, then what needs attention, then what was used last.
 * A good keeps its place until one that matters more has to take it, so that nothing jumps around.
 */
export function rowGoods(now: string[], claims: Claim[], places: number): string[] {
  const weaker = (a: Claim, b: Claim) => rank(a) - rank(b) || a.used - b.used || a.made - b.made;
  const row = now.flatMap((id) => claims.find((c) => c.id === id) ?? []), first = !row.length;
  for (const c of claims.filter((q) => !row.includes(q)).sort((a, b) => weaker(b, a))) {
    if (row.length < places) { row.push(c); continue; }
    const least = row.reduce((a, b) => (weaker(b, a) < 0 ? b : a));
    if (rank(c) > rank(least)) row[row.indexOf(least)] = c;
  }
  if (first) row.sort((a, b) => claims.indexOf(a) - claims.indexOf(b));
  return row.map((c) => c.id);
}

interface Cell { el: HTMLElement; count: HTMLElement; note: HTMLElement; change: HTMLElement; shown: number; key: string; sum: number; timer: number }

/** On the farm screen: how much there is of the goods that matter most now. All of them are in the storage. */
export class StockRow {
  readonly el: HTMLElement;
  /** Goods on their way between the row and a place on the farm. */
  readonly air = h('div', { class: 'air', 'aria-hidden': 'true' });
  /** The goods in the row, from left to right. */
  private row: string[] = [];
  private cells = new Map<string, Cell>();
  private used = new Map<string, number>();
  /** How many goods are not in the row. */
  private rest = h('span', { class: 'rest', hidden: true });
  private step = 0;
  private label = '';

  constructor(private g: GameState, private art: Art, open: () => void) {
    this.el = h('button', { class: 'box stock', hidden: true, 'aria-haspopup': 'dialog', onclick: open }, this.rest);
  }

  private amount(good: string) { return this.g.stock[good] ?? 0; }

  /** Called every frame, only touches the page when something changed. */
  refresh(): void {
    // The numbers count up and down instead of jumping, at the same speed on every screen.
    const time = performance.now(), step = Math.floor(time / 45), move = step !== this.step;
    this.step = step;
    const claims: Claim[] = GOODS_IN_ORDER.filter((k) => this.amount(k) || this.g.made[k]).map((id) => {
      const used = this.used.get(id) ?? 0;
      return { id, note: stockNote(this.g, id), used, busy: used > 0 && time - used < BUSY_MS, made: this.amount(id) ? this.g.made[id] ?? 0 : 0 };
    });
    this.arrange(rowGoods(this.row, claims, ROW_GOODS), claims.length);
    let label = sv.storage;
    for (const { id, note } of claims) {
      const n = this.amount(id);
      label += `, ${sv.goods[id]}: ${n}${note ? ` (${sv.stockNote[note]})` : ''}`;
      if (!this.row.includes(id)) continue;
      const c = this.cells.get(id)!, off = n - c.shown;
      if (off && move) c.shown += Math.sign(off) * Math.ceil(Math.abs(off) / 8);
      const key = `${c.shown}|${note}`;
      if (key === c.key) continue;
      c.key = key;
      c.count.textContent = num(c.shown);
      c.note.textContent = note ? sv.stockNote[note] : '';
      if (note) c.el.dataset.note = note; else delete c.el.dataset.note;
    }
    if (label !== this.label) { this.label = label; this.el.setAttribute('aria-label', label); }
  }

  /** Puts the goods in their places. Those that stay are not touched. */
  private arrange(row: string[], all: number): void {
    if (row.length < this.row.length) { for (const k of this.row) this.cells.get(k)!.el.remove(); this.row = []; }
    row.forEach((good, i) => {
      if (this.row[i] === good) return;
      const cell = this.cells.get(good) ?? this.add(good), old = this.row[i];
      cell.shown = this.amount(good);
      if (old) this.cells.get(old)!.el.replaceWith(cell.el); else this.rest.before(cell.el);
    });
    this.row = row;
    this.el.hidden = !row.length;
    const text = all > row.length ? sv.moreGoods(all - row.length) : '';
    if (this.rest.textContent !== text) { this.rest.textContent = text; this.rest.hidden = !text; }
  }

  private add(good: string): Cell {
    const count = h('b'), note = h('small'), change = h('span', { class: 'change', hidden: true });
    const el = h('span', { class: 'good' }, h('img', { class: 'icon', src: this.art.url(GOODS[good].icon), alt: '', draggable: 'false' }), count, note, change);
    const cell = { el, count, note, change, shown: 0, key: '', sum: 0, timer: 0 };
    this.cells.set(good, cell);
    return cell;
  }

  /** Goods came from a place on the screen, or went there when `amount` is below 0. */
  moved(good: string, amount: number, place: { x: number; y: number }): void {
    if (!amount) return;
    const was = this.row.includes(good);
    this.used.set(good, performance.now());
    if (!was) this.refresh();
    // When more goods move at once than there are places, the others fly to and from the end of the row.
    if (!this.row.includes(good)) return this.fly(good, amount, this.rest, place);
    const c = this.cells.get(good)!;
    if (!was) c.shown = this.amount(good) - amount;
    // Harvesting and sowing at the same time are two things to see, so plus and minus are not mixed.
    c.sum = Math.sign(c.sum) === Math.sign(amount) ? c.sum + amount : amount;
    c.change.textContent = `${c.sum > 0 ? '+' : '−'}${num(Math.abs(c.sum))}`;
    c.change.classList.toggle('more', c.sum > 0);
    c.change.hidden = false;
    clearTimeout(c.timer);
    c.timer = window.setTimeout(() => { c.change.hidden = true; c.sum = 0; }, TOGETHER_MS);
    this.fly(good, amount, c.el, place);
  }

  private fly(good: string, amount: number, cell: HTMLElement, place: { x: number; y: number }): void {
    if (this.air.childElementCount >= MAX_FLIGHTS || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const r = cell.getBoundingClientRect(), row = { x: r.x + 24, y: r.y + r.height / 2 };
    const [a, b] = amount > 0 ? [place, row] : [row, place];
    const at = (p: { x: number; y: number }, scale: number) => `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) scale(${scale})`;
    const pic = h('img', { src: this.art.url(GOODS[good].icon), alt: '' });
    this.air.append(pic);
    const top = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 40 };
    pic.animate([
      { transform: at(a, 0.8), opacity: 0 }, { opacity: 1, offset: 0.12 }, { transform: at(top, 1.15), offset: 0.5 },
      { opacity: 1, offset: 0.88 }, { transform: at(b, 0.8), opacity: 0 },
    ], { duration: FLIGHT_MS, easing: 'ease-in-out' }).finished.finally(() => pic.remove());
  }
}
