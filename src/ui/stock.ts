import { GOODS } from '../data/balance';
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

interface Cell { el: HTMLElement; count: HTMLElement; note: HTMLElement; change: HTMLElement; shown: number; key: string; sum: number; timer: number }

/** On the farm screen: how much there is of each good the farm has had, always in the same order. */
export class StockRow {
  readonly el: HTMLElement;
  /** Goods on their way between the row and a place on the farm. */
  readonly air = h('div', { class: 'air', 'aria-hidden': 'true' });
  private cells = new Map<string, Cell>();
  private step = 0;
  private label = '';

  constructor(private g: GameState, private art: Art, open: () => void) {
    this.el = h('button', { class: 'box stock', hidden: true, 'aria-haspopup': 'dialog', onclick: open });
  }

  private amount(good: string) { return this.g.stock[good] ?? 0; }

  /** Called every frame, only touches the page when something changed. */
  refresh(): void {
    // The numbers count up and down instead of jumping, at the same speed on every screen.
    const step = Math.floor(performance.now() / 45), move = step !== this.step;
    this.step = step;
    let label = sv.storage, found = 0;
    for (const good in GOODS) {
      const n = this.amount(good);
      let c = this.cells.get(good);
      if (!c) {
        if (!n && !this.g.made[good]) continue;
        c = this.add(good, n, found);
      }
      found++;
      const off = n - c.shown;
      if (off && move) c.shown += Math.sign(off) * Math.ceil(Math.abs(off) / 8);
      const note = stockNote(this.g, good), key = `${c.shown}|${note}`;
      label += `, ${sv.goods[good]}: ${n}${note ? ` (${sv.stockNote[note]})` : ''}`;
      if (key === c.key) continue;
      c.key = key;
      c.count.textContent = num(c.shown);
      c.note.textContent = note ? sv.stockNote[note] : '';
      if (note) c.el.dataset.note = note; else delete c.el.dataset.note;
    }
    if (label !== this.label) { this.label = label; this.el.setAttribute('aria-label', label); }
  }

  private add(good: string, n: number, at: number): Cell {
    const count = h('b'), note = h('small'), change = h('span', { class: 'change', hidden: true });
    const el = h('span', { class: 'good' }, h('img', { class: 'icon', src: this.art.url(GOODS[good].icon), alt: '', draggable: 'false' }), count, note, change);
    this.el.insertBefore(el, this.el.children[at] ?? null);
    this.el.hidden = false;
    const cell = { el, count, note, change, shown: n, key: '', sum: 0, timer: 0 };
    this.cells.set(good, cell);
    return cell;
  }

  /** Goods came from a place on the screen, or went there when `amount` is below 0. */
  moved(good: string, amount: number, place: { x: number; y: number }): void {
    if (!this.cells.has(good)) { this.refresh(); const c = this.cells.get(good); if (c) c.shown = this.amount(good) - amount; }
    const c = this.cells.get(good);
    if (!c || !amount) return;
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
