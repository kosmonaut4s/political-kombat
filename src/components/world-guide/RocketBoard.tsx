import { useState } from 'react';
import { useT } from '@/hooks/useT';
import { useRocket } from '@/store/rocket';
import { type End, ENDS } from '@/world/rocket/links';
import { condition, FUEL, has, KIT, MISSIONS, next, type Part, PARTS, share } from '@/world/rocket/plan';
import { RocketCheck } from './RocketCheck';

interface Props { /** what it opens with: a console of the site leads straight to its own work */ first?: 'check'; onBegin(): void; onBuild(p: Part): void; onSeek(p: Part): void; onSuit(): void; /** false when it is not paid */ onFuel(): Promise<boolean>; onChecked(): void; onFly(to: End): void }
/** The desk of the space port: where the whole undertaking stands, what the rocket and its pilot still need, and where it flies. */
export function RocketBoard({ first, onBegin, onBuild, onSeek, onSuit, onFuel, onChecked, onFly }: Props) {
  const t = useT(), r = useRocket(), step = next(r), [testing, setTesting] = useState(first === 'check' && step.do === 'check'), [busy, setBusy] = useState(false), ready = r.built >= PARTS.length;
  if (!r.begun) return <div data-testid="rocket-board" data-step="begin"><p className="leading-relaxed">{t('Hier sollte längst eine Rakete stehen. Die letzte wurde vom Amt zerlegt, weil die Plakette fehlte. Übernimmst Du die Baustelle? Du brauchst zehn Bauteile und drei Teile Ausrüstung. Dann fliegst Du von Berlin in die Pixelwelt und zurück.')}</p>
    <button type="button" className="btn btn-red mt-4" data-autofocus="" data-testid="rocket-begin" onClick={onBegin}>{t('Baustelle übernehmen')}</button></div>;
  if (testing) return <div data-testid="rocket-board" data-step="testing"><RocketCheck turn={r.starts} onDone={() => { setTesting(false); onChecked(); }} /></div>;
  const mission = MISSIONS.findIndex((m) => !m.done(r)), now = MISSIONS[mission];
  const row = (p: Part, i: number, built: boolean) => {
    const [have, all] = share(r, p), there = have >= all, mine = step.do === 'build' && step.part === p, lies = 'find' in p.how && !there, price = 'find' in p.how ? p.how.price : undefined;
    return <li key={p.id} className="flex items-center gap-3 border-b border-edge py-2" data-part={p.id} data-state={built ? 'built' : there ? 'there' : 'open'}>
      <span className={`title w-7 shrink-0 text-center text-2xl ${built ? 'text-[#7dff9b]' : there ? 'text-[#4fe3ff]' : 'text-mute'}`} aria-hidden="true">{built ? '✓' : i + 1}</span>
      <span className="min-w-0 flex-1"><b className="block">{t(p.name)}{!('find' in p.how) && !built && <span className="ml-2 tabular-nums text-[#ffc14d]">{have}/{all}</span>}{price && !there && <span className="ml-2 tabular-nums text-[#ffc14d]">{t('{n} Credits', { n: price })}</span>}<span className="ml-2 text-[0.86rem] font-normal text-mute">{t(p.use)}</span></b><span className="block text-[0.92rem] text-paper/80">{t(there ? p.text : p.hint)}</span></span>
      {mine && <button type="button" className="btn btn-red shrink-0" data-autofocus="" data-testid="rocket-build" onClick={() => onBuild(p)}>{t('Einbauen')}</button>}
      {lies && <button type="button" className="btn shrink-0" data-testid={`rocket-seek-${p.id}`} onClick={() => onSeek(p)}>{t('Suchgebiet')}</button>}
      {!mine && !lies && !built && <span className="label shrink-0 text-[0.86rem] text-mute">{t(there ? 'Liegt bereit' : 'Offen')}</span>}
    </li>;
  };
  const dial = (name: string, percent: number, text: string, good: boolean) => <div className="min-w-[8.5rem] flex-1 border border-edge bg-ink/40 p-2"><span className="label text-[0.86rem] text-mute">{t(name)}</span><b className={`block tabular-nums ${good ? 'text-[#7dff9b]' : 'text-[#ffc14d]'}`}>{text}</b><span className="mt-1 block h-1.5 bg-paper/15" aria-hidden="true"><span className="block h-full bg-gradient-to-r from-[#17c9ff] to-[#ff3fa4]" style={{ width: `${percent}%` }} /></span></div>;
  const kitted = KIT.filter((p) => has(r, p)).length, fit = condition(r), cleared = step.do === 'fly' || step.do === 'suit';
  return <div data-testid="rocket-board" data-step={step.do}>
    {now ? <div className="mb-3 border-l-4 border-[#ff3fa4] bg-ink/40 p-3" data-testid="rocket-mission" data-mission={mission + 1}><span className="label text-[0.86rem] text-mute">{t('Mission {n} von {all}', { n: mission + 1, all: MISSIONS.length })}</span><b className="block text-lg">{t(now.name)}</b><span className="text-[0.95rem]">{t(now.text)}</span><span className="mt-2 flex gap-1" aria-hidden="true">{MISSIONS.map((m, i) => <span key={m.name} className={`h-1.5 flex-1 ${m.done(r) ? 'bg-[#7dff9b]' : i === mission ? 'bg-[#ffc14d]' : 'bg-paper/20'}`} />)}</span></div>
      : <p className="mb-3 border-l-4 border-[#7dff9b] bg-ink/40 p-3" data-testid="rocket-mission" data-mission="done">{t('Alle zehn Missionen geschafft. Der Raumhafen läuft pünktlicher als jeder Bahnhof.')}</p>}
    <div className="flex flex-wrap gap-2">{dial('Montage', (r.built / PARTS.length) * 100, `${r.built}/${PARTS.length}`, ready)}{dial('Treibstoff', r.fuel, `${r.fuel} %`, r.fuel >= 100)}{dial('Zustand', fit, `${fit} %`, fit >= 100)}{dial('Freigabe', cleared ? 100 : 0, t(cleared ? 'Erteilt' : 'Steht aus'), cleared)}</div>
    <div className="my-4 flex flex-wrap items-center gap-2">
      {ready && r.fuel < 100 && <button type="button" className="btn btn-red" data-testid="rocket-fuel" {...(step.do === 'fuel' && { 'data-autofocus': '' })} disabled={busy} onClick={() => { setBusy(true); void onFuel().finally(() => setBusy(false)); }}>{t('Volltanken: {n} Credits', { n: FUEL.price })}</button>}
      {step.do === 'check' && <button type="button" className="btn btn-red" data-autofocus="" data-testid="rocket-test" onClick={() => setTesting(true)}>{t('Systeme prüfen')}</button>}
      {r.got.includes('anzug') && <button type="button" className="btn" data-testid="rocket-suit" {...(step.do === 'suit' && { 'data-autofocus': '' })} onClick={onSuit}>{t(r.suited ? 'Raumanzug ausziehen' : 'Raumanzug anziehen')}</button>}
      {(Object.keys(ENDS) as End[]).map((to) => <button key={to} type="button" className="btn btn-red" data-testid={`rocket-fly-${to}`} disabled={step.do !== 'fly'} onClick={() => onFly(to)}>{t('Start: {ort}', { ort: t(ENDS[to]) })}</button>)}
      {step.do !== 'fly' && <p className="text-[0.92rem] text-mute">{t(step.do === 'suit' ? 'Alles da. Ohne Raumanzug startet hier niemand.' : step.do === 'fuel' ? 'Der Tank ist nicht voll. Jeder Auftrag in der Stadt bringt 25 Prozent, die Zapfsäule alles auf einmal.' : step.do === 'check' ? 'Vor jedem Start werden alle Systeme geprüft. So will es die Verordnung.' : 'Start erst mit fertiger Rakete und voller Ausrüstung.')}</p>}
    </div>
    <h3 className="label">{t('Rakete')}<span className="text-mute"> · {r.built}/{PARTS.length} · {t('von unten nach oben')}</span></h3>
    <ol>{PARTS.map((p, i) => row(p, i, i < r.built))}</ol>
    <h3 className="label mt-4">{t('Ausrüstung')}<span className="text-mute"> · {kitted}/{KIT.length}</span></h3>
    <ol>{KIT.map((p, i) => row(p, i, has(r, p)))}</ol>
  </div>;
}
