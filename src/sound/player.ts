import { SOUNDS, type SoundName } from '../data/sounds';

/** Not a part of the farm, so it stands beside the save and is not in the backup file. */
const MUTED = 'lpa.muted';
/** How loud everything is together. */
const VOLUME = 1.9;
/** Two of the same sound at the same moment only get loud. */
const CLOSEST = 0.07, MOST = 14;

export interface PlayOptions { loud?: number; /** -1 left, 1 right */ pan?: number; /** seconds */ later?: number; /** This recording and no other. */ take?: number; /** Above 1 is higher, like a small animal. */ rate?: number }

/** Plays the recordings. Browsers allow no sound before the first tap, so nothing is loaded until wake(). */
export class Player {
  private ctx: AudioContext | null = null;
  private takes = new Map<string, AudioBuffer>();
  private asked = new Set<string>();
  private lastTake = new Map<string, number>();
  private lastTime = new Map<string, number>();
  private playing = 0;
  private off: boolean;

  constructor(private box: Pick<Storage, 'getItem' | 'setItem'>, private make: () => AudioContext = () => new AudioContext(),
    private get: (file: string) => Promise<ArrayBuffer> = async (file) => {
      const r = await fetch(`${import.meta.env.BASE_URL}sounds/${file}`);
      if (!r.ok) throw new Error(`${file}: ${r.status}`);
      return r.arrayBuffer();
    }) {
    let saved: string | null = null;
    try { saved = box.getItem(MUTED); } catch { /* plays with sound */ }
    this.off = saved === '1';
  }

  get muted() { return this.off; }
  set muted(off: boolean) {
    this.off = off;
    try { this.box.setItem(MUTED, off ? '1' : '0'); } catch { /* The choice only lasts until the game is closed. */ }
    if (off) this.sleep(); else this.wake();
  }
  get audio() { return this.ctx; }
  get ready() { return !this.off && this.ctx?.state === 'running'; }

  /** Call it from a tap, or when the game comes back to the front. */
  wake(): void {
    if (this.off || document.hidden) return;
    try {
      this.ctx ??= this.make();
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
      this.load();
    } catch (e) { console.warn('No sound', e); }
  }
  /** Silence at once, also for what is playing. */
  sleep(): void { this.ctx?.suspend().catch(() => {}); }

  private load(): void {
    for (const name in SOUNDS) for (let i = 1; i <= SOUNDS[name as SoundName].count; i++) {
      const id = `${name}.${i}`;
      if (this.asked.has(id)) continue;
      this.asked.add(id);
      // A sound that is missing stays silent, and the next tap tries again.
      this.get(`${id}.mp3`).then((data) => this.ctx!.decodeAudioData(data)).then((b) => { this.takes.set(id, b); }, () => { this.asked.delete(id); });
    }
  }

  play(name: SoundName, { loud = 1, pan = 0, later = 0, take, rate = 1 }: PlayOptions = {}): void {
    if (!this.ready || loud < 0.03 || this.playing >= MOST) return;
    const ctx = this.ctx!, at = ctx.currentTime + later, { count } = SOUNDS[name];
    if (Math.abs(at - (this.lastTime.get(name) ?? -1)) < CLOSEST) return;
    // Never the same recording twice in a row.
    const before = this.lastTake.get(name) ?? 0;
    const n = take ?? (before && count > 1 ? ((before + Math.floor(Math.random() * (count - 1))) % count) + 1 : 1 + Math.floor(Math.random() * count));
    const buffer = this.takes.get(`${name}.${n}`);
    if (!buffer) return;
    this.lastTake.set(name, n);
    this.lastTime.set(name, at);
    const source = ctx.createBufferSource(), gain = ctx.createGain(), side = ctx.createStereoPanner();
    source.buffer = buffer;
    // A little higher or lower, louder or softer each time.
    source.playbackRate.value = rate * (0.95 + Math.random() * 0.1);
    gain.gain.value = VOLUME * SOUNDS[name].loud * loud * (0.85 + Math.random() * 0.15);
    side.pan.value = Math.max(-1, Math.min(1, pan));
    source.connect(gain).connect(side).connect(ctx.destination);
    this.playing++;
    source.onended = () => { this.playing--; side.disconnect(); };
    source.start(at);
  }
}
