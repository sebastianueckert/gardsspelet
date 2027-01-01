import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BIRDSONG, SOUNDS, type SoundName } from '../src/data/sounds';
import { SEASON_SECONDS } from '../src/data/balance';
import { newAnimal, type GameState } from '../src/core/state';
import { FarmSounds, type Stage } from '../src/sound/farm';
import { Player, type PlayOptions } from '../src/sound/player';
import { Crew } from '../src/view/farmer';
import { settled } from './helpers';

const files = readdirSync('public/sounds').filter((f) => f.endsWith('.mp3')).map((f) => f.slice(0, -4));
const wanted = Object.entries(SOUNDS).flatMap(([name, s]) => Array.from({ length: s.count }, (_, i) => `${name}.${i + 1}`));

describe('the sound files', () => {
  it('are exactly those the game plays', () => { expect([...files].sort()).toEqual([...wanted].sort()); });
  it('all have their maker in the credits', () => {
    const named = new Set<string>();
    for (const [, name, a, b] of readFileSync('public/sounds/CREDITS.txt', 'utf8').matchAll(/\b([a-z]+)\.(\d)(?:-(\d))?/g))
      for (let i = +a; i <= +(b ?? a); i++) named.add(`${name}.${i}`);
    expect(files.filter((f) => !named.has(f))).toEqual([]);
  });
  it('are part of the installed game', () => { expect(readFileSync('vite.config.ts', 'utf8')).toMatch(/globPatterns.*mp3/); expect(existsSync('public/sounds/CREDITS.txt')).toBe(true); });
});

function farm(change: (g: GameState) => void = () => {}, ready = true) {
  const g = settled(); change(g);
  const heard: { name: SoundName; o: PlayOptions; at: number }[] = [];
  const crew = new Crew(g, () => null, () => {}, () => {}, () => 0.5);
  let time = 0;
  const outfit = { horse: { x: 0, y: 0, a: 0 }, stride: 0, speed: 0 };
  const stage = {
    outfit, neighbours: { all: [] as unknown[] }, center: () => ({ x: 50, y: 50 }),
    flock: () => g.animals.map((a) => ({ kind: a.kind, young: a.grow !== null, x: 50, y: 50 })), onScreen: (x: number, y: number) => ({ x: x / 100, y: y / 100 }),
  };
  const out = { ready, play(name: SoundName, o: PlayOptions = {}) { heard.push({ name, o, at: time }); } };
  const sounds = new FarmSounds(out, g, stage as unknown as Stage, crew);
  const run = (seconds: number) => { for (let t = 0; t < seconds; t += 0.05) { time += 0.05; sounds.update(0.05); } };
  return { g, crew, heard, sounds, run, outfit, stage, out, count: (n: SoundName) => heard.filter((q) => q.name === n).length };
}

describe('what can be heard', () => {
  it('birds sing most in spring and hardly at all in winter', () => {
    const songs = [0, 1, 2, 3].map((s) => { const f = farm((g) => { g.time = s * SEASON_SECONDS + 1; }); f.run(600); return f.count('bird'); });
    expect(songs[0]).toBeGreaterThan(songs[1]);
    expect(songs[1]).toBeGreaterThan(songs[2]);
    expect(songs[2]).toBeGreaterThan(songs[3]);
    expect(songs[3]).toBeGreaterThan(0);
    expect(BIRDSONG.winter.wind).not.toBeNull();
  });
  it('ten hens cluck no more often than one', () => {
    const flock = (n: number) => { const f = farm((g) => { for (let i = 0; i < n; i++) g.animals.push(newAnimal(100 + i, 'hen', 'white')); }); f.run(600); return f.count('cluck'); };
    expect(flock(0)).toBe(0);
    for (const n of [1, 10]) { expect(flock(n)).toBeGreaterThanOrEqual(33); expect(flock(n)).toBeLessThanOrEqual(76); }
  });
  it('the cock greets the morning and every new season', () => {
    const f = farm((g) => { g.animals.push(newAnimal(100, 'cock', 'cock')); });
    f.run(8);
    expect(f.count('crow')).toBe(1);
    f.sounds.heard([{ type: 'season', season: 'summer', year: 1 }]);
    f.run(8);
    expect(f.count('crow')).toBe(2);
    f.run(200);
    expect(f.count('crow')).toBe(2);
  });
  it('footsteps follow the girls, and snow sounds different', () => {
    for (const [time, ground] of [[1, 'grass'], [3 * SEASON_SECONDS + 1, 'snow']] as const) {
      const f = farm((g) => { g.time = time; }), q = f.crew.girls[0];
      f.run(1);
      expect(f.count(ground)).toBe(0);
      q.path = [{ x: 99, y: 99 }];
      for (let i = 0; i < 20; i++) { q.x += 0.35; f.sounds.update(0.05); }
      expect(f.count(ground)).toBeGreaterThanOrEqual(3);
      expect(f.count(ground)).toBeLessThanOrEqual(6);
    }
  });
  it('work and coins have their own sounds', () => {
    const f = farm();
    f.sounds.heard([
      { type: 'watered', thing: 1 }, { type: 'sown', thing: 1, crop: 'wheat', seed: 'own', drill: false }, { type: 'gain', good: 'wheat', amount: 1, thing: 1 },
      { type: 'gain', good: 'egg', amount: 1, thing: 1 }, { type: 'coins', amount: 5, thing: 1 }, { type: 'hungry' }]);
    expect(f.heard.map((q) => q.name)).toEqual(['water', 'sow', 'cut', 'cackle', 'coin']);
  });
  it('things far outside the picture are silent', () => {
    const f = farm();
    f.sounds.cluck('hen', 50, 50); f.sounds.cluck('hen', 120, 50); f.sounds.cluck('hen', 300, 50);
    const [near, edge, far] = f.heard.map((q) => q.o.loud!);
    expect(near).toBeGreaterThan(edge); expect(edge).toBeGreaterThan(0); expect(far).toBe(0);
  });
  it('nothing is saved up while the sound is off', () => {
    const f = farm((g) => { g.animals.push(newAnimal(100, 'hen', 'white')); }, false);
    f.run(300);
    expect(f.heard).toEqual([]);
    f.out.ready = true;
    f.sounds.update(0.05);
    expect(f.heard.length).toBeLessThanOrEqual(1);
  });
});

