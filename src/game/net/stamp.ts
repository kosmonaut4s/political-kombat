import { buildFighterDef } from '@/game/characters/derive';
import { ROSTER } from '@/game/characters/roster';
import * as constants from '@/game/combat/constants';
import { hashText } from '@/game/combat/sim';

/** To be raised by hand whenever the code in `combat/` calculates something differently than before. */
const SIMULATION = 1;

let stamp: number | null = null;
/**
 * Fingerprint of everything a fight is calculated from: the values of all fighters and the constants of the simulation.
 * Two machines can only play each other when theirs are equal; the number of the version says nothing about that.
 */
export function rulesStamp(): number { return (stamp ??= hashText(JSON.stringify([SIMULATION, { ...constants }, ROSTER.map(buildFighterDef)]))); }

/** What is sent to the server as the build: the version for people, the fingerprint for the comparison. */
export const buildWord = (version: string): string => `${version}-${rulesStamp().toString(16).padStart(8, '0')}`.slice(-24);
