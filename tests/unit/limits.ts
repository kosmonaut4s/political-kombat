import type { Finding } from './measure';

/** What a measure may reach at most. `where` narrows it down to certain places; the first rule that fits a finding counts. */
export interface Rule { what: string; says: string; most: number; unit: 'cm' | '°' | '%' | 'Bilder'; where?: RegExp }
/** One thing that must not happen. `test` names the test file that watches over it where measuring the skin is not enough. */
export interface Situation { name: string; rules: readonly Rule[]; test?: string }

const state = (...names: string[]) => new RegExp(`: (${names.join('|')})( |$)`);

/**
 * The eleven situations `npm run check:motion` covers. The limits lie a little above the worst place all fifteen figures reach today, so
 * that a change that makes something worse shows up. What they let through is described in KNOWN_ISSUES.md.
 */
export const SITUATIONS: readonly Situation[] = [
  { name: 'Arm durchdringt den Torso', rules: [
    { what: 'fore in trunk', says: 'Unterarm im Rumpf', most: 4.5, unit: 'cm' },
    { what: 'upper in trunk', says: 'Oberarm im Rumpf, Schlag an der Deckung gestoppt', most: 10, unit: 'cm', where: /^hits block/ },
    { what: 'upper in trunk', says: 'Oberarm im Rumpf (Achselfalte)', most: 8.5, unit: 'cm' },
    { what: 'fore in head', says: 'Unterarm im Kopf', most: 5, unit: 'cm' },
    { what: 'fore in arm', says: 'Unterarm im anderen Arm', most: 6, unit: 'cm' },
    { what: 'fore in leg', says: 'Unterarm im Bein', most: 4, unit: 'cm' },
    { what: 'upper in leg', says: 'Oberarm im Bein', most: 6.5, unit: 'cm' },
  ] },
  { name: 'Hand verschwindet im Körper', rules: [
    { what: 'hand in trunk', says: 'Hand im Rumpf', most: 5.5, unit: 'cm' },
    { what: 'hand in head', says: 'Hand im Kopf', most: 5, unit: 'cm' },
    { what: 'hand in arm', says: 'Hand im anderen Arm', most: 5, unit: 'cm' },
    { what: 'hand in leg', says: 'Hand im Bein', most: 6.5, unit: 'cm' },
    { what: 'hand in hand', says: 'Hand in der anderen Hand', most: 3, unit: 'cm' },
    { what: 'hand in trunk lost', says: 'verdeckter Teil, Rumpf', most: 0.25, unit: '%' },
    { what: 'hand in head lost', says: 'verdeckter Teil, Kopf', most: 0.25, unit: '%' },
    { what: 'hand in arm lost', says: 'verdeckter Teil, Arm', most: 0.35, unit: '%' },
    { what: 'hand in leg lost', says: 'verdeckter Teil, Bein', most: 0.25, unit: '%' },
  ] },
  { name: 'Beine durchdringen sich', rules: [
    { what: 'shin in leg', says: 'Unterschenkel im anderen Bein', most: 6.5, unit: 'cm' },
    { what: 'foot in leg', says: 'Fuß im anderen Bein', most: 5.5, unit: 'cm' },
    { what: 'thigh in leg', says: 'Oberschenkel im anderen Bein', most: 8, unit: 'cm' },
  ] },
  { name: 'Fuß sinkt in den Boden', rules: [
    { what: 'sole under floor', says: 'Sohle unter dem Boden', most: 3, unit: 'cm' },
    { what: 'body under floor', says: 'Körper unter dem Boden (Stürze)', most: 6.5, unit: 'cm' },
  ] },
  { name: 'Knie und Ellbogen bewegen sich unnatürlich', rules: [
    { what: 'knee bend', says: 'Knie gebeugt', most: 149, unit: '°' },
    { what: 'knee twist', says: 'Knie neben der Fußrichtung', most: 88, unit: '°' },
    { what: 'elbow bend', says: 'Ellbogen gebeugt', most: 144, unit: '°' },
  ] },
  { name: 'Füße gleiten', rules: [
    { what: 'foot slides', says: 'Gehen, Zehen beim Abdrücken', most: 1.6, unit: 'cm', where: /^walk: / },
    { what: 'foot slides', says: 'Stehen, Ducken, Blocken, Springen', most: 1, unit: 'cm', where: /^(idle|crouch|block|jump): / },
    { what: 'foot slides', says: 'Umdrehen nach dem Vorbeitauchen', most: 8, unit: 'cm', where: /^hits past/ },
    { what: 'foot slides', says: 'Stehen mit Gegner, Ausweichen', most: 6, unit: 'cm', where: state('IDLE', 'WALKING', 'CROUCHING', 'BLOCKING', 'JUMPING', 'DODGING', 'GRABBED') },
    { what: 'foot slides', says: 'Fußfeger, Drehung auf dem Ballen', most: 5, unit: 'cm', where: /: ATTACKING dhk$/ },
    { what: 'foot slides', says: 'Angriff, Rennen, Treffer, Sturz', most: 9.5, unit: 'cm' },
    { what: 'stands in the air', says: 'beide Füße über dem Boden', most: 8, unit: 'cm' },
  ] },
  { name: 'Körperteile springen beim Animationswechsel', rules: [
    { what: 'jolt', says: 'Auftritt und Siegerpose', most: 30, unit: 'cm', where: /^intro: SCENE|: VICTORY/ },
    { what: 'jolt', says: 'Bewegung ohne Treffer', most: 36, unit: 'cm', where: state('IDLE', 'WALKING', 'RUNNING', 'CROUCHING', 'JUMPING', 'DODGING', 'BLOCKING', 'BLOCKSTUN') },
    { what: 'jolt', says: 'Angriff', most: 75, unit: 'cm', where: state('ATTACKING') },
    { what: 'jolt', says: 'Treffer, Sturz, Aufstehen', most: 46, unit: 'cm' },
    { what: 'hips jolt', says: 'Hüfte: Absprung, Landung, Sturz, Spezialangriff', most: 25, unit: 'cm', where: /: (IDLE|JUMPING|LAUNCHED|KNOCKDOWN|SCENE|ATTACKING sp)/ },
    { what: 'hips jolt', says: 'Hüfte: Schritt, Schlag, Block, Ausweichen', most: 16, unit: 'cm' },
    { what: 'quiver', says: 'hin und her von Bild zu Bild, Angriff', most: 12, unit: 'cm', where: state('ATTACKING') },
    { what: 'quiver', says: 'hin und her von Bild zu Bild', most: 10, unit: 'cm' },
  ] },
  { name: 'Kämpfer dringen ineinander ein', rules: [
    { what: 'body in opponent', says: 'Wurf', most: 30, unit: 'cm', where: /: ATTACKING throw| hits grab|^hits grab/ },
    { what: 'body in opponent', says: 'Spezialangriff, Landung auf den Schultern', most: 20, unit: 'cm', where: /^hits sp/ },
    { what: 'body in opponent', says: 'Vorbeitauchen am Gegner', most: 18, unit: 'cm', where: /^hits past/ },
    { what: 'body in opponent', says: 'Schlag, Tritt, Block, Konter', most: 15, unit: 'cm' },
  ] },
  { name: 'Skill-Effekte lösen sich von den Figuren', rules: [], test: 'tests/unit/skills.test.ts' },
  { name: 'Treffer passen nicht zur Trefferzone', rules: [], test: 'tests/unit/contact.test.ts' },
  { name: 'Figur verliert beim Rückstoß unnatürlich das Gleichgewicht', rules: [
    { what: 'leans over', says: 'Schwerpunkt neben den Füßen', most: 23, unit: 'cm' },
    { what: 'step takes', says: 'benommen: bis der Fuß ihn auffängt', most: 60, unit: 'Bilder', where: state('DIZZY') },
    { what: 'step takes', says: 'bis der Fuß ihn auffängt', most: 36, unit: 'Bilder' },
    { what: 'foot hangs for', says: 'benommen: auf einem Bein', most: 52, unit: 'Bilder', where: state('DIZZY') },
    { what: 'foot hangs for', says: 'auf einem Bein', most: 20, unit: 'Bilder' },
  ] },
];

export interface Verdict { rule: Rule; /** worst place, null when nothing was measured for it */ worst: Finding | null; /** places above the limit */ over: Finding[] }

/** Compares measurements with the limits, one list per situation. */
export function judge(all: readonly Finding[]): { situation: Situation; verdicts: Verdict[] }[] {
  const out = SITUATIONS.map((situation) => ({ situation, verdicts: situation.rules.map((rule): Verdict => ({ rule, worst: null, over: [] })) })), list = out.flatMap((s) => s.verdicts);
  for (const f of all) {
    const v = list.find(({ rule }) => rule.what === f.what && (!rule.where || rule.where.test(f.where)));
    if (!v) continue;
    if (!v.worst || f.value > v.worst.value) v.worst = f;
    if (f.value > v.rule.most) v.over.push(f);
  }
  for (const v of list) v.over.sort((a, b) => b.value - a.value);
  return out;
}
