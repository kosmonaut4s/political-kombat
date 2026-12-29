import { type ReactNode, useState } from 'react';
import { Choice } from '@/components/ui/fields';
import { hudName } from '@/game/characters/roster';
import { STORY_HERO } from '@/game/characters/storyAvatar';
import { owners } from '@/game/characters/styles';
import type { CharacterConfig } from '@/game/characters/types';
import { ultimate } from '@/game/characters/ultimates';
import type { Token } from '@/game/combat/types';
import { type Action, ACTION_LABEL, ACTION_SHORT, keyName, padName } from '@/game/input/actions';
import { type Device, input } from '@/game/input/InputManager';
import { useSettings } from '@/store/settings';
import { useT } from '@/hooks/useT';
import { GlyphKey, hasGlyph } from './touch/Glyph';

/** Names the control for an action on the device that was used last. */
export function useKeyLabels(player: 0 | 1 = 0, device: Device = input.device) {
  const c = useSettings((s) => s.controls), t = useT();
  return (a: Action): string => {
    if (device === 'touch') return t(ACTION_SHORT[a]);
    if (device === 'gamepad') return c.pad[a].length ? t(padName(c.pad[a][0])) : '–';
    return c.keys[player][a].length ? t(keyName(c.keys[player][a][0])) : '–';
  };
}
export const TOKEN_KEYS: Record<Token, Action[]> = { LP: ['lp'], HP: ['hp'], LK: ['lk'], HK: ['hk'], dLP: ['down', 'lp'], dHP: ['down', 'hp'], dLK: ['down', 'lk'], dHK: ['down', 'hk'], jP: ['up', 'hp'], jK: ['up', 'hk'], SP: ['special'], GR: ['grab'], CT: ['block'], UL: ['ultimate'] };

const Key = ({ children }: { children: ReactNode }) => <kbd className="key">{children}</kbd>;
function Row({ name, info, children, accent }: { name: string; info?: string; children: ReactNode; accent?: string }) { const t = useT(); return (
  <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-edge/50 py-2" style={accent ? { borderLeft: `3px solid ${accent}`, paddingLeft: '0.7rem' } : undefined}>
    <span className="min-w-0"><span className="font-semibold">{t(name)}</span>{info && <span className="block text-[0.86rem] leading-snug text-mute">{t(info)}</span>}</span>
    <span className="flex flex-wrap items-center gap-1">{children}</span>
  </li>
  ); }
function Head({ children }: { children: string }) { const t = useT(); return <h3 className="title mt-5 mb-1 text-[1.35rem] text-gold first:mt-0">{t(children)}</h3>; }
const plus = <span className="text-mute">+</span>;
function Or() { const t = useT(); return <span className="label px-0.5 text-[0.8rem] text-mute">{t('oder')}</span>; }

/** How a combo begins; only asked for when there are many of them. */
const BEGINS = { all: /^/, punch: /^[LH]P/, kick: /^[LH]K/, low: /^d/ };

/** `onShow`: somebody is there to demonstrate a combo, as in the training. */
export function MoveList({ c, player = 0, device, onShow }: { c: CharacterConfig; player?: 0 | 1; device?: Device; onShow?: (seq: readonly Token[]) => void }) {
  const [begins, setBegins] = useState<keyof typeof BEGINS>('all'), fictional = useSettings((s) => s.game.fictional), own = c.id === STORY_HERO;
  const great = ultimate(c.id), k = useKeyLabels(player, device), t = useT(), cap = (a: Action) => (device === 'touch' && hasGlyph(a) && a !== 'up' ? <GlyphKey id={a} name={t(ACTION_LABEL[a])} /> : <Key>{k(a)}</Key>), combo = (a: Action[]) => a.map((x, i) => <span key={i} className="contents">{i > 0 && plus}{cap(x)}</span>);
  return (
    <div>
      {great && <><Head>Ultimate</Head><ul><Row name={great.name} info={t('{info} · {cost} Energie · geht auch als Ende einer Kombo', { info: t(great.info ?? ''), cost: great.cost ?? "" })} accent="#f1bd4c">{device === 'touch' ? cap('ultimate') : <>{cap('ultimate')}{<Or />}{combo(['block', 'special'])}</>}</Row></ul></>}
      <Head>Spezialangriffe</Head>
      <ul>
        {c.specials.map((m, i) => <Row key={m.id} name={m.name} info={m.cost ? t('{info} · {cost} Energie', { info: t(m.info ?? ''), cost: m.cost }) : t(m.info ?? '')} accent={c.accent}>{i === 1 ? <>{cap('left')}{<Or />}{cap('right')}{plus}{cap('special')}</> : combo(i === 2 ? ['down', 'special'] : ['special'])}</Row>)}
      </ul>
      {/* before the combos: the own figure has thirty of them, and nobody finds what lies below */}
      <Head>Grundlagen</Head>
      <ul>
        {(['lp', 'hp', 'lk', 'hk'] as const).map((a) => <Row key={a} name={ACTION_LABEL[a]} info={a === 'hp' ? 'Geduckt: Aufwärtshaken, wirft in die Luft' : a === 'hk' ? 'Geduckt: Fußfeger, wirft um' : undefined}>{cap(a)}</Row>)}
        <Row name="Blocken" info="Tiefe Treffer geduckt, Sprungangriffe stehend blocken">{cap('block')}</Row>
        <Row name="Kontern" info="Direkt vor dem Einschlag drücken">{combo(['block', 'lp'])}</Row>
        <Row name="Griff" info="Gegen Blocker. Eigener Griff im selben Moment löst ihn">{cap('grab')}</Row>
        <Row name="Ausweichen" info="Kurz unverwundbar: vor, zurück oder mit hoch und runter zur Seite">{cap('dodge')}</Row>
        <Row name="Laufen" info="Richtung zum Gegner zweimal tippen und halten">{cap('right')}{cap('right')}</Row>
      </ul>
      {c.combos.length > 0 && <Head>Kombos</Head>}
      {c.combos.length > 6 && <Choice value={begins} onChange={setBegins} label="Beginnt mit" options={[['all', 'Alle'], ['punch', 'Schlag'], ['kick', 'Tritt'], ['low', 'Geduckt']]} />}
      <ul>{c.combos.filter((r) => BEGINS[begins].test(r.seq[0])).map((r) => (
        <Row key={r.id} name={r.name} info={own ? t('Von {who}', { who: owners(r).map((x) => hudName(x, fictional, t)).join(', ') }) : undefined} accent={c.accent}>
          {r.seq.map((x, i) => <span key={i} className="flex items-center gap-1">{i > 0 && <span className="text-mute">›</span>}{combo(TOKEN_KEYS[x])}</span>)}
          {onShow && <button type="button" className="btn ml-2" aria-label={`${t('Vorführen')}: ${t(r.name)}`} onClick={() => onShow(r.seq)}>{t('Vorführen')}</button>}
        </Row>
      ))}</ul>
      <Head>Schlussworte</Head>
      <p className="text-[0.9rem] leading-snug text-mute">{t('Nach dem letzten Rundensieg, solange der Gegner taumelt.')}</p>
      <ul>{c.finishers.map((f, i) => <Row key={f.id} name={f.name} accent="#d3222f">{i === 1 ? <>{cap('left')}{<Or />}{cap('right')}{plus}{cap('special')}</> : combo(i === 2 ? ['down', 'special'] : ['special'])}</Row>)}</ul>
    </div>
  );
}
