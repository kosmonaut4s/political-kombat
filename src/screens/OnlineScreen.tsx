import { useCallback } from 'react';
import { useNavigate } from 'react-router';
import { Backdrop } from '@/components/ui/Backdrop';
import { Screen } from '@/components/ui/Screen';
import { useOnline } from '@/hooks/useMedia';
import { useT } from '@/hooks/useT';

export function OnlineScreen() {
  const go = useNavigate(), online = useOnline(), t = useT();
  return (
    <Screen title="Online" sub="Dieser Tagesordnungspunkt ist vertagt" onBack={useCallback(() => void go('/menue'), [go])}>
      <Backdrop dim mood="quiet" />
      <div className="scroll flex-1 px-4 pb-6 sm:px-14">
        <div className="sheet max-w-2xl p-5 leading-relaxed sm:p-7">
          <p className="text-[1.1rem]">{t('Online-Kämpfe gibt es in dieser Version nicht. Es läuft kein Server, und hier wird auch keiner vorgetäuscht.')}</p>
          <h2 className="title mt-5 text-2xl">{t('Was schon steht')}</h2>
          <p className="mt-1 text-paper/85">{t('Der Kampf läuft mit festen 60 Schritten pro Sekunde und hängt nur von den Eingaben beider Seiten ab. Zustände lassen sich speichern, zurückspulen und per Prüfsumme vergleichen. Das ist die Grundlage für Rollback-Netcode und wird durch automatische Tests geprüft.')}</p>
          <h2 className="title mt-5 text-2xl">{t('Was fehlt')}</h2>
          <p className="mt-1 text-paper/85">{t('Ein Vermittlungsserver, Konten, Spielersuche und eine Prüfung der Ergebnisse auf dem Server.')}</p>
          <p className="label mt-5 text-[0.95rem] text-mute">{t('Verbindung dieses Geräts: {state}', { state: online ? 'online' : 'offline' })}</p>
          <button type="button" className="btn mt-4" data-autofocus="" onClick={() => void go('/kampf')}>{t('Zum lokalen Kampf')}</button>
        </div>
      </div>
    </Screen>
  );
}
