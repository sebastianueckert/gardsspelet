import { CART_SECONDS, isPet, MAX_TRUST } from '../data/balance';
import { findPath, isOpen, sizeOf, thingAt, workSpots, type Point } from '../core/grid';
import { grantWish, hasDrill, hearts, jobAt, packWish, replaceCrop, toReplace, workAt, type GameEvent } from '../core/rules';
import type { Animal, FarmerState, GameState, Thing } from '../core/state';

// Calm enough to watch. New taps wait in line meanwhile, and a big farm still keeps up: see "a big farm" in tests/girls.test.ts.
const SPEED = 4.7; // squares per second
const LONGEST_WALK = 4; // seconds, so that she only hurries when it is far
/** To the cart while the market is open. She should be there before the girls have chosen what to sell. */
const TO_CART = 1.8;
const STROLL = 1.7; // squares per second when there is nothing to do
const WORK_SECONDS: Record<string, number> = { sow: 0.7, water: 0.7, harvest: 0.9, collect: 1.2, feed: 1.4, shear: 2.8, milk: 2.8, stock: 1.8, ladybirds: 1, mend: 4, give: 2.4 };
/** Seconds after "send" when the driver has to sit on the cart. */
const ON_BOARD = 0.9;
/** Where they stroll: between the house and the road, out of the way of the horse and the cart. */
const YARD = { x0: 7, y0: 8, x1: 25, y1: 14 };

export type Facing = 'down' | 'up' | 'left' | 'right';
/** `give`: hands over what a neighbour has wished for. */
export type Job = NonNullable<ReturnType<typeof jobAt>> | 'give';
/** The neighbours, for a girl who brings one of them a wish. See neighbours.ts. */
export interface Host {
  /** Somebody sets out to fetch the wish, if nobody has yet. Where the girl stands then and looks, or null when there is no place to meet. */
  meet(stall: Thing): { at: Point; facing: Facing } | null;
  /** Nobody is still on the way. */
  arrived(stall: number): boolean;
  thank(stall: number): void;
}
/** One tap, or everything under one stroke of the finger: one kind of work, and the same girl does all of it. */
export interface Task { ids: number[]; job: Job; who?: Girl; /** The seed that was chosen when the finger landed. */ seed: string | null; /** Only for sowing: what still grows there makes room for the crop that was chosen. */ replace?: true; /** The most she puts in there, if a button has said so. */ most?: number }

const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Follows a path over the squares. */
class Walker {
  facing: Facing = 'down';
  action = 'idle';
  path: Point[] = [];
  protected speed = SPEED;
  /** x, y: where the feet are, in squares. */
  constructor(public x: number, public y: number) {}

  /** Moves on. True when the end of the path was reached just now. */
  protected walk(dt: number, reached: (p: Point) => void = () => {}): boolean {
    let step = this.speed * dt;
    while (step > 0 && this.path.length) {
      const p = this.path[0], dx = p.x - this.x, dy = p.y - this.y, d = Math.hypot(dx, dy);
      if (d > 0.01) this.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
      if (d <= step) {
        this.x = p.x; this.y = p.y; step -= d;
        this.path.shift();
        reached(p);
        if (!this.path.length) return true;
      } else { this.x += (dx / d) * step; this.y += (dy / d) * step; step = 0; }
    }
    return false;
  }
}

/** One of the two girls: walks to the things of her task in order and does the work there. */
export class Girl extends Walker {
  task: Task | null = null;
  /** The cat or the dog, while her action is `pet`. */
  strokes: Pet | null = null;
  /** Seconds until she finds herself something else to do. */
  rest = 1;
  private working = 0;
  private then: (() => void) | null = null;

  /** `at` is the square that is saved. */
  constructor(private crew: Crew, readonly at: FarmerState) { super(at.x, at.y); }

  get look() { return this.at.look; }
  /** How much of the work at this thing is done, from 0 to 1, or null when she is not working. */
  get progress(): number | null { return this.working > 0 ? 1 - this.working / WORK_SECONDS[this.action] : null; }
  /** How long the work takes that she is doing. */
  get seconds(): number { return WORK_SECONDS[this.action] ?? 0; }
  /** The square where she stands or is going to stand. */
  get end(): Point { return this.path[this.path.length - 1] ?? this.at; }

