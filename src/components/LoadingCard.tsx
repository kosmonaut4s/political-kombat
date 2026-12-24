import { useState } from 'react';
import { isTouch } from '@/app/platform';
import type { ArenaMeta } from '@/game/arenas/types';
import type { CharacterConfig } from '@/game/characters/types';
import { arenaUrl, portraitUrl } from '@/services/media';

const TIPS = [
  'Blocken kostet kaum Gesundheit. Gegen Griffe hilft es nicht.',
  'Blocken und leichter Schlag kurz vor dem Einschlag: Der Angriff wird gekontert.',
  'Tiefe Tritte musst Du geduckt blocken, Sprungangriffe im Stehen.',
  'Energie kommt durch Treffer, eigene wie fremde. Drei Techniken pro Figur warten darauf.',
  'Der geduckte schwere Schlag hebt den Gegner aus. In der Luft trifft jeder Folgeschlag.',
  'Wer am Boden liegt, steht mit Ausweichen schneller auf.',
  'Nach dem letzten Rundensieg: Spezialtaste, solange der Gegner taumelt.',
  'Ein Griff lässt sich lösen, wenn Du im selben Moment selbst greifst.',
];
const BOSS_TIP = 'Fällt der Balken unter die weiße Marke, stampft der Boss auf. Block die Schockwelle oder spring darüber.';

export function LoadingCard({ chars, names, arena, progress, title, boss = false }: { chars: [CharacterConfig, CharacterConfig]; names: [string, string]; arena: ArenaMeta; progress: number; title?: string; boss?: boolean }) {
  const [tip] = useState(() => (boss ? BOSS_TIP : isTouch() && innerHeight > innerWidth ? 'Quer gehalten siehst Du mehr vom Kampf, und die Knöpfe haben Platz.' : TIPS[Math.floor(Math.random() * TIPS.length)]));
  return (
    <div className="absolute inset-0 z-30 overflow-hidden bg-ink" data-testid="loading">
      <img src={arenaUrl(arena.id)} alt="" className="drift absolute inset-0 size-full object-cover opacity-45 blur-[3px]" />
      {([0, 1] as const).map((i) => (
        <div key={i} className={`absolute inset-y-0 w-[56%] ${i ? 'right-0 [clip-path:polygon(18%_0,100%_0,100%_100%,0_100%)]' : 'left-0 [clip-path:polygon(0_0,100%_0,82%_100%,0_100%)]'}`} style={{ background: `linear-gradient(${i ? 200 : 160}deg, ${chars[i].accent}, rgb(12 13 18 / 0.9) 72%)` }}>
          <img src={portraitUrl(chars[i].id)} alt="" className={`absolute bottom-0 h-[92%] max-w-none ${i ? 'right-[4%]' : 'left-[4%] -scale-x-100'}`} />
        </div>
      ))}
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(8_9_12/0.35),transparent_30%,rgb(8_9_12/0.94)_88%)]" />
      <div className="title metal absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-[clamp(4rem,24vh,12rem)] drop-shadow-[0_6px_20px_#000]">VS</div>
      <div className="absolute inset-x-0 bottom-0 px-5 pb-[calc(var(--safe-b)+1.1rem)] sm:px-10">
        <div className="flex items-end justify-between gap-4"><div className="title text-[clamp(1.6rem,8vh,4rem)]">{names[0]}</div><div className="title text-right text-[clamp(1.6rem,8vh,4rem)]">{boss && <span className="label block text-[1rem] text-white"><b className="bg-signal px-2">Bosskampf</b></span>}{names[1]}</div></div>
        <div className="label flex justify-between gap-4 text-[1rem]"><span className="text-gold">{title ?? arena.name}</span><span className="text-mute">{title ? arena.name : arena.place}</span></div>
        <div className="mt-2 h-1.5 bg-edge" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Laden"><div className="h-full bg-signal transition-[width] duration-200" style={{ width: `${Math.round(progress * 100)}%` }} /></div>
        <p className="mt-2 text-[0.95rem] text-paper/80">{tip}</p>
      </div>
    </div>
  );
}
