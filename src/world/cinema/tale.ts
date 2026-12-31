import { onRoof } from '../city/roofs';
import type { Spot } from '../fight/spot';
import { CABINET, START, SWITCH } from '../guide/tale';
import type { CityScene } from './CityFilm';
import { act, air, cam, flash, glide, look, rest, ride, shake, smile, sound, turn, walk } from './shots';

/**
 * The three films of the story of the light. Lantern, fuse, cabinet, lever and the dark over the city are not things of the film but of the city itself:
 * view/Tale.ts moves them by the seconds of the film, see `ACTS` there. Here is what the camera sees of it, what the player does, and what one hears.
 */
/** The heights are those of the ground; a test compares them with the map. */
export const MEET_SPOT: Spot = { x: START.x, y: 0.49, z: START.z, yaw: START.yaw, tilt: 0 };
export const BURST_SPOT: Spot = { x: CABINET.x, y: 0.98, z: CABINET.z, yaw: CABINET.yaw, tilt: 0 };
/** On the deck of the club, before the switch: the lever is at the right hand of whoever stands in the middle. */
export const LIGHT_SPOT: Spot = (() => { const at = onRoof(SWITCH.roof, 1.6 + 0.4, 6.2 - 0.85); return { ...at, y: SWITCH.y, yaw: SWITCH.yaw, tilt: 0 }; })();

/** The street goes dark. One lamp goes on burning, opens its eyes, and says hello. */
export const MEET: CityScene = {
  text: ['Auf einmal ist ganz Berlin dunkel. Nur eine Lampe brennt noch. Sie hat zwei Beine, einen Schal und sehr viel zu erzählen.'],
  plan: { cast: { hero: { at: [4.3, 0.9], heading: 270, rest: 'stand' } }, beats: [{ say: 1.9, rest: 1, cues: [
    walk(0.1, 'hero', [[1.55, 0.75]], 238), look(0, 'hero', [-0.25, 1.6, -0.4]),
    ride(0, 4, cam([0.6, 2, 0], 26, 5, 9, 5.2, { fov: 50, up: { wide: 5.4 } }), cam([0.4, 1.5, 0], 14, 3, 5.4, 3.1, { fov: 50, up: { wide: 3.4 } })),
    sound(1.6, 'noEnergy', 0.5), sound(2.3, 'tick', 0.4), sound(2.7, 'whoosh', 0.35),
    glide(4, 2.6, cam([-0.2, 1.5, -0.4], 34, -4, 1.9, 1.1, { fov: 38 }), cam([-0.2, 1.56, -0.4], 22, -3, 1.6, 0.94, { fov: 38 })), sound(4.4, 'heal', 0.6), sound(4.9, 'stepStone', 0.6),
    glide(6.6, 2.1, cam([0, 0.1, 0.05], 210, -8, 2.2, 1.24, { of: 'hero', fov: 40, up: { wide: 1.2 } }), cam([0, 0.06, 0.05], 202, -7, 1.9, 1.06, { of: 'hero', fov: 40, up: { wide: 1.1 } })), smile(6.8, 'hero', 0.7),
    ride(8.7, 5.6, cam([0.5, 1, 0.2], -20, -3, 3.6, 2.1, { fov: 48, up: { wide: 2.8 } }), cam([0.5, 1.7, 0], -4, 1, 7.4, 4.2, { fov: 50, up: { wide: 4.4 } })), sound(8.9, 'stepStone', 0.5), sound(9.3, 'stepStone', 0.5),
    act(10.4, 'hero', 'wave'), sound(10.6, 'buff', 0.5), sound(11, 'whoosh', 0.4),
  ] }] },
};

/** It rumbles in the cabinet, both doors fly open, and the main fuse of Berlin has had enough. */
export const BURSTS: CityScene = {
  text: ['Dieser Kasten versorgt ganz Berlin. Heute klingt er beleidigt. Das ist sie: die Hauptsicherung. Im Dienst seit 1885, ohne einen einzigen freien Tag.'],
  plan: { cast: { hero: { at: [2.35, 2.1], heading: 228, rest: 'stand' } }, beats: [{ say: 0.4, rest: 0.6, cues: [
    look(0, 'hero', [0, 1.1, 0.2]), glide(0, 2.9, cam([0, 1.2, 0.2], -30, 2, 5.6, 3.2, { fov: 46, up: { wide: 3.6 } }), cam([0, 1.2, 0.3], -20, 0, 4.4, 2.5, { fov: 46, up: { wide: 3.2 } })), sound(0.7, 'thunder', 0.2), sound(1.9, 'thunder', 0.28),
    glide(2.9, 2.3, cam([0, 1.3, 0.4], 20, -4, 2.3, 1.3, { fov: 40, up: { wide: 1.7 } }), cam([0, 1.25, 0.4], 8, -3, 1.9, 1.08, { fov: 40, up: { wide: 1.5 } })), sound(3.3, 'thunder', 0.35), shake(3.4, 0.16), sound(4.3, 'buff', 0.5), shake(4.5, 0.25),
    ride(5.2, 1.5, cam([0, 1.55, 0.6], 4, 1, 5.4, 3.05, { fov: 54, up: { wide: 3.6 } }), cam([0, 1.05, 1.4], 8, 3, 5, 2.85, { fov: 54, up: { wide: 3.6 } })), flash(5.2, 0.3, [1, 0.85, 0.55]), shake(5.2, 0.7), sound(5.2, 'hitMetal', 1), sound(5.2, 'hitShock', 0.7), act(5.3, 'hero', 'brace', { seconds: 1.2 }), sound(5.96, 'land', 0.8), shake(5.96, 0.25),
    glide(6.7, 2.4, cam([0, 1.2, 2.45], 24, -1, 4, 2.25, { fov: 40, up: { wide: 2.3 } }), cam([0, 1.15, 2.45], 14, 0, 3.7, 2.1, { fov: 40, up: { wide: 2.2 } })), sound(8.3, 'buff', 0.4), look(6.4, 'hero', [0, 0.9, 2.5]),
    ride(9.1, 2.6, cam([0.6, 1, 2.3], -14, 2, 5.4, 3, { fov: 52, up: { wide: 3.4 } }), cam([2, 1.2, 3], -20, 4, 8, 4.5, { fov: 52, up: { wide: 4.6 } })), sound(9.3, 'whoosh', 0.7), look(9.6, 'hero', [5, 0.8, 5]), turn(9.9, 'hero', 60),
  ] }] },
};