  /** Walks to the nearest of these squares. `seconds` is the longest it may take. */
  go(goals: Point[], then: () => void, seconds = LONGEST_WALK, pace = SPEED): boolean {
    const path = findPath(this.crew.g.things, this.at, goals);
    if (!path) return false;
    if (far(this, this.at) > 1.5) path.unshift({ x: this.at.x, y: this.at.y });
    let len = 0, from: Point = this;
    for (const p of path) { len += far(p, from); from = p; }
    this.path = path;
    this.speed = Math.max(pace, len / seconds);
    this.then = then;
    if (path.length) this.action = 'walk'; else this.arrive();
    return true;
  }
  private arrive() { const then = this.then; this.then = null; this.action = 'idle'; then?.(); }

  /** Goes on with the task, or finds the way again after the farm has changed. */
  start(): void {
    this.working = 0;
    while (this.task?.ids.length) {
      const t = this.crew.thing(this.task.ids[0]);
      if (t && this.crew.job(t, this.task)) {
        // The girls do not stand on the same square, unless there is no other.
        const all = workSpots(t), other = this.crew.girls.find((q) => q !== this)!.end;
        // The stall, the mill, the oven and the manger are filled from the front, where one can see it.
        const front = all.slice(0, sizeOf(t.kind, t.level).w), spots = (t.damaged || t.loose || t.shop || t.mill || t.oven || t.manger) && findPath(this.crew.g.things, this.at, front) ? front : all;
        const work = () => this.work();
        if (this.task.job === 'give') {
          // The wish is hers to bring, so if there is no way or no place to meet, it is handed over from where she is.
          const meet = this.crew.host?.meet(t);
          if (!(meet && this.go([meet.at], work)) && !this.go(spots, work)) this.work();
          if (this.path.length) this.action = 'carry';
          return;
        }
        if (this.go(spots.filter((p) => far(p, other) > 0.5), work) || this.go(spots, work)) {
          // Goods for the stall, wheat for the mill and flour for the oven are carried in a basket.
          if ((t.shop || t.mill || t.oven) && this.path.length) this.action = 'carry';
          return;
        }
        this.crew.noWay();
      }
      this.task.ids.shift();
    }
    this.stop();
  }
  /** Lets go of everything. */
  stop(): void {
    this.task = null; this.path = []; this.then = null; this.working = 0;
    this.action = 'idle'; this.rest = 1.5 + this.crew.dice() * 2;
  }
  rethink(): void {
    if (this.working > 0) return;
    if (this.task) this.start(); else this.stop();
  }

  lookAt(t: Thing): void {
    const { x, y } = this.at, on = (dx: number, dy: number) => thingAt(this.crew.g, x + dx, y + dy) === t;
    this.facing = on(0, -1) ? 'up' : on(1, 0) ? 'right' : on(-1, 0) ? 'left' : 'down';
  }

  private work(): void {
    // The other girl or the rain may have been faster.
    const t = this.crew.thing(this.task!.ids[0]), job = t && this.crew.job(t, this.task!);
    if (!t || !job) return this.start();
    this.lookAt(t);
    if (job === 'give') {
      const { host } = this.crew, meet = host?.meet(t);
      if (meet && far(meet.at, this.at) < 0.5) this.facing = meet.facing;
      if (host && !host.arrived(t.id)) { this.action = 'wait'; return; }
    }
    this.action = job;
    this.working = WORK_SECONDS[job];
  }

  update(dt: number): void {
    if (this.working > 0) {
      if ((this.working -= dt) > 0) return;
      const task = this.task!, t = this.crew.thing(task.ids[0]);
      // The other girl may have done it while this one was working.
      if (t && this.crew.job(t, task) === this.action) this.crew.done(t, task);
      // A field that was still to be harvested can be sown now.
      if (!(t && task.job === 'sow' && this.action === 'harvest' && this.crew.job(t, task) === 'sow')) task.ids.shift();
      this.start();
      return;
    }
    // With the basket, until the neighbour is there.
    if (this.action === 'wait') { if (this.crew.host?.arrived(this.task!.ids[0]) !== false) this.work(); return; }
    // Something was built where she stood: the rules have already given her another square.
    if (!this.path.length && far(this, this.at) > 0.5) { this.path = [{ x: this.at.x, y: this.at.y }]; this.speed = SPEED; this.action = 'walk'; }
    if (this.walk(dt, (p) => { this.at.x = Math.round(p.x); this.at.y = Math.round(p.y); })) this.arrive();
  }
}

