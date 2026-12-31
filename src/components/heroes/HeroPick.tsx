import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useDevice } from '@/app/device';
import { marked } from '@/app/menuNav';
import { StatBars } from '@/components/StatBars';
import { HintButton } from '@/components/ui/HintBar';
import { Icon } from '@/components/ui/Icons';
import { audio } from '@/game/audio/AudioManager';
import { HEROES, heroConfig } from '@/game/characters/heroes';
import { avatarConfig } from '@/game/characters/storyAvatar';
import { useT } from '@/hooks/useT';
import { heroUrl, standInUrl } from '@/services/media';
import { useStoryAvatar } from '@/store/storyAvatar';
import './heroes.css';

/** A portrait, or a figure without a face for as long as there is none. */
export const HeroFace = ({ src }: { src: string }) => <img src={src} alt="" draggable={false} onError={({ currentTarget: e }) => { if (e.src !== standInUrl()) e.src = standInUrl(); }} />;
const accent = (color: string) => ({ '--accent': color }) as CSSProperties;

interface PickProps { /** the id of a hero, none for the figure of one's own making */ value?: string; onChange(hero?: string): void; /** Where somebody has to agree first, keys only look at a card; a second tap or Enter agrees. */ onAgree?(hero?: string): void }

/** Everybody one can be, and what the chosen one can do. In the editor the own figure has its controls instead. */
export function HeroPick({ value, onChange, onAgree }: PickProps) {
  const t = useT(), { avatar, picture } = useStoryAvatar(), again = useRef(false), me = avatarConfig({ ...avatar, hero: undefined });
  const all = [
    ...HEROES.map((h) => ({ id: h.id as string | undefined, kind: h.circus ? t('Zirkus') : t(h.fantasy ? 'Fantasy' : 'Cyber'), face: heroUrl(h.id), title: t(h.name), line: t(h.tagline), c: heroConfig(h) })),
    { id: undefined, kind: '', face: picture?.url ?? standInUrl(), title: t('Eigene Figur'), line: me.name, c: { ...me, description: 'Gesicht, Frisur und Kleidung bestimmst du selbst: im Story-Modus unter „Figur bearbeiten“.' } },
  ];
  const { c } = all.find((e) => e.id === value)!;
  return <>
    <div className="heroes-row" role="group" aria-label={t('Wer bist du?')}>
      {all.map((e) => (
        <button key={e.title} type="button" className="hero" data-hero={e.id ?? 'own'} aria-pressed={e.id === value} data-autofocus={e.id === value && (onAgree || value) ? '' : undefined} style={accent(e.c.accent)}
          onFocus={(ev) => { if (onAgree && e.id !== value && marked(ev.currentTarget)) onChange(e.id); }} onPointerDown={() => { again.current = e.id === value; }}
          onClick={(ev) => { if (onAgree && (again.current || !ev.detail)) onAgree(e.id); else onChange(e.id); }}>
          <HeroFace src={e.face} />
          {e.kind && <b className="hero-kind label">{e.kind}</b>}
          <span className="hero-text"><span className="title">{e.title}</span><small>{e.line}</small></span>
        </button>
      ))}
    </div>
    {(onAgree || value) && <div className="hero-about scroll" style={accent(c.accent)} aria-live="polite" data-testid="hero-about">
      <div className="hero-facts">
        <div><h3 className="title">{c.name}</h3><p className="hero-line label">{t(c.tagline)}</p><p>{t(c.description)}</p><p className="hero-style label">{t('Kampfstil')}: <b>{t(c.style)}</b></p></div>
        <dl className="hero-skills">{c.specials.map((m) => <div key={m.name}><dt className="label">{t(m.name)}</dt><dd>{t(m.info ?? '')}</dd></div>)}</dl>
        <StatBars stats={c.stats} accent={c.accent} />
      </div>
    </div>}
  </>;
}

/** The choice over the city. Whatever runs behind it has to be muted. `onChoose` ends when the figure is there, and fails where it cannot be loaded. */
export function HeroDialog({ onChoose, onBack }: { onChoose(hero?: string): Promise<void>; onBack(): void }) {
  const t = useT(), keys = useDevice((s) => s.device !== 'touch'), box = useRef<HTMLElement>(null), back = useRef(onBack);
  // whoever has never been asked and has not made a figure of their own is shown a hero first
  const [who, setWho] = useState(() => { const { avatar, chosen, entered } = useStoryAvatar.getState(); return chosen || entered ? avatar.hero : HEROES[0].id; }), [state, setState] = useState<'open' | 'busy' | 'failed'>('open');
  useEffect(() => { back.current = onBack; });
  useLayoutEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // the world would hear the same key after this is gone, and leave
      e.preventDefault(); e.stopImmediatePropagation();
      if (!e.repeat) back.current();
    };
    addEventListener('keydown', key, true);
    // with a controller the menus choose the first button themselves
    if (!document.documentElement.hasAttribute('data-pad')) box.current!.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true });
    return () => removeEventListener('keydown', key, true);
  }, []);
  const choose = (hero?: string) => { if (state === 'busy') return; audio.play('uiLegend'); setWho(hero); setState('busy'); onChoose(hero).then(() => setState('open'), () => setState('failed')); };
  return (
    <div className="heroes-over" data-modal="" data-testid="hero-pick" role="dialog" aria-modal="true" aria-label={t('Wer bist du?')}>
      <section ref={box} className="sheet rise heroes-sheet">
        <header className="heroes-head"><button type="button" className="icon-btn" data-sound="back" aria-label={t('Zurück')} onClick={onBack}><Icon name="back" /></button><h2 className="title metal">{t('Wer bist du?')}</h2></header>
        <HeroPick value={who} onChange={(hero) => { if (state !== 'busy') { setWho(hero); setState('open'); } }} onAgree={choose} />
        <footer className="heroes-foot">
          <p className="label" role="status">{state === 'busy' ? t('Figur wird geladen …') : state === 'failed' ? t('Diese Figur ließ sich nicht laden.') : ''}</p>
          <button type="button" className="btn btn-red" data-sound="none" data-testid="hero-agree" disabled={state === 'busy'} onClick={() => choose(who)}>{keys && <HintButton hint="confirm" />}{t('Das bin ich')}</button>
        </footer>
      </section>
    </div>
  );
}
