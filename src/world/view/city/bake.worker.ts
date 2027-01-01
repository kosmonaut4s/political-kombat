import { type Work, WORKS } from './bakes';

// one picture after the other, beside the page; see bake.ts
const here = self as unknown as { onmessage: ((e: MessageEvent<[id: number, name: Work, n: number, base: string]>) => void) | null; postMessage(m: unknown, give?: Transferable[]): void };
let last: Promise<void> = Promise.resolve();
here.onmessage = ({ data: [id, name, n, base] }) => { last = last.then(async () => { try { const px = await WORKS[name](n, base); here.postMessage([id, px], [px.buffer]); } catch { here.postMessage([id, null]); } }); };
