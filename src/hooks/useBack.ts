import { useLayoutEffect, useState } from 'react';
import { addBack } from '@/app/menuNav';

/**
 * What Escape and the B button do on this screen or in this window. Registered in the same step in which it appears;
 * otherwise a quick key press right after a change would still go to the previous screen. What is to be done may change
 * from one picture to the next, its place in the row does not: a window above keeps the key until it is closed.
 */
export function useBack(fn: () => void) {
  const [entry] = useState(() => ({ fn }));
  useLayoutEffect(() => { entry.fn = fn; }, [entry, fn]);
  useLayoutEffect(() => addBack(entry), [entry]);
}
