import { useT } from '@/hooks/useT';
import { useDeed } from '@/store/reach';
import { STEPS } from '@/world/guide/ladder';

/** Somebody has risen in the city and was not appointed yet: a click takes them to the palace, and back to where they were. */
export function OfficeChip({ keys, onGo }: { keys: boolean; onGo(): void }) {
  const t = useT(), { n, due } = useDeed(); if (!due) return null;
  return <button type="button" className="label pointer-events-auto w-max min-w-60 max-w-[min(30rem,80vw)] low:min-w-0 low:max-w-[min(18rem,34vw)] border-l-4 border-[#ffd98a] bg-ink/80 px-3 py-2 text-left text-[0.98rem]" data-testid="office-due" data-step={n} onClick={onGo}>
    <span className="flex items-center gap-2.5"><svg viewBox="0 0 24 24" className="size-7 shrink-0 fill-[#ffd98a]" aria-hidden="true"><path fillRule="evenodd" d="M4 2h16v14h-3v6l-2.500-2-2.500 2v-6H4zM6 4v10h6a3.500 3.500 0 0 1 5 0h1V4zM8 6h8v1.600H8zM8 9h8v1.600H8z" /></svg>
      <span className="min-w-0"><span className="block" role="status">{t('Befördert: {name}', { name: t(STEPS[n].name) })}</span><span className="block text-[0.86rem] text-paper/80">{t('Zur Ernennung und zurück')}</span></span>
      {keys && <kbd className="key ml-auto">U</kbd>}</span>
  </button>;
}
