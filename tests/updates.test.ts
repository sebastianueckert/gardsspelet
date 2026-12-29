import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { watchUpdates } from '../src/updates';

class Worker extends EventTarget {
  postMessage = vi.fn();
  constructor(public state: string) { super(); }
  to(state: string) { this.state = state; this.dispatchEvent(new Event('statechange')); }
}
let page: EventTarget & { hidden: boolean };
let reg: any, sw: any;
const onReady = vi.fn(), reload = vi.fn();
const start = async () => { const u = watchUpdates(onReady, sw, reload); await vi.advanceTimersByTimeAsync(0); return u; };
const comeBack = async () => { page.dispatchEvent(new Event('visibilitychange')); await vi.advanceTimersByTimeAsync(0); };
function download() {
  const w = new Worker('installing');
  reg.installing = w;
  reg.dispatchEvent(new Event('updatefound'));
  reg.installing = null; reg.waiting = w;
  w.to('installed');
  return w;
}

beforeEach(() => {
  vi.useFakeTimers(); vi.clearAllMocks();
  page = Object.assign(new EventTarget(), { hidden: false });
  vi.stubGlobal('document', page); vi.stubGlobal('window', new EventTarget());
  reg = Object.assign(new EventTarget(), { active: new Worker('activated'), waiting: null, installing: null, update: vi.fn(async () => {}) });
  sw = { register: vi.fn(async () => reg) };
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

test('looks again when the game comes back and while it is open, but not while it is hidden', async () => {
  await start();
  await comeBack();
  expect(reg.update).toHaveBeenCalledTimes(1); // It has just looked.
  await vi.advanceTimersByTimeAsync(120_000);
  await comeBack();
  expect(reg.update).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(10 * 60_000);
  expect(reg.update).toHaveBeenCalledTimes(3);
  page.hidden = true;
  await vi.advanceTimersByTimeAsync(60 * 60_000);
  expect(reg.update).toHaveBeenCalledTimes(3);
});

test('the first download of the game is not an update', async () => {
  reg.active = null;
  await start();
  download();
  expect(onReady).not.toHaveBeenCalled();
});

test('a new version waits for a yes, and the newest one is started', async () => {
  const u = await start();
  const second = download(), third = download();
  expect(u.ready).toBe(true);
  await vi.advanceTimersByTimeAsync(60 * 60_000);
  expect(reload).not.toHaveBeenCalled();
  u.apply(); u.apply();
  expect(second.postMessage).not.toHaveBeenCalled();
  expect(third.postMessage).toHaveBeenCalledTimes(1);
  expect(reload).not.toHaveBeenCalled();
  third.to('activated');
  await vi.advanceTimersByTimeAsync(10_000);
  expect(reload).toHaveBeenCalledTimes(1);
});

test('a version downloaded before the start is offered at once', async () => {
  reg.waiting = new Worker('installed');
  expect((await start()).ready).toBe(true);
});

test('no internet is no problem, and the next look tries again', async () => {
  sw.register.mockRejectedValueOnce(new TypeError('offline'));
  await start();
  await comeBack();
  expect(sw.register).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(120_000);
  reg.update.mockRejectedValueOnce(new TypeError('offline'));
  await comeBack(); await comeBack();
  expect(reg.update).toHaveBeenCalledTimes(3);
});