/** What the hearts of a pet lead to. With every heart up to there she also does what came before. */
export const RESTS_NEAR_FROM = 2, RUNS_FROM = 3, WALKS_ALONG_FROM = 4;
/** In squares and seconds: how near a girl has to come, how long a pet walks along (the last is for five hearts), and the rest before she greets again. */
const SEES = 6, ALONG = 20, ALONG_BEST = 60, GREET_REST = 45, GREETS = 2;

/** The cat or the dog. Sleeps, sits, looks for a new place, and likes to be stroked. Where she is is not saved. */
export class Pet extends Walker {
  private left = 6;
  private think = 0;
  private rest = 8;
  private mode: 'free' | 'run' | 'greet' | 'along' = 'free';
  private girl: Girl | null = null;
  constructor(private crew: Crew, readonly animal: Animal) {
    super(9, 8);
    this.action = 'sleep';
    if (animal.kind !== 'cat' || !crew.free(this)) { const p = crew.place(); this.x = p.x; this.y = p.y; this.action = 'sit'; }
  }
  get kind() { return this.animal.kind; }
  get stroked() { return this.crew.girls.some((q) => q.action === 'pet' && q.strokes === this); }

  update(dt: number): void {
    this.rest -= dt; this.left -= dt; this.think -= dt;
    const built = !this.path.length && !this.crew.free(this);
    if (this.stroked && !built) { this.mode = 'free'; this.left = Math.max(this.left, 4); return; }
    if (this.mode !== 'free' && !built) return this.company(dt);
    if (this.path.length) { if (this.walk(dt)) this.settle(); return; }
    if (!built && this.meet()) return;
    if (this.left > 0 && !built) return;
    const near = hearts(this.animal) >= RESTS_NEAR_FROM && this.crew.dice() < 0.6 ? this.crew.girls[this.crew.dice() < 0.5 ? 0 : 1].end : undefined;
    const way = this.crew.dice() < 0.4 && !built ? null : findPath(this.crew.g.things, this, [this.crew.place(near, near && 3.5)]);
    this.mode = 'free';
    if (way?.length) this.follow(way, 1.6); else if (built) { const p = this.crew.place(); this.x = p.x; this.y = p.y; } else this.settle();
  }
  /** The farm changed under her feet. */
  rethink(): void { if (this.path.length) { this.path = []; this.x = Math.round(this.x); this.y = Math.round(this.y); this.end(); } }

  private follow(way: Point[], speed: number) { this.path = way; this.speed = speed; this.action = speed > 2 && this.kind === 'dog' ? 'run' : 'walk'; }
  private settle() { this.action = this.crew.dice() < 0.5 ? 'sleep' : 'sit'; this.left = 12 + this.crew.dice() * 20; }
  private end() { this.mode = 'free'; this.girl = null; this.action = 'sit'; this.left = 5 + this.crew.dice() * 8; }

