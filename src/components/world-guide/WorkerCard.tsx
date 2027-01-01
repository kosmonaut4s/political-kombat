import { useEffect, useRef, useState } from 'react';
import { useDevice } from '@/app/device';
import { HintButton } from '@/components/ui/HintBar';
import { Card } from '@/components/world-fight/Card';
import { useT } from '@/hooks/useT';
import { useGuide } from '@/store/guide';
import { resultOf, type Trade, type Worker, type Workers } from '@/world/guide/workers';
import { COUNTED, CREW, DONE, EACH, FORMS, LOST, POLLS, SHINES, SLIP, stampOf, TRADE_LIST, TURN, WAIT } from '@/world/guide/workerTexts';
import { SLOGANS } from '@/world/view/city/WorkerLook';
import { useNow } from './EnergyChip';

/** The light of each of them, as in the street. */
const LIGHT: Readonly<Record<Trade, string>> = { sweep: '#2cf0a4', lamp: '#ffc247', vote: '#a678ff', office: '#35c8ff', demo: '#ff4fc3' };
interface Props { who: Worker; crew: Workers; /** it has done something: with people who come and cheer, if `crowd` */ onAct(trade: Trade, crowd: boolean): void; onClose(): void }
interface Choice { id: string; name: string; use(): void; off?: boolean }

