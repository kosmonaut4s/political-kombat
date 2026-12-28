import { WorldView } from '../view/WorldView';
import type { WorldOptions } from '../WorldSession';
import { TEST_START, testChunk } from './testArea';

export const openPlace = (): Promise<Pick<WorldOptions, 'source' | 'start' | 'view'>> => Promise.resolve({ source: testChunk, start: TEST_START, view: (gr) => new WorldView(gr) });
