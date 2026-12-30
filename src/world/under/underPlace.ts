import { UnderView } from '../view/UnderView';
import type { WorldOptions } from '../WorldSession';
import { platformOf, underChunk } from './area';
import { type StationId, STATIONS } from './net';

/** Berlin from below, as a place of its own: one arrives on the platform of a station. */
export const openPlace = (at?: string | null): Promise<Pick<WorldOptions, 'source' | 'start' | 'view'>> => Promise.resolve({ source: underChunk, start: platformOf((STATIONS.find((s) => s.id === at)?.id ?? 'museumsinsel') satisfies StationId), view: (gr) => new UnderView(gr) });
