import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { cinematics } from '@/app/liveMenu';
import { getRenderer, showStage } from '@/app/stage';
import { HeroPick } from '@/components/heroes/HeroPick';
import { Icon } from '@/components/ui/Icons';
import { appearance, avatarConfig, avatarName, CUTS, DEFAULT_AVATAR, FACES, HAIR_COLORS, HAIR_NAMES, HAIR_OFFERED, NAME_MAX, OUTFIT_COLORS, SKIN_COLORS, type StoryAvatar } from '@/game/characters/storyAvatar';
import type { StoryPreview } from '@/game/rendering/StoryPreview';
import { useBack } from '@/hooks/useBack';
import { useMusic } from '@/hooks/useMusic';
import { useT } from '@/hooks/useT';
import { assetUrl } from '@/services/assetUrl';
import { useRun } from '@/store/run';
import { useSettings } from '@/store/settings';
import { useStoryAvatar } from '@/store/storyAvatar';
import '@/styles/story-editor.css';

const NAV = [['Fight', '/kampf'], ['Story-Modus', '/story'], ['Training', '/training'], ['Figurenauswahl', '/kandidaten'], ['Arena-Auswahl', '/orte'], ['Online', '/online'], ['Einstellungen', '/einstellungen']] as const;
const SKIN_SWATCHES = SKIN_COLORS.map(({ label }, i) => [label, ['#f2c7ae', '#d6a185', '#be8960', '#9a654a', '#754831'][i]] as const);

function Cycle({ label, names, index, change }: { label: string; names: readonly string[]; index: number; change: (i: number) => void }) {
  const t = useT();
  const step = (dir: number) => change((index + dir + names.length) % names.length);
  return <div className="se-row" role="group" aria-label={t(label)}>
    <span className="label">{t(label)}</span>
    <div className="se-cycle">
      <button type="button" className="se-arrow" aria-label={t('{label}: zurück', { label: t(label) })} onClick={() => step(-1)}>‹</button>
      <output className="se-value"><strong>{t(names[index])}</strong><small>{index + 1} / {names.length}</small></output>
      <button type="button" className="se-arrow" aria-label={t('{label}: weiter', { label: t(label) })} onClick={() => step(1)}>›</button>
    </div>
  </div>;
}
function Palette({ label, colors, index, change }: { label: string; colors: readonly (readonly [string, string])[]; index: number; change: (i: number) => void }) {
  const t = useT();
  return <div className="se-row" role="group" aria-label={t(label)}>
    <span className="label">{t(label)}</span>
    <div className="se-swatches">{colors.map(([name, color], i) => <button type="button" key={name} className="se-swatch" title={t(name)} aria-label={t(name)} aria-pressed={index === i} style={{ '--swatch': color } as CSSProperties} onClick={() => change(i)} />)}</div>
  </div>;
}

