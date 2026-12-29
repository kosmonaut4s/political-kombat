import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router';
import { Office, type Tab } from '@/components/office/Office';
import { Backdrop } from '@/components/ui/Backdrop';
import { Screen } from '@/components/ui/Screen';
import { useMusic } from '@/hooks/useMusic';

/** The office from outside of the city. */
export function OfficeScreen() {
  const go = useNavigate(), [tab, setTab] = useState<Tab>('shop');
  useMusic('menu');
  return (
    <Screen title="Bürgeramt" sub="Heute sogar geöffnet" onBack={useCallback(() => void go('/menue'), [go])}>
      <Backdrop dim mood="quiet" />
      <div className="scroll min-h-0 flex-1 px-3 pb-3 sm:px-14"><div className="sheet max-w-6xl p-4 sm:p-5"><Office tab={tab} onTab={setTab} /></div></div>
    </Screen>
  );
}
