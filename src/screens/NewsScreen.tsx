import { useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { Backdrop } from '@/components/ui/Backdrop';
import { Screen } from '@/components/ui/Screen';
import { useT } from '@/hooks/useT';
import { readJson, writeJson } from '@/services/storage';
import { NEWS } from '@/world/city/news';

const KEY = 'political-kombat/news/1';
/** Whether there has been an update since this page was last open. */
export const unread = (): boolean => readJson(KEY) !== NEWS[0].version;

/** What the last updates have brought. */
export function NewsScreen() {
  const go = useNavigate(), t = useT();
  useEffect(() => { writeJson(KEY, NEWS[0].version); }, []);
  return (
    <Screen title="Was ist neu" onBack={useCallback(() => void go('/menue'), [go])}>
      <Backdrop dim mood="quiet" />
      <div className="scroll flex-1 px-4 pb-8 sm:px-14" data-testid="news">
        {NEWS.map((n) => (
          <section key={n.version} className="sheet mb-4 max-w-3xl p-5 leading-relaxed text-paper/90 sm:p-7">
            <h2 className="title text-2xl"><span className="text-gold tabular-nums">{n.version}</span> {t(n.title)}</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5">{n.points.map((p) => <li key={p}>{t(p)}</li>)}</ul>
          </section>
        ))}
      </div>
    </Screen>
  );
}
