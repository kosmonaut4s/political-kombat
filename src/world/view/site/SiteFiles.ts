import { type Kit, readKit } from './SiteKit';

// Only for development. The files lie beside this one and not under public/: a published build has nothing that asks for them.
let kit: Promise<Kit> | undefined;
/** Only read once, and kept: a site comes and goes with every step of the work. */
export const loadKit = () => (kit ??= readKit(new URL('./site.glb', import.meta.url).href, [new URL('./own.webp', import.meta.url).href, new URL('./own-n.webp', import.meta.url).href], [new URL('./raw.webp', import.meta.url).href, new URL('./raw-n.webp', import.meta.url).href]).catch((e: unknown) => { kit = undefined; throw e; }));
