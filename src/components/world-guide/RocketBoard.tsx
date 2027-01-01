import { useT } from '@/hooks/useT';
import { useRocket } from '@/store/rocket';
import { type End, ENDS } from '@/world/rocket/links';
import { has, KIT, next, type Part, PARTS, share } from '@/world/rocket/plan';

interface Props { onBegin(): void; onBuild(p: Part): void; onSeek(p: Part): void; onSuit(): void; onFly(to: End): void }
/** The desk of the space port: what the rocket still needs, what its pilot still needs, and where it flies. */
export function RocketBoard({ onBegin, onBuild, onSeek, onSuit, onFly }: Props) {
  const t = useT(), r = useRocket(), step = next(r);
  if (!r.begun) return <div data-testid="rocket-board" data-step="begin"><p className="leading-relaxed">{t('Hier sollte längst eine Rakete stehen. Die letzte wurde vom Amt zerlegt, weil die Plakette fehlte. Übernimmst Du die Baustelle? Du brauchst fünf Bauteile und drei Teile Ausrüstung. Dann fliegst Du von Berlin in die Pixelwelt und zurück.')}</p>
    <button type="button" className="btn btn-red mt-4" data-autofocus="" data-testid="rocket-begin" onClick={onBegin}>{t('Baustelle übernehmen')}</button></div>;
  const row = (p: Part, i: number, built: boolean) => {
    const [now, all] = share(r, p), there = now >= all, mine = step.do === 'build' && step.part === p, lies = 'find' in p.how && !there;
    return <li key={p.id} className="flex items-center gap-3 border-b border-edge py-2" data-part={p.id} data-state={built ? 'built' : there ? 'there' : 'open'}>
      <span className={`title w-7 shrink-0 text-center text-2xl ${built ? 'text-[#7dff9b]' : there ? 'text-[#4fe3ff]' : 'text-mute'}`} aria-hidden="true">{built ? '✓' : i + 1}</span>
      <span className="min-w-0 flex-1"><b className="block">{t(p.name)}{!('find' in p.how) && !built && <span className="ml-2 tabular-nums text-[#ffc14d]">{now}/{all}</span>}</b><span className="block text-[0.92rem] text-paper/80">{t(there ? p.text : p.hint)}</span></span>
      {mine && <button type="button" className="btn btn-red shrink-0" data-autofocus="" data-testid="rocket-build" onClick={() => onBuild(p)}>{t('Einbauen')}</button>}
      {lies && <button type="button" className="btn shrink-0" data-testid={`rocket-seek-${p.id}`} onClick={() => onSeek(p)}>{t('Suchgebiet')}</button>}
      {!mine && !lies && !built && <span className="label shrink-0 text-[0.86rem] text-mute">{t(there ? 'Liegt bereit' : 'Offen')}</span>}
    </li>;
  };
  return <div data-testid="rocket-board" data-step={step.do}>
    <h3 className="label">{t('Rakete')}<span className="text-mute"> · {r.built}/{PARTS.length} · {t('von unten nach oben')}</span></h3>
    <ol>{PARTS.map((p, i) => row(p, i, i < r.built))}</ol>
    <h3 className="label mt-4">{t('Ausrüstung')}<span className="text-mute"> · {KIT.filter((p) => has(r, p)).length}/{KIT.length}</span></h3>
    <ol>{KIT.map((p, i) => row(p, i, has(r, p)))}</ol>
    <div className="mt-4 flex flex-wrap items-center gap-2">
      {r.got.includes('anzug') && <button type="button" className="btn" data-testid="rocket-suit" {...(step.do === 'suit' && { 'data-autofocus': '' })} onClick={onSuit}>{t(r.suited ? 'Raumanzug ausziehen' : 'Raumanzug anziehen')}</button>}
      {(Object.keys(ENDS) as End[]).map((to) => <button key={to} type="button" className="btn btn-red" data-testid={`rocket-fly-${to}`} disabled={step.do !== 'fly'} onClick={() => onFly(to)}>{t('Start: {ort}', { ort: t(ENDS[to]) })}</button>)}
      {step.do !== 'fly' && <p className="text-[0.92rem] text-mute">{t(step.do === 'suit' ? 'Alles da. Ohne Raumanzug startet hier niemand.' : 'Start erst mit fertiger Rakete und voller Ausrüstung.')}</p>}
    </div>
  </div>;
}