describe('the player', () => {
  const started: unknown[] = [];
  class Fake {
    state = 'suspended'; currentTime = 1; destination = {};
    async resume() { this.state = 'running'; }
    async suspend() { this.state = 'suspended'; }
    async decodeAudioData() { return {}; }
    private node() { const n = { connect: (q: unknown) => q, disconnect() {}, gain: { value: 0, cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime(v: number) { this.value = v; } }, pan: { value: 0 }, playbackRate: { value: 1 }, start: () => started.push(n) }; return n; }
    createBufferSource() { return this.node(); } createGain() { return this.node(); } createStereoPanner() { return this.node(); }
  }
  const box = () => { const m = new Map<string, string>(); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };
  const settle = () => new Promise((ok) => setTimeout(ok, 0));
  let made: Fake[];
  const player = (b: Pick<Storage, 'getItem' | 'setItem'>, get = async () => new ArrayBuffer(1)) => new Player(b, () => { const c = new Fake(); made.push(c); return c as unknown as AudioContext; }, get);
  beforeEach(() => { made = []; started.length = 0; vi.stubGlobal('document', { hidden: false }); });

  it('is silent until the first tap', async () => {
    const p = player(box());
    p.play('cluck');
    expect(made.length).toBe(0);
    p.wake(); await settle();
    p.play('cluck');
    expect(started.length).toBe(1);
  });
  it('fades out in a pause, stays silent whatever is tapped, and comes back', async () => {
    vi.useFakeTimers();
    try {
      const p = player(box());
      p.wake(); await vi.advanceTimersByTimeAsync(0);
      const all = p.out as GainNode;
      p.hush(true);
      expect(all.gain.value).toBe(0);
      p.play('cluck');
      expect(started.length).toBe(0);
      expect(made[0].state).toBe('running');
      await vi.advanceTimersByTimeAsync(1000);
      expect(made[0].state).toBe('suspended');
      p.wake(); await vi.advanceTimersByTimeAsync(0);
      expect(made[0].state).toBe('suspended');
      p.hush(false); await vi.advanceTimersByTimeAsync(1000);
      expect(all.gain.value).toBe(1);
      expect(p.ready).toBe(true);
      p.hush(true); p.hush(false); await vi.advanceTimersByTimeAsync(1000);
      expect(p.ready).toBe(true);
    } finally { vi.useRealTimers(); }
  });
  it('remembers that it was muted, and touches nothing else', async () => {
    const b = box(), p = player(b);
    p.wake(); await settle();
    p.muted = true;
    expect(made[0].state).toBe('suspended');
    p.play('cluck');
    expect(started.length).toBe(0);
    expect([...b.m.keys()]).toEqual(['lpa.muted']);
    const next = player(b);
    expect(next.muted).toBe(true);
    next.wake();
    expect(made.length).toBe(1);
    next.muted = false; await settle();
    expect(next.ready).toBe(true);
    expect(player(b).muted).toBe(false);
  });
  it('stays asleep in the background', () => {
    vi.stubGlobal('document', { hidden: true });
    const p = player(box());
    p.wake();
    expect(made.length).toBe(0);
  });
  it('does without a full storage and missing files', async () => {
    const p = player({ getItem() { throw new Error(); }, setItem() { throw new Error(); } }, async () => { throw new Error('404'); });
    p.muted = true; p.muted = false; await settle();
    p.play('cluck');
    expect(started.length).toBe(0);
  });
});
