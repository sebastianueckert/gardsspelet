import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { entries, isNew, isSecret, news, savingFor, sections, toggleSaving } from '../src/core/catalogue';
import { buy, improve } from '../src/core/rules';
import { growSpot } from '../src/core/grid';
import { newGame } from '../src/core/state';
import { COMING, SHOP } from '../src/data/balance';
import { sv } from '../src/data/sv';
import { decode } from '../src/save/store';
import { settled } from './helpers';

const load = () => decode(readFileSync('tests/saves/v7-saving-for-shop.json', 'utf8')).state;

it('has a section for everything, and only shows sections with something in them', () => {
  const all = entries(newGame());
  for (const id of [...Object.keys(SHOP), ...Object.keys(COMING)]) expect(all.filter((e) => e.id === id), id).toHaveLength(1);
  for (const s of sections(all)) {
    expect(all.some((e) => e.section === s)).toBe(true);
    expect(sv.sections[s]).toHaveLength(3);
  }
  expect(sections(all)).toContain('decor');
  expect(all.filter((e) => e.section === 'animals').map((e) => e.id)).toEqual(['hen', 'cock', 'sheep', 'ram', 'cat', 'dog', 'cow', 'medicine']);
});

it('shows the next step in the place of a house that is bought', () => {
  const ids = entries(load()).filter((e) => e.section === 'houses').map((e) => e.id);
  expect(ids).toEqual(['henhouse.3', 'barn.2', 'stall.2', 'mill', 'bakery', 'sheepfold', 'cowshed']);
  expect(new Set(entries(load()).map((e) => e.id)).size).toBe(entries(load()).length);
});

it('puts new things first in the news, then the nearest ones', () => {
  const g = load();
  g.seen = Object.keys(SHOP).filter((i) => i !== 'plot');
  const first = news(g, entries(g));
  expect(isNew(g, first[0])).toBe(true);
  expect(first).toHaveLength(4);
  // Everything new is there, however much it is.
  g.seen = [];
  expect(news(g, entries(g), 1)).toEqual(entries(g).filter((e) => isNew(g, e)));
  // Without coins or anything new, the cheapest things show what to save for.
  g.coins = 0;
  g.seen = entries(g).map((e) => e.id);
  const near = news(g, entries(g));
  expect(near[0].status).toBe('poor');
  expect(near.map((e) => e.cost).slice(0, 2)).toEqual([50, 80]);
  // On a new farm the shadows show what comes next.
  expect(news(settled(), entries(settled())).some(isSecret)).toBe(true);
});

it('saves for one thing at a time, until it is bought', () => {
  const g = settled();
  expect(savingFor(g)).toBeNull();
  expect(toggleSaving(g, 'dragon')).toBe(false);
  toggleSaving(g, 'barn');
  toggleSaving(g, 'hen');
  expect(savingFor(g)?.id).toBe('hen');
  toggleSaving(g, 'hen');
  expect(g.savingFor).toBeNull();
  g.made.wheat = 10;
  g.coins = 200;
  toggleSaving(g, 'hen');
  buy(g, 'plot', { x: 24, y: 11 });
  expect(g.savingFor).toBe('hen');
  buy(g, 'hen');
  expect(g.savingFor).toBeNull();
});

it('stops saving for a house when it is built', () => {
  const g = load();
  toggleSaving(g, 'henhouse.3');
  const house = g.things.find((t) => t.kind === 'henhouse')!;
  expect(improve(g, house.id, growSpot(g, house, 3) ?? { x: 4, y: 16 })).toBe(true);
  expect(g.savingFor).toBeNull();
});

it('forgets a wish that no longer exists without breaking', () => {
  const g = settled();
  g.savingFor = 'something.else';
  expect(savingFor(g)).toBeNull();
  expect(toggleSaving(g, 'plot')).toBe(true);
});
