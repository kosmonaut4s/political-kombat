import { type RefObject, useEffect } from 'react';

/** A window takes the focus to its first button when it opens and gives it back when it closes, so that the arrow keys go on where they were. */
export function useFocus(box: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const old = document.activeElement as HTMLElement | null;
    box.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    return () => old?.focus?.({ preventScroll: true });
  }, [box]);
}
