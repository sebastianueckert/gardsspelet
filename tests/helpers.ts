import { fillTrough, workHome, type GameEvent } from '../src/core/rules';
import type { GameState } from '../src/core/state';
import type { Box } from '../src/save/store';
export class MemoryBox implements Box {
  map = new Map<string, string>();
  getItem(k: string) { return this.map.get(k) ?? null; }
  setItem(k: string, v: string) { this.map.set(k, v); }
  removeItem(k: string) { this.map.delete(k); }
  key(i: number) { return [...this.map.keys()][i] ?? null; }
  get length() { return this.map.size; }
}

/** One round in the hen yard: fetches the eggs and fills the trough. */
export function care(g: GameState): GameEvent[] {
  return [...workHome(g, g.things.find((t) => t.kind === 'henhouse')!.id), ...fillTrough(g)];
}
/** What was done, without the notes for the screen about where goods went, see stock.test.ts. */
export const deeds = (ev: GameEvent[]) => ev.filter((e) => e.type !== 'stock');
/** Dice for seasons without a setback, see TROUBLE. */
export const calm = () => 0.999;
