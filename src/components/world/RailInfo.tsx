import { useT } from '@/hooks/useT';
import { seconds } from '@/i18n';
import { linesOf } from '@/world/under/area';
import { LINES, station, type StationId } from '@/world/under/net';
import { arrives, HEADWAY, STAY, trainAt } from '@/world/under/trains';
import type { WorldSession } from '@/world/WorldSession';

export interface Rail { rows: readonly { line: string; to: StationId; /** seconds until it comes, below 0 while it stands there */ due: number }[]; /** in a train: where it stops next, or stands, and where one can change then */ next: StationId | null; stands: boolean; change: readonly string[] }
/** What somebody below the city wants to know of the trains: on a platform when they come, in one of them where it stops. */
export function railOf(world: WorldSession, room: { line: string; id: StationId | null } | null): Rail | null {
  const a = world.under.rider.aboard, day = world.time;
  if (a) { const t = trainAt(a.line, a.k, day), next = t.at ?? t.next; return { rows: [{ line: t.line, to: t.to, due: 0 }], next, stands: !!t.at, change: next ? linesOf(next).filter((l) => l !== t.line) : [] }; }
  const id = room?.id; if (!room || !id) return null; const { stops } = LINES.find((l) => l.id === room.line)!;
  return { rows: ([0, 1] as const).map((back) => { const s = arrives(room.line, id, back, day); return { line: room.line, to: stops[back ? 0 : stops.length - 1], due: s > HEADWAY - STAY ? -1 : Math.ceil(s) }; }), next: null, stands: false, change: [] };
}
const Line = ({ id }: { id: string }) => <b style={{ background: LINES.find((l) => l.id === id)!.colour }}>{id}</b>;

export function RailInfo({ rail: { rows, next, stands, change } }: { rail: Rail }) {
  const t = useT();
  if (next) return <div className="mini-rail" data-testid="world-rail" data-aboard><p><Line id={rows[0].line} /><span>{t(station(rows[0].to).name)}</span></p><p>{t(next === rows[0].to ? 'Endstation' : stands ? 'Hier' : 'Nächster Halt')}: <strong>{t(station(next).name)}</strong>{change.map((l) => <Line key={l} id={l} />)}</p></div>;
  return <div className="mini-rail" data-testid="world-rail">{rows.map(({ line, to, due }) => <p key={to}><Line id={line} /><span>{t(station(to).name)}</span><i data-here={due < 0 || undefined}>{due < 0 ? t('steht da') : seconds(due)}</i></p>)}</div>;
}
