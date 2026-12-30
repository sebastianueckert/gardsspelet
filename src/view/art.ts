import { Rectangle, Texture } from 'pixi.js';
import { DECOR } from '../data/balance';
import { isShorn, isSmall } from '../core/rules';
import type { Animal } from '../core/state';

/** One picture cut out of a sheet. ax,ay is the point that stands on the ground. */
interface Frame { x: number; y: number; w: number; h: number; ax: number; ay: number }
interface Sheet { frames: Record<string, Frame>; anims?: Record<string, { frames: string[]; ms: number; loop?: boolean }>; spots?: Record<string, [number, number][]> }
export interface Pic { tex: Texture; ax: number; ay: number }
export interface Anim { pics: Pic[]; ids: string[]; ms: number; loop: boolean }

/** The name of a building's picture. Improved houses have their own, and one more while they are being built. */
export const pictureOf = (kind: string, level = 1, building = false) => `${kind}${level > 1 ? `.${level}` : ''}${building ? '.build' : ''}`;

/** The picture of a decoration. Those with several looks take them in turn, by their number. */
export const decorPicture = (kind: string, id: number) => { const all = DECOR[kind].pictures; return all[id % all.length]; };

/** The colour of a chick's down, by the look it has when it is grown. */
const DOWN: Record<string, string> = {
  black: 'dark', dotted: 'dark', copper: 'dark', grey: 'grey', striped: 'grey', dusk: 'grey', collar: 'grey',
  brown: 'brown', flowery: 'brown', chestnut: 'brown', speckled: 'brown',
};
/** A `chick` is any small one, also a lamb or a calf, and `hen` is a grown one. */
export type Age = 'chick' | 'young' | 'hen';
export const ageOf = (a: Animal): Age => (a.grow === null ? 'hen' : isSmall(a) ? 'chick' : 'young');
/** The first part of the names of an animal's pictures. `close` is for the large ones; a young hen looks like a hen there. */
export function animalPicture(a: Animal, close = false): string {
  const age = ageOf(a);
  if (a.kind === 'sheep') return age === 'chick' ? `lamb.${a.colour}` : `sheep.${a.colour}${age === 'young' && !close ? '.young' : isShorn(a) ? '.shorn' : ''}`;
  if (a.kind === 'cow') return age === 'chick' ? `calf.${a.colour}` : `cow.${a.colour}${age === 'young' && !close ? '.young' : ''}`;
  if (a.kind !== 'hen') return a.kind;
  if (age === 'chick') return `chick.${DOWN[a.colour] ?? 'yellow'}`;
  return `hen.${a.colour}${age === 'young' && !close ? '.young' : ''}`;
}

const SHADOWS: Record<string, Record<Age, string>> = {
  hen: { chick: 'chick', young: 'young', hen: 'hen' }, sheep: { chick: 'lamb', young: 'sheep.young', hen: 'sheep' }, cow: { chick: 'calf', young: 'cow.young', hen: 'cow' },
};
export const shadowOf = (a: Animal) => `${SHADOWS[a.kind]?.[ageOf(a)] ?? a.kind}.shadow`;

/** The plain name is the summer picture. */
const SEASON_ORDER = ['', '.summer'];

/** Sizes and colours of the stand-ins that are used while a picture is missing. */
const STAND_IN: [RegExp, number, number, string][] = [
  [/^house/, 144, 100, '#a83a32'], [/^henhouse/, 72, 60, '#a83a32'], [/^barn/, 120, 110, '#8f2f2b'], [/^stall/, 72, 56, '#c98c3a'], [/^ware\./, 14, 12, '#e0b13c'],
  [/^cart/, 48, 34, '#7a5236'], [/^soil\.wet/, 48, 48, '#5a3a28'], [/^soil/, 48, 48, '#7d5437'],
  [/^crop\.wheat/, 40, 40, '#e0b13c'], [/^crop\.carrot/, 40, 40, '#e07a2e'], [/^crop\.flower/, 40, 40, '#d65a86'],
  [/^farmer\.a/, 18, 36, '#4a6fa5'], [/^farmer\.b/, 18, 36, '#4d8f7d'],
  [/^hen\..*close/, 90, 90, '#f1ede2'], [/^hen\.white/, 16, 14, '#f1ede2'], [/^hen\.brown/, 16, 14, '#a85a2c'], [/^hen\.black/, 16, 14, '#33303a'], [/^hen\./, 16, 14, '#c88c46'],
  [/^icon\.wheat/, 20, 20, '#e0b13c'], [/^icon\.carrot/, 20, 20, '#e07a2e'], [/^icon\.flower/, 20, 20, '#d65a86'], [/^icon\.egg/, 16, 20, '#f6e6cc'],
  [/^icon\.coin/, 20, 20, '#e8bd3f'], [/^icon\.heart\.empty/, 18, 18, '#d9c9ae'], [/^icon\.heart/, 18, 18, '#cf3d4a'], [/^icon\.plot/, 20, 20, '#7d5437'],
];

export class Art {
  private pics = new Map<string, Pic>();
  private anims = new Map<string, Anim>();
  private canvases = new Map<string, HTMLCanvasElement>();
  private urls = new Map<string, string>();
  /** Named places in the ground picture, for example where the lake can glitter. */
  readonly spots: Record<string, [number, number][]> = {};
  readonly missing = new Set<string>();

