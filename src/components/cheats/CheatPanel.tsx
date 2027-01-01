import { type CSSProperties, type ReactNode, useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { useAdmin } from '@/app/admin';
import { useDevice } from '@/app/device';
import { addBack } from '@/app/menuNav';
import { TOKEN_KEYS, useKeyLabels } from '@/components/MoveList';
import { DUMMY } from '@/components/TrainingPanel';
import { Choice } from '@/components/ui/fields';
import { STORY_HERO } from '@/game/characters/storyAvatar';
import { styles } from '@/game/characters/styles';
import { FightCheats } from '@/game/core/cheats';
import type { DummyMode, FightSession } from '@/game/core/FightSession';
import { useT } from '@/hooks/useT';
import { useCheats } from '@/store/cheats';
import { useStyle } from '@/store/style';
import './cheats.css';

interface Props { session?: FightSession | null; /** another style was chosen: whoever owns the session begins again with it */ onStyle?: () => void; /** the sections of the world, and what is in each; that of the fight comes after them */ tabs?: readonly (readonly [id: string, name: string])[]; children?: (tab: string) => ReactNode }

const FIGHT = ['fight', 'Kampf'] as const;
/** The section that was open last, until the page is left. */
let last = '';

const DAMAGE = [[1, '1×'], [2, '2×'], [5, '5×'], [99, '99×']] as const;

/** Button and panel of the admin cheats: only for the admin and never in an online fight. */
export function CheatPanel(p: Props) { return useAdmin() && !p.session?.config.online ? <Panel {...p} /> : null; }

function Panel({ session, onStyle, tabs, children }: Props) {
  const all = tabs ? [...tabs, FIGHT] : [FIGHT], [chosen, setChosen] = useState(last), tab = all.some(([id]) => id === chosen) ? chosen : all[0][0];
  const c = useCheats(), t = useT(), device = useDevice((s) => s.device), key = useKeyLabels(0, device), { style, setStyle } = useStyle(), [, changed] = useReducer((n: number) => n + 1, 0);
  const [fight, setFight] = useState<FightCheats | null>(null), box = useRef<HTMLElement>(null), button = useRef<HTMLButtonElement>(null), was = useRef(false), { open } = c, close = useCallback(() => useCheats.getState().set({ open: false }), []);

  useEffect(() => {
    if (!session) return;
    const f = FightCheats.on(session);
    if (f) f.onChange = changed;
    setFight(f);
    return () => { f?.end(); setFight(null); };
  }, [session]);
  useEffect(() => close, [close]);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      // the key left of the 1; whatever lies over the fight comes first
      if (e.code !== 'Backquote' || e.repeat || e.ctrlKey || e.altKey || e.metaKey || (e.target as Element).closest?.('input, select, textarea') || document.querySelector('[data-modal]:not(.cheats)')) return;
      e.preventDefault(); useCheats.getState().set({ open: !useCheats.getState().open });
    };
    addEventListener('keydown', down); return () => removeEventListener('keydown', down);
  }, []);
  useLayoutEffect(() => {
    // whoever closes the panel is at its button again, unless something else has taken the focus
    if (!open) { if (was.current && document.activeElement === document.body) button.current!.focus({ preventScroll: true }); return; }
    was.current = true; box.current!.querySelector('button')!.focus({ preventScroll: true });
    return addBack({ fn: close });
  }, [open, close]);
  // the picture moves up out from under the panel
  useLayoutEffect(() => {
    if (!open || !session) return;
    const el = box.current!, measure = () => { session.view.sheet = el.offsetHeight / innerHeight; }, o = new ResizeObserver(measure);
    measure(); o.observe(el); addEventListener('resize', measure);
    return () => { o.disconnect(); removeEventListener('resize', measure); session.view.sheet = 0; };
  }, [open, session]);

  const me = fight?.me ?? 0, own = !session || session.config.players[me].id === STORY_HERO, live = fight?.phase === 'fight', training = !!session?.config.rules.training;
  const on = c.god || c.energy || c.damage > 1 || c.slow || c.fly || c.leap || c.speed > 1 || !!fight?.foe;
  if (!open) return <button ref={button} type="button" className="cheat-open" data-covers="self" data-world={!session || undefined} data-on={on || undefined} aria-label={t('Admin-Cheats öffnen')} aria-keyshortcuts="^" onClick={() => c.set({ open: true })} data-testid="cheats-open">{!session && device === 'gamepad' && <kbd className="key">LB / L1</kbd>}Admin</button>;
  const flip = (name: string, value: boolean, set: () => void) => <button type="button" aria-pressed={value} onClick={set}>{t(name)}</button>;
  return (
    <section ref={box} className="cheats" data-modal="" aria-label={t('Admin-Cheats')} data-testid="cheats">
      <header className="cheats-head">
        <h2 className="title text-xl">Admin</h2>
        <p role="status">{session && !training && (c.used ? t('Dieser Kampf zählt nicht.') : fight?.duel ? '' : t('Der Gegner wartet, solange das Feld offen ist.'))}</p>
        <div className="seg"><button type="button" onClick={() => { c.reset(); fight?.setFoe(null); }}>{t('Alles aus')}</button><button type="button" data-sound="back" aria-label={t('Admin-Cheats schließen')} onClick={close}>×</button></div>
      </header>
      {all.length > 1 && <div className="seg cheats-tabs" role="tablist" aria-label={t('Bereich')}>{all.map(([id, name]) => <button key={id} type="button" role="tab" aria-selected={tab === id} aria-pressed={tab === id} data-testid={`cheats-tab-${id}`} onClick={() => { last = id; setChosen(id); }}>{t(name)}</button>)}</div>}
      <div key={tab} className="cheats-body scroll">
        {tab !== 'fight' ? children?.(tab) : <>
        <h3 className="label">{t('Kampf')}</h3>
        <div className="cheats-line">
          <div className="seg">{flip('Unverwundbar', c.god, () => c.set({ god: !c.god }))}{flip('Volle Energie', c.energy, () => c.set({ energy: !c.energy }))}{flip('Zeitlupe', c.slow, () => c.set({ slow: !c.slow }))}</div>
          <div className="seg items-center"><span className="label px-1 text-[0.86rem]" aria-hidden="true">{t('Schaden')}</span><Choice label="Schaden der eigenen Treffer" value={c.damage} options={DAMAGE} onChange={(damage) => c.set({ damage })} /></div>
          {fight && !training && <div className="seg"><button type="button" disabled={!live} onClick={() => fight.heal()}>{t('Leben auffüllen')}</button><button type="button" disabled={!live} onClick={() => fight.knockOut()}>{t('Gegner K.o.')}</button></div>}
          {fight && !training && !fight.duel && <div className="seg items-center"><span className="label px-1 text-[0.86rem]" aria-hidden="true">{t('Gegner')}</span><Choice<DummyMode | ''> label="Verhalten des Gegners" value={fight.foe ?? ''} options={DUMMY} onChange={(foe) => fight.setFoe(foe === fight.foe ? null : foe || null)} /></div>}
        </div>
        {session && fight && <>
          <h3 className="label">{t('Kombos')}<span className="text-mute"> · {t('antippen und zusehen')}</span></h3>
          <div className="cheats-combos" style={{ '--accent': session.configs[me].accent } as CSSProperties}>
            {session.env.def[me].routes.map((r) => <button key={r.id} type="button" disabled={!live} aria-pressed={fight.showing === r.id} onClick={() => fight.show(r.id, r.seq)} data-combo={r.id}>{t(r.name)}<small>{r.seq.map((x) => TOKEN_KEYS[x].map(key).join(' + ')).join(' › ')}</small></button>)}
          </div>
        </>}
        {own && <>
          <h3 className="label">{t('Kampfstil')}{session && <span className="text-mute"> · {t('der Kampf beginnt damit neu')}</span>}</h3>
          <div className="cheats-styles"><Choice label="Kampfstil" value={style} options={styles().map((s) => [s.id, s.name] as const)} onChange={(id) => { if (id === style) return; setStyle(id); onStyle?.(); }} /></div>
        </>}
        </>}
      </div>
    </section>
  );
}
