import { START } from '../data/balance';

/** Saved as is. Changing its shape means a new SAVE_VERSION and a migration in src/save/migrations.ts. */
export interface Thing {
  id: number;
  kind: string;
  x: number;
  y: number;
  /** Only plots. */
  crop?: { kind: string; left: number; total: number; watered: boolean } | null;
  /** Only apple trees: the time when they were last picked, null = never. */
  picked?: number | null;
}
export interface Animal {
  id: number;
  kind: string;
  colour: string;
  name: string;
  /** Trust points. They never fall. */
  trust: number;
  /** Seconds until petting counts again. */
  petRest: number;
  /** Seconds left until the product is ready, 0 = ready, null = hungry. */
  left: number | null;
  collected: number;
}
/** One of the two girls: the square she stands on, and her pictures (`farmer.<look>`). */
export interface FarmerState { x: number; y: number; look: string }
export interface GameState {
  time: number;
  coins: number;
  nextId: number;
  things: Thing[];
  animals: Animal[];
  stock: Record<string, number>;
  /** Everything ever produced. Unlocks look at this. */
  made: Record<string, number>;
  bought: Record<string, number>;
  earned: number;
  /** Shop items the girls have already seen, so new ones can be marked. */
  seen: string[];
  cart: { left: number; coins: number } | null;
  farmers: FarmerState[];
  flags: Record<string, boolean>;
}

export function newGame(): GameState {
  let nextId = 1;
  return {
    time: 0,
    coins: START.coins,
    things: START.things.map((t) => ({ id: nextId++, ...t, ...(t.kind === 'plot' ? { crop: null } : t.kind === 'appletree' ? { picked: null } : {}) })),
    animals: [],
    stock: {}, made: {}, bought: {}, earned: 0, seen: [],
    cart: null,
    farmers: START.farmers.map((f) => ({ ...f })),
    flags: {},
    nextId,
  };
}
