import { type ReactNode, useEffect, useRef } from 'react';
import { useBack } from '@/hooks/useBack';
import { useT } from '@/hooks/useT';
import { HintBar } from './HintBar';
import { Icon } from './Icons';

export function Modal({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const box = useRef<HTMLDivElement>(null), t = useT();
  useBack(onClose);
  useEffect(() => { const old = document.activeElement as HTMLElement | null; box.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true }); return () => old?.focus?.({ preventScroll: true }); }, []);
  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-ink/75 p-3" data-modal="" role="dialog" aria-modal="true" aria-label={t(title)} onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} className={`sheet rise flex max-h-full w-full flex-col ${wide ? 'max-w-4xl' : 'max-w-2xl'}`}>
        <div className="flex items-center gap-3 border-b border-edge px-4 py-3"><button type="button" className="icon-btn" data-sound="back" aria-label={t('Schließen')} onClick={onClose}><Icon name="back" /></button><h2 className="title text-3xl">{t(title)}</h2></div>
        <div className="scroll p-4 sm:p-5">{children}</div>
        <div className="flex justify-center border-t border-edge px-4 py-2"><HintBar hints={['navigate', 'confirm', 'close']} /></div>
      </div>
    </div>
  );
}