  /** Reads art/manifest.json: {"sheets": ["things"], "pictures": ["ground.summer"]}. */
  static async load(base = 'art/'): Promise<Art> {
    const art = new Art();
    const list: { sheets: string[]; pictures: string[] } = await (await fetch(base + 'manifest.json')).json();
    await Promise.all([
      ...list.sheets.map(async (name) => {
        const [sheet, img] = await Promise.all([fetch(`${base}${name}.json`).then((r) => r.json() as Promise<Sheet>), image(`${base}${name}.png`)]);
        const source = pixel(Texture.from(img)).source;
        for (const [id, f] of Object.entries(sheet.frames)) {
          art.pics.set(id, { tex: new Texture({ source, frame: new Rectangle(f.x, f.y, f.w, f.h) }), ax: f.ax, ay: f.ay });
          const c = canvas(f.w, f.h);
          c.getContext('2d')!.drawImage(img, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h);
          art.canvases.set(id, c);
        }
        Object.assign(art.spots, sheet.spots);
        for (const [id, a] of Object.entries(sheet.anims ?? {}))
        {
          const ids = a.frames.filter((f) => art.pics.has(f));
          if (ids.length) art.anims.set(id, { ids, pics: ids.map((f) => art.pics.get(f)!), ms: a.ms, loop: a.loop ?? true });
        }
      }),
      ...list.pictures.map(async (name) => {
        const img = await image(`${base}${name}.png`);
        art.pics.set(name, { tex: pixel(Texture.from(img)), ax: 0, ay: 0 });
      }),
    ]);
    return art;
  }

  private find(name: string, season: string): string | undefined {
    return [`.${season}`, ...SEASON_ORDER].map((s) => name + s).find((n) => this.pics.has(n));
  }
  has(name: string, season = 'summer') { return this.find(name, season) !== undefined || this.anims.has(`${name}.${season}`) || this.anims.has(name); }

  pic(name: string, season = 'summer'): Pic {
    const id = this.find(name, season);
    if (id) return this.pics.get(id)!;
    const anim = this.anims.get(name);
    if (anim) return anim.pics[0];
    return this.standIn(name);
  }

  anim(name: string, season = 'summer'): Anim {
    return this.anims.get(`${name}.${season}`) ?? this.anims.get(name) ?? { pics: [this.pic(name, season)], ids: [name], ms: 200, loop: true };
  }

  /** A picture for the menus, as an address an <img> can show. */
  url(name: string): string {
    const known = this.urls.get(name);
    if (known) return known;
    const pic = this.pic(name);
    const id = this.find(name, 'summer') ?? [...this.pics].find(([, p]) => p === pic)?.[0] ?? name;
    const url = (this.canvases.get(id) ?? canvas(1, 1)).toDataURL();
    this.urls.set(name, url);
    return url;
  }

  /** The picture itself, to draw with or to look at its pixels. */
  canvas(name: string): HTMLCanvasElement { this.url(name); return this.canvases.get(this.find(name, 'summer') ?? this.anims.get(name)?.ids[0] ?? name)!; }

  /** A small scene from the farm: a piece of the meadow with things on it, `[picture, x, y]` from the back to the front. */
  scene(name: string, season: string, w: number, h: number, from: [number, number], things: [string, number, number][]): string {
    const key = `scene.${name}.${season}`, known = this.urls.get(key);
    if (known) return known;
    const c = canvas(w, h), g = c.getContext('2d')!;
    const put = (id: string | undefined, x: number, y: number) => {
      const pic = id && this.pics.get(id), img = id && this.canvases.get(id);
      if (pic && img) g.drawImage(img, x - pic.ax, y - pic.ay);
    };
    const meadow = this.pics.get(this.find('ground', season) ?? '')?.tex.source.resource as CanvasImageSource | undefined;
    if (meadow) g.drawImage(meadow, from[0], from[1], w, h, 0, 0, w, h);
    // Animals and people of one kind share a shadow, and their pictures end with the number of the frame.
    for (const [id, x, y] of things) put(this.find(`${/^(farmer|hen|cock|chick|cat|sheep|lamb|ram|cow|calf|fox)\./.exec(id)?.[1] ?? id}.shadow`, season), x, y);
    for (const [id, x, y] of things) {
      const frame = id.replace(/\.(\d)$/, `.${season}.$1`);
      put(frame !== id && this.pics.has(frame) ? frame : this.find(id, season), x, y);
    }
    const url = c.toDataURL();
    this.urls.set(key, url);
    return url;
  }

  private standIn(name: string): Pic {
    this.missing.add(name);
    const [, w, h, colour] = STAND_IN.find(([r]) => r.test(name)) ?? [/./, 24, 24, '#b9a8c9'];
    const c = canvas(w, h), g = c.getContext('2d')!;
    const stage = /^crop\..*\.(\d)$/.exec(name);
    const top = stage ? Math.round(h * (1 - (Number(stage[1]) + 1) / 5)) : 0;
    g.fillStyle = '#33222c'; g.fillRect(0, top, w, h - top);
    g.fillStyle = colour; g.fillRect(1, top + 1, w - 2, h - top - 2);
    const p: Pic = { tex: pixel(Texture.from(c)), ax: Math.floor(w / 2), ay: h };
    this.pics.set(name, p);
    this.canvases.set(name, c);
    return p;
  }
}

function pixel(t: Texture): Texture { t.source.scaleMode = 'nearest'; return t; }
function canvas(w: number, h: number) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function image(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(`No picture ${src}`)); i.src = src; });
}
