import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Backdrop } from '@/components/ui/Backdrop';
import { Screen } from '@/components/ui/Screen';
import { ARENAS, getArena } from '@/game/arenas';
import type { ArenaId } from '@/game/arenas/types';
import { getCharacter, ROSTER } from '@/game/characters/roster';
import { useMusic } from '@/hooks/useMusic';
import { useT } from '@/hooks/useT';
import { portraitUrl } from '@/services/media';
import { type OnlineError, useOnline } from '@/store/online';

const ERROR_TEXT: Record<OnlineError, string> = {
  'not-configured': 'Der Online-Server ist in dieser Version noch nicht eingetragen.',
  unreachable: 'Der Online-Server ist nicht erreichbar. Prüfe die Verbindung und versuche es noch einmal.',
  'room-not-found': 'Diesen Raum gibt es nicht. Prüfe den Code.',
  'room-full': 'Dieser Raum ist schon voll.',
  version: 'Eure Spielversionen passen nicht zusammen. Bitte beide neu laden.',
  lost: 'Die Verbindung zum Server ist abgebrochen.',
  unknown: 'Etwas ist schiefgegangen. Bitte noch einmal versuchen.',
};

/**
 * Private room with a code: create, share the code or link, both pick a fighter, host picks
 * the arena, both ready — then the fight starts on both machines at once.
 */
