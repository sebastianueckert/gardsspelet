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

const MAIN = 'lpa.save', PREV = 'lpa.save.prev', BACKUP = 'lpa.backup.', BROKEN = 'lpa.broken.';
const KEEP_BACKUPS = 10;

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

  export(state: GameState): string { return encode(state, this.app); }

  /** Replaces the farm with one from a backup file. The current farm is backed up first. */
  import(text: string): GameState {
    const { state } = decode(text);
    this.backup();
    this.save(state);
    return state;
  }
}
