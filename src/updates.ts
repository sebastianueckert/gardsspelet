/** Looks for new versions while the game is open. It never reloads by itself: the old version keeps running until apply(). */
export interface Updates {
  /** A new version is downloaded and waits. */
  readonly ready: boolean;
  /** Starts the new version. Save the farm first. */
  apply(): void;
}

const EVERY = 10 * 60_000, AT_MOST = 60_000, PATIENCE = 4000;

export function watchUpdates(onReady: () => void, sw: ServiceWorkerContainer | undefined = navigator.serviceWorker, reload = () => location.reload()): Updates {
  let reg: ServiceWorkerRegistration | undefined;
  let ready = false, applying = false, looked = -Infinity;

  function found() { ready = true; onReady(); }

  function follow(worker: ServiceWorker | null) {
    // The very first download is not an update: nothing older is running.
    if (!worker || !reg!.active) return;
    worker.addEventListener('statechange', () => { if (worker.state === 'installed') found(); });
  }

  async function look() {
    if (!sw || document.hidden || applying || Date.now() - looked < AT_MOST) return;
    looked = Date.now();
    try {
      if (reg) return void (await reg.update());
      reg = await sw.register('./sw.js', { scope: './' });
      reg.addEventListener('updatefound', () => follow(reg!.installing));
      if (reg.waiting && reg.active) found();
      else follow(reg.installing);
      // Registering an installed game does not look for a new version by itself.
      if (reg.active) await reg.update();
    } catch { looked = -Infinity; /* No internet. The next look tries again. */ }
  }

  document.addEventListener('visibilitychange', () => void look());
  window.addEventListener('online', () => void look());
  setInterval(() => void look(), EVERY);
  void look();

  return {
    get ready() { return ready; },
    apply() {
      if (applying) return;
      applying = true;
      const next = reg?.waiting;
      let done = false;
      const go = () => { if (!done) { done = true; reload(); } };
      if (!next) return go();
      next.addEventListener('statechange', () => { if (next.state === 'activated') go(); });
      next.postMessage({ type: 'SKIP_WAITING' });
      // Should the change take too long, the game still comes back, at worst in the old version.
      setTimeout(go, PATIENCE);
    },
  };
}
