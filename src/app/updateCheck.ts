/*
 * When the installed game asks the server whether a newer version exists.
 * Opening the PWA, coming back to it, focusing it or regaining the network
 * all ask at once — but never more than once a minute, so flicking between
 * apps does not turn into a stream of requests. Applying a found update is
 * not decided here: that stays with the calm screens (title/menu), so a
 * fight or a lobby is never interrupted.
 */

/** Shortest gap between two update checks, however often the game is opened or focused. */
export const UPDATE_MIN_GAP = 60_000;

/**
 * Wraps an update check so the first call always runs and later calls run
 * at most once per `gap` milliseconds. `now` is injectable for tests.
 */
export function throttledCheck(run: () => void, gap: number = UPDATE_MIN_GAP, now: () => number = Date.now): () => void {
  let last = -Infinity;
  return () => {
    const t = now();
    if (t - last < gap) return;
    last = t;
    run();
  };
}
