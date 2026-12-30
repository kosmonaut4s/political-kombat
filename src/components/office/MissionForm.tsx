import { Range } from '@/components/ui/fields';
import { useT } from '@/hooks/useT';
import { type Mission, type MissionType, wrong } from '@/services/economy';
import { type Draft, send, useEconomy } from '@/store/economy';
import type { City, Desk } from './desk';
import { SMALL } from './desk';
import { APART, costOf, KINDS, limits, type Numbers } from './missionKinds';

const NUMBERS: readonly (readonly [Numbers, string, string])[] = [['reward', 'Belohnung je Person', 'C'], ['slots', 'Plätze', ''], ['winners', 'Bezahlte Gewinner', ''], ['wins', 'Nötige Siege', ''], ['seconds', 'Zeit für die Strecke', 's'], ['minutes', 'Zeit je Person', 'min'], ['days', 'Offen für Tage', '']];
const edit = (patch: Partial<Draft>) => useEconomy.setState((s) => (s.draft ? { draft: { ...s.draft, ...patch } } : {}));
/** Another kind or fewer people may not allow a number any more. */
function fit(d: Draft): Draft {
  const out = { ...d, points: d.points.slice(0, KINDS[d.type].points[1]) };
  for (const [what] of NUMBERS) { const l = limits(d.type, what, out.slots); if (l) out[what] = Math.max(l[0], Math.min(l[1], out[what])); }
  return out;
}
/** One more place for the mission that is being written; the reason when it does not fit. */
export function addPoint(x: number, z: number): string | null {
  const { draft: d } = useEconomy.getState(); if (!d) return null;
  if (d.points.length >= KINDS[d.type].points[1]) return wrong({ ok: false, error: 'points' });
  if (d.points.some((p) => Math.hypot(p.x - x, p.z - z) < APART)) return wrong({ ok: false, error: 'apart' });
  edit({ points: [...d.points, { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 }] }); return null;
}

