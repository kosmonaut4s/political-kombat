import { useEffect, useRef, useState } from 'react';
import { metres } from '@/i18n';
import { useDevice } from '@/app/device';
import { HintButton } from '@/components/ui/HintBar';
import { Card } from '@/components/world-fight/Card';
import { useT } from '@/hooks/useT';
import { energyAt, minutesTo, useEnergy } from '@/store/energy';
import { useGuide } from '@/store/guide';
import { pay } from '@/store/economy';
import { CREDITS, useWallet } from '@/store/wallet';
import { FILES, HELP, PRICE } from '@/world/guide/guide';
import { EVEN, WHO } from '@/world/guide/deal';
import { DRIFT, FAR, heat, type Job, type JobKind, JOBS, NEAR, RIDDLES } from '@/world/guide/jobs';
import { PARCELS } from '@/world/guide/workerTexts';
import { useNow } from './EnergyChip';

/** How many of the secret files somebody has; other finds lie in the same list. */
const filed = (found: readonly string[]) => FILES.filter((f) => found.includes(f.id)).length;

/** Where somebody wants to be led. */
export type Way = 'tour' | 'rival' | 'file';
interface Props { /** all opponents have been beaten */ done: boolean; onWay(way: Way): void; /** it turns into a taxi, which is paid when it flies */ onTaxi(): void; /** its flap opens, and somebody looks into it */ onLook(): void; /** the job that is on offer; without `kind` somebody is on one already and may give it up */ job: { kind?: JobKind; use(): void }; onClose(): void }

/** Two eyes of light on a dark screen, like those of the robots in the street. */
const Face = () => <div className="flex h-[clamp(4rem,22vh,8rem)] w-[clamp(4.5rem,min(24vh,24vw),8.8rem)] shrink-0 items-center justify-center gap-[22%] bg-[linear-gradient(160deg,#252c38,#05070b_50%)] [clip-path:polygon(12%_0,88%_0,100%_32%,90%_100%,10%_100%,0_32%)]" aria-hidden="true">{[0, 1].map((i) => <i key={i} className="robot-eye h-[60%] w-[11%] rounded-[3px] bg-[#d9faff] shadow-[0_0_16px_4px_#22a8f5]" />)}</div>;

/** What one of the little robots can do, and what it wants for that. */
export function GuideCard({ done, onWay, onTaxi, onLook, job, onClose }: Props) {
  const t = useT(), keys = useDevice((s) => s.device !== 'touch'), credits = useWallet((s) => s.credits), { found, tips, mark } = useGuide(), charge = useEnergy(), now = Math.max(useNow(), charge.at), much = Math.floor(energyAt(charge, now));
  const [parcel, setParcel] = useState(() => Math.floor(Date.now() / 60_000)), look = () => { onLook(); setSaid(`${t('Im Paket:')} ${t(PARCELS[parcel % PARCELS.length])}`); setParcel(parcel + 1); };
  const [said, setSaid] = useState('Bin gleich da. Nein, bin ich schon. Womit kann ich helfen? Auskunft kostet, so ist das bei Beratern.');
  // on a small screen the answer comes back into sight when a button below was pressed
  const talks = useRef<HTMLParagraphElement>(null); useEffect(() => { talks.current?.scrollIntoView({ block: 'nearest' }); }, [said]);
  /** the robot waits for the money; nobody pays twice meanwhile */
  const [busy, setBusy] = useState(false), sell = async (kind: 'tip' | 'energy', give: () => void) => { if (busy) return; setBusy(true); const why = await pay(kind, PRICE[kind]); setBusy(false); if (why) setSaid(why); else give(); };
  const tip = () => void sell('tip', () => { setSaid(HELP[tips % HELP.length]); mark({ tips: tips + 1 }); });
  const fill = () => void sell('energy', () => { charge.fill(); setSaid('Aufgeladen. Bitte nicht alles auf einmal ausgeben, sagt der Rechnungshof.'); });
  const offers = [
    { id: 'job', name: job.kind ? JOBS[job.kind].name : 'Auftrag abbrechen', price: 0, use: job.use },
    { id: 'tip', name: 'Tipp geben', price: PRICE.tip, use: tip }, { id: 'tour', name: 'Stadt zeigen', price: PRICE.tour, use: () => onWay('tour') },
    { id: 'rival', name: done ? 'Alle Gegner besiegt' : 'Zum nächsten Gegner', price: PRICE.rival, use: () => onWay('rival'), off: done }, { id: 'file', name: filed(found) === FILES.length ? 'Alle Akten gefunden' : 'Zu einer Geheimakte', price: PRICE.file, use: () => onWay('file'), off: filed(found) === FILES.length },
    { id: 'parcel', name: 'Was ist im Paket?', price: 0, use: look },
    { id: 'taxi', name: 'Taxi rufen', price: PRICE.taxi, use: onTaxi },
    { id: 'energy', name: much >= charge.most ? 'Energie ist voll' : 'Energie auffüllen', price: PRICE.energy, use: fill, off: much >= charge.most },
  ];
  return (
    <Card side id="guide" face={<Face />} title="Roboter 0815" onBack={onClose} actions={<button type="button" className="btn" data-sound="back" data-testid="guide-close" onClick={onClose}>{keys && <HintButton hint="back" />}{t('Weitergehen')}</button>} choice={
      <div className="grid grid-cols-2 gap-2 max-[420px]:grid-cols-1">
        {offers.map(({ id, name, price, use, off }, i) => <button key={id} type="button" className="btn justify-between! gap-2 text-left text-[clamp(0.82rem,3.4vw,1.05rem)]! landscape:max-[950px]:gap-1! landscape:max-[950px]:px-2! landscape:max-[950px]:text-[0.82rem]!" data-testid={`guide-${id}`} data-autofocus={i ? undefined : ''} disabled={off || credits < price} onClick={use}><span>{id === 'job' && job.kind && `${t('Auftrag')}: `}{t(name)}</span>{!off && (price > 0 || (id === 'job' && !!job.kind)) && <b className="shrink-0 text-gold tabular-nums">{price || `+${CREDITS.job}`} C</b>}</button>)}
      </div>
    }>
      <p ref={talks} className="mt-1 scroll-mt-12 leading-snug" role="status" data-testid="guide-said">{t(said)}</p>
      <p className="mt-2 text-[0.92rem] text-gold">{t('Du hast {n} Credits. Energie: {e} von {all}.', { n: credits, e: much, all: charge.most })}{much < charge.most && ` ${t('Voll in {n} Minuten.', { n: minutesTo(charge, charge.most, now) })}`}</p>
      {credits < PRICE.tip && <p className="mt-1 text-[0.92rem]">{t('Kein Geld? Jeder Sieg bringt Credits, auch im Menü unter Fight. Dort kostet ein Kampf keine Energie.')}</p>}
    </Card>
  );
}

