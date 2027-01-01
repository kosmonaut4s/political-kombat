import { useEffect, useMemo, useState } from 'react';
import type { Device } from '@/game/input/InputManager';
import { useT } from '@/hooks/useT';
import { useThings } from '@/store/things';
import { type Emote, EMOTES, EXTRAS } from '@/world/actor/wear';

/** Gestures that everybody near can see: G or the button opens the row, a number or a tap makes one. */
export function EmoteBar({ device, off, onEmote }: { device: Device; /** nothing may be made now */ off: boolean; onEmote(e: Emote): void }) {
  const t = useT(), [open, setOpen] = useState(false), extra = useThings((s) => s.worn.emote), list = useMemo(() => (extra && EXTRAS[extra] ? [...EMOTES, EXTRAS[extra]] : EMOTES), [extra]), shown = open && !off;
  useEffect(() => {
    if (off) return;
    const down = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'KeyG') setOpen((o) => !o);
      const one = open && /^Digit([1-9])$/.exec(e.code), what = one && list[Number(one[1]) - 1]; if (what) { onEmote(what); setOpen(false); }
    };
    addEventListener('keydown', down); return () => removeEventListener('keydown', down);
  }, [off, open, list, onEmote]);
  return <>
    <button type="button" className="label pointer-events-auto bg-ink/70 px-3 py-1 text-[0.95rem] portrait:px-2" aria-expanded={shown} aria-label={t('Gesten')} title={t('Gesten')} data-testid="world-emotes" onClick={() => setOpen(!open)}><span aria-hidden="true">👋</span>{device === 'keyboard' && <kbd className="key ml-2">G</kbd>}</button>
    {shown && <div className="emote-row pointer-events-auto fixed bottom-[calc(var(--safe-b)+4.5rem)] left-1/2 z-10 flex w-max max-w-[92vw] -translate-x-1/2 flex-wrap justify-center gap-2 bg-ink/85 p-2 portrait:bottom-[calc(var(--safe-b)+17rem)]" role="group" aria-label={t('Gesten')} data-testid="emotes">
      {list.map((e, i) => <button key={e.id} type="button" className="label flex items-center gap-1.5 bg-panel px-3 py-2 text-[0.95rem]" data-emote={e.id} aria-label={t(e.name)} onClick={() => { onEmote(e); setOpen(false); }}><span aria-hidden="true">{e.icon}</span><span className="max-lg:hidden">{t(e.name)}</span>{device === 'keyboard' && <kbd className="key">{i + 1}</kbd>}</button>)}
    </div>}
  </>;
}