export function StoryEditor() {
  const go = useNavigate(), { search } = useLocation(), t = useT(), home = new URLSearchParams(search).has('lobby') ? '/lobby' : '/story';
  const { avatar, entered, saved, choose, enter, update, setPicture } = useStoryAvatar();
  const calm = useSettings((s) => s.graphics.reducedMotion);
  const viewport = useRef<HTMLDivElement>(null), view = useRef<StoryPreview | null>(null), drag = useRef<{ id: number; x: number } | null>(null);
  const [ready, setReady] = useState(false), [settled, setSettled] = useState(''), [failed, setFailed] = useState(false), [retry, setRetry] = useState(0), [close, setClose] = useState(false);
  const look = appearance(avatar), busy = settled !== look;
  useMusic('story');
  useBack(useCallback(() => { void go(entered || home === '/lobby' ? home : '/menue', { replace: true }); }, [go, entered, home]));

  useEffect(() => {
    let gone = false, cleanup = () => {};
    cinematics.close();
    void (async () => {
      try {
        const [gr, { StoryPreview }] = await Promise.all([getRenderer(), import('@/game/rendering/StoryPreview')]);
        if (gone || !viewport.current) return;
        const preview = new StoryPreview(gr, viewport.current, calm);
        gr.onQuality = null; gr.onResize = null;
        gr.onLost = (lost) => showStage(!lost);
        cleanup = () => { gr.onLost = null; preview.dispose(); };
        view.current = preview; gr.resize(true); showStage(true); setReady(true);
      } catch { if (!gone) setFailed(true); }
    })();
    return () => { gone = true; showStage(false); cleanup(); view.current = null; };
  }, [calm, retry]);

  useEffect(() => {
    if (!ready || !view.current) return;
    const v = view.current;
    let live = true;
    const timer = window.setTimeout(async () => {
      try {
        // Cosmetic controls drive loads, typing a name does not.
        const { avatar } = useStoryAvatar.getState();
        await v.dress(avatarConfig(avatar));
        if (live) {
          // a hero brings one along
          if (!avatar.hero) try { setPicture(look, v.portrait()); } catch { /* the preview works without a saved portrait */ }
          setSettled(look); setFailed(false);
        }
      } catch { if (live) setFailed(true); }
    }, 85);
    return () => { live = false; clearTimeout(timer); };
  }, [ready, look, retry, setPicture]);

  const template = (body: StoryAvatar['body']) => {
    if (body !== avatar.body) update({ body });
  };
  const setZoom = () => { view.current?.zoom(!close); setClose(!close); };
  const nav = (path: string) => {
    if (path === '/story' && !entered) return;
    if (path === '/training') { useRun.getState().setMode('training'); void go('/auswahl'); return; }
    void go(path);
  };
  const start = () => { enter(); useRun.setState({ run: null, fight: null }); void go(home === '/lobby' ? home : { pathname: '/story', search }, { replace: true }); };
  return <div className="se-page" data-testid="story-editor" data-ready={ready && !busy && !failed}>
    {!ready && <div className="se-backdrop" style={{ backgroundImage: `url('${assetUrl('assets/story/plenum.webp')}')` }} aria-hidden="true" />}
    <nav className="se-nav" aria-label={t('Hauptmenü')}>
      <button type="button" className="se-return" aria-label={t('Zurück')} onClick={() => void go(entered || home === '/lobby' ? home : '/menue', { replace: true })}><Icon name="back" /></button>
      {NAV.map(([label, path]) => <button type="button" key={path} data-nav-line="story-bar" aria-current={path === '/story' ? 'page' : undefined} onClick={() => nav(path)}>{t(label)}</button>)}
    </nav>
    <div className="se-layout">
      <div className="se-stage" ref={viewport} onPointerDown={(e) => {
        if (e.button !== 0 || e.target !== e.currentTarget) return;
        e.currentTarget.setPointerCapture(e.pointerId); drag.current = { id: e.pointerId, x: e.clientX };
      }} onPointerMove={(e) => {
        if (drag.current?.id !== e.pointerId) return;
        view.current?.rotate(e.clientX - drag.current.x); drag.current.x = e.clientX;
      }} onLostPointerCapture={() => { drag.current = null; }}>
        <span className="se-kicker label"><i /> {t('Story-Modus')} / {t('Charakter-Editor')}</span>
        {(!ready || busy || failed) && <div className="se-status" role="status">
          {failed ? <><p>{t('Die 3D-Vorschau ist nicht verfügbar.')}</p><button type="button" className="btn" onClick={() => { setFailed(false); setReady(false); setSettled(''); setClose(false); setRetry((i) => i + 1); }}>{t('Erneut versuchen')}</button></> : <span className="label">{t('Figur wird geladen …')}</span>}
        </div>}
        <div className="se-stage-caption"><span className="label">{t('Spielbare Hauptfigur')}</span>{/* a word of nine letters still fits into the line at full size; one of more than fifteen would get too small to read and is broken instead */}<strong className="title" style={{ '--fit': Math.max(0.6, Math.min(1, 9 / Math.max(...avatarName(avatar).split(' ').map((w) => w.length)))) } as CSSProperties}>{avatarName(avatar)}</strong></div>
        <div className="se-orbit" role="group" aria-label={t('3D-Vorschau')}>
          <span className="label">{t('Ziehen zum Drehen')}</span>
          <button type="button" className="se-orbit-arrow" disabled={!ready || failed} aria-label={t('Nach links drehen')} onClick={() => view.current?.rotate(-45)}>↶</button>
          <button type="button" className="se-orbit-arrow" disabled={!ready || failed} aria-label={t('Nach rechts drehen')} onClick={() => view.current?.rotate(45)}>↷</button>
          <button type="button" disabled={!ready || failed} aria-pressed={close} onClick={setZoom}>{t(close ? 'Ganze Figur' : 'Nahaufnahme')}</button>
        </div>
      </div>
      <section className="se-panel" aria-labelledby="se-title">
        <header className="se-header"><h1 id="se-title" className="title">{t('Deine Figur')}</h1><p className="label">{t('Das verschwundene Rednerpult')}</p></header>
        <div className="se-controls scroll">
          <div className="heroes-in"><HeroPick value={avatar.hero} onChange={choose} /></div>
          {!avatar.hero && <>
          <div className="se-template-box" role="group" aria-label={t('Vorlage wählen')}>
            <div className="label">{t('Vorlage wählen')}</div>
            <div className="se-templates">{(['male', 'female'] as const).map((body, i) => <button type="button" key={body} data-autofocus={body === avatar.body ? '' : undefined} aria-pressed={body === avatar.body} onClick={() => template(body)}>
              <img src={assetUrl(`assets/story/template-${body}.webp`)} alt="" />
              <span className="label">{t(i ? 'Weiblich' : 'Männlich')}</span>
            </button>)}</div>
            <label className="se-row se-name"><span className="label">{t('Name')}</span><input data-testid="avatar-name" type="text" value={avatar.name} maxLength={NAME_MAX} placeholder={DEFAULT_AVATAR.name} onKeyDown={(e) => { if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } /* ends the writing, not the page */ }} onChange={(e) => update({ name: e.target.value })} /></label>
          </div>
          <Cycle label="Gesicht" names={FACES} index={avatar.face} change={(face) => update({ face })} />
          <Cycle label="Frisur" names={HAIR_OFFERED.map((i) => HAIR_NAMES[i])} index={HAIR_OFFERED.findIndex((i) => i === avatar.hair)} change={(i) => update({ hair: HAIR_OFFERED[i] })} />
          <Palette label="Haarfarbe" colors={HAIR_COLORS} index={avatar.hairColor} change={(hairColor) => update({ hairColor })} />
          <Palette label="Hautton" colors={SKIN_SWATCHES} index={avatar.skin} change={(skin) => update({ skin })} />
          <Cycle label="Outfit" names={CUTS} index={avatar.cut} change={(cut) => update({ cut })} />
          <Palette label="Outfit-Farbe" colors={OUTFIT_COLORS} index={avatar.outfitColor} change={(outfitColor) => update({ outfitColor })} />
          </>}
        </div>
        <footer className="se-footer">
          <button type="button" className="se-start title" data-testid="story-avatar-confirm" data-sound="start" disabled={busy && !failed} onClick={start}>{t(entered ? 'Zur Kapitelliste' : 'Story starten')} <span aria-hidden="true">›</span></button>
          <p role="status" className="se-note" data-saved={saved}>{t(saved ? 'Änderungen werden lokal gespeichert.' : 'Speichern nicht möglich. Die Figur gilt nur für diese Sitzung.')}</p>
        </footer>
      </section>
    </div>
  </div>;
}
