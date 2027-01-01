import { useEffect, useRef, useState } from 'react';
import { useDevice } from '@/app/device';
import { HintButton } from '@/components/ui/HintBar';
import { Card } from '@/components/world-fight/Card';
import { useT } from '@/hooks/useT';
import { useGuide } from '@/store/guide';
import { type Drones, GIFT, LIGHT, LIGHTS, PRESS, TALKS, TRIP } from '@/world/guide/drones';
import { DRONE_ICON, GIFT_IDS, GIFTS, type GiftId, giftOf, LIGHT_PICTURES, LIGHT_TEXTS, nextGift, NOTES, PARCEL_TEXTS, PRESS_TEXTS, STATEMENTS } from '@/world/guide/droneTexts';
import { useNow } from './EnergyChip';

/** What can be heard of a port: a drone sets out, puts down its parcel, which is opened; the press arrives, and sends; a picture of light is complete; and somebody wants to steer the drone with the camera. */
export type PortAct = 'order' | 'down' | 'open' | 'asks' | 'air' | 'light' | 'film';
interface Props { port: number; drones: Drones; /** something has happened that can be heard */ onAct(what: PortAct): void; onClose(): void }

const CHOICE = 'btn w-full px-3! text-[1.02rem]! [@media(max-height:480px)]:py-1.5! [@media(max-height:480px)]:text-[0.86rem]!';
/** The desk of a port: it calls the drone with a present, and the parcel is opened here as well, the press, which makes something of its own of whatever one says, or a swarm that draws in the sky. Everything is free, and brings nothing but the present. */
export function PortCard({ port, drones, onAct, onClose }: Props) {
  const t = useT(), keys = useDevice((s) => s.device !== 'touch'), { found, mark } = useGuide(), have = GIFT_IDS.filter((id) => found.includes(giftOf(id))), all = GIFT_IDS.length;
  // what goes on there is not known to React: it is looked at a few times in a second
  useNow(150); const job = drones.jobs.get(port), mine = job?.from === null, press = mine && job.what === PRESS, art = mine && job.what === LIGHT, shines = art && job.age > LIGHTS.starts + LIGHTS.flies, waits = mine && !press && !art && job.open < 0 && job.age > TRIP.down + 0.3, asks = press && job.open < 0 && job.age > TALKS.there + 0.3 && job.age < TALKS.patience, air = press && job.open >= 0;
  const [count, setCount] = useState(() => Math.floor(Date.now() / 60_000)), [got, setGot] = useState<GiftId | null>(null), [went, setWent] = useState<'gift' | 'press' | null>(null), [picks, setPicks] = useState(false), talks = useRef<HTMLParagraphElement>(null);
  const order = (what: typeof GIFT | typeof PRESS) => { if (!drones.order(port, what === GIFT ? nextGift(found, count) : 0, what === GIFT && have.length === all, what)) return; setCount(count + 1); setGot(null); setWent(null); onAct('order'); };
  const draw = (i: number) => { setPicks(false); if (!drones.order(port, i, false, LIGHT)) return; setGot(null); setWent(null); onAct('order'); };
  const say = (i: number) => { if (drones.say(port, i)) onAct('air'); };
  const unpack = () => { const j = drones.open(port), id = j && GIFT_IDS[j.thing]; if (!id) return; setGot(id); mark({ found: [...found, giftOf(id)] }); onAct('open'); };
  const act = useRef(onAct); useEffect(() => { act.current = onAct; }, [onAct]); useEffect(() => { if (waits) act.current('down'); if (asks) act.current('asks'); if (shines) act.current('light'); }, [waits, asks, shines]);
  // a parcel that nobody has opened is gone again, and so is the press when nobody tells it anything
  const had = useRef(went); useEffect(() => { if (waits || asks) had.current = waits ? 'gift' : 'press'; else if (had.current) { if (!got && !air) setWent(had.current); had.current = null; } }, [waits, asks, got, air]);
  const state = got ? 'open' : waits ? 'waits' : asks ? 'asks' : air ? 'air' : went ? 'back' : press ? 'press' : art ? 'light' : picks && !job ? 'pick' : mine ? 'comes' : job ? 'busy' : 'free', said = { open: got ? t(GIFTS[got].text) : '', waits: t(PARCEL_TEXTS.lies), comes: t(PARCEL_TEXTS.comes[count % PARCEL_TEXTS.comes.length]), busy: t(PARCEL_TEXTS.busy), back: t(went === 'press' ? PRESS_TEXTS.back : PARCEL_TEXTS.back), press: t(PRESS_TEXTS.comes), pick: t(LIGHT_TEXTS.pick), light: t(shines ? LIGHT_PICTURES[job.thing]?.text ?? '' : LIGHT_TEXTS.comes), asks: t(PRESS_TEXTS.asks), air: <>{t(PRESS_TEXTS.made)} <strong className="block text-[1.12em] text-[#ff5fb8]" data-testid="port-headline">{t(STATEMENTS[job?.thing ?? 0]?.[1] ?? '')}</strong></>, free: t(have.length === all ? PARCEL_TEXTS.all : PARCEL_TEXTS.hello) }[state];
  // on a small screen the answer comes back into sight when the button below was pressed
  useEffect(() => { talks.current?.scrollIntoView({ block: 'nearest' }); }, [state]);
  return (
    <Card side id="port" title={t('Drohnenport')} onBack={onClose} face={
      <svg viewBox="0 0 24 24" className="h-[clamp(4rem,22vh,8rem)] w-[clamp(4.5rem,min(24vh,24vw),8.8rem)] shrink-0 bg-[linear-gradient(160deg,#16303a,#05070b_60%)] p-3 [clip-path:polygon(12%_0,88%_0,100%_32%,90%_100%,10%_100%,0_32%)] drop-shadow-[0_0_10px_#35c8ff]" aria-hidden="true"><path d={DRONE_ICON} fill="#7fe4ff" /></svg>
    } actions={<button type="button" className="btn" data-sound="back" data-testid="port-close" onClick={onClose}>{keys && <HintButton hint="back" />}{t('Weitergehen')}</button>} choice={
      waits ? <button key="open" type="button" className="btn btn-primary w-full" data-testid="port-open" data-autofocus="" onClick={unpack}>{t('Wahlgeschenk öffnen')}</button>
        : asks ? <div key="asks" className="grid gap-2 [@media(max-height:480px)]:grid-cols-2" role="group" aria-label={t('Dein Statement')}>{STATEMENTS.map(([words], i) => <button key={words} type="button" className="btn w-full [@media(max-height:480px)]:px-3! [@media(max-height:480px)]:text-[0.86rem]!" data-testid={`port-say-${i}`} data-autofocus={i ? undefined : ''} onClick={() => say(i)}>{t(words)}</button>)}</div>
        : state === 'pick' ? <div key="pick" className="grid grid-cols-2 gap-2 [@media(max-height:480px)]:grid-cols-3" role="group" aria-label={t('Lichtbild wählen')}>{LIGHT_PICTURES.map(({ name }, i) => <button key={name} type="button" className="btn w-full px-3! text-[1rem]! [@media(max-height:480px)]:text-[0.84rem]!" data-testid={`port-light-${i}`} data-autofocus={i ? undefined : ''} onClick={() => draw(i)}>{t(name)}</button>)}</div>
        : <div key="order" className="grid grid-cols-2 gap-2"><button type="button" className={CHOICE} data-testid="port-order" data-autofocus="" disabled={!!job} onClick={() => order(GIFT)}>{t(job && !got && !press && !art ? 'Die Drohne kommt …' : have.length ? 'Noch ein Wahlgeschenk bestellen' : 'Wahlgeschenk bestellen')}</button><button type="button" className={CHOICE} data-testid="port-press" disabled={!!job} onClick={() => order(PRESS)}>{t(air ? 'Kanal Null sendet' : press ? 'Kanal Null kommt …' : 'Presse rufen')}</button><button type="button" className={CHOICE} data-testid="port-light" disabled={!!job} onClick={() => { setWent(null); setGot(null); setPicks(true); }}>{t(art ? 'Der Schwarm fliegt' : 'Lichtbild zeigen')}</button><button type="button" className={CHOICE} data-testid="port-film" disabled={mine} onClick={() => onAct('film')}>{t('Kameradrohne steuern')}</button></div>
    }>
      <p className="label text-[0.9rem] text-[#7fe4ff]">{got ? t(GIFTS[got].name) : t(art ? LIGHT_PICTURES[job.thing]?.name ?? '' : press ? 'Kanal Null, live vom Drohnenport' : 'Ministerium für Versprechen, Abteilung Versand')}</p>
      <p ref={talks} className={`mt-1 scroll-mt-16 leading-snug ${asks || state === 'pick' ? '' : 'min-h-[3.9em] [@media(max-height:480px)]:min-h-0'}`} role="status" data-testid="port-said" data-state={state}>{said}</p>
      {!asks && state !== 'pick' && <p className="mt-2 flex flex-wrap items-center gap-x-[3%] gap-y-1.5 text-[0.9rem]" data-testid="port-gifts" data-gifts={have.length}><span className="flex basis-full flex-wrap justify-between gap-x-3 whitespace-nowrap text-gold"><span>{t('Wahlgeschenke {n} von {all}', { n: have.length, all })}</span><span data-testid="port-notes">{t('Dachnotizen {n} von {all}', { n: NOTES.filter((n) => found.includes(n.id)).length, all: NOTES.length })}</span></span>{GIFT_IDS.map((id) => <span key={id} aria-hidden="true" title={have.includes(id) ? t(GIFTS[id].name) : undefined} className={`h-2.5 w-2.5 [@media(max-height:480px)]:hidden ${have.includes(id) ? 'bg-gold shadow-[0_0_8px_#ffc247]' : 'bg-paper/20'}`} />)}</p>}
    </Card>
  );
}
