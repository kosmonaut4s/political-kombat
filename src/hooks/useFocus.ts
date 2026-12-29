import { type RefObject, useLayoutEffect } from 'react';

/**
 * A window takes the focus to its first button when it opens and gives it back when it closes, so that the arrow keys go on where they were.
 * Both in the same step in which it appears or goes: a picture without any focus is a first touch of the controller for `menuNav`, and the next button would be passed over.
 * When there was none before, as on a result nobody has touched yet, it goes to where one would begin there: otherwise Enter would do nothing after the window.
 */
export function useFocus(box: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const old = document.activeElement as HTMLElement | null, own = box.current?.closest('[data-modal]');
    box.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    return () => {
      const first = () => [...document.querySelectorAll<HTMLElement>('[data-modal] [data-autofocus]')].filter((e) => !own?.contains(e)).at(-1);
      (old && old !== document.body && old.isConnected ? old : first())?.focus({ preventScroll: true });
    };
  }, [box]);
}
