import type { Air } from '@/game/cinematic/airs';
import type { ScenePlan, Shot } from '@/game/cinematic/Cutscene';
import { ENTRIES } from '@/game/cinematic/Entrance';
import { MEETINGS } from './meetings';
import { act, air, cam, GRAND, look, PLACE, rest, ride, smile, sound, thing, turn } from './shots';

/** What the narrator says when the hero has won, and when the opponent has. */
export const RESULTS: Readonly<Record<string, { won: string; lost: string }>> = {
  scholz: { won: 'Er hat verloren. Eine Erklärung dazu wird nachgereicht.', lost: 'Er freut sich sehr. Man sieht es an nichts.' },
  trump: { won: 'Das Tor bleibt in Berlin. Nachgezählt wird trotzdem.', lost: 'Der Sieg ist riesig. Morgen wird er noch größer sein.' },
  baerbock: { won: 'Die Reise geht weiter, nur etwas später als geplant.', lost: 'Gewonnen, gewinkt und weiter zum nächsten Flug.' },
  gysi: { won: 'Die Redezeit ist um. Das Schlusswort dauert noch.', lost: 'Die Siegesrede hat begonnen. Ein Ende ist nicht in Sicht.' },
  putin: { won: 'Die Verbeugung fällt kurz aus. Der Tisch ist länger.', lost: 'Er feiert innerlich. Sehr weit innerlich.' },
  merz: { won: 'Die Niederlage passt auf einen Bierdeckel. Die Begründung nicht.', lost: 'Dieses Mal hat gleich der erste Durchgang gereicht.' },
  weidel: { won: 'Sie lehnt das Ergebnis ab. Es gilt trotzdem.', lost: 'Sie hat gewonnen und ist auch damit nicht einverstanden.' },
  merkel: { won: 'Sie nimmt es zur Kenntnis. Die Raute sitzt noch.', lost: 'Sie hat es geschafft, und zwar ohne großes Aufheben.' },
  habeck: { won: 'Er sieht darin einen Prozess. Die Wärmepumpe läuft weiter.', lost: 'Er hat gewonnen und erklärt jetzt in Ruhe, warum.' },
  lauterbach: { won: 'Eine Niederlage ist noch kein Trend. Weitere Daten folgen.', lost: 'Das Ergebnis ist eindeutig. Er hatte davor gewarnt.' },
  soeder: { won: 'In Bayern wäre das natürlich anders ausgegangen.', lost: 'Der Sieg geht an Bayern. Ein Foto davon folgt gleich.' },
  wagenknecht: { won: 'Ihre Partei hat getagt und ist einstimmig enttäuscht.', lost: 'Der Sieg trägt ab sofort ihren Namen. Das hat Tradition.' },
  lindner: { won: 'Der Markt hat es geregelt, nur nicht in seinem Sinn.', lost: 'Ein Sieg ganz ohne neue Schulden. Er ist hochzufrieden.' },
  zelensky: { won: 'Ein fairer Abgang. Die nächste Bühne wartet schon.', lost: 'Der Applaus ist verdient. Zeit dafür hat er keine.' },
  pistorius: { won: 'Die Niederlage ist gemeldet, in dreifacher Ausfertigung.', lost: 'Auftrag erfüllt, und das sogar ganz ohne Material.' },
};
/** Those who take a defeat standing, with a bow; a salute is what a minister of defence has. */
const RESPECT: Readonly<Record<string, string>> = { merkel: 'bow', scholz: 'bow', putin: 'bow', zelensky: 'bow', pistorius: 'salute' };
const HERO = { at: [-PLACE, 0], heading: 90 } as const, RIVAL = { at: [PLACE, 0], heading: -90 } as const;

/** What the opponent has brought along to the meeting still stands there, the way it was left; `back` metres further away when somebody needs the place to lie down. */
const left = (id: string, back = 0): ScenePlan['things'] => {
  const { things = {}, beats } = MEETINGS[id].plan, cues = beats.flatMap((b) => b.cues);
  return Object.fromEntries(Object.entries(things).map(([name, first]) => {
    const { at: [x, y, z] = [0, 0, 0], ...last } = cues.reduce((p, m) => (m.do === 'thing' && m.id === name ? { ...p, ...m.to } : p), first);
    return [name, { ...last, at: [x, y, z - back] as const }];
  }));
};