  /** A girl she knows well is near: she runs to her. One pet at a time. */
  private meet(): boolean {
    if (this.rest > 0 || hearts(this.animal) < RUNS_FROM || this.crew.pets.some((q) => q.mode !== 'free')) return false;
    const girl = this.crew.girls.filter((q) => !this.crew.rides(q) && far(q, this) < SEES).sort((a, b) => far(a, this) - far(b, this))[0];
    if (!girl || !this.goTo(girl, 2.6)) return false;
    this.girl = girl; this.mode = 'run'; this.left = 7; this.rest = GREET_REST;
    return true;
  }
  /** To a free square beside her. */
  private goTo(girl: Girl, speed: number): boolean {
    const x = Math.round(girl.x), y = Math.round(girl.y), goals: Point[] = [];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const p = { x: x + dx, y: y + dy };
      if ((dx || dy) && this.crew.free(p) && !this.crew.pets.some((q) => q !== this && far(q, p) < 1)) goals.push(p);
    }
    const way = goals.length ? findPath(this.crew.g.things, { x: Math.round(this.x), y: Math.round(this.y) }, goals) : null;
    if (!way) return false;
    if (way.length) this.follow(way, speed); else this.path = [];
    return true;
  }
  private company(dt: number): void {
    const girl = this.girl!;
    if (this.mode === 'greet') {
      if (this.left > 0) return;
      if (hearts(this.animal) < WALKS_ALONG_FROM) return this.end();
      this.mode = 'along'; this.left = hearts(this.animal) === MAX_TRUST ? ALONG_BEST : ALONG;
    }
    // She stops on a square of her own, not in the middle of a field.
    if (this.left <= 0 || this.crew.rides(girl) || far(girl, this) > 12) { if (!this.path.length || this.walk(dt)) this.end(); return; }
    const aim = this.path[this.path.length - 1] ?? this;
    if (this.think <= 0 && far(aim, girl) > 2) { this.think = 0.4; this.goTo(girl, this.mode === 'run' || far(girl, this) > 3 ? 2.6 : 1.8); }
    const there = this.path.length > 0 && this.walk(dt);
    if (this.path.length || (!there && this.mode === 'along')) return;
    this.action = 'sit';
    if (Math.abs(girl.x - this.x) > 0.2) this.facing = girl.x < this.x ? 'left' : 'right';
    if (this.mode !== 'run' || far(girl, this) > 2.2) return;
    this.mode = 'greet'; this.left = GREETS;
    this.crew.greeted(this.animal.id);
  }
}

/** The two girls together: who does what. Chance decides between those who are free. */
export class Crew {
  readonly girls: Girl[];
  /** The cat and the dog, if the girls have them. */
  pets: Pet[] = [];
  /** A pet has run up to a girl. */
  greeted: (id: number) => void = () => {};
  /** Who comes to fetch a wish. Without it a wish is handed over at once. */
  host: Host | null = null;
  private waiting: Task[] = [];
  /** The girl who takes the cart to the village, from "send" until it is back. */
  driver: Girl | null = null;
  /** She sits on the cart. */
  aboard = false;
  private helper: Girl | null = null;

  constructor(readonly g: GameState, private seed: (job: Job) => string | null, private emit: (e: GameEvent[]) => void, readonly noWay: () => void, readonly dice: () => number = Math.random) {
    this.girls = g.farmers.map((f) => new Girl(this, f));
    this.keepPets();
  }

  thing(id: number) { return this.g.things.find((t) => t.id === id); }
  /** What there is to do at a thing for this task. A stroke that harvests does not sow or water behind the other girl. */
  job(t: Thing, { job, replace }: Task): Job | null {
    if (job === 'give') return t.shop?.wish?.packed ? 'give' : null;
    if (replace && toReplace(t)) return 'sow';
    const now = jobAt(this.g, t);
    return now === job || (now === 'harvest' && (job === 'sow' || job === 'water')) ? now : null;
  }
  done(t: Thing, task: Task) {
    if (task.job === 'give') { this.emit(grantWish(this.g, t.id)); this.host?.thank(t.id); return; }
    this.emit(task.replace && toReplace(t) ? replaceCrop(this.g, t) : workAt(this.g, t, task.seed, task.most));
  }
  /** What a finger on a thing asks for. A field that waits for the harvest can already be sown: that is done right after it. */
  wish(t: Thing): Job | null {
    const all = this.queued(t.id).filter((job) => job !== 'give');
    if (!all.length) return jobAt(this.g, t);
    return t.kind === 'plot' && all.every((job) => job === 'harvest') && !hasDrill(this.g) ? 'sow' : null;
  }

  /** Everything that has been tapped and is not done yet. */
  get tasks(): Task[] { return [...this.girls.flatMap((q) => q.task ?? []), ...this.waiting]; }
  get ids(): number[] { return this.tasks.flatMap((q) => q.ids); }
  /** The jobs that wait to be done at a thing. */
  queued(id: number): Job[] { return this.tasks.filter((q) => q.ids.includes(id)).map((q) => q.job); }
  private pick<T>(from: T[]): T | undefined { return from[Math.min(from.length - 1, Math.floor(this.dice() * from.length))]; }
  private idle(q: Girl) { return !q.task && q !== this.driver; }

