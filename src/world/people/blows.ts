/** Pictures a second in `blows.bin`: a fist is out after a twelfth of one. */
export const BLOW_RATE = 60;
/** What passers-by can do in a fight and how many pictures it takes: the blows of the fight (combat/baseMoves.ts), their guard, how they take a blow, and how they fall and get up. In this order in `blows.bin`, which tools/people/blows.mjs makes. */
export const BLOWS = {
  guard: 91, jab: 18, cross: 21, elbow: 26, hook: 36, palm: 26, frontkick: 25, roundhouse: 40, crouchjab: 19, crouchkick: 23, uppercut: 42, sweep: 39,
  blockStand: 25, hitHigh: 23, hitMid: 23, hitHeavy: 31, hitLeg: 25, fall: 50, rise: 90,
} as const;
export type BlowClip = keyof typeof BLOWS;
/** Bones whose turn is stored (four numbers each), and limbs of which only the direction is (three each); then the place of the hips and the height of the lower foot, in thousandths of the height of the hips when standing. */
export const TURNED = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'] as const;
export const POINTED = [['L UpperArm', 'L Forearm'], ['L Forearm', 'L Hand'], ['R UpperArm', 'R Forearm'], ['R Forearm', 'R Hand'], ['L Thigh', 'L Calf'], ['L Calf', 'L Foot'], ['L Foot', 'L Toe0'], ['R Thigh', 'R Calf'], ['R Calf', 'R Foot'], ['R Foot', 'R Toe0']] as const;
export const BLOW_NUMBERS = TURNED.length * 4 + POINTED.length * 3 + 4;
