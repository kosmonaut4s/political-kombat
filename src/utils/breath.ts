let last = 0;
/** Lets the page draw and listen in the middle of long work, once it has been kept busy for so many milliseconds. */
export async function breath(ms = 8): Promise<void> {
  if (performance.now() - last < ms) return;
  await new Promise((yes) => setTimeout(yes)); last = performance.now();
}
