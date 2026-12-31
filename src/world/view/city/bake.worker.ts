import { type Work, WORKS } from './bakes';

// one picture after the other, beside the page; see bake.ts
const here = self as unknown as { onmessage: ((e: MessageEvent<[id: number, name: Work, n: number]>) => void) | null; postMessage(m: unknown, give?: Transferable[]): void };
here.onmessage = ({ data: [id, name, n] }) => { try { const px = WORKS[name](n); here.postMessage([id, px], [px.buffer]); } catch { here.postMessage([id, null]); } };
