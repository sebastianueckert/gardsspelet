import { MUSIC, MUSIC_LOUD, MUSIC_PAUSE, MUSIC_START } from '../data/sounds';

/** '0' = no music. Beside the save, like the mute button. */
const KEY = 'lpa.music';
const FADE = 1.2;

/** What the music needs from the player: its clock, and whether anything may be heard now. */
export interface Room { readonly ready: boolean; readonly audio: AudioContext | null; readonly out: AudioNode | null }

/**
 * Calm pieces that take turns, with a pause between them. A piece is some tens of megabytes when it is unpacked,
 * so only the one that plays is kept. When the player sleeps, the piece waits and goes on from the same place.
 */
export class Music {
  private off = false;
  private wait = MUSIC_START;
  private next: number;
  private loading = false;
  private now: { source: AudioBufferSourceNode; gain: GainNode } | null = null;

  constructor(private room: Room, private box: Pick<Storage, 'getItem' | 'setItem'>, private dice: () => number = Math.random,
    private get: (file: string) => Promise<ArrayBuffer> = async (file) => {
      const r = await fetch(`${import.meta.env.BASE_URL}music/${file}`);
      if (!r.ok) throw new Error(`${file}: ${r.status}`);
      return r.arrayBuffer();
    }) {
    try { this.off = box.getItem(KEY) === '0'; } catch { /* plays */ }
    this.next = Math.min(MUSIC.length - 1, Math.floor(dice() * MUSIC.length));
  }

  get on() { return !this.off; }
  set on(on: boolean) {
    this.off = !on;
    try { this.box.setItem(KEY, on ? '1' : '0'); } catch { /* The choice only lasts until the game is closed. */ }
    if (on) this.wait = 0.5; else this.stop();
  }

  update(dt: number): void {
    if (this.off || this.now || this.loading || !this.room.ready || (this.wait -= dt) > 0) return;
    void this.start();
  }

  private async start() {
    this.loading = true;
    const ctx = this.room.audio!, id = MUSIC[this.next];
    try {
      const buffer = await ctx.decodeAudioData(await this.get(`${id}.mp3`));
      if (this.off) return;
      const source = ctx.createBufferSource(), gain = ctx.createGain(), now = { source, gain };
      source.buffer = buffer;
      gain.gain.value = MUSIC_LOUD;
      source.connect(gain).connect(this.room.out!);
      source.onended = () => { gain.disconnect(); if (this.now === now) { this.now = null; this.wait = this.pause(); } };
      source.start();
      this.now = now;
      this.next = (this.next + 1) % MUSIC.length;
    } catch { this.wait = MUSIC_PAUSE[0]; /* Without the file there is only the farm. */ }
    finally { this.loading = false; }
  }
  private pause() { return MUSIC_PAUSE[0] + this.dice() * (MUSIC_PAUSE[1] - MUSIC_PAUSE[0]); }

  private stop() {
    if (!this.now) return;
    const { source, gain } = this.now, t = this.room.audio!.currentTime;
    this.now = null;
    gain.gain.setValueAtTime(gain.gain.value, t);
    gain.gain.linearRampToValueAtTime(0, t + FADE);
    source.stop(t + FADE);
  }
}
