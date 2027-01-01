import { useEffect, useRef, useState } from 'react';
import { useDevice } from '@/app/device';
import { HintButton } from '@/components/ui/HintBar';
import { Card } from '@/components/world-fight/Card';
import { useT } from '@/hooks/useT';
import { useGuide } from '@/store/guide';
import { type Drones, TRIP } from '@/world/guide/drones';
import { DRONE_ICON, GIFT_IDS, GIFTS, type GiftId, giftOf, nextGift, PARCEL_TEXTS } from '@/world/guide/droneTexts';
import { useNow } from './EnergyChip';

interface Props { port: number; drones: Drones; /** something has happened that can be heard */ onAct(what: 'order' | 'down' | 'open'): void; onClose(): void }

/** The desk of a port: it calls the drone with a present, and the parcel is opened here as well. Everything is free, and brings nothing but the present. */
export function PortCard({ port, drones, onAct, onClose }: Props) {
  const t = useT(), keys = useDevice((s) => s.device !== 'touch'), { found, mark } = useGuide(), have = GIFT_IDS.filter((id) => found.includes(giftOf(id))), all = GIFT_IDS.length;
  // what goes on there is not known to React: it is looked at a few times in a second
  useNow(150); const job = drones.jobs.get(port), mine = job?.from === null, waits = mine && job.open < 0 && job.age > TRIP.down + 0.3, open = mine && job.open >= 0;
  const [count, setCount] = useState(() => Math.floor(Date.now() / 60_000)), [got, setGot] = useState<GiftId | null>(null), [went, setWent] = useState(false), talks = useRef<HTMLParagraphElement>(null);
  const order = () => { if (!drones.order(port, nextGift(found, count), have.length === all)) return; setCount(count + 1); setGot(null); setWent(false); onAct('order'); };
  const unpack = () => { const j = drones.open(port), id = j && GIFT_IDS[j.gift]; if (!id) return; setGot(id); mark({ found: [...found, giftOf(id)] }); onAct('open'); };
  const act = useRef(onAct); useEffect(() => { act.current = onAct; }, [onAct]); useEffect(() => { if (waits) act.current('down'); }, [waits]);
  // a parcel that nobody has opened is gone again
  const had = useRef(false); useEffect(() => { if (waits) had.current = true; else if (had.current) { had.current = false; if (!job) setWent(true); } }, [waits, job]);
  const state = got ? 'open' : waits ? 'waits' : mine ? 'comes' : job ? 'busy' : went ? 'back' : 'free', said = { open: got ? t(GIFTS[got].text) : '', waits: t(PARCEL_TEXTS.lies), comes: t(PARCEL_TEXTS.comes[count % PARCEL_TEXTS.comes.length]), busy: t(PARCEL_TEXTS.busy), back: t(PARCEL_TEXTS.back), free: t(have.length === all ? PARCEL_TEXTS.all : PARCEL_TEXTS.hello) }[state];
  // on a small screen the answer comes back into sight when the button below was pressed
  useEffect(() => { talks.current?.scrollIntoView({ block: 'nearest' }); }, [state]);
  return (
    <Card side id="port" title={t('Drohnenport')} onBack={onClose} face={
      <svg viewBox="0 0 24 24" className="h-[clamp(4rem,22vh,8rem)] w-[clamp(4.5rem,min(24vh,24vw),8.8rem)] shrink-0 bg-[linear-gradient(160deg,#16303a,#05070b_60%)] p-3 [clip-path:polygon(12%_0,88%_0,100%_32%,90%_100%,10%_100%,0_32%)] drop-shadow-[0_0_10px_#35c8ff]" aria-hidden="true"><path d={DRONE_ICON} fill="#7fe4ff" /></svg>
    } actions={<button type="button" className="btn" data-sound="back" data-testid="port-close" onClick={onClose}>{keys && <HintButton hint="back" />}{t('Weitergehen')}</button>} choice={
      waits ? <button key="open" type="button" className="btn btn-primary w-full" data-testid="port-open" data-autofocus="" onClick={unpack}>{t('Wahlgeschenk öffnen')}</button>
        : <button key="order" type="button" className="btn w-full" data-testid="port-order" data-autofocus="" disabled={!!job} onClick={order}>{t(mine && !open ? 'Die Drohne kommt …' : have.length ? 'Noch ein Wahlgeschenk bestellen' : 'Wahlgeschenk bestellen')}</button>
    }>
      <p className="label text-[0.9rem] text-[#7fe4ff]">{got ? t(GIFTS[got].name) : t('Ministerium für Versprechen, Abteilung Versand')}</p>
      <p ref={talks} className="mt-1 min-h-[3.9em] scroll-mt-16 leading-snug" role="status" data-testid="port-said" data-state={state}>{said}</p>
      <p className="mt-2 flex flex-wrap items-center gap-x-[3%] gap-y-1.5 text-[0.9rem]" data-testid="port-gifts" data-gifts={have.length}><span className="basis-full text-gold">{t('Wahlgeschenke {n} von {all}', { n: have.length, all })}</span>{GIFT_IDS.map((id) => <span key={id} aria-hidden="true" title={have.includes(id) ? t(GIFTS[id].name) : undefined} className={`h-2.5 w-2.5 ${have.includes(id) ? 'bg-gold shadow-[0_0_8px_#ffc247]' : 'bg-paper/20'}`} />)}</p>
    </Card>
  );
}