/** What one of the robots that work can do for whoever talks to it. Everything is free, and brings nothing but a stamp. */
export function WorkerCard({ who, crew, onAct, onClose }: Props) {
  const t = useT(), keys = useDevice((s) => s.device !== 'touch'), { trade } = who.round, { name, office, hello } = CREW[trade], { found, mark } = useGuide(), now = useNow(500), { line } = crew;
  const have = TRADE_LIST.filter((k) => found.includes(stampOf(k))), [count, setCount] = useState(() => who.n + Math.floor(Date.now() / 60_000)), [said, setSaid] = useState(t(hello)), [asks, setAsks] = useState(trade === 'vote');
  // on a small screen the answer comes back into sight when a button below was pressed
  const talks = useRef<HTMLParagraphElement>(null); useEffect(() => { talks.current?.scrollIntoView({ block: 'nearest' }); }, [said, asks]);
  // it has to go on: nobody keeps it for ever
  useEffect(() => { if (!who.held) onClose(); });
  /** `text` may be something that is only known when it has been done */
  const act = (n: number, text: string | (() => string), crowd = false) => { crew.do(who, n); setCount(count + 1); if (!have.includes(trade)) mark({ found: [...found, stampOf(trade)] }); setSaid(typeof text === 'string' ? text : text()); onAct(trade, crowd); }, next = <T,>(list: readonly T[]): T => list[count % list.length];
  const left = line.n ? line.until - now : 0, called = line.n > 0 && left <= 0 && left > -TURN, missed = line.n > 0 && left <= -TURN, poll = next(POLLS);
  // the board over its head shows the number that is up
  useEffect(() => { crew.show(who, called ? line.n : 0); return () => crew.show(who, 0); }, [crew, who, called, line]);
  const vote = (n: 1 | 2) => { act(n, () => { const [yes, no] = resultOf(who); return `${t('Ergebnis: {a} % gegen {b} %. Zusammen {c} %.', { a: yes, b: no, c: yes + no })} ${t(next(COUNTED))}`; }, true); setAsks(false); };
  const choices: Choice[] = {
    sweep: (): Choice[] => [{ id: 'lost', name: 'Was lag heute herum?', use: () => act(1, t(next(LOST))) }, { id: 'shine', name: 'Glanzrunde bestellen', use: () => act(1, t('Glanzrunde läuft. Wer jetzt noch Flecken auf der Weste hat, sieht sie.')) }],
    lamp: (): Choice[] => [{ id: 'light', name: 'Mach mal Licht!', use: () => act(1, t(next(SHINES)), true) }],
    vote: (): Choice[] => (asks ? [{ id: 'yes', name: poll[1], use: () => vote(1) }, { id: 'no', name: poll[2], use: () => vote(2) }] : [{ id: 'again', name: 'Noch eine Frage', use: () => setAsks(true) }]),
    office: (): Choice[] => [
      ...(called ? FORMS.map(([form, granted], i): Choice => ({ id: `form${i}`, name: form, use: () => { crew.line.n = 0; act(2, t(granted)); } }))
        : [{ id: 'number', name: line.n && !missed ? 'Bitte warten' : 'Nummer ziehen', off: line.n > 0 && !missed, use: () => act(1, () => t('Deine Nummer ist die {n}. Das geht schnell, sagt die Statistik von 1994.', { n: crew.draw(who, Date.now() + WAIT) })) }]),
      { id: 'slip', name: found.includes(SLIP) ? 'Laufzettel ist abgegeben' : 'Laufzettel abgeben', off: have.length < TRADE_LIST.length || found.includes(SLIP), use: () => { act(2, t(DONE), true); mark({ found: [...found, SLIP] }); } },
    ],
    demo: (): Choice[] => SLOGANS.map((s, i) => ({ id: `slogan${i}`, name: s, use: () => act(i + 1, t('Den nehme ich. Ich weiß nicht, was er bedeutet, aber laut ist er.'), true) })),
  }[trade]();
  const status = trade === 'vote' && asks ? t(poll[0]) : trade === 'office' && called ? t('Nummer {n}, bitte! Was darf es sein?', { n: line.n }) : trade === 'office' && missed ? t('Deine Nummer war dran, als Du nicht da warst. Zieh bitte eine neue.') : trade === 'office' && line.n ? `${said} ${t('Noch {k} vor Dir.', { k: Math.ceil(left / EACH) })}` : said;
  return (
    <Card side id="worker" title={name} onBack={onClose} face={
      <div className="flex h-[clamp(4rem,22vh,8rem)] w-[clamp(4.5rem,min(24vh,24vw),8.8rem)] shrink-0 items-center justify-center gap-[22%] bg-[linear-gradient(160deg,#252c38,#05070b_50%)] [clip-path:polygon(12%_0,88%_0,100%_32%,90%_100%,10%_100%,0_32%)]" aria-hidden="true">{[0, 1].map((i) => <i key={i} className="robot-eye h-[60%] w-[11%] rounded-[3px] bg-paper" style={{ boxShadow: `0 0 16px 4px ${LIGHT[trade]}` }} />)}</div>
    } actions={<button type="button" className="btn" data-sound="back" data-testid="worker-close" onClick={onClose}>{keys && <HintButton hint="back" />}{t('Weitergehen')}</button>} choice={
      <div className="grid grid-cols-2 gap-2 max-[420px]:grid-cols-1">
        {choices.map((c, i) => <button key={c.id} type="button" className="btn text-left text-[clamp(0.82rem,3.4vw,1.05rem)]! whitespace-normal! landscape:max-[950px]:text-[0.86rem]!" data-testid={`worker-${c.id}`} data-autofocus={i ? undefined : ''} disabled={c.off} onClick={c.use}>{t(c.name)}</button>)}
      </div>
    }>
      <p className="label text-[0.9rem]" style={{ color: LIGHT[trade] }}>{t(office)}</p>
      <p ref={talks} className="mt-1 min-h-[3.9em] scroll-mt-16 leading-snug" role="status" data-testid="worker-said">{status}</p>
      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.9rem]" data-testid="worker-stamps" data-stamps={have.length}><span className="text-gold">{t('Laufzettel {n} von {all}', { n: have.length, all: TRADE_LIST.length })}</span>{TRADE_LIST.map((k) => <span key={k} className={have.includes(k) ? 'font-bold' : 'opacity-50'} style={{ color: have.includes(k) ? LIGHT[k] : undefined }}>{have.includes(k) ? '✓ ' : '○ '}{t(CREW[k].stamp)}</span>)}</p>
    </Card>
  );
}
