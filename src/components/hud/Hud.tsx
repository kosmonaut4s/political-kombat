import type { Ref } from 'react';
import { ems } from '@/app/letters';
import type { CharacterConfig } from '@/game/characters/types';
import { FURY_AT } from '@/game/combat/constants';
import { BallotMark } from '@/components/ui/BallotMark';
import { portraitUrl } from '@/services/media';
import { useT } from '@/hooks/useT';

interface Props { /** where it takes place */ place: { name: string; place: string }; /** what ends the entrance early */ skip: string; ref: Ref<HTMLDivElement>; chars: [CharacterConfig, CharacterConfig]; names: [string, string]; rounds: number; free: boolean; touch: boolean; labels: [string, string]; boss?: [boolean, boolean] }

function Side({ i, c, name, rounds, label, boss }: { i: 0 | 1; c: CharacterConfig; name: string; rounds: number; label: string; boss: boolean }) {
  const t = useT(), long = ems(name, 0.005), tag = t(boss ? 'Boss' : label);
  return (
    <div className="hud-side" data-side={i} data-boss={boss || undefined} data-long={long > 7 || undefined} data-hud={`side${i}`} style={{ '--accent': c.accent } as React.CSSProperties}>
      <img className="hud-face" src={portraitUrl(c.id)} alt="" draggable={false} />
      <div className="hud-stack">
        <div className="hud-hp" data-hud={`hpbox${i}`}><i className="ghost" data-hud={`ghost${i}`} /><i className="fill" data-hud={`hp${i}`} />{boss && <b className="hud-notch" style={{ [i ? 'left' : 'right']: `${FURY_AT * 100}%` }} />}</div>
        <div className="hud-row" style={{ '--ems': long, '--marks': rounds * 1.8 + 0.5, '--tag': tag ? Math.min(ems(tag, 0.09) * 0.9, 8) + (boss ? 1.7 : 0.7) : 0 } as React.CSSProperties}>
          <span className="hud-name title">{name}</span>
          <span className="hud-label label">{tag}</span>
          <span className="hud-marks">{Array.from({ length: rounds }, (_, w) => <span key={w} className="hud-win" data-hud={`win${i}${w}`} data-state="off"><BallotMark className="size-full" /></span>)}</span>
        </div>
        <div className="hud-energy" data-hud={`enbox${i}`}><i data-hud={`en${i}`} /><b /><b /><b /></div>
        <div className="hud-ready label" data-hud={`ready${i}`} style={{ opacity: 0 }}><kbd className="key" data-hud={`readyKey${i}`} />{t('Ultimate')}</div>
      </div>
      <div className="hud-buffs label"><span data-hud={`buffA${i}`} style={{ opacity: 0 }}>{t('Angriff +')}</span><span data-hud={`buffD${i}`} style={{ opacity: 0 }}>{t('Abwehr +')}</span></div>
    </div>
  );
}

/** Static structure of the head-up display. All changes during a fight are made by HudController. */
export function Hud({ place, skip, ref, chars, names, rounds, free, touch, labels, boss = [false, false] }: Props) {
  const t = useT();
  return (
    <div ref={ref} className="hud" data-touch={touch} aria-hidden="true">
      <div className="hud-film" data-hud="film" data-state="off" />
      <div className="hud-bars" data-hud="bars" style={{ opacity: 0 }}>
        <Side i={0} c={chars[0]} name={names[0]} rounds={rounds} label={labels[0]} boss={boss[0]} />
        <div className="hud-time" data-hud="timebox"><span className="title" data-hud="time" data-free={free ? '1' : undefined}>{free ? '∞' : '99'}</span></div>
        <Side i={1} c={chars[1]} name={names[1]} rounds={rounds} label={labels[1]} boss={boss[1]} />
      </div>
      {([0, 1] as const).map((i) => (
        <div key={i} className="hud-combo" data-side={i} data-hud={`combo${i}`} style={{ opacity: 0, '--accent': chars[i].accent } as React.CSSProperties}>
          <div className="flex items-baseline gap-2"><b className="title" data-hud={`comboN${i}`}>2</b><span className="title">{t('Treffer')}</span></div>
          <div className="label" data-hud={`comboD${i}`} />
        </div>
      ))}
      {([0, 1] as const).map((i) => <div key={i} className="hud-toast title" data-side={i} data-hud={`toast${i}`} style={{ '--accent': chars[i].accent } as React.CSSProperties} />)}
      {([0, 1] as const).map((i) => (
        <div key={i} className="hud-intro" data-side={i} data-hud={`intro${i}`} data-state="off" style={{ '--accent': chars[i].accent } as React.CSSProperties}>
          <div className="title metal" style={{ '--len': names[i].length } as React.CSSProperties}>{names[i]}</div><div className="label">{boss[i] && <b className="hud-bosstag">{t('Boss')}</b>}{t(chars[i].tagline)}</div>
        </div>
      ))}
      <div className="hud-place" data-hud="place" data-state="off"><div className="title metal">{t(place.name)}</div><div className="label">{t(place.place)}</div></div>
      <div className="hud-skip label" data-hud="skip" data-state="off"><kbd className="key">{skip}</kbd>{t('Überspringen')}</div>
      {([0, 1] as const).map((i) => (
        <div key={i} className="hud-great" data-side={i} data-hud={`great${i}`} style={{ '--accent': chars[i].accent } as React.CSSProperties}><div className="label">{t('Ultimate')}</div><div className="title" data-hud={`greatN${i}`} /></div>
      ))}
      <div className="hud-banner" data-hud="banner"><div className="title" data-hud="bannerText" /><div className="label" data-hud="bannerSub" /></div>
      <div className="hud-prompt" data-hud="prompt" style={{ opacity: 0 }}>
        {[0, 1, 2].map((i) => <span key={i} className="contents"><kbd className="key" data-hud={`finKey${i}`} /><span className="title" data-hud={`finName${i}`} /></span>)}
      </div>
    </div>
  );
}
