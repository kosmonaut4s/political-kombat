import { useState } from 'react';
import { useT } from '@/hooks/useT';
import { wrong } from '@/services/economy';
import { useGuide } from '@/store/guide';
import { putLife, useLife } from '@/store/life';
import { type District, DISTRICTS, PREVIEW, STAGES } from '@/world/city/life';
import { LifeStage } from './LifeBars';

/** The admin looks at every stage of a district, only in this browser, has the whole change shown as a film, or sets it for everybody. */
export function LifeBox({ onFilm, onRepair }: { onFilm(): void; onRepair(d: District): void }) {
  const t = useT(), { all, shown } = useLife(), [said, setSaid] = useState(''), [sure, setSure] = useState(false), [at, setAt] = useState(DISTRICTS[0]), { id, name } = at, d = all.find((e) => e.id === id), pick = shown && PREVIEW.indexOf(shown);
  const show = (levels: typeof shown) => { setSure(false); setSaid(''); useLife.setState({ shown: levels, lit: {} }); };
  return <div data-testid="life-box">
    <h3 className="label">{t('Stadtaufbau')}<span className="text-mute"> · {t(name)}</span></h3>
    <div className="seg">{DISTRICTS.map((e) => <button key={e.id} type="button" data-district={e.id} aria-pressed={e === at} onClick={() => { setAt(e); setSure(false); setSaid(''); }}>{t(e.name)}</button>)}</div>
    <div className="seg"><button type="button" data-testid="life-dark" onClick={() => { show(null); useGuide.getState().mark({ light: {}, walked: {} }); setSaid(t('Dein Platz ist wieder dunkel. Fang irgendwo an.')); }}>{t('Mein Licht ausschalten')}</button></div>
    {d && <><p className="text-mute">{t('Ganz Berlin zusammen')}</p><LifeStage d={d} /></>}
    <div className="seg">{STAGES.map((s, i) => <button key={s.name} type="button" data-preview={i} aria-pressed={pick === i} onClick={() => show(PREVIEW[i])}>{i + 1} · {t(s.name)}</button>)}<button type="button" data-preview="real" aria-pressed={!shown} onClick={() => show(null)}>{t('Echter Stand')}</button></div>
    <div className="seg"><button type="button" data-testid="life-repair" onClick={() => onRepair(at)}>{t('Nächste Reparatur zeigen')}</button>{at === DISTRICTS[0] && <button type="button" data-testid="life-film" onClick={onFilm}>{t('Verwandlung als Film')}</button>}
      {shown && d && <button type="button" data-testid="life-put" onClick={() => { if (!sure) { setSure(true); return; } setSure(false); void putLife(id, shown).then((r) => { if (r.ok) useLife.setState({ shown: null, lit: {} }); setSaid(r.ok ? t('Gilt jetzt für alle Spieler.') : wrong(r)); }); }}>{t(sure ? 'Wirklich für alle Spieler setzen' : 'Diese Stufe für alle setzen')}</button>}</div>
    <p className="text-mute" role="status">{said || (shown ? t('Nur Du siehst diese Vorschau.') : '')}</p>
  </div>;
}
