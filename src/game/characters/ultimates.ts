/** The great move of every figure. It costs the whole energy bar; what it looks like comes from the effect lab (effects/world). */
import { box, hit } from '@/game/combat/baseMoves';
import { FPS, ULT_AFTER, ULT_COST } from '@/game/combat/constants';
import type { HitFx, LookId, MoveDef } from '@/game/combat/types';
import { WORLD_MOVES, type WorldMoveId } from '@/game/effects/world/moves';

interface Ultimate { move: Extract<WorldMoveId, LookId>; name: string; info: string; fx: HitFx; /** own prints and colours, see effects/skills/ultimates.ts */ look?: LookId }

const GATE = { move: 'torDerEinheit', name: 'Tor der Einheit', info: 'Sechs Säulen wachsen aus dem Boden, das Tor entlädt sich in einer schwarz-rot-goldenen Welle', fx: 'energy' } as const;
const EAGLE = { move: 'bundesadler', name: 'Bundesadler', info: 'Ein Adler aus Licht breitet die Schwingen aus und schleudert glühende Federn', fx: 'fire' } as const;
const VOTE = { move: 'misstrauensvotum', name: 'Misstrauensvotum', info: 'Die Anzeigetafel kippt ins Rote, Nein-Stimmen schlagen wie Meteore ein', fx: 'fire' } as const;
const QUAKE = { move: 'bundestagsbeben', name: 'Bundestagsbeben', info: 'Der Boden reißt auf, zwei Sitzreihen heben aus dem Plenum ab', fx: 'shock' } as const;
const FUND = { move: 'sondervermoegen', name: 'Sondervermögen', info: 'Ein Tornado aus Münzen und Milliarden-Scheinen', fx: 'metal' } as const;
const SPLIT = { move: 'koalitionsbruch', name: 'Koalitionsbruch', info: 'Rot, Gelb und Grün prallen aufeinander und zerspringen', fx: 'energy' } as const;
const BALLOT = { move: 'neuwahlen', name: 'Neuwahlen', info: 'Die Wahlurne geht auf und zieht alles in einen Strudel aus Stimmzetteln', fx: 'energy' } as const;
const DIGNITY = { move: 'artikelEins', name: 'Artikel 1', info: 'Das Grundgesetz schlägt auf: Eine goldene Kuppel wirft alle in der Nähe zurück und schützt fünf Sekunden lang', fx: 'energy' } as const;

export const ULTIMATES: Record<string, Ultimate> = {
  storyhero: DIGNITY,
  merkel: GATE, scholz: BALLOT, merz: VOTE, habeck: DIGNITY, soeder: EAGLE, weidel: QUAKE, baerbock: EAGLE, lindner: SPLIT, pistorius: FUND, wagenknecht: BALLOT, gysi: QUAKE, lauterbach: FUND,
  zelensky: { ...GATE, name: 'Große Bühne', info: 'Vorhang auf: Ein Bühnentor in Blau und Gelb entlädt sich mit allen Scheinwerfern', look: 'grosseBuehne' },
  putin: { ...VOTE, name: 'Erdrutschsieg', info: 'Eine Abstimmung mit zwei Antworten: Ja und Ja. Die Stimmen schlagen wie Meteore ein', look: 'erdrutsch' },
  trump: { ...FUND, name: 'Der ganz große Deal', info: 'Ein Tornado aus Goldmünzen und vergoldeten Scheinen', look: 'dealtornado' },
};

/** Pictures between two blows while the effect rages round the opponent. Whoever has been met by the first one is not out of it by being pushed back. */
const AGAIN = 14;

/**
 * All ultimates have the same frame data, so that none of them is the better choice: only the preparation is as long as in the lab, and
 * during that everybody else waits. The first blow decides; the next two hold the opponent in the effect, the last one throws them out.
 * The dome of article 1 is the exception: it reaches less far and hurts less, but it protects.
 */
export function ultimate(id: string): MoveDef | null {
  const u = ULTIMATES[id];
  if (!u) return null;
  const lab = WORLD_MOVES[u.move], s = Math.round(lab.start * FPS), dome = u.move === 'artikelEins', k = dome ? 0.7 : 1, area = dome ? box(-2.1, 2.1, 0, 2.4) : box(0.1, 3.6, 0, 2.2), round = box(-3.6, 5, 0, 3);
  const dmg = (share: number) => Math.round(270 * k * share), stop = Math.round((lab.stop / 1000) * FPS) + 6;
  return {
    id: 'ult', name: u.name, info: u.info, kind: 'special', anim: u.move, look: u.look ?? u.move, fx: u.fx, cost: ULT_COST, startup: s, active: AGAIN * 3 + 4, recovery: 28, flash: s - ULT_AFTER, invuln: [0, s + AGAIN * 3],
    buff: dome ? { at: s, stat: 'defense', frames: 5 * FPS } : undefined,
    hits: [
      hit(s, 4, { dmg: dmg(0.42), box: area, hitstun: 26, blockstun: 22, push: 0.012, pushBlock: 0.03, stop, fx: u.fx }),
      ...[1, 2].map((n) => hit(s + AGAIN * n, 4, { dmg: dmg(0.15), box: round, hitstun: 26, blockstun: 22, push: 0.01, pushBlock: 0.03, stop: 4, fx: u.fx, then: true })),
      hit(s + AGAIN * 3, 4, { dmg: dmg(0.28), box: round, hitstun: 34, blockstun: 20, push: 0.075, pushBlock: 0.11, launch: 0.135, knockdown: true, stop: 11, fx: u.fx, then: true }),
    ],
  };
}
