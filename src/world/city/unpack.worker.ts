import { unpack } from './format';

// one piece of the city at a time, beside the picture; whatever cannot be read is sent back empty, and source.ts says why
const here = self as unknown as { onmessage: ((e: MessageEvent<[id: number, data: ArrayBuffer]>) => void) | null; postMessage(m: unknown, give?: Transferable[]): void };
here.onmessage = ({ data: [id, data] }) => { try { here.postMessage([id, unpack(data)], [data]); } catch { here.postMessage([id, null]); } };
