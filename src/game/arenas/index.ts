import type { ArenaContext, ArenaFactory, ArenaId, ArenaInstance, ArenaMeta } from './types';

export const ARENAS: ArenaMeta[] = [
  { id: 'regierungsviertel', name: 'Regierungsviertel', place: 'Platz der Republik', description: 'Sturm über dem Parlament. Nasser Stein, Feuerschalen und Blitze.', light: 'Gewitter, Glut am Horizont', accent: '#ff7a2f', wet: true, music: 'storm', ambience: 'storm', step: 'stepWet' },
  { id: 'bundestag', name: 'Plenarsaal', place: 'Unter der Glaskuppel', description: 'Leere Sitzreihen, ein Rednerpult und niemand, der zur Ordnung ruft.', light: 'Kühles Tageslicht von oben', accent: '#6f7dff', wet: false, music: 'plenum', ambience: 'hall', step: 'stepHall' },
  { id: 'kanzleramt', name: 'Kanzleramt', place: 'Ehrenhof', description: 'Sichtbeton, Glas und roter Teppich im letzten Licht des Tages.', light: 'Goldene Stunde', accent: '#ffc069', wet: false, music: 'chancellery', ambience: 'plaza', step: 'stepStone' },
  { id: 'brandenburg', name: 'Brandenburger Tor', place: 'Pariser Platz', description: 'Flutlicht, Menschenmenge und Scheinwerfer im Nachthimmel.', light: 'Nacht mit Flutlicht', accent: '#ffd98a', wet: true, music: 'gate', ambience: 'night', step: 'stepWet' },
  { id: 'tvstudio', name: 'Talkshow-Studio', place: 'Live-Sendung', description: 'LED-Wände, Spiegelboden und ein Publikum, das mehr sehen will.', light: 'Neon und Verfolger', accent: '#ff3f8f', wet: false, music: 'studio', ambience: 'studio', step: 'stepHall' },
  { id: 'presse', name: 'Pressezentrum', place: 'Großer Saal', description: 'Blaue Wand, Mikrofone und ein Blitzlichtgewitter bei jedem Treffer.', light: 'Scheinwerfer und Kamerablitze', accent: '#4fb4ff', wet: false, music: 'press', ambience: 'press', step: 'stepHall' },
];

/** Every arena is its own chunk and only downloaded when it is needed. */
const LOADERS: Record<ArenaId, () => Promise<{ create: ArenaFactory }>> = {
  regierungsviertel: () => import('./regierungsviertel'),
  bundestag: () => import('./bundestag'),
  kanzleramt: () => import('./kanzleramt'),
  brandenburg: () => import('./brandenburg'),
  tvstudio: () => import('./tvstudio'),
  presse: () => import('./presse'),
};

export const getArena = (id: string): ArenaMeta => ARENAS.find((a) => a.id === id) ?? ARENAS[0];
export async function loadArena(id: ArenaId, ctx: ArenaContext): Promise<ArenaInstance> {
  return (await LOADERS[id]()).create(ctx);
}
