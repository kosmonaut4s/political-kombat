import { useMemo } from 'react';
import { BOARDS } from '@/world/city/places';
import { ROOFS } from '@/world/city/roofs';
import { type Done, lockOf, percentOf, type Sign, signsOf, stepOf } from '@/world/guide/ladder';
import { deedOf } from '@/world/guide/office';
import { JOB_KINDS, type JobKind } from '@/world/guide/jobs';
import { MARKS } from '@/world/plan/marks';
import { useCheats } from './cheats';
import { useGuide } from './guide';
import { useMapView } from './mapView';
import { useScenes } from './scenes';

const doneNow = (): Done => { const { arenas, seen, found, done } = useGuide.getState(); return { beaten: useScenes.getState().beaten, arenas, seen, found, done }; };
const reached = (d: Done) => useCheats.getState().reach ?? percentOf(d);
export const reachNow = (): { done: Done; percent: number } => { const done = doneNow(); return { done, percent: reached(done) }; };
/** From how many per cent on something is open, as long as it is not. */
export const lockNow = (id: string): number | undefined => { const { done, percent } = reachNow(); return lockOf(done, percent, id); };
export const jobsNow = (): JobKind[] => { const { done, percent } = reachNow(); return JOB_KINDS.filter((k) => lockOf(done, percent, `auftrag-${k}`) === undefined); };

/** The certificate that stands at the palace for somebody, and whether they still have to be appointed. */
export const deedNow = (): ReturnType<typeof deedOf> => deedOf(stepOf(reachNow().percent), useScenes.getState().films);
export const useDeed = (): ReturnType<typeof deedOf> => { const films = useScenes((s) => s.films); return deedOf(stepOf(useReach().percent), films); };

/** How far somebody is in the city, and what of it stands on the maps. */
export function useReach(): { done: Done; percent: number; signs: Sign[] } {
  const { arenas, seen, found, done } = useGuide(), beaten = useScenes((s) => s.beaten), reach = useCheats((s) => s.reach);
  return useMemo(() => { const d = { beaten, arenas, seen, found, done }, percent = reach ?? percentOf(d); return { done: d, percent, signs: signsOf(d, percent) }; }, [arenas, seen, found, done, beaten, reach]);
}
export const useSigns = (signs: readonly Sign[]): Sign[] => { const off = useMapView((s) => s.off); return useMemo(() => signs.filter((s) => !off.includes(s.mark.layer) && !(s.lock !== undefined && off.includes('locked'))), [signs, off]); };

/** Metres to the board of a famous place or to its middle, and above the ground, from which on somebody has been there. */
const BOARD = 20, MIDDLE = 40, ABOVE = 15, ROOF = 9;
/** Whoever comes to a famous place or to a party knows it from then on. */
export function discover({ x, y, z }: { x: number; y: number; z: number }, ground: number): void {
  const near = (p: { x: number; z: number }, r: number) => Math.hypot(p.x - x, p.z - z) < r, { seen, mark } = useGuide.getState();
  const found = [
    ...(y - ground < ABOVE ? MARKS.filter((m) => !m.calm && (near(m, MIDDLE) || near(BOARDS.find((b) => b.id === m.id)!, BOARD))).map((m) => m.id) : []),
    ...ROOFS.filter((r) => near(r, ROOF) && Math.abs(y - r.y) < 3).map((r) => `dach-${r.id}`),
  ].filter((id) => !seen.includes(id));
  if (found.length) mark({ seen: [...seen, ...found] });
}
