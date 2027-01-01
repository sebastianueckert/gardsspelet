/** How many recordings there are of each sound: `public/sounds/<name>.<1..count>.mp3`, and how loud it is (0-1). All files are equally loud. */
export const SOUNDS = {
  bird: { count: 9, loud: 0.3 },
  gust: { count: 2, loud: 0.16 },
  cluck: { count: 4, loud: 0.3 },
  cackle: { count: 1, loud: 0.3 },
  peep: { count: 3, loud: 0.14 },
  crow: { count: 3, loud: 0.32 },
  neigh: { count: 1, loud: 0.3 },
  snort: { count: 2, loud: 0.3 },
  hoof: { count: 4, loud: 0.3 },
  meow: { count: 2, loud: 0.25 },
  woof: { count: 3, loud: 0.24 },
  grass: { count: 5, loud: 0.22 },
  snow: { count: 5, loud: 0.13 },
  sow: { count: 2, loud: 0.3 },
  water: { count: 2, loud: 0.25 },
  cut: { count: 2, loud: 0.3 },
  coin: { count: 2, loud: 0.35 },
  hammer: { count: 1, loud: 0.25 },
  bell: { count: 1, loud: 0.14 },
  creak: { count: 3, loud: 0.1 },
  sack: { count: 2, loud: 0.25 },
  baa: { count: 3, loud: 0.22 },
  moo: { count: 1, loud: 0.22 },
  crackle: { count: 3, loud: 0.12 },
} as const;
export type SoundName = keyof typeof SOUNDS;

type Span = readonly [number, number];
/** Seconds between two songs, which birds sing, and seconds between two gusts of wind. Winter is nearly silent. */
export const BIRDSONG: Record<string, { every: Span; birds: readonly number[]; loud: number; wind: Span | null }> = {
  spring: { every: [3, 9], birds: [1, 2, 3, 4, 5, 6, 7, 8, 9], loud: 1, wind: null },
  summer: { every: [5, 14], birds: [1, 2, 3, 4, 5, 6, 7, 8, 9], loud: 0.9, wind: null },
  autumn: { every: [14, 32], birds: [2, 3, 4, 8, 9], loud: 0.7, wind: [25, 60] },
  winter: { every: [40, 90], birds: [8, 9], loud: 0.5, wind: [30, 70] },
};
/** Seconds between two sounds of the same kind, however many animals there are. */
export const ANIMAL_CALLS = { cluck: [8, 18], peep: [7, 16], crow: [240, 420], hammer: [3, 7], creak: [5, 12], crackle: [6, 14], baa: [22, 50], moo: [35, 80] } as const;
/** Seconds after the start or a new season until the cock greets the morning. */
export const MORNING: Span = [3, 6];

/** The background music: `public/music/<id>.mp3`. The pieces take turns. */
export const MUSIC = ['mountain-idyll'] as const;
/** Soft, so that the farm is heard through it. All pieces are equally loud. */
export const MUSIC_LOUD = 0.28;
/** Seconds until the first piece, and between two pieces. */
export const MUSIC_START = 6, MUSIC_PAUSE: Span = [30, 60];
