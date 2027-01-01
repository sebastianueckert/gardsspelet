import { expect, test } from 'vitest';
import { Messages, readingTime } from '../src/ui/messages';

const texts = (m: Messages) => m.shown.map((q) => q.text);
const long = 'Räven har petat loss en bräda! Hönorna är rädda och värper långsamt. Laga brädan, så går räven hem.';

test('a longer text stays longer, but not for ever', () => {
  expect(readingTime('Nu bygger vi!')).toBe(4);
  expect(readingTime('Hönorna är hungriga. De äter vete.')).toBeGreaterThan(4.5);
  expect(readingTime(long)).toBe(10);
});

test('many messages at once are read one after another, and none is lost', () => {
  const m = new Messages();
  for (const t of ['a', 'b', 'c', 'd', 'a']) m.add(t);
  expect(texts(m)).toEqual(['a', 'b', 'c']);
  m.update(3.9);
  expect(texts(m)).toEqual(['a', 'b', 'c']);
  m.update(0.2);
  expect(texts(m)).toEqual(['b', 'c', 'd']);
  m.update(3.9);
  expect(texts(m)).toEqual(['b', 'c', 'd']);
  m.update(0.2);
  expect(texts(m)).toEqual(['c', 'd']);
});

test('the answer to a tap is seen at once, and only the latest', () => {
  const m = new Messages();
  for (const t of ['a', 'b', 'c', 'd']) m.add(t);
  m.add('no', true);
  expect(texts(m)).toEqual(['no', 'a', 'b', 'c']);
  m.add('never', true);
  expect(texts(m)).toEqual(['never', 'a', 'b', 'c']);
  m.update(3.9); m.add('never', true); m.update(3.9);
  expect(texts(m)).toEqual(['never', 'a', 'b', 'c']);
  m.update(0.2);
  expect(texts(m)).toEqual(['a', 'b', 'c']);
});

test('a closed message makes room for the next', () => {
  const m = new Messages();
  for (const t of ['a', 'b', 'c', 'd']) m.add(t);
  m.close(m.shown[1]);
  expect(texts(m)).toEqual(['a', 'c', 'd']);
});