export function OnlineScreen() {
  const go = useNavigate(), t = useT(), online = useOnline();
  const [params] = useSearchParams();
  const [code, setCode] = useState(() => (params.get('room') ?? '').toUpperCase());
  const [copied, setCopied] = useState(false);
  const starts = useRef(online.starts);
  useMusic('menu');

  // the server said start: into the fight
  useEffect(() => {
    if (online.starts !== starts.current) { starts.current = online.starts; void go('/live'); }
  }, [online.starts, go]);

  const back = useCallback(() => { useOnline.getState().leave(); void go('/menue'); }, [go]);
  const me = online.players[online.side], peer = online.players[1 - online.side];
  const link = `${location.origin}${location.pathname}#/online?room=${online.code}`;

  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard denied: the code is on screen */ }
  };
  const share = async () => {
    if (navigator.share) { try { await navigator.share({ title: 'Political Kombat', text: t('Komm in meinen Raum: {code}', { code: online.code }), url: link }); } catch { /* dismissed */ } }
    else void copy();
  };

  return (
    <Screen title="Online" sub="Privater Raum mit Code" onBack={back}>
      <Backdrop dim mood="quiet" />
      <div className="scroll min-h-0 flex-1 px-3 pb-6 sm:px-14">
        <div className="sheet mx-auto max-w-3xl p-4 sm:p-6">
          {(online.status === 'idle' || online.status === 'error') && (
            <div className="grid gap-4">
              <p className="leading-relaxed text-paper/85">{t('Erstelle einen privaten Raum und schicke den Code an eine Person. Ihr wählt beide eure Figur, dann beginnt die Debatte auf beiden Geräten gleichzeitig.')}</p>
              <label className="grid gap-1">
                <span className="label text-mute">{t('Dein Name')}</span>
                <input className="bg-[#232730] px-3 py-2 text-lg" value={online.name} maxLength={20} placeholder={t('Spieler')} onChange={(e) => online.setName(e.target.value)} />
              </label>
              <button type="button" className="btn btn-red" data-autofocus="" onClick={() => void online.create()}>{t('Raum erstellen')}</button>
              <div className="flex items-center gap-3"><span className="h-px flex-1 bg-white/15" /><span className="label text-mute">{t('oder beitreten')}</span><span className="h-px flex-1 bg-white/15" /></div>
              <div className="flex gap-2">
                <input className="min-w-0 flex-1 bg-[#232730] px-3 py-2 text-center text-xl font-bold uppercase tracking-[0.3em]" value={code} maxLength={8} placeholder="ABC123" aria-label={t('Raumcode')} onChange={(e) => setCode(e.target.value.toUpperCase())} />
                <button type="button" className="btn" disabled={code.trim().length < 6} onClick={() => void online.join(code)}>{t('Beitreten')}</button>
              </div>
              {online.error && <p className="text-signal" role="alert">{t(ERROR_TEXT[online.error])}</p>}
            </div>
          )}

          {online.status === 'connecting' && <p className="py-8 text-center text-lg">{t('Verbinde …')}</p>}

          {online.status === 'peer-left' && (
            <div className="grid gap-4 py-4 text-center">
              <p className="text-lg">{t(online.error === 'lost' ? ERROR_TEXT.lost : 'Die andere Person hat den Raum verlassen.')}</p>
              <button type="button" className="btn btn-red mx-auto" data-autofocus="" onClick={back}>{t('Hauptmenü')}</button>
            </div>
          )}

          {online.status === 'lobby' && me && (
            <div className="grid gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <div>
                  <div className="label text-mute">{t('Raumcode')}</div>
                  <div className="title text-4xl tracking-[0.2em]" data-testid="room-code">{online.code}</div>
                </div>
                <div className="ml-auto flex gap-2">
                  <button type="button" className="btn" onClick={() => void copy()}>{copied ? t('Kopiert!') : t('Link kopieren')}</button>
                  <button type="button" className="btn" onClick={() => void share()}>{t('Teilen')}</button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {[me, peer].map((p, i) => (
                  <div key={i} className="bg-[#1a1e27] p-3 text-center">
                    <div className="label text-mute">{i === 0 ? t('Du') : t('Gegenüber')}</div>
                    {p ? <>
                      <div className="title truncate text-xl">{p.name}</div>
                      <div className="text-paper/80">{t(getCharacter(p.fighter).shortName)}</div>
                      <div className={p.ready ? 'label text-gold' : 'label text-mute'}>{p.ready ? t('Bereit') : t('Wählt …')}</div>
                    </> : <div className="py-3 text-paper/60">{t('Warte auf die zweite Person …')}</div>}
                  </div>
                ))}
              </div>

              <div>
                <div className="label mb-2 text-mute">{t('Deine Figur')}</div>
                <div className="tiles">
                  {ROSTER.map((c) => (
                    <button key={c.id} type="button" className="tile" data-active={me.fighter === c.id} data-boss={c.boss} style={{ '--accent': c.accent } as React.CSSProperties} aria-label={t(c.shortName)} aria-pressed={me.fighter === c.id} onClick={() => online.pick(c.id, 0)}>
                      <img src={portraitUrl(c.id)} alt="" loading="lazy" draggable={false} />
                      <span className="title">{t(c.shortName)}</span>
                    </button>
                  ))}
                </div>
                <button type="button" className="btn mt-2" onClick={() => online.pick(me.fighter, (me.outfit + 1) % getCharacter(me.fighter).outfits.length)}>
                  {t('Outfit')}: {t(getCharacter(me.fighter).outfits[me.outfit]?.name ?? '')}
                </button>
              </div>

              <div>
                <div className="label mb-2 text-mute">{online.side === 0 ? t('Tagungsort (du wählst)') : t('Tagungsort')}</div>
                {online.side === 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {ARENAS.map((a) => (
                      <button key={a.id} type="button" className="btn" aria-pressed={online.arena === a.id} style={online.arena === a.id ? { filter: 'brightness(1.5)' } : undefined} onClick={() => online.setArena(a.id as ArenaId)}>{t(a.name)}</button>
                    ))}
                  </div>
                ) : <div className="title text-xl">{t(getArena(online.arena).name)}</div>}
              </div>

              <button type="button" className="btn btn-red" data-autofocus="" disabled={!peer} onClick={() => online.setReady(!me.ready)}>
                {me.ready ? t('Nicht bereit') : t('Bereit')}
              </button>
              <p className="text-center text-paper/70">{peer ? (me.ready && peer.ready ? t('Es geht los …') : t('Sobald beide bereit sind, beginnt die Debatte.')) : t('Schicke den Code oder Link an deine Person.')}</p>
              {online.error && <p className="text-center text-signal" role="alert">{t(ERROR_TEXT[online.error])}</p>}
            </div>
          )}
        </div>
      </div>
    </Screen>
  );
}