  /** Adds a thing to a task, or to a new one. Gives back the task, so that one stroke stays together. */
  send(id: number, task: Task | null = null, most?: number): Task | null {
    const t = this.thing(id), job = t && this.wish(t);
    if (!job || (task && task.job !== job)) return task;
    task ??= { ids: [], job, seed: this.seed(job), most };
    task.ids.push(id);
    if (!this.waiting.includes(task) && !this.girls.some((q) => q.task === task)) this.waiting.push(task);
    this.share();
    return task;
  }
  /** Packs what a neighbour has wished for, and a girl brings it to them. False when it is not all at home. */
  give(id: number): boolean {
    const packed = packWish(this.g, id);
    if (!packed.length) return false;
    this.emit(packed);
    this.bring();
    return true;
  }
  /** Every packed wish has a girl, also when the game was closed while she was on her way. It goes before other work, because somebody is waiting. */
  private bring(): void {
    for (const t of this.g.things) if (t.shop?.wish?.packed && !this.queued(t.id).includes('give')) {
      this.waiting.unshift({ ids: [t.id], job: 'give', seed: null });
      this.host?.meet(t);
      this.share();
    }
  }
  /** Another crop has been chosen for a field, see chooseNext(). A ripe one is harvested first. A girl who is on her way to harvest or sow it does that already. */
  replace(id: number): void {
    if (this.queued(id).some((job) => job === 'harvest' || job === 'sow')) return;
    this.waiting.push({ ids: [id], job: 'sow', seed: null, replace: true });
    this.share();
  }
  /** How much the girls carry to a thing, see `most`. */
  ordered(id: number): number { return this.tasks.reduce((n, q) => n + (q.ids.includes(id) ? q.most ?? 0 : 0), 0); }
  /** Another tap on the same button, before the girl has done it: she takes more along on the same trip. */
  order(id: number, most: number): void {
    const task = this.tasks.find((q) => q.ids.includes(id) && q.most !== undefined);
    if (task) task.most! += most; else this.send(id, null, most);
  }
  private share(): void {
    for (const t of [...this.waiting]) {
      // More under the same finger waits for the girl who began, unless she is on her way to the village.
      const q = this.pick(this.girls.filter((q) => this.idle(q) && (!t.who || t.who === q || t.who === this.driver)));
      if (!q) continue;
      this.waiting.splice(this.waiting.indexOf(t), 1);
      if (q === this.helper) this.helper = null;
      t.who = q; q.task = t;
      q.start();
    }
  }
  /** The farm changed under their feet: find the way again. */
  rethink(): void { for (const q of this.girls) if (q !== this.driver) q.rethink(); for (const q of this.pets) q.rethink(); }

  /** `loading` means that the market is open and there is something to send. */
  update(dt: number, loading: boolean): void {
    this.drive(loading);
    this.bring();
    this.share();
    for (const q of this.girls) {
      if (q === this.driver && this.aboard) continue;
      q.update(dt);
      if (this.idle(q) && q !== this.helper && !q.path.length && (q.rest -= dt) < 0) this.stroll(q);
    }
    this.keepPets();
    for (const q of this.pets) q.update(dt);
  }
  /** One for each pet on the farm, also when one has just been bought or sold. */
  private keepPets(): void {
    const all = this.g.animals.filter((a) => isPet(a.kind));
    this.pets = this.pets.filter((q) => all.includes(q.animal));
    for (const a of all) if (!this.pets.some((q) => q.animal === a)) this.pets.push(new Pet(this, a));
  }
  /** She sits on the cart. */
  rides(q: Girl) { return q === this.driver && this.aboard; }

