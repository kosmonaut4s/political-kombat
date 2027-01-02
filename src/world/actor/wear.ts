import { tr } from '@/i18n';
import { asObject } from '@/services/storage';
import { AREAS, idOf, postOf, SIDES } from '../guide/door';

/** What somebody wears of the things from the shop: one of each kind, by the ids of server/src/catalog.js. Only for the eye, and only in the open world: no fight knows of it. */
export type Kind = 'skin' | 'colour' | 'pattern' | 'accessory' | 'emote' | 'title';
export type Worn = Partial<Record<Kind, string>>;

export const COLOURS: Readonly<Record<string, string>> = { 'farbe-beamtenbeige': '#b39a72', 'farbe-haushaltsloch': '#08080b', 'farbe-ampelstoerung': '#3a3d46', 'farbe-spreegruen': '#1f5d4a' };
/** The number is the one in the shader of Dress. */
export const PATTERNS: Readonly<Record<string, number>> = { 'muster-karo': 1, 'muster-durchschlag': 2, 'muster-funkloch': 3, 'muster-baustelle': 4 };
/** A mask over the head, and the colour the clothes take on with it. */
export const SKINS: Readonly<Record<string, string>> = { 'skin-aktenwolf': '#4a5872', 'skin-amtsschimmel': '#d9d6cc', 'skin-stempelritter': '#6d7480', 'skin-neonbaer': '#3b1f5e' };
export const ACCESSORIES = ['zubehoer-aktenkoffer', 'zubehoer-warnweste', 'zubehoer-aluhut', 'zubehoer-faxgeraet', 'zubehoer-pfandkrone'] as const;
export const TITLES: Readonly<Record<string, string>> = { 'titel-sachbearbeiter': 'Sachbearbeitung für alles', 'titel-ausschuss': 'Vorsitz im Ausschussausschuss', 'titel-vertagt': 'Meister der Vertagung', 'titel-legende': 'Legende des Bürgeramts' };
/** The words of a title, from the shop or from the revolving door, in the language of whoever reads them. */
export function titleOf({ title }: Worn): string | undefined { const post = title ? postOf(title) : null; return post ? `${tr(SIDES[post.side])}: ${tr(AREAS[post.area])}` : title && tr(TITLES[title]); }

/** A movement somebody makes to be seen: a recorded one (see motion.json), and for how many seconds. `loud`: not where it has to be quiet. */
export interface Emote { id: string; name: string; icon: string; clip: string; seconds: number; loud: boolean }
export const EMOTES: readonly Emote[] = [
  { id: 'winken', name: 'Winken', icon: '👋', clip: 'wave', seconds: 3.5, loud: false }, { id: 'lachen', name: 'Lachen', icon: '😂', clip: 'laugh', seconds: 4.9, loud: true },
  { id: 'tanzen', name: 'Tanzen', icon: '🕺', clip: 'salsa', seconds: 10.8, loud: true }, { id: 'muskeln', name: 'Muskeln zeigen', icon: '💪', clip: 'strong', seconds: 7.4, loud: true },
];
/** Those that have to be bought. */
export const EXTRAS: Readonly<Record<string, Emote>> = Object.fromEntries(([
  ['emote-schulterzucken', 'Nicht zuständig', '🤷', 'shrug', 1.5, false], ['emote-stempeln', 'Abgestempelt', '🤖', 'robot', 7.8, true], ['emote-warteschlange', 'Nummer ziehen', '🎟️', 'wait', 5.2, false],
  ['emote-jubel', 'Antrag genehmigt', '🎉', 'cheer', 9, true], ['emote-nickerchen', 'Sitzungsschlaf', '🥱', 'yawn', 5.3, false],
] as const).map(([id, name, icon, clip, seconds, loud]) => [id, { id, name, icon, clip, seconds, loud }]));

const KNOWN: Readonly<Record<Kind, readonly string[]>> = { skin: Object.keys(SKINS), colour: Object.keys(COLOURS), pattern: Object.keys(PATTERNS), accessory: ACCESSORIES, emote: Object.keys(EXTRAS), title: [...Object.keys(TITLES), ...AREAS.flatMap((_, area) => [idOf({ side: 0, area }), idOf({ side: 1, area })])] };
/** Only what the game knows is left. */
export function sanitizeWorn(value: unknown): Worn {
  const v = asObject(value), out: Worn = {};
  for (const k of Object.keys(KNOWN) as Kind[]) if (typeof v[k] === 'string' && KNOWN[k].includes(v[k])) out[k] = v[k];
  return out;
}
/** What the others are told, which has to fit into the look the server takes (validate.js MAX_LOOK). An emote is seen when it is made. */
export function withWorn(look: object, worn: Worn, most = 400): string {
  const { emote: _, ...seen } = worn, bare = JSON.stringify(look), all = Object.keys(seen).length ? JSON.stringify({ ...look, worn: seen }) : bare;
  return all.length <= most ? all : bare;
}
/** The same without the title: that changes nothing of the figure. */
export const untitled = (look: string): string => look.replace(/,?"title":"[^"]*"/, '');
export function wornOf(look: string): Worn { try { return sanitizeWorn(asObject(JSON.parse(look)).worn); } catch { return {}; } }
