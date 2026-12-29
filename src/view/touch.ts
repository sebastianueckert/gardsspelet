/** What a finger on the farm means. Positions are in screen pixels. */
export interface Touch {
  /** Decides what a finger that lands here will do when it moves. */
  down(x: number, y: number): 'swipe' | 'pan' | 'drag';
  tap(x: number, y: number): void;
  hold(x: number, y: number): boolean;
  swipe(x: number, y: number): void;
  drag(x: number, y: number): void;
  pan(dx: number, dy: number): void;
  zoom(factor: number, x: number, y: number): void;
  settle(): void;
}

// A tapping finger slides a little. A swipe still counts from where the finger landed, so no field is missed.
const SLOP = { swipe: 20, drag: 10, pan: 20 }, HOLD_MS = 500, STEP = 12;

export function touch(el: HTMLElement, on: Touch): void {
  const fingers = new Map<number, { x: number; y: number }>();
  let mode: 'swipe' | 'pan' | 'drag' = 'pan';
  let from = { x: 0, y: 0 }, last = from, moved = false, done = false, timer = 0;

  const stop = () => clearTimeout(timer);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  // After a touch the browser also sends a click to whatever is there by then. That would be the panel
  // the tap has just opened, and a click beside a panel closes it again.
  el.addEventListener('touchend', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  el.addEventListener('pointerdown', (e) => {
    el.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    stop();
    // A second finger means looking around, not working.
    if (fingers.size > 1) { done = true; return; }
    (document.activeElement as HTMLElement | null)?.blur?.();
    from = last = { x: e.clientX, y: e.clientY };
    moved = done = false;
    mode = on.down(e.clientX, e.clientY);
    timer = window.setTimeout(() => { if (!moved && !done && on.hold(from.x, from.y)) { mode = 'drag'; moved = true; } }, HOLD_MS);
  });
  el.addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    if (fingers.size === 2) {
      const other = [...fingers].find(([id]) => id !== e.pointerId)![1];
      const before = Math.hypot(f.x - other.x, f.y - other.y), after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      on.pan((e.clientX - f.x) / 2, (e.clientY - f.y) / 2);
      if (before > 20 && after > 20) on.zoom(after / before, (e.clientX + other.x) / 2, (e.clientY + other.y) / 2);
    }
    f.x = e.clientX; f.y = e.clientY;
    if (fingers.size > 1 || done) return;
    if (!moved) {
      if (Math.hypot(f.x - from.x, f.y - from.y) < SLOP[mode]) return;
      moved = true; stop();
      // The view starts to move from here, without a jump.
      if (mode === 'pan') last = { x: f.x, y: f.y };
    }
    if (mode === 'pan') on.pan(f.x - last.x, f.y - last.y);
    else if (mode === 'drag') on.drag(f.x, f.y);
    else {
      // A quick finger skips over squares, so look at the way between two reports too.
      const n = Math.max(1, Math.ceil(Math.hypot(f.x - last.x, f.y - last.y) / STEP));
      for (let i = 0; i <= n; i++) on.swipe(last.x + ((f.x - last.x) * i) / n, last.y + ((f.y - last.y) * i) / n);
    }
    last = { x: f.x, y: f.y };
  });
  const up = (e: PointerEvent, cancelled: boolean) => {
    if (!fingers.delete(e.pointerId)) return;
    stop();
    if (fingers.size === 0) {
      if (!moved && !done && !cancelled && mode !== 'drag') on.tap(from.x, from.y);
      if (done) on.settle();
    }
  };
  el.addEventListener('pointerup', (e) => up(e, false));
  el.addEventListener('pointercancel', (e) => up(e, true));
  el.addEventListener('wheel', (e) => { e.preventDefault(); on.zoom(Math.exp(-e.deltaY / 500), e.clientX, e.clientY); clearTimeout(wheel); wheel = window.setTimeout(on.settle, 200); }, { passive: false });
  let wheel = 0;
}
