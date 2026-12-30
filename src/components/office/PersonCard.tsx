import { useState } from 'react';
import { useDevice } from '@/app/device';
import { HintButton } from '@/components/ui/HintBar';
import { Card } from '@/components/world-fight/Card';
import { useT } from '@/hooks/useT';
import { useProfile } from '@/store/profile';
import { type City, hide, ReportForm, useDesk } from './desk';

/** Another player who stands near: somebody can be reported, and does not have to be seen. */
export function PersonCard({ who, city, onClose }: { who: { id: number; name: string }; city: City; onClose(): void }) {
  const t = useT(), desk = useDesk(), keys = useDevice((s) => s.device !== 'touch'), known = useProfile((s) => !!s.token), [report, setReport] = useState(false), [gone, setGone] = useState(false);
  return (
    <Card id="person" title={who.name} onBack={onClose} choice={report && <ReportForm what={{ what: 'player', city: who.id }} desk={desk} onDone={() => setReport(false)} />} actions={<>
      <button type="button" className="btn" data-autofocus="" data-sound="back" data-testid="person-close" onClick={onClose}>{keys && <HintButton hint="back" />}{t('Weitergehen')}</button>
      {!gone && <button type="button" className="btn" data-testid="person-hide" onClick={() => void hide(desk, city, who.id).then(setGone)}>{t('Ausblenden')}</button>}
      {known && !gone && !report && <button type="button" className="btn" data-testid="person-report" onClick={() => setReport(!report)}>{t('Melden')}</button>}
    </>}>
      <p className="mt-1 leading-snug" role="status" data-testid="person-said">{t(desk.said || 'Wen Du ausblendest, den siehst Du nicht mehr, auch nicht im Markt und bei den Aufträgen. Erfahren wird das niemand.')}</p>
    </Card>
  );
}
