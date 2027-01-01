import { MILL, RECIPES } from '../data/balance';
import { ANIMAL_CALLS, BIRDSONG, MORNING, type SoundName } from '../data/sounds';
import { calendar, storming, type GameEvent } from '../core/rules';
import type { GameState } from '../core/state';
import type { Crew } from '../view/farmer';
import type { Neighbours, Visitor } from '../view/neighbours';
import type { Outfit } from '../view/outfit';
import type { PlayOptions } from './player';

const TILE = 24;
/** What the larger animals say. */
const CALLS: Record<string, SoundName> = { sheep: 'baa', cow: 'moo', cat: 'meow', dog: 'woof', horse: 'snort' };
/** What the sounds need to know about the picture. Places are art pixels. */
export interface Stage {
  readonly outfit: Outfit;
  readonly neighbours: Neighbours;
  center(id: number): { x: number; y: number };
  /** Where the animals are. */
  flock(): { kind: string; young: boolean; x: number; y: number }[];
  /** On the screen, from 0 to 1. Outside the picture it is less or more. */
  onScreen(x: number, y: number): { x: number; y: number };
}
export interface Speaker { readonly ready: boolean; play(name: SoundName, o?: PlayOptions): void }

/** Decides what can be heard on the farm. Nothing here changes the game or is saved. */
export class FarmSounds {
  private wait = { bird: 1.5, wind: 20, cluck: 5, peep: 4, crow: 4, hammer: 1, creak: 2, crackle: 2, baa: 9, moo: 14 };
  private girls: { x: number; y: number; way: number; pets: boolean }[] = [];
  private beat = 0;
  private rung = new WeakSet<Visitor>();

  constructor(private out: Speaker, private g: GameState, private stage: Stage, private crew: Crew, private dice: () => number = Math.random) {
    this.wait.crow = this.between(MORNING);
  }

  private between([a, b]: readonly [number, number]) { return a + this.dice() * (b - a); }
  private one<T>(from: readonly T[]): T { return from[Math.min(from.length - 1, Math.floor(this.dice() * from.length))]; }

  /** A sound from a place on the farm: softer near the edge of the screen, silent far outside it. */
  at(name: SoundName, x: number, y: number, o: PlayOptions = {}): void {
    const p = this.stage.onScreen(x, y), dx = Math.abs(p.x - 0.5) * 2, dy = Math.abs(p.y - 0.5) * 2, off = Math.max(dx, dy);
    const near = off < 1 ? 1 - 0.35 * off : Math.max(0, 0.65 * (2 - off));
    this.out.play(name, { ...o, loud: (o.loud ?? 1) * near, pan: (p.x - 0.5) * 1.2 });
  }
  /** No two cows sound the same, and calves have a lighter voice. */
  private voice(kind: string, young: boolean) { return kind === 'cow' ? (young ? 1.4 : 0.92 + this.dice() * 0.14) : young ? 1.35 : 1; }
  /** A hen, a sheep, a cow or the horse says hello. */
  cluck(kind: string, x: number, y: number): void { const name = kind === 'horse' ? 'neigh' : CALLS[kind]; this.at(name ?? 'cluck', x, y, name && { rate: this.voice(kind, false) }); }
  /** The animal that is being stroked, close by. */
  stroked(kind: string, young: boolean): void { const name = CALLS[kind]; if (name) this.out.play(name, { rate: this.voice(kind, young) }); else this.out.play(young ? 'peep' : 'cluck'); }
  /** The horse is asked to go. */
  sent(): void { const { x, y } = this.stage.outfit.horse; this.at(this.dice() < 0.4 ? 'neigh' : 'snort', x, y); }

  heard(events: GameEvent[]): void {
    let golden = false;
    for (const e of events) {
      if (!('thing' in e)) { if (e.type === 'season') this.wait.crow = this.between(MORNING); else if (e.type === 'hatched') this.wait.peep = 0; else if (e.type === 'lambs') this.wait.baa = 0; else if (e.type === 'calves') this.wait.moo = 0; continue; }
      const { x, y } = this.stage.center(e.thing), at = (name: SoundName, o?: PlayOptions) => this.at(name, x, y, o);
      if (e.type === 'gain') at(e.good === 'egg' ? 'cackle' : e.good === 'milk' ? 'water' : e.good === MILL.to || RECIPES[e.good] ? 'sack' : 'cut', e.machine && { loud: 0.45 });
      else if (e.type === 'watered') at('water');
      else if (e.type === 'sown') at('sow');
      else if (e.type === 'fed') at('sow', { loud: e.machine ? 0.45 : 0.7 });
      else if (e.type === 'milling') { at('sow', { later: 0.3 }); this.wait.creak = 1.5; }
      else if (e.type === 'baking') { at('sow', { later: 0.3 }); this.wait.crackle = 1.2; }
      else if (e.type === 'ate') at('cluck', { later: 0.8, loud: 0.7 });
      // A small ring after the cackle, once also when several hens have a golden egg.
      else if (e.type === 'golden') { if (!golden) at('coin', { later: 0.7, loud: 0.7 }); golden = true; }
      else if (e.type === 'coins') at('coin');
      else if (e.type === 'bought') at('coin', { loud: 0.45 });
      else if (e.type === 'built' || e.type === 'mended' || e.type === 'boarded') this.knock(x, y);
      else if (e.type === 'loose') { at('hammer', { loud: 0.6 }); at('cackle', { later: 0.4 }); }
      else if (e.type === 'ladybirds') at('sow', { loud: 0.5 });
    }
  }
  private knock(x: number, y: number) { for (let i = 0; i < 3; i++) this.at('hammer', x, y, { later: i * 0.34, loud: 1 - i * 0.12 }); }

