import { fillTrough, workHome, type GameEvent } from '../src/core/rules';
import { newAnimal, newGame, newThing, type GameState } from '../src/core/state';
import type { Box } from '../src/save/store';
export class MemoryBox implements Box {
  map = new Map<string, string>();
  getItem(k: string) { return this.map.get(k) ?? null; }
  setItem(k: string, v: string) { this.map.set(k, v); }
  removeItem(k: string) { this.map.delete(k); }
  key(i: number) { return [...this.map.keys()][i] ?? null; }
  get length() { return this.map.size; }
}

/** A farm where the henhouse is built and the coins are spent, which is how all farms began before 0.34.0. */
export function settled(): GameState {
  const g = newGame();
  g.things.splice(1, 0, newThing(0, 'henhouse', 6, 9));
  g.things.push(newThing(0, 'trough', 9, 11));
  g.things.forEach((t, i) => { t.id = i + 1; });
  return Object.assign(g, { coins: 0, bought: { henhouse: 1 }, nextId: g.things.length + 1 });
}
/** One round in the hen yard: fetches the eggs and fills the trough. */
export function care(g: GameState): GameEvent[] {
  return [...workHome(g, g.things.find((t) => t.kind === 'henhouse')!.id), ...fillTrough(g)];
}
/** What was done, without the notes for the screen about where goods went, see stock.test.ts. */
export const deeds = (ev: GameEvent[]) => ev.filter((e) => e.type !== 'stock');
/** Dice for seasons without a setback, see TROUBLE. */
export const calm = () => 0.999;
/** The same farm with a cat or a dog, who have this much trust. */
export function withPets(...kinds: string[]): GameState { return befriended(0, ...kinds); }
export function befriended(trust: number, ...kinds: string[]): GameState {
  const g = settled();
  for (const kind of kinds) g.animals.push({ ...newAnimal(g.nextId++, kind, kind), trust });
  return g;
}
