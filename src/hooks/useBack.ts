import { useLayoutEffect } from 'react';
import { setBack } from '@/app/menuNav';

/**
 * What Escape and the B button do on this screen. Registered in the same step in which the screen appears;
 * otherwise a quick key press right after a change would still go to the previous screen.
 */
export function useBack(fn: () => void) {
  useLayoutEffect(() => { setBack(fn); return () => setBack(null); }, [fn]);
}
