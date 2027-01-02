import type { Part } from '@/world/view/clearOf';

/** What lies over the city: everything in a box marked `data-covers`, or the box itself where it says `self`, as parts of the picture. Asked for anew several times a second while somebody speaks, since signs come and go. */
export const covers = (() => {
  let at = 0, parts: Part[] = [];
  return () => { const now = performance.now(); if (now - at > 150) { at = now; parts = [...document.querySelectorAll('[data-covers=true] > *, [data-covers=self]')].filter((e) => getComputedStyle(e).visibility !== 'hidden').map((e) => e.getBoundingClientRect()).filter((r) => r.width && r.height).map((r) => ({ left: r.left / innerWidth, right: r.right / innerWidth, top: r.top / innerHeight, bottom: r.bottom / innerHeight })); } return parts; };
})();