  private drive(loading: boolean): void {
    const cart = this.g.things.find((t) => t.kind === 'cart');
    if (!cart) return;
    if (!this.g.cart) {
      if (this.driver) {
        // Home again: she climbs down where she got on.
        const q = this.driver;
        this.driver = null; this.aboard = false;
        q.stop(); q.x = q.at.x; q.y = q.at.y; q.facing = 'down';
      }
      if (!loading) { if (this.helper) this.helper.rest = 1; this.helper = null; }
      else if (!this.helper) {
        const q = this.helper = this.pick(this.girls.filter((q) => this.idle(q))) ?? null;
        q?.go(workSpots(cart), () => q.lookAt(cart), TO_CART);
      }
      return;
    }
    const gone = CART_SECONDS - this.g.cart.left;
    if (!this.driver) {
      // The one who helped loading, or anyone who is free, or the one with the least left to do.
      const q = this.helper ?? this.pick(this.girls.filter((q) => this.idle(q))) ?? [...this.girls].sort((a, b) => a.task!.ids.length - b.task!.ids.length)[0];
      const rest = q.task;
      this.helper = null;
      q.stop();
      this.driver = q;
      if (rest?.ids.length) { rest.who = undefined; this.waiting.unshift(rest); }
      const on = () => { this.aboard = true; };
      if (gone < ON_BOARD - 0.1) q.go(workSpots(cart), on, ON_BOARD - gone);
    }
    if (!this.aboard && gone >= ON_BOARD) {
      // Too far away, or the game was closed during the trip.
      const p = findPath(this.g.things, this.driver.at, workSpots(cart))?.pop();
      if (p) { this.driver.at.x = p.x; this.driver.at.y = p.y; }
      this.aboard = true;
    }
  }

  /** Nothing stands or grows there. */
  free(p: Point) { return isOpen(this.g.things, p) && !thingAt(this.g, Math.round(p.x), Math.round(p.y)); }
  /** Somewhere in the yard, not where the other one is. */
  place(near?: Point, within = 7): Point {
    let best: Point | null = null;
    for (let n = 0; n < 30; n++) {
      const p = { x: YARD.x0 + Math.floor(this.dice() * (YARD.x1 - YARD.x0)), y: YARD.y0 + Math.floor(this.dice() * (YARD.y1 - YARD.y0)) };
      if (!this.free(p) || [...this.girls, ...this.pets].some((q) => far(q, p) < 1.5)) continue;
      if (!near || far(near, p) < within) return p;
      best ??= p;
    }
    return best ?? { x: this.g.farmers[0].x, y: this.g.farmers[0].y };
  }

  /** Free time: she strokes the cat or the dog, watches the hens or just walks about. */
  private stroll(q: Girl): void {
    const what = this.dice(), slow = (goals: Point[], then: () => void) => q.go(goals, then, Infinity, STROLL);
    q.action = 'idle'; q.rest = 2;
    const pet = this.pick(this.pets), other = this.girls.find((o) => o !== q)!;
    if (pet && what < 0.35 && !pet.path.length && !pet.stroked) {
      const beside = [{ x: pet.x - 1, y: pet.y }, { x: pet.x + 1, y: pet.y }].filter((p) => this.free(p) && far(p, other.end) > 0.5);
      if (beside.length && slow(beside, () => {
        // It may have walked away in the meantime.
        if (!this.pets.includes(pet) || pet.path.length || Math.abs(q.at.x - pet.x) !== 1 || q.at.y !== pet.y) return;
        q.facing = q.at.x < pet.x ? 'right' : 'left';
        q.x = pet.x + (q.at.x < pet.x ? -1 : 1) * (pet.kind === 'dog' ? 0.9 : 0.75);
        q.action = 'pet'; q.strokes = pet; q.rest = 4 + this.dice() * 3;
      })) return;
    }
    // She sits on the swing for a while. `at` stays in front of it, where she goes on from.
    const swing = this.g.things.find((t) => t.kind === 'swing');
    if (swing && other.action !== 'swing' && this.dice() < 0.3) {
      const front = workSpots(swing).slice(0, sizeOf('swing').w).filter((p) => this.free(p) && far(p, other.end) > 0.5);
      if (front.length && slow(front, () => { if (other.action === 'swing') return; q.facing = 'down'; q.action = 'swing'; q.rest = 9 + this.dice() * 8; })) return;
    }
    const house = this.g.things.find((t) => t.kind === 'henhouse');
    if (what > 0.65 && house && this.g.animals.length) {
      const s = sizeOf(house.kind, house.level), y = house.y + s.h;
      const edge = [0, 1, 2].map((i) => ({ x: house.x + s.w + 1, y: y + i })).filter((p) => this.free(p) && far(p, other.end) > 0.5);
      if (edge.length && slow([this.pick(edge)!], () => { q.facing = 'left'; q.rest = 5 + this.dice() * 5; })) return;
    }
    slow([this.place(q)], () => { if (this.dice() < 0.6) q.facing = 'down'; q.rest = 3 + this.dice() * 5; });
  }
}
