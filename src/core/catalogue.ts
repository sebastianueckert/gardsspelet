import { COMING, HOUSES, SECTIONS, SHOP, type Section } from '../data/balance';
import { houseStatus, shopStatus, type HouseStatus, type ShopStatus } from './rules';
import type { GameState, Thing } from './state';

/** One card in the catalogue: a shop item, the next step of a house, or something that is not in the game yet. */
export interface Entry {
  /** The id in SHOP, `<kind>.<step>` for a house, or the id in COMING. */
  id: string;
  section: Section;
  status: ShopStatus | HouseStatus | 'coming';
  cost: number;
  fromSeason: number;
  needs: Record<string, number>;
  /** Only the next step of a house, or the one that is being built. */
  step?: { thing: Thing; n: number };
}

export const isOpen = (e: Entry) => e.status === 'ready' || e.status === 'poor';
export const isSecret = (e: Entry) => e.status === 'later' || e.status === 'locked' || e.status === 'coming';
export const isNew = (g: GameState, e: Entry) => isOpen(e) && !g.seen.includes(e.id);
/** Something the girls can save up for. */
export const canWish = (e: Entry) => isOpen(e) || e.status === 'later' || e.status === 'locked';

/** Every card, always in the same order, so that things are easy to find again. */
export function entries(g: GameState): Entry[] {
  const steps = g.things.flatMap((thing): Entry[] => {
    const status = houseStatus(g, thing);
    if (!HOUSES[thing.kind] || status === 'done') return [];
    const n = (thing.level ?? 1) + (thing.building ? 0 : 1), { cost, needs, fromSeason = 0 } = HOUSES[thing.kind][n - 1];
    return [{ id: `${thing.kind}.${n}`, section: 'houses', status, cost, needs, fromSeason, step: { thing, n } }];
  });
  const shop = Object.entries(SHOP).flatMap(([id, s]): Entry[] => {
    const status = shopStatus(g, id);
    // A house that stands on the farm is followed by its next step.
    if (status === 'soldout' && s.gives.kind === 'building') {
      const home = s.gives.id, next = steps.filter((e) => e.step!.thing.kind === home);
      if (next.length) return next;
    }
    return [{ id, section: s.section, status, cost: s.cost, needs: s.needs, fromSeason: s.fromSeason }];
  });
  const coming = Object.entries(COMING).map(([id, section]): Entry => ({ id, section, status: 'coming', cost: 0, needs: {}, fromSeason: 0 }));
  return [...steps.filter((e) => !shop.includes(e)), ...shop, ...coming];
}

/** The sections that have something in them, in the order of the tabs. */
export const sections = (all: Entry[]) => SECTIONS.filter((s) => all.some((e) => e.section === s));

/** The first page: everything new, then what the coins are enough for, what is nearest, and a glimpse of what comes next. */
export function news(g: GameState, all: Entry[], room = 4): Entry[] {
  const fresh = all.filter((e) => isNew(g, e)), old = all.filter((e) => !fresh.includes(e));
  // Decorations are cheap and many, so they come after everything else.
  const more = [old.filter((e) => e.section !== 'decor'), old.filter((e) => e.section === 'decor')].flatMap((rest) => [
    ...rest.filter((e) => e.status === 'ready'),
    ...rest.filter((e) => e.status === 'poor').sort((a, b) => a.cost - b.cost),
    ...rest.filter((e) => e.status === 'later' || e.status === 'locked').sort((a, b) => a.fromSeason - b.fromSeason),
  ]);
  return [...fresh, ...more.slice(0, Math.max(0, room - fresh.length))];
}

/** What the girls are saving for. Null when there is nothing, or when it can not be bought any more. */
export function savingFor(g: GameState): Entry | null {
  if (!g.savingFor) return null;
  const e = entries(g).find((q) => q.id === g.savingFor);
  return e && (canWish(e) || e.status === 'full') ? e : null;
}

/** Chooses what to save for, or nothing when it was chosen already. */
export function toggleSaving(g: GameState, id: string): boolean {
  if (savingFor(g)?.id === id) { g.savingFor = null; return true; }
  const e = entries(g).find((q) => q.id === id);
  if (!e || !canWish(e)) return false;
  g.savingFor = id;
  return true;
}
