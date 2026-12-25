import type { Box, ComboRoute, HitDef, MoveDef, Token } from './types';

export const box = (x0: number, x1: number, y0: number, y1: number): Box => ({ x0, x1, y0, y1 });

type HitOpts = Partial<HitDef> & Pick<HitDef, 'dmg' | 'box'>;
/** Fills in standard values for a light hit; heavier attacks override what they need. */
export const hit = (at: number, dur: number, o: HitOpts): HitDef => ({
  at, dur, level: 'mid', hitstun: 17, blockstun: 11, push: 0.045, pushBlock: 0.05, stop: 6, fx: 'light', ...o,
});

/** Normal attacks shared by every fighter. Frame data: startup / active / recovery at 60 Hz. */
export const BASE_MOVES: Record<string, MoveDef> = Object.fromEntries(
  ([
    { id: 'lp1', name: 'Jab', kind: 'light', anim: 'jab', startup: 5, active: 3, recovery: 9, drive: [{ from: 1, to: 5, vx: 0.02 }], hits: [hit(5, 3, { dmg: 32, box: box(0.25, 0.94, 1.25, 1.62), level: 'high' })] },
    { id: 'lp2', name: 'Cross', kind: 'light', anim: 'cross', startup: 6, active: 3, recovery: 11, drive: [{ from: 1, to: 6, vx: 0.03 }], hits: [hit(6, 3, { dmg: 38, box: box(0.25, 0.98, 1.2, 1.6), level: 'high', hitstun: 19 })] },
    { id: 'lp3', name: 'Ellbogen', kind: 'light', anim: 'elbow', startup: 8, active: 3, recovery: 14, drive: [{ from: 2, to: 8, vx: 0.052 }], hits: [hit(8, 3, { dmg: 48, box: box(0.2, 0.76, 1.1, 1.6), hitstun: 21, push: 0.06 })] },
    { id: 'hp', name: 'Haken', kind: 'heavy', anim: 'hook', startup: 12, active: 4, recovery: 19, drive: [{ from: 4, to: 12, vx: 0.042 }], hits: [hit(12, 4, { dmg: 85, box: box(0.25, 0.96, 1.05, 1.65), hitstun: 25, blockstun: 15, push: 0.09, pushBlock: 0.075, stop: 10, fx: 'heavy' })] },
    { id: 'lk', name: 'Frontkick', kind: 'light', anim: 'frontkick', startup: 8, active: 3, recovery: 13, drive: [{ from: 1, to: 5, vx: 0.034 }], hits: [hit(8, 3, { dmg: 46, box: box(0.3, 1.08, 0.75, 1.2), hitstun: 19, blockstun: 12, push: 0.07 })] },
    { id: 'hk', name: 'Roundhouse', kind: 'heavy', anim: 'roundhouse', startup: 14, active: 4, recovery: 21, drive: [{ from: 1, to: 9, vx: 0.046 }], hits: [hit(14, 4, { dmg: 95, box: box(0.3, 1.12, 1.18, 1.75), level: 'high', hitstun: 27, blockstun: 16, push: 0.1, pushBlock: 0.08, stop: 11, fx: 'heavy' })] },
    { id: 'dlp', name: 'Tiefer Jab', kind: 'light', anim: 'crouchjab', crouch: true, startup: 6, active: 3, recovery: 9, hits: [hit(6, 3, { dmg: 28, box: box(0.25, 0.92, 0.7, 1.08) })] },
    { id: 'dlk', name: 'Tiefer Kick', kind: 'light', anim: 'crouchkick', crouch: true, startup: 7, active: 3, recovery: 12, hits: [hit(7, 3, { dmg: 36, box: box(0.25, 1.06, 0, 0.45), level: 'low' })] },
    { id: 'dhp', name: 'Aufwärtshaken', kind: 'heavy', anim: 'uppercut', crouch: true, startup: 10, active: 5, recovery: 26, drive: [{ from: 4, to: 10, vx: 0.036 }], invuln: [4, 9], hits: [hit(10, 5, { dmg: 95, box: box(0.15, 0.82, 0.9, 2.1), hitstun: 30, blockstun: 16, push: 0.028, pushBlock: 0.07, launch: 0.172, stop: 12, fx: 'heavy' })] },
    { id: 'dhk', name: 'Feger', kind: 'heavy', anim: 'sweep', crouch: true, startup: 11, active: 4, recovery: 23, hits: [hit(11, 4, { dmg: 68, box: box(0.25, 1.28, 0, 0.35), level: 'low', hitstun: 24, push: 0.03, launch: 0.062, knockdown: true, stop: 8, fx: 'heavy' })] },
    { id: 'jp', name: 'Sprungschlag', kind: 'air', anim: 'airpunch', startup: 6, active: 24, recovery: 30, hits: [hit(6, 24, { dmg: 62, box: box(0.05, 0.76, 0.74, 1.4), level: 'overhead', hitstun: 23, blockstun: 14, stop: 8, fx: 'heavy' })] },
    { id: 'jk', name: 'Sprungtritt', kind: 'air', anim: 'airkick', startup: 8, active: 22, recovery: 30, hits: [hit(8, 22, { dmg: 74, box: box(0.05, 0.68, 0.5, 1.05), level: 'overhead', hitstun: 25, blockstun: 15, push: 0.08, stop: 9, fx: 'heavy' })] },
    { id: 'grab', name: 'Griff', kind: 'grab', anim: 'grab', startup: 7, active: 3, recovery: 23, drive: [{ from: 2, to: 7, vx: 0.03 }], hits: [hit(7, 3, { dmg: 0, box: box(0.1, 0.62, 0.6, 1.6) })] },
    { id: 'throw', name: 'Wurf', kind: 'throw', anim: 'throw', startup: 44, active: 1, recovery: 20, invuln: [0, 64], hits: [hit(44, 1, { dmg: 120, box: box(0, 1, 0, 2), push: 0.075, launch: 0.1, knockdown: true, stop: 10, fx: 'heavy' })] },
    { id: 'counter', name: 'Konter', kind: 'counter', anim: 'counter', startup: 3, active: 18, recovery: 17, counterWindow: [3, 21], counterInto: 'riposte', hits: [] },
    { id: 'riposte', name: 'Riposte', kind: 'heavy', anim: 'palm', startup: 7, active: 4, recovery: 14, invuln: [0, 11], drive: [{ from: 1, to: 7, vx: 0.07 }], hits: [hit(7, 4, { dmg: 70, box: box(0.1, 1.24, 0.6, 1.7), hitstun: 40, push: 0.05, stop: 12, fx: 'shock' })] },
    // only the boss rule starts this one (sim.ts): a stamp whose shock wave can be blocked, dodged or jumped over
    { id: 'fury', name: 'Wutausbruch', kind: 'special', anim: 'fury', startup: 32, active: 5, recovery: 20, invuln: [0, 48], shock: true, hits: [hit(32, 5, { dmg: 58, box: box(-2.5, 2.5, 0, 0.7), hitstun: 30, blockstun: 18, push: 0.13, pushBlock: 0.16, launch: 0.1, knockdown: true, stop: 10, fx: 'shock' })] },
  ] as MoveDef[]).map((m) => [m.id, m]),
);

export const TOKEN_MOVE: Record<Exclude<Token, 'SP' | 'CT' | 'UL'>, string> = {
  LP: 'lp1', HP: 'hp', LK: 'lk', HK: 'hk', dLP: 'dlp', dHP: 'dhp', dLK: 'dlk', dHK: 'dhk', jP: 'jp', jK: 'jk', GR: 'grab',
};

/** Strings every fighter can do. Individual routes live in the character files. */
export const BASE_ROUTES: ComboRoute[] = [
  { id: 'b1', name: 'Eins-Zwei-Drei', seq: ['LP', 'LP', 'LP'] },
  { id: 'b2', name: 'Kurzer Prozess', seq: ['LP', 'LP', 'HP'] },
  { id: 'b3', name: 'Tiefschlag', seq: ['dLP', 'dLK'] },
  { id: 'b4', name: 'Von oben herab', seq: ['jK', 'HP'] },
  { id: 'b5', name: 'Von oben herab', seq: ['jP', 'HP'] },
  { id: 'b6', name: 'Gegenrede', seq: ['CT', 'GR'] },
];

export const moveLength = (m: MoveDef): number => m.startup + m.active + m.recovery;
