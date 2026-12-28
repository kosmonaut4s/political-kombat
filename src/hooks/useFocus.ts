import { type RefObject, useLayoutEffect } from 'react';

/**
 * A window takes the focus to its first button when it opens and gives it back when it closes, so that the arrow keys go on where they were.
 * Both in the same step in which it appears or goes: a picture without any focus is a first touch of the controller for `menuNav`, and the next button would be passed over.
 */
export function useFocus(box: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const old = document.activeElement as HTMLElement | null;
    box.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    return () => old?.focus?.({ preventScroll: true });
  }, [box]);
}
