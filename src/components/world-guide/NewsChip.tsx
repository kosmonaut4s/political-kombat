import { useT } from '@/hooks/useT';
import type { Flash } from '@/world/guide/headlines';

/** The same as on the walls of lamps, for whoever has none of them before their eyes. */
export function NewsChip({ news }: { news: Flash }) {
  const t = useT();
  return <div className="label pointer-events-auto low:order-last w-max max-w-[min(25rem,80vw)] low:max-w-[min(18rem,34vw)] animate-[slide_0.35s_ease-out] bg-ink/85 text-left text-[0.98rem]" role="status" data-testid="news" data-deed={news.deed}>
    <span className="flex items-center gap-2 bg-signal px-3 py-1 font-bold text-white"><span className="tracking-wide">{t('EILMELDUNG')}</span><span className="ml-auto truncate pl-2 text-[0.86rem]">{t(news.place)}</span></span>
    <span className="block px-3 py-2"><b className="block">{t(news.head).replaceAll('|', ' ')}</b><span className="block text-[0.86rem] normal-case text-paper/80">{t(news.more)}</span></span>
  </div>;
}
