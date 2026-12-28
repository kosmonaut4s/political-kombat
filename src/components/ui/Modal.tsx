import { type ReactNode, useRef } from 'react';
import { useBack } from '@/hooks/useBack';
import { useFocus } from '@/hooks/useFocus';
import { useT } from '@/hooks/useT';
import { HintBar } from './HintBar';
import { Icon } from './Icons';

export function Modal({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const box = useRef<HTMLDivElement>(null), beside = useRef(false), t = useT();
  useBack(onClose);
  useFocus(box);
  // pressed and let go beside the sheet it closes. Already closing with the press would leave the click that follows a tap to the button below
  // row and column are as large as the screen: if they grew with the sheet it would run off the edge, and neither its list nor a wide table would ever have to scroll
  return (
    <div className="absolute inset-0 z-40 grid grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] place-items-center bg-ink/75 p-3" data-modal="" role="dialog" aria-modal="true" aria-label={t(title)} onPointerDown={(e) => { beside.current = e.target === e.currentTarget; }} onClick={(e) => { if (beside.current && e.target === e.currentTarget) onClose(); }}>
      <div ref={box} className={`sheet rise flex max-h-full w-full flex-col ${wide ? 'max-w-4xl' : 'max-w-2xl'}`}>
        <div className="flex items-center gap-3 border-b border-edge px-4 py-3"><button type="button" className="icon-btn" data-sound="back" aria-label={t('Schließen')} onClick={onClose}><Icon name="back" /></button><h2 className="title text-3xl">{t(title)}</h2></div>
        <div className="scroll p-4 sm:p-5">{children}</div>
        <div className="flex justify-center border-t border-edge px-4 py-2"><HintBar hints={['navigate', 'confirm', 'close']} /></div>
      </div>
    </div>
  );
}
