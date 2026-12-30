import type { Action } from './actions';

/** Jobs of the same kind, of which one is chosen. Next to another job they share one row that leads to a submenu. */
export type Group = 'bake' | 'swap';
const GROUPS: Group[] = ['bake', 'swap'];
/** Yellow does not jump between these while the sign is open. */
const SAME: Action['id'][] = ['bake', 'swap', 'sow'];

/** Which row an action belongs to. To fill the counter of the stall and to fetch its coins is the same visit. */
const keyOf = (a: Action): string => (SAME.includes(a.id) ? `${a.id} ${a.good}` : a.id === 'coins' ? 'stock' : a.id);

export interface Row {
  key: string;
  /** What the row does. With `group` it is the one that stands for them all, and the row opens the submenu. */
  action: Action;
  group?: Group;
}
export interface View {
  /** The submenu that is open. */
  group: Group | null;
  rows: Row[];
  /** The yellow row: what a second tap on the thing does. */
  best: Row | undefined;
  /** Can anything be done here at all? */
  canAct: boolean;
}

/**
 * The rows of an open sign. They keep their places for as long as it is open: a job that is over stays as a grey row, and
 * a new one is only shown the next time. So a quick tap never hits something else than what was there.
 */
export class SignRows {
  private root: string[] = [];
  private sub: string[] = [];
  private group: Group | null = null;
  /** The kind that is yellow, of several that are alike. */
  private pin = '';
  private seen = new Map<string, Action>();

  constructor(private suggest: (all: Action[]) => Action | undefined) {}

  /** Opens a submenu, or goes back. */
  turn(group: Group | null, all: Action[]): void {
    this.group = group;
    this.pin = '';
    this.sub = group ? all.filter((a) => a.id === group).map(keyOf) : [];
  }
  /** The girls have chosen this one, so it is the yellow one from now on. */
  chosen(a: Action): void { if (SAME.includes(a.id)) this.pin = keyOf(a); }

  view(all: Action[]): View {
    const isGroup = (k: string): k is Group => GROUPS.includes(k as Group);
    // When nothing is left of what the sign said, it starts again.
    if (!this.root.some((k) => all.some((a) => (isGroup(k) ? a.id === k : keyOf(a) === k)))) {
      const shared = GROUPS.filter((id) => all.filter((a) => a.id === id).length > 1 && all.some((a) => a.id !== id));
      this.root = [...new Set(all.map((a) => shared.find((id) => id === a.id) ?? keyOf(a)))];
      this.turn(null, all);
    }
    for (const a of all) this.seen.set(keyOf(a), a);
    const one = (key: string): Row => ({ key, action: all.find((a) => keyOf(a) === key) ?? { id: this.seen.get(key)!.id, target: this.seen.get(key)!.target, good: this.seen.get(key)!.good, no: 'done' } });
    const rows = (this.group ? this.sub : this.root).map((key): Row => {
      if (!isGroup(key)) return one(key);
      const some = all.filter((a) => a.id === key), first = some.find((a) => a.usual) ?? some[0] ?? [...this.seen.values()].find((a) => a.id === key)!;
      return { key, group: key, action: some.length ? first : one(keyOf(first)).action };
    });
    const shown = all.filter((a) => rows.some((r) => (r.group ? r.group === a.id : r.key === keyOf(a))));
    let yellow = this.suggest(shown);
    if (yellow && SAME.includes(yellow.id)) {
      this.pin ||= keyOf(yellow);
      yellow = shown.find((a) => keyOf(a) === this.pin && !a.no);
    }
    return { group: this.group, rows, best: yellow && rows.find((r) => (r.group ? r.group === yellow!.id : r.key === keyOf(yellow!))), canAct: shown.some((a) => !a.no) };
  }
}
