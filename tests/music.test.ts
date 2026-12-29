import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MUSIC, MUSIC_PAUSE, MUSIC_START } from '../src/data/sounds';
import { Music } from '../src/sound/music';

const settle = () => new Promise((ok) => setTimeout(ok, 0));
function setUp(saved?: string, get = async (_: string) => new ArrayBuffer(1)) {
  const asked: string[] = [], sources: any[] = [], kept = new Map<string, string>(saved ? [['lpa.music', saved]] : []);
  const node = () => ({ connect: (q: unknown) => q, disconnect() {}, gain: { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {} }, start() {}, stopped: false, stop() { this.stopped = true; }, onended: () => {} });
  const audio = { currentTime: 0, destination: {}, decodeAudioData: async () => ({}), createGain: node, createBufferSource() { const n = node(); sources.push(n); return n; } };
  const room = { ready: true, audio: audio as unknown as AudioContext, out: {} as AudioNode };
  const music = new Music(room, { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, v); } }, () => 0, (f) => { asked.push(f); return get(f); });
  const run = async (seconds: number) => { for (let t = 0; t < seconds; t += 0.5) { music.update(0.5); await settle(); } };
  return { music, room, asked, sources, kept, run };
}

describe('the background music', () => {
  it('has its files and credits', () => {
    expect(readdirSync('public/music').sort()).toEqual(MUSIC.map((m) => `${m}.mp3`).sort());
    for (const m of MUSIC) expect(readFileSync('public/sounds/CREDITS.txt', 'utf8')).toContain(`music/${m}`);
  });
  it('plays one piece at a time, with a pause before the next', async () => {
    const f = setUp();
    await f.run(MUSIC_START + 60);
    expect(f.asked).toEqual([`${MUSIC[0]}.mp3`]);
    f.sources[0].onended();
    await f.run(MUSIC_PAUSE[0] - 2);
    expect(f.asked.length).toBe(1);
    await f.run(4);
    expect(f.asked[1]).toBe(`${MUSIC[1 % MUSIC.length]}.mp3`);
  });
  it('waits while the sound is off', async () => {
    const f = setUp(); f.room.ready = false;
    await f.run(60);
    expect(f.asked).toEqual([]);
  });
  it('can be switched off on its own, and stays off', async () => {
    const f = setUp();
    await f.run(MUSIC_START + 2);
    f.music.on = false;
    expect(f.sources[0].stopped).toBe(true);
    await f.run(120);
    expect(f.asked.length).toBe(1);
    expect([...f.kept]).toEqual([['lpa.music', '0']]);
    const next = setUp('0');
    await next.run(60);
    expect(next.asked).toEqual([]);
    next.music.on = true;
    await next.run(3);
    expect(next.asked.length).toBe(1);
  });
  it('does without a missing file', async () => {
    const f = setUp(undefined, async () => { throw new Error('404'); });
    await f.run(MUSIC_START + 3);
    expect(f.sources).toEqual([]);
    await f.run(MUSIC_PAUSE[0] + 2);
    expect(f.asked.length).toBe(2);
  });
});