/** Won: the opponent bows and the hero answers, or they sit on the ground and the hero may enjoy it: then the camera comes from one side or the other. A bow is nothing to be seen from behind. */
const won = (id: string, other: boolean): ScenePlan => RESPECT[id]
  ? { things: left(id), cast: { hero: HERO, rival: RIVAL }, beats: [{ say: 0.4, rest: 0.5, cues: [
    ride(0, 4.6, cam([1.4, 1.2, 0], -34, 2, 2.2, 1.6), cam([0, 1.05, 0], -14, 4, 4.4, 2.3)), sound(0.1, 'cheer', 0.3), act(0.5, 'rival', RESPECT[id], { seconds: 2 }), act(1.7, 'hero', 'bow'), act(3.3, 'hero', 'taunt'),
  ] }] }
  : { things: left(id, 0.9), cast: { hero: HERO, rival: { ...RIVAL, rest: 'beaten' } }, beats: [{ say: 0.4, rest: 0.5, cues: [
    // her barrier lets everybody through, whatever she says
    ...(id === 'weidel' ? [thing(2.2, 'gate', { k: 1 }, 1), sound(2.2, 'whiffHeavy', 0.4)] : []),
    sound(0.1, 'cheer', 0.4), act(0.4, 'hero', 'taunt'), smile(0.4, 'hero', 0.7), other
      // past the opponent, who sits in front, up to the hero
      ? ride(0, 4.6, cam([0.4, 0.85, 0], 24, 3, 3.8, 2.2), cam([-0.1, 1.0, 0], 10, 5, 4.4, 2.3))
      : ride(0, 4.6, cam([0.1, 1.05, 0], -30, 9, 5.2, 2.6), cam([0.1, 1.0, 0], -8, 5, 4.4, 2.3)), look(2.6, 'hero', 'camera'), look(3.8, 'hero', 'rival'),
  ] }] };
/** Lost: the opponent enjoys it in a way of their own, for the camera first, and the hero sits on the ground. */
const lost = (id: string, a: Air, other: boolean, gesture = other ? 'present' : 'taunt'): ScenePlan => ({ things: left(id), cast: { hero: { ...HERO, rest: 'beaten' }, rival: { ...RIVAL, heading: other ? -34 : 8 } }, beats: [{ say: 0.4, rest: 0.5, cues: [
  sound(0.1, 'ooh', 0.35), air(0.3, a, PLACE, 0), air(0, a, PLACE, 0, 3, 0.7), look(0, 'rival', 'camera'), act(0.3, 'rival', gesture, { seconds: 2.4 }), other
    ? ride(0, 4.6, cam([1.4, 1.2, 0], -20, -4, 2.3, 1.6), cam([0.1, 1.0, 0], -12, 4, 4.5, 2.3))
    : ride(0, 4.6, cam([1.3, 0.98, 0], 4, -5, 2.8, 2.4), cam([0.1, 1.0, 0], 10, 4, 4.5, 2.3)),
  look(2.7, 'rival', 'hero'), turn(2.7, 'rival', -90), rest(2.7, 'rival', 'own'),
] }] });

/** The same with the Gate behind them. */
const grand = (p: ScenePlan): ScenePlan => { const wide = (s: Shot): Shot => ({ ...s, ...GRAND }); return { ...p, beats: p.beats.map((b) => ({ ...b, cues: b.cues.map((m) => (m.do === 'camera' ? { ...m, shot: wide(m.shot), to: m.to && wide(m.to) } : m)) })) }; };

// not what they usually do: the stretched arm of her 'yawn' can be taken for a salute from the side, and pointing at the camera he hides his face
const OTHERWISE: Readonly<Record<string, string>> = { weidel: 'shrug', trump: 'twist' };
export const RESULT_PLANS: Readonly<Record<string, { won: ScenePlan; lost: ScenePlan }>> = Object.fromEntries(Object.keys(RESULTS).map((id, i) => {
  const other = i % 2 === 1;
  // on the first side a tree stands at one of Habeck's places, and Weidel's own barrier before her face
  const plans = { won: won(id, other || id === 'habeck' || id === 'weidel'), lost: lost(id, ENTRIES[id].air, other, OTHERWISE[id]) };
  return [id, id === 'trump' ? { won: grand(plans.won), lost: grand(plans.lost) } : plans];
}));