/** What stands in a secret file. `win`: what it has brought, or why nothing. */
export function FileCard({ title, text, win, onClose }: { title: string; text: string; win: number | string; onClose(): void }) {
  const t = useT(), keys = useDevice((s) => s.device !== 'touch'), found = useGuide((s) => filed(s.found));
  return (
    <Card id="secret-file" face={<div className="grid h-[clamp(5rem,26vh,9rem)] w-[clamp(4rem,min(20vh,22vw),7rem)] shrink-0 place-items-center bg-[#b01c29] shadow-[inset_0_0_0_5px_#d23a46]" aria-hidden="true"><b className="label -rotate-12 border-2 border-gold px-1 text-center text-[0.85rem] leading-tight text-gold">{t('Streng geheim')}</b></div>} title={title} onBack={onClose} actions={<button type="button" className="btn btn-red" data-autofocus="" data-testid="file-close" onClick={onClose}>{keys && <HintButton hint="confirm" />}{t('Zu den Akten')}</button>}>
      <p className="mt-1 leading-snug">{t(text)}</p>
      <p className="label mt-3 text-[0.95rem] text-gold" data-testid="file-win">{typeof win === 'string' ? `${win} ` : ''}{t(typeof win === 'string' ? 'Akten {n} von {all}' : '+{d} Credits · Akten {n} von {all}', { d: win, n: found, all: FILES.length })}</p>
    </Card>
  );
}

/** How far it still is, while a robot shows the way. */
export function WayChip({ title = 'Folge dem Roboter', name, far }: { title?: string; name: string; far(): number }) {
  const t = useT(); useNow(400);
  return <p className="label border-l-4 border-[#4fe3ff] bg-ink/80 px-3 py-2 text-[0.98rem]" data-testid="guide-way" role="status">{t(title)}<span className="block text-[0.86rem] text-paper/80">{t(name)} · <span className="tabular-nums">{metres(far())}</span></span></p>;
}

/** What somebody on a job has to know now, besides the time. */
function hint(t: ReturnType<typeof useT>, job: Job, d: number): string {
  const { kind, wish, left, all } = job, far = metres(d), done = all > 1 ? `${all - left.length}/${all} · ` : '';
  if (job.waits) return t('Nimm ein Fahrzeug, dann läuft die Uhr.');
  // for a moment it is still there after its last stop
  if (!left.length && kind !== 'drift' && kind !== 'deal') return done;
  switch (kind) {
    case 'lost': return t(heat(d));
    case 'drift': return t('Drift: {n} von {all} m', { n: Math.floor(job.drifted), all: DRIFT });
    case 'taxi': return left.length === 2 ? `${t('Zum Fahrgast')} · ${far}` : `${job.cross ? t('Der Fahrgast ist sauer!') : wish!.id === 'drift' && job.drifted > 8 ? t('Zum Ziel') : t(wish!.ask)} · ${far}`;
    case 'photo': return `${done}${d < 45 ? t('Schau den Ort an') : far}`;
    case 'drone': return `${t(d < NEAR ? 'Zu nah!' : d > FAR ? 'Zu weit weg!' : 'Abstand passt')} · ${far}`;
    case 'deal': return WHO.map(({ short }, i) => `${t(short)} ${job.deal!.moods[i]}`).join(' · ') + ` · ${t('Ziel: alle auf {n}', { n: EVEN })}`;
    case 'clues': return `${done}${t(RIDDLES[left[0].id!])}`;
    default: return done + far;
  }
}

/** The job somebody is on: what is left of the time and of the stops, and how far it is, or how warm. */
export function JobChip({ job, at }: { job: Job; at(): { x: number; z: number } }) {
  const t = useT(); useNow(200);
  const { x, z } = at(), goal = job.left.length ? job.goal(x, z) : null, bad = job.cross || job.doubt > 0, d = goal ? Math.hypot(goal.x - x, goal.z - z) : 0, s = Math.ceil(job.time);
  return <p className="label border-l-4 border-gold bg-ink/80 px-3 py-2 text-[0.98rem]" data-testid="job" data-left={job.left.length}>{t(JOBS[job.kind].name)} <span className={`tabular-nums ${s <= 10 ? 'text-[#ff7061]' : 'text-gold'}`}>{Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</span>
    <span className={`block max-w-72 text-[0.86rem] whitespace-normal tabular-nums ${bad ? 'text-[#ff7061]' : 'text-paper/80'}`}>{hint(t, job, d)}</span></p>;
}
