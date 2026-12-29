import type { GameState } from '../core/state';
import { MIGRATIONS, SAVE_VERSION, complete, upgrade } from './migrations';

/** The part of localStorage that is used here, so tests can use a plain map. */
export interface Box {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
  key(i: number): string | null;
  readonly length: number;
}
interface SaveFile { game: 'liv-pa-angen'; version: number; app: string; savedAt: string; state: Record<string, unknown> }

const MAIN = 'lpa.save', PREV = 'lpa.save.prev', BACKUP = 'lpa.backup.', BROKEN = 'lpa.broken.', FARM = 'lpa.farm.';
const KEEP_BACKUPS = 10;
/** How many farms can be kept beside the one that is played. None is ever cleared away, so a full shelf means no more new farms. */
export const MAX_KEPT = 10;

export class TooNew extends Error {}

export function encode(state: GameState, app: string, now = new Date()): string {
  const f: SaveFile = { game: 'liv-pa-angen', version: SAVE_VERSION, app, savedAt: now.toISOString(), state: state as unknown as Record<string, unknown> };
  return JSON.stringify(f);
}

export function decode(text: string, to = SAVE_VERSION, steps = MIGRATIONS): { state: GameState; file: SaveFile } {
  const file = JSON.parse(text) as SaveFile;
  if (file?.game !== 'liv-pa-angen' || !Number.isInteger(file.version) || !file.state) throw new Error('Not a save from this game');
  if (file.version > to) throw new TooNew(`Save version ${file.version} is newer than the game (${to})`);
  return { state: complete(upgrade(file.state, file.version, to, steps)), file };
}

function keys(box: Box, prefix: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < box.length; i++) { const k = box.key(i); if (k?.startsWith(prefix)) out.push(k); }
  return out.sort();
}

export type Loaded =
  | { kind: 'none' }
  | { kind: 'ok'; state: GameState; rescued: boolean }
  /** There is a save, but this game must not touch it. */
  | { kind: 'blocked'; reason: 'newer' | 'broken' };

/** A farm on the shelf. Without a state it can not be opened by this version, but it is still there. */
export interface Kept { id: string; savedAt: string; state: GameState | null }

/** Nothing has been grown or bought yet, so there is nothing to keep. */
export const isUntouched = (g: GameState) => !g.earned && ![g.made, g.bought].some((all) => Object.values(all).some((n) => n > 0));

export class Store {
  constructor(private box: Box, private app: string) {}

  load(now = new Date()): Loaded {
    const main = this.box.getItem(MAIN), prev = this.box.getItem(PREV);
    if (main === null && prev === null) return { kind: 'none' };
    let broken = false;
    const older = keys(this.box, BACKUP).reverse().map((k) => this.box.getItem(k));
    for (const text of [main, prev, ...older]) {
      if (text === null) continue;
      try {
        const { state, file } = decode(text);
        // Before a new version of the game touches the save, keep an untouched copy.
        if (file.version !== SAVE_VERSION || file.app !== this.app) this.backup(text, now);
        return { kind: 'ok', state, rescued: broken };
      } catch (e) {
        if (e instanceof TooNew) return { kind: 'blocked', reason: 'newer' };
        if (text === main) this.box.setItem(BROKEN + now.toISOString(), text);
        broken = true;
      }
    }
    return { kind: 'blocked', reason: 'broken' };
  }

  /** Writes the farm. The save before this one stays as a spare. */
  save(state: GameState, now = new Date()): void {
    const old = this.box.getItem(MAIN);
    const text = encode(state, this.app, now);
    if (old !== null) {
      let good = true;
      try { decode(old); } catch { good = false; }
      if (good) this.box.setItem(PREV, old);
    }
    this.box.setItem(MAIN, text);
  }

  backup(text = this.box.getItem(MAIN), now = new Date()): void {
    if (text === null) return;
    this.box.setItem(BACKUP + now.toISOString(), text);
    const all = keys(this.box, BACKUP);
    // The oldest one is kept for good, the rest are the most recent.
    for (const k of all.slice(1, Math.max(1, all.length - KEEP_BACKUPS + 1))) this.box.removeItem(k);
  }

  /** The other farms, the one played last first. */
  farms(): Kept[] {
    return keys(this.box, FARM).map((id): Kept => {
      const text = this.box.getItem(id)!;
      try {
        const { state, file } = decode(text);
        return { id, savedAt: file.savedAt, state };
      } catch { return { id, savedAt: id.slice(FARM.length), state: null }; }
    }).reverse();
  }

  get isFull(): boolean { return keys(this.box, FARM).length >= MAX_KEPT; }

  /** Puts the farm that is played on the shelf and begins with a new one. Throws, with nothing changed, when there is no room. */
  startNew(playing: GameState, fresh: GameState, now = new Date()): void {
    if (this.isFull && !isUntouched(playing)) throw new Error('No room for more farms');
    this.change(playing, encode(fresh, this.app, now), now);
  }

  /** Changes places between the farm that is played and one from the shelf. Throws, with nothing changed, when it can not be done. */
  open(id: string, playing: GameState, now = new Date()): void {
    const text = id.startsWith(FARM) ? this.box.getItem(id) : null;
    if (text === null) throw new Error('No such farm');
    decode(text);
    // It is moved exactly as it was saved, so that load() backs it up and upgrades it like any other older save.
    this.change(playing, text, now);
    this.box.removeItem(id);
  }

  /** At every moment each farm is stored in at least one place. */
  private change(playing: GameState, next: string, now: Date): void {
    let id: string | null = null;
    if (!isUntouched(playing)) {
      id = FARM + now.toISOString();
      while (this.box.getItem(id) !== null) id += '+';
      this.box.setItem(id, encode(playing, this.app, now));
    }
    try { this.box.setItem(MAIN, next); } catch (e) {
      if (id) this.box.removeItem(id);
      throw e;
    }
    // The spare belongs to the farm that was left. It must not take the place of the new one if that is ever damaged.
    this.box.removeItem(PREV);
  }

  export(state: GameState): string { return encode(state, this.app); }

  /** Replaces the farm with one from a backup file. The current farm is backed up first. */
  import(text: string): GameState {
    const { state } = decode(text);
    this.backup();
    this.save(state);
    return state;
  }
}