/** High over the club, past the houses to the television tower: the whole city in one picture. */
const over = (yaw: number, wide: number) => cam([3, 48, -5.5], yaw, -1.9, wide, wide * 0.5625, { fov: 50, up: { wide: wide * 0.27 } });
/** She lets go, and the city goes dark. Then the lever, and the light runs over all of Berlin. */
export const LIGHT: CityScene = {
  text: ['Zum ersten Mal seit 1885 lässt die Hauptsicherung los. Kein Fenster. Keine Reklame. Nicht einmal der Fernsehturm. Dann legt jemand den Hebel um. Die Lichter gehen an, Straße für Straße. Niemand muss sie mehr festhalten. Und eine Sicherung fährt in den Urlaub. Den ersten ihres Lebens.'],
  plan: { cast: { hero: { at: [0, 0], heading: 180, rest: 'stand' } }, beats: [{ say: 1, rest: 1.4, cues: [
    look(0, 'hero', [1, 2, -40]), ride(0, 4.2, cam([0, 1.4, 0], 24, 7, 6.6, 3.8, { fov: 56, up: { wide: 4.4 } }), cam([0, 1.5, 0], 10, 5, 5.2, 3, { fov: 56, up: { wide: 3.8 } })), sound(4.1, 'noEnergy', 0.6), sound(4.5, 'whoosh', 0.4), sound(5.5, 'hitWind', 0.3),
    ride(4.2, 3.6, over(-35, 108), over(-31.4, 98)),
    glide(7.8, 1.6, cam([0.3, 1.25, -0.4], 38, 4, 2.4, 1.36, { fov: 42, up: { wide: 1.8 } }), cam([0.32, 1.2, -0.45], 32, 3, 2, 1.13, { fov: 42, up: { wide: 1.6 } })), act(8.6, 'hero', 'sleeves', { seconds: 1.4 }), look(7.8, 'hero', [0.4, 1.2, -0.7]),
    flash(9.42, 0.4, [1, 0.9, 0.6]), shake(9.42, 0.35), sound(9.4, 'hitMetal', 1), sound(9.45, 'gong', 0.6), air(9.5, 'glow', 0.4, -0.7), sound(10, 'buff', 0.6),
    glide(9.7, 1.5, cam([-0.2, 1.6, -0.3], -10, 4, 7, 3.95, { fov: 54, up: { wide: 5.2 } }), cam([-0.2, 1.7, -0.3], -14, 5, 7.4, 4.2, { fov: 54, up: { wide: 5.4 } })),
    ride(11.2, 5.8, cam([-0.2, 1.7, -0.3], -14, 5, 7.4, 4.2, { fov: 54, up: { wide: 5.4 } }), over(-32.4, 100)), look(9.8, 'hero', [0, 6, -60]), sound(11, 'whoosh', 0.5), sound(11.4, 'cheer', 0.35), act(11.3, 'hero', 'cheer'), sound(13, 'combo', 0.4),
    turn(16.4, 'hero', 20), smile(16.4, 'hero', 1), ride(17, 4.3, cam([0, 1.2, 0.2], 16, 3, 5.6, 3.2, { fov: 50, up: { wide: 4.2 } }), cam([0.4, 1.15, 0.2], 6, 2, 5.2, 3, { fov: 50, up: { wide: 4 } })), look(17, 'hero', [1.9, 1, 0.2]), act(17.4, 'hero', 'fistup'),
    ride(21.3, 5, cam([1.6, 1.2, 0.4], -26, 3, 5.4, 3.1, { fov: 52, up: { wide: 4 } }), cam([0, 2.4, -4], -6, 6, 10, 5.7, { fov: 56, up: { wide: 6.4 } })), look(21.3, 'hero', [5, 1, 1.4]), act(21.8, 'hero', 'wave'), turn(24, 'hero', 180), look(24, 'hero', [0, 6, -60]), rest(25, 'hero', 'own'),
  ] }] },
};
