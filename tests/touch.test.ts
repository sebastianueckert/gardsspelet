import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { touch, type Touch } from '../src/view/touch';

let el: EventTarget, on: Touch;
const send = (type: string, x = 0, y = 0) => {
  const e = Object.assign(new Event(type, { cancelable: true }), { pointerId: 1, clientX: x, clientY: y });
  el.dispatchEvent(e);
  return e;
};
function setup(mode: 'swipe' | 'pan') {
  el = Object.assign(new EventTarget(), { setPointerCapture() {} });
  on = { down: () => mode, tap: vi.fn(), hold: vi.fn(() => false), swipe: vi.fn(), drag: vi.fn(), pan: vi.fn(), zoom: vi.fn(), settle: vi.fn() };
  touch(el as HTMLElement, on);
}
beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('window', globalThis); vi.stubGlobal('document', {}); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

test('a touch sends no click after it, which would close the panel the tap opened', () => {
  setup('pan');
  expect(send('touchend').defaultPrevented).toBe(true);
});

test('a finger that slides a little still taps where it landed', () => {
  setup('pan');
  send('pointerdown', 100, 100); send('pointermove', 115, 100); send('pointerup', 115, 100);
  expect(on.tap).toHaveBeenCalledWith(100, 100);
  expect(on.pan).not.toHaveBeenCalled();
});

test('a longer slide moves the view, without a jump', () => {
  setup('pan');
  send('pointerdown', 100, 100); send('pointermove', 125, 100); send('pointermove', 130, 100); send('pointerup', 130, 100);
  expect(on.tap).not.toHaveBeenCalled();
  expect(vi.mocked(on.pan).mock.calls.reduce((a, [dx]) => a + dx, 0)).toBe(5);
});

test('a swipe over the fields covers the way from the start', () => {
  setup('swipe');
  send('pointerdown', 100, 100); send('pointermove', 122, 100); send('pointerup', 122, 100);
  expect(on.swipe).toHaveBeenCalledWith(100, 100);
  expect(on.tap).not.toHaveBeenCalled();
});

test('a tap on a field may slide a little too, so that it opens the ring and does no work', () => {
  setup('swipe');
  send('pointerdown', 100, 100); send('pointermove', 114, 100); send('pointerup', 114, 100);
  expect(on.tap).toHaveBeenCalledWith(100, 100);
  expect(on.swipe).not.toHaveBeenCalled();
});

test('a slow tap is still a tap when there is nothing to pick up', () => {
  setup('pan');
  send('pointerdown', 100, 100); vi.advanceTimersByTime(700); send('pointerup', 100, 100);
  expect(on.hold).toHaveBeenCalled();
  expect(on.tap).toHaveBeenCalled();
});