  update(dt: number): void {
    // What passes in silence is not made up for afterwards.
    if (!this.out.ready) { this.watch(dt, false); return; }
    this.nature(dt);
    this.animals(dt);
    this.machines(dt);
    this.watch(dt, true);
  }

  private nature(dt: number) {
    const now = BIRDSONG[calendar(this.g).season];
    if ((this.wait.bird -= dt) < 0) {
      this.wait.bird = this.between(now.every);
      // They sit in the trees all round, some near and some far away.
      this.out.play('bird', { take: this.one(now.birds), loud: now.loud * (0.45 + this.dice() * 0.55), pan: this.dice() * 1.6 - 0.8 });
    }
    // The last long wait of the winter must not reach into the spring.
    this.wait.bird = Math.min(this.wait.bird, now.every[1]);
    if (storming(this.g)) { if ((this.wait.wind -= dt) < 0 || this.wait.wind > 5) { this.wait.wind = 2 + this.dice() * 2; this.out.play('gust', { loud: 2, pan: this.dice() - 0.5 }); } return; }
    if (now.wind && (this.wait.wind -= dt) < 0) { this.wait.wind = this.between(now.wind); this.out.play('gust', { pan: this.dice() - 0.5 }); }
  }

  private animals(dt: number) {
    const flock = this.stage.flock();
    const call = (name: 'cluck' | 'peep' | 'crow' | 'baa' | 'moo', who: typeof flock) => {
      if (!who.length || (this.wait[name] -= dt) > 0) return;
      this.wait[name] = this.between(ANIMAL_CALLS[name]);
      const a = this.one(who);
      this.at(name, a.x, a.y, { loud: name !== 'peep' && name !== 'crow' ? 0.7 : 1, ...(CALLS[a.kind] && { rate: this.voice(a.kind, a.young) }) });
    };
    call('cluck', flock.filter((a) => a.kind === 'hen' && !a.young));
    call('peep', flock.filter((a) => a.kind === 'hen' && a.young));
    call('crow', flock.filter((a) => a.kind === 'cock'));
    call('baa', flock.filter((a) => a.kind === 'sheep' || a.kind === 'ram'));
    call('moo', flock.filter((a) => a.kind === 'cow'));
    const sites = this.g.things.filter((t) => t.building);
    if (sites.length && (this.wait.hammer -= dt) < 0) {
      this.wait.hammer = this.between(ANIMAL_CALLS.hammer);
      const p = this.stage.center(this.one(sites).id);
      this.knock(p.x, p.y);
    }
  }

  /** The mill creaks softly while it grinds, and the fire crackles while the oven bakes. */
  private machines(dt: number) {
    const hum = (name: 'creak' | 'crackle', t?: { id: number }) => {
      if (!t || (this.wait[name] -= dt) > 0) return;
      this.wait[name] = this.between(ANIMAL_CALLS[name]);
      const p = this.stage.center(t.id);
      this.at(name, p.x, p.y);
    };
    hum('creak', this.g.things.find((q) => q.mill?.wheat));
    hum('crackle', this.g.things.find((q) => q.oven?.dough));
  }

  /** Feet, hooves, the cat and the bicycle: these follow what can be seen. */
  private watch(dt: number, loud: boolean) {
    const ground = calendar(this.g).season === 'winter' ? 'snow' : 'grass';
    this.crew.girls.forEach((q, i) => {
      const was = (this.girls[i] ??= { x: q.x, y: q.y, way: 0, pets: false }), way = Math.hypot(q.x - was.x, q.y - was.y), x = (q.x + 0.5) * TILE, y = (q.y + 0.8) * TILE;
      was.x = q.x; was.y = q.y;
      const pets = q.action === 'pet';
      if (loud && pets && !was.pets && this.dice() < 0.6) this.at(CALLS[q.strokes?.kind ?? ''] ?? 'meow', x, y, { later: 0.8 });
      was.pets = pets;
      // On the cart she does not walk.
      if (!q.path.length || dt <= 0) { was.way = 0; return; }
      const speed = way / dt;
      was.way += way;
      // Long steps when she hurries, short ones when she strolls.
      if (was.way < 0.5 + speed * 0.16) return;
      was.way = 0;
      if (loud) this.at(ground, x, y, { loud: speed > 3 ? 1 : 0.4 });
    });

    const o = this.stage.outfit;
    const beat = Math.floor(o.stride * (o.speed > 80 ? 2 : 4));
    if (beat !== this.beat && o.speed > 8 && loud) this.at('hoof', o.horse.x, o.horse.y, { loud: ground === 'snow' ? 0.4 : 0.8 });
    this.beat = beat;

    for (const v of this.stage.neighbours.all) if (v.bike && v.stage === 'come' && v.far < 5 && !this.rung.has(v)) {
      this.rung.add(v);
      if (loud) this.at('bell', (v.x + 0.5) * TILE, v.y * TILE);
    }
  }
}