export function MissionForm({ draft: d, desk, city, onDone }: { draft: Draft; desk: Desk; city?: City; onDone(): void }) {
  const t = useT(), { wallet } = useEconomy(), kind = KINDS[d.type], cost = costOf(d), has = wallet ? wallet.credits - wallet.gift : 0, full = d.points.length >= kind.points[1];
  const save = async (publish: boolean) => {
    if (d.title.trim().length < 3) { desk.say(wrong({ ok: false, error: 'title' })); return; }
    if (d.points.length < kind.points[0]) { desk.say(wrong({ ok: false, error: 'points' })); return; }
    const { seconds, wins, winners, id, ...rest } = d, body = { ...rest, title: d.title.trim(), text: d.text.trim(), ...(id && { id }), ...(d.type === 'timed' && { seconds }), ...(d.type === 'fight' && { wins }), ...(d.type === 'contest' && { winners }) };
    const r = await desk.run(async () => {
      const a = await send<{ mission: Mission }>('/missions/draft', body); if (!a.ok) return a;
      // refused from here on it is still there as a draft, and the next try changes that one
      edit({ id: a.value.mission.id });
      return publish ? send<{ mission: Mission }>('/missions/publish', { id: a.value.mission.id }) : a;
    }, publish ? 'Ausgeschrieben. Die Belohnung liegt bereit.' : 'Als Entwurf gesichert.');
    if (r) { useEconomy.setState({ draft: null }); onDone(); }
  };
  return (
    <div className="grid gap-4" data-testid="mission-form">
      <div>
        <div className="seg" role="group" aria-label={t('Art')}>{(Object.keys(KINDS) as MissionType[]).map((k) => <button key={k} type="button" aria-pressed={d.type === k} data-testid={`kind-${k}`} onClick={() => useEconomy.setState({ draft: fit({ ...d, type: k }) })}>{t(KINDS[k].name)}</button>)}</div>
        <p className="mt-1 text-[0.95rem] text-gold">{t(kind.say)}</p>
      </div>
      <label className="label block">{t('Name des Auftrags')}<input type="text" className="mt-1 block w-full bg-ink/70 p-3 normal-case" data-testid="mission-title" maxLength={60} value={d.title} onChange={(e) => edit({ title: e.target.value })} /></label>
      <label className="label block">{t('Was ist zu tun?')}<textarea className="mt-1 block w-full bg-ink/70 p-3 normal-case" data-testid="mission-text" rows={2} maxLength={400} value={d.text} onChange={(e) => edit({ text: e.target.value })} /></label>
      <div data-testid="mission-points">
        <p className="label">{t('Orte: {n} von {all}', { n: d.points.length, all: kind.points[1] })}{kind.points[0] < kind.points[1] && ` · ${t('mindestens {n}', { n: kind.points[0] })}`}{kind.ordered && ` · ${t('der Reihe nach')}`}</p>
        <ol className="mt-1">{d.points.map((p, i) => { const at = city?.here(); return <li key={`${p.x} ${p.z}`} className="flex items-center gap-3 border-t border-edge py-1.5"><b className="title text-lg text-gold">{i + 1}</b><span className="flex-1">{at ? t('{n} m entfernt', { n: Math.round(Math.hypot(p.x - at.x, p.z - at.z)) }) : `${Math.round(p.x)} / ${Math.round(p.z)}`}</span><button type="button" className="icon-btn" aria-label={t('Ort {n} entfernen', { n: i + 1 })} onClick={() => edit({ points: d.points.filter((_, k) => k !== i) })}>×</button></li>; })}</ol>
        {city ? !full && <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" className={SMALL} data-testid="point-here" onClick={() => { const { x, z } = city.here(), why = addPoint(x, z); desk.say(why ?? t('Ort gesetzt. Lauf ruhig weiter, der Entwurf wartet hier.')); }}>{t('Hier setzen')}</button>
          <button type="button" className={SMALL} data-testid="point-map" onClick={city.pick}>{t('Auf der Karte wählen')}</button>
        </div> : <p className="mt-1 text-[0.92rem] text-mute">{t('Orte setzt Du in Berlin: hinlaufen und das Bürgeramt öffnen, oder auf der Karte wählen.')}</p>}
      </div>
      <div className="grid gap-x-8 gap-y-2 sm:grid-cols-2">{NUMBERS.map(([what, name, unit]) => { const l = limits(d.type, what, d.slots); return l && (
        <div key={what}><p className="label text-[0.9rem]">{t(name)}</p>{l[0] === l[1] ? <p>{l[0]}</p> : <Range label={name} min={l[0]} max={l[1]} step={1} value={d[what]} onChange={(v) => useEconomy.setState({ draft: fit({ ...d, [what]: v }) })} format={(v) => `${v}${unit && `\u00a0${unit}`}`} />}</div>
      ); })}</div>
      <div className="border-t border-edge pt-3">
        <p className="text-[1.05rem]" data-testid="mission-cost">{t('Kostet zusammen {n} Credits.', { n: cost })} <span className={has < cost ? 'text-signal' : 'text-mute'}>{t('Selbst verdient hast Du {n}.', { n: has })}</span></p>
        <p className="mb-2 text-[0.92rem] text-mute">{t('Die Belohnung wird beim Ausschreiben zurückgelegt. Was niemand verdient, kommt zurück.')}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={`${SMALL} btn-red`} data-testid="mission-publish" onClick={() => void save(true)}>{t('Ausschreiben für {n} C', { n: cost })}</button>
          <button type="button" className={SMALL} onClick={() => void save(false)}>{t('Als Entwurf sichern')}</button>
          <button type="button" className={SMALL} onClick={() => { useEconomy.setState({ draft: null }); desk.say(''); }}>{t('Verwerfen')}</button>
        </div>
      </div>
    </div>
  );
}
