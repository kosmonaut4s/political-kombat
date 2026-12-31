import { useLayoutEffect, useRef } from 'react';
import { enableMenuNav } from '@/app/menuNav';
import { useDevice } from '@/app/device';
import { useBack } from '@/hooks/useBack';
import { useT } from '@/hooks/useT';
import { useMapView } from '@/store/mapView';
import type { useReach } from '@/store/reach';
import { lockOf, PARTS, STEPS, stepOf, TITLES } from '@/world/guide/ladder';
import { type Layer, LAYERS } from '@/world/plan/marks';

const NAMES: Readonly<Record<Layer, string>> = {
  places: 'Berühmte Orte', still: 'Orte der Stille', arenas: 'Arenen', roofs: 'Dachpartys', stations: 'U-Bahn', tasks: 'Aufträge', files: 'Geheimakten', secrets: 'Geheimnisse', rivals: 'Gegner', beaten: 'Besiegte Gegner',
  life: 'Stadtaufbau', fest: 'Stadtereignis', locked: 'Noch Verschlossenes', names: 'Straßennamen', fellows: 'Mitspieler (Minikarte)', robots: 'Roboter (Minikarte)', news: 'Neu in Berlin',
};
/** What has to be open first before any of it is on the map. */
const NEEDS: Readonly<Partial<Record<Layer, string>>> = { files: 'akten', secrets: 'geheimnisse' };

/** How far somebody is in the city, what opens next, and what of all this is to be seen on the maps. */
export function MapFilter({ reach: { done, percent }, admin, onClose }: { reach: ReturnType<typeof useReach>; /** sees what is new, too */ admin: boolean; onClose(): void }) {
  const t = useT(), box = useRef<HTMLElement>(null), touch = useDevice((s) => s.device === 'touch'), { off, show } = useMapView(), all = LAYERS.filter((l) => admin || l !== 'news'), step = stepOf(percent), next = STEPS[step + 1];
  useBack(onClose);
  useLayoutEffect(() => {
    const old = document.activeElement as HTMLElement | null; enableMenuNav(true); if (!touch) box.current!.querySelector<HTMLElement>('[data-autofocus]')!.focus({ preventScroll: true });
    return () => { enableMenuNav(false); if (old?.isConnected) old.focus({ preventScroll: true }); };
  }, [touch]);
  return (
    <section ref={box} className="map-filter scroll" data-modal="" data-apart="" role="dialog" aria-label={t('Filter')} data-testid="map-filter">
      <div><header><h3 className="title">{t('Stadtfortschritt')}</h3><b className="title tabular-nums" data-testid="reach-percent">{percent} %</b></header>
      <div className="map-bar" role="progressbar" aria-label={t('Stadtfortschritt')} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${percent}%` }} /></div>
      <p><b className="text-gold">{t('Stufe {n}: {name}', { n: step + 1, name: t(STEPS[step].name) })}</b></p>
      <p className="text-mute">{t('Es zählen: Gegner, Arenen, Aufträge, besuchte Orte, Dachpartys, Akten und Geheimnisse.')}</p>
      {next && <p data-testid="reach-next"><b>{t('„{name}“ ab {n} %', { name: t(next.name), n: next.at })}</b>{!!next.opens.length && <>{': '}{next.opens.map((id) => t(TITLES.get(id)!)).join(', ')}</>}</p>}</div>
      <div><div className="map-both"><h3 className="title">{t('Auf der Karte')}</h3><div className="seg"><button type="button" data-testid="filter-all" aria-pressed={!off.length} onClick={() => show(all, true)}>{t('Alles an')}</button><button type="button" data-testid="filter-none" aria-pressed={off.length === all.length} onClick={() => show(all, false)}>{t('Alles aus')}</button></div></div>
      <ul>{all.map((l, i) => { const on = !off.includes(l), part = PARTS.find((p) => p.layer === (l === 'beaten' ? 'rivals' : l)), need = NEEDS[l] && lockOf(done, percent, NEEDS[l]); return (
        <li key={l}><button type="button" role="switch" aria-checked={on} data-layer={l} data-autofocus={i ? undefined : ''} onClick={() => show([l], !on)}><i aria-hidden="true" /><span>{t(NAMES[l])}</span>{l !== 'rivals' && part && <b className="tabular-nums">{part.n(done)}/{part.all}</b>}{need !== undefined && <em>{t('ab {n} %', { n: need })}</em>}</button></li>); })}</ul>
      <button type="button" className="btn btn-red" data-sound="back" data-testid="filter-close" onClick={onClose}>{t('Fertig')}</button></div>
    </section>
  );
}
