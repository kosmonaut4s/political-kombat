import type { Moment, Shot, V3 } from '@/game/cinematic/Cutscene';
import { CITY_START, GATE, type Place, REICHSTAG } from '../city/places';
import type { Spot } from '../fight/spot';
import { BEAR } from '../view/city/ShowBear';
import type { CityScene } from './CityFilm';
import { act, air, cam, glide, look, rest, ride, sound, turn, walk } from './shots';

/** In front of a building, that many metres from its middle and with its front to the camera. `y` is the height of the ground there; a test compares it with the map. */
const before = ({ x, z, turn: yaw }: Place, far: number, y: number): Spot => ({ x: x + Math.sin(yaw) * far, y, z: z + Math.cos(yaw) * far, yaw, tilt: 0 });

/** Where the game begins. The hero stands in the middle and looks at the Gate, which is sixty metres away from the camera: to -z. */
export const ARRIVAL_SPOT: Spot = { x: CITY_START.x, y: 0.86, z: CITY_START.z, yaw: GATE.turn, tilt: 0 };
/** The picture of the game's camera: 3.3 m behind the shoulders with a wide angle. It looks a little higher than that one does, because in a film the middle of the picture is above the subtitles. */
const BEHIND = cam([0, 1.73, 0], 0, 8.3, 1, 2.85, { fov: 60, up: { wide: 1 } });
const DRONES = cam([80, 104, -260], -14, -8, 250, 145, { fov: 40, up: { wide: 225, at: [140, 104, -260] } }), DOWN = cam([0, 18, -60], 4, 14, 50, 34, { fov: 50, up: { wide: 38 } });

/** From the writing in the sky over the Gate down to the hero, in one go. */
export const ARRIVAL: CityScene = {
  text: ['Berlin bei Nacht. Der Himmel wirbt für sich selbst.', 'Unten steht das Brandenburger Tor, und zwar offen.', 'Fünfzehn Leute in der Stadt wollen trotzdem alle zuerst durch.'],
  plan: { cast: { hero: { at: [0, 0], heading: 180, rest: 'stand' } }, beats: [
    { say: 0.4, rest: 0.3, cues: [ride(0, 5, { ...DRONES, yaw: -24 }, DRONES), sound(0.2, 'whoosh', 0.3)] },
    { say: 0.3, rest: 0.3, cues: [ride(0, 3.3, DRONES, DOWN, false), sound(0.4, 'whoosh', 0.4)] },
    { say: 0.3, rest: 0.5, cues: [ride(0, 4.2, DOWN, BEHIND, false), sound(3.6, 'land', 0.25)] },
  ] },
};

/**
 * The other places. Whoever is there stands at `HERO` and looks at the house, to -z; `top` is its highest point or what is worth a look about it. Every way to film
 * them has two to four shots, begins or ends with somebody small in front of something big, and all of them know only the numbers they are given.
 */
const HERO = [0, -19] as const;
type Way = Moment[];
const sight = (text: string, cues: Way, more: Partial<CityScene> = {}): CityScene => ({ text: [text], ...more, plan: { cast: { hero: { at: HERO, heading: 180, rest: 'stand' } }, beats: [{ rest: 1, cues }] } });
/** A face that looks up at something: the camera is on the side of the house. */
const gazing = (at: number, seconds: number, yaw = 152): Moment => glide(at, seconds, cam([0, -0.1, 0], yaw, -6, 2.1, 1.25, { of: 'hero', fov: 34 }), cam([0, -0.04, 0], yaw + 14, -10, 1.7, 1.0, { of: 'hero', fov: 34 }));
/** All of it, from above. */
const whole = (top: V3, wide: number): Shot => cam([top[0] * 0.3, top[1] * 0.35, -46], -5, 8, wide, wide * 0.6, { fov: 52, up: { wide: Math.min(wide, 46) } });

/** Down from the top in one go, round the thing on the way, until somebody stands before it. */
const downward = (text: string, top: V3, wide: number, from: number): CityScene => sight(text, [
  look(0, 'hero', top), gazing(0, 2.7), sound(2.4, 'whoosh', 0.4),
  ride(2.4, 6.4, cam(top, from, 6, wide, wide * 0.6, { fov: 40, up: { wide: wide * 0.6 } }), cam([0, 2.4, -20], -6, -7, 8, 4.6, { fov: 60, up: { wide: 4.6 } })), sound(8, 'land', 0.25),
]);
/** Along the ground beside a pair of shoes, then behind them, then up. */
const along = (text: string, top: V3, wide: number, side = 1): CityScene => sight(text, ([
  { at: 0, do: 'stand', who: 'hero', on: [0, -9] }, walk(0.02, 'hero', [[0, -23]], 180, { pace: 1.25 }), look(0, 'hero', top),
  glide(0, 3, cam([0, -1.24, -0.7], side * 58, 1, 3.4, 1.35, { of: 'hero', fov: 46 }), cam([0, -1.24, -0.4], side * 42, 1, 3.0, 1.2, { of: 'hero', fov: 46 })), [0.5, 1.3, 2.1].map((t) => sound(t, 'stepStone', 0.4)),
  glide(2.7, 3, cam([0, -0.35, 0], side * -16, -9, 4.6, 3, { of: 'hero', fov: 60 }), cam([0, 0.1, 0], side * 4, -12, 5.2, 3.4, { of: 'hero', fov: 60 })), sound(2.7, 'whoosh', 0.2),
  ride(5.4, 4.6, cam([0, 5, -30], side * 9, 2, 26, 15, { fov: 52, up: { wide: 16 } }), whole(top, wide)), sound(5.4, 'whoosh', 0.35),
] as (Moment | Moment[])[]).flat());
/** The house grows behind somebody who stays as big as they are. */
const looming = (text: string, top: V3, wide: number): CityScene => sight(text, [
  look(0, 'hero', top), ride(0, 4, cam([0, 1.75, -19], 5, -2, 6, 3.4, { fov: 78, up: { wide: 3.4 } }), cam([0, 2.1, -19], 1, -3, 6, 3.4, { fov: 24, up: { wide: 3.4 } })), sound(0.2, 'expire', 0.3), sound(2.4, 'hitWind', 0.3),
  gazing(3.8, 2.1, 196), sound(3.8, 'whoosh', 0.2), ride(5.7, 4.4, cam(top, 12, 0, wide * 0.42, wide * 0.25, { fov: 40, up: { wide: wide * 0.3 } }), whole(top, wide)), sound(5.7, 'whoosh', 0.35),
]);
/** First sharp in front, then sharp behind; then a detail, and all of it. */
const sharp = (text: string, top: V3, wide: number, detail = top): CityScene => sight(text, [
  look(0, 'hero', top), glide(0, 3.6, cam([0.75, 1.75, -19], 14, -5, 2.6, 1.5, { fov: 40, focus: 3, up: { wide: 1.9, at: [0.2, 1.75, -19] } }), cam([0.9, 1.8, -19], 8, -6, 2.5, 1.45, { fov: 40, focus: 3, up: { wide: 1.9, at: [0.2, 1.8, -19] } })), { at: 1.5, do: 'camera', shot: cam([0.9, 1.85, -19], 6, -7, 2.5, 1.45, { fov: 40, focus: 60, up: { wide: 1.9, at: [0.2, 1.85, -19] } }), cut: false, firm: 0.9 }, sound(1.5, 'buff', 0.25),
  glide(3.4, 2.4, cam(detail, -16, -2, wide * 0.32, wide * 0.18, { fov: 34, focus: 90 }), cam(detail, -8, 0, wide * 0.36, wide * 0.2, { fov: 34, focus: 90 })), sound(3.4, 'whoosh', 0.25),
  ride(5.5, 4.5, cam([0, 3, -24], -12, 0, 12, 7, { fov: 52, focus: 80, up: { wide: 7 } }), { ...whole(top, wide), focus: 90 }), sound(5.5, 'whoosh', 0.35),
], { deep: true });
/** In a wide arc round the house, after a look over somebody's shoulder. */
const around = (text: string, top: V3, wide: number, from: number, to: number, high = 10): CityScene => sight(text, [
  look(0, 'hero', top), glide(0, 2.9, cam([1.1, 2, -19], 24, -7, 5.4, 3.1, { fov: 56, up: { wide: 3 } }), cam([1.4, 2.2, -19], 12, -9, 5, 2.9, { fov: 56, up: { wide: 3 } })),
  ride(2.6, 7, cam([top[0], top[1] * 0.55, top[2]], from, high, wide, wide * 0.55, { fov: 48, up: { wide: wide * 0.62 } }), cam([top[0], top[1] * 0.5, top[2]], to, high - 2, wide * 0.92, wide * 0.5, { fov: 48, up: { wide: wide * 0.58 } })), sound(2.6, 'whoosh', 0.4),
]);
/** Round somebody in the middle of a square, so that the square turns behind them; then straight up. */
const turning = (text: string, top: V3, from: number, by: number, end: Shot): CityScene => sight(text, [
  look(0, 'hero', top), glide(0, 6.3, cam([0, 1.75, -19], from, -4, 5.2, 3, { fov: 58, up: { wide: 3 } }), cam([0, 1.9, -19], from + by, -7, 4.6, 2.7, { fov: 58, up: { wide: 2.8 } })), sound(0.3, 'whoosh', 0.2), act(3.2, 'hero', 'shrug'),
  ride(6, 4.2, cam([0, 1.2, -19.5], 14, 24, 7, 4, { fov: 52, up: { wide: 5 } }), end), sound(6, 'whoosh', 0.4),
]);
/** Low over somebody's head and up the front, and from up there a look back at how small they are. */
const flying = (text: string, top: V3, wide: number, back: readonly [pitch: number, far: number]): CityScene => sight(text, [
  look(0, 'hero', top), ride(0, 5, cam([0, 3.2, -30], 5, 2, 30, 17, { fov: 60, up: { wide: 19 } }), cam([top[0] * 0.8, top[1] * 0.8, top[2]], 0, -16, wide * 0.5, wide * 0.3, { fov: 60, up: { wide: wide * 0.3 } })), sound(0.3, 'whoosh', 0.4), sound(2.2, 'hitWind', 0.3),
  glide(4.7, 2.3, cam([0, 1, -19], 176, back[0], back[1], back[1] * 0.58, { fov: 40, up: { wide: back[1] * 0.6 } }), cam([0, 1, -19], 186, back[0] - 3, back[1] * 0.86, back[1] * 0.5, { fov: 40, up: { wide: back[1] * 0.52 } })), sound(4.7, 'ooh', 0.25),
  ride(6.7, 3.8, cam([0, 4, -26], -14, 3, 18, 10, { fov: 52, up: { wide: 11 } }), whole(top, wide)), sound(6.7, 'whoosh', 0.35),
]);

export const SIGHTS: Readonly<Record<string, { spot: Spot; scene: CityScene }>> = {
  // from the four horses down to the square
  gate: { spot: before(GATE, 34, 0.8), scene: {
    text: ['Drei Jahre Bauzeit, fertig 1791. In Berlin gilt das bis heute als Rekord. Oben stehen vier Pferde im Halteverbot.'],
    plan: { cast: { hero: { at: [-1.5, -14], heading: 180, rest: 'stand' } }, beats: [{ rest: 1, cues: [
      ride(0, 4.6, cam([0, 24.6, -34], 48, 3, 11, 7, { fov: 40 }), cam([0, 24.4, -34], 10, 6, 13, 8, { fov: 40 })), ride(4.6, 5.6, cam([0, 24.4, -34], 10, 6, 13, 8, { fov: 40 }), cam([-1, 10, -30], -6, -11, 40, 27, { fov: 52, up: { wide: 26 } }), false), sound(4.6, 'whoosh', 0.35), look(0, 'hero', [0, 24, -34]),
    ] }] },
  } },
  // from the dome back over the lawn
  reichstag: { spot: before(REICHSTAG, 86, 0.8), scene: {
    text: ['Hier hat der Deutsche Bundestag seinen Sitz. Die Kuppel leuchtet auch dann, wenn unten niemandem ein Licht aufgeht.'],
    plan: { cast: { hero: { at: [1.5, -6], heading: 180, rest: 'stand' } }, beats: [{ rest: 1, cues: [
      ride(0, 4.4, cam([0, 42, -86], -46, 10, 40, 26, { fov: 45 }), cam([0, 41, -86], -14, 9, 44, 28, { fov: 45 })), ride(4.4, 5.8, cam([0, 41, -86], -14, 9, 44, 28, { fov: 45 }), cam([5, 27.5, -58], 34, -8, 104, 50, { fov: 55, up: { wide: 60, at: [4, 24, -56], pitch: 2 } }), false), sound(4.4, 'whoosh', 0.35), look(0, 'hero', [0, 40, -86]),
    ] }] },
  } },
  kanzleramt: { spot: { x: -560, y: 0.86, z: -138, yaw: Math.PI / 2, tilt: 0 }, scene: flying('Hier wird regiert. Wenn das gerade nicht geht, wird vertagt. Kaffee gibt es in beiden Fällen.', [5, 30, -58], 84, [24, 17]) },
  friedrichstrasse: { spot: { x: 647, y: -0.57, z: -48, yaw: 0, tilt: 0 }, scene: along('Der Bahnhof Friedrichstraße. Hier fuhr man früher in eine andere Welt. Heute reicht dafür die Umleitung.', [2, 12, -72], 84, -1) },
  gendarmenmarkt: { spot: { x: 934, y: 0.426, z: 628.5, yaw: Math.PI / 2, tilt: 0 }, scene: around('Der Gendarmenmarkt. Links ein Dom, rechts ein Dom, dazwischen Musik. So harmonisch war noch keine Koalition.', [8, 30, -52], 62, -34, 30) },
  museumsinsel: { spot: { x: 1374, y: 1.2, z: 79, yaw: 0, tilt: 0 }, scene: sharp('Die Museumsinsel. Sechstausend Jahre Geschichte, und die Schlange vor der Kasse war von Anfang an dabei.', [-4, 32, -98], 84, [12, 15, -80]) },
  fernsehturm: { spot: { x: 1985, y: 1.95, z: -60, yaw: 2.35 + Math.PI, tilt: 0 }, scene: downward('Der Fernsehturm. Er sendet seit 1969 in alle Richtungen, und bis heute hat niemand die Fernbedienung gefunden.', [0, 214, -140], 90, 40) },
  rathaus: { spot: { x: 1950, y: 2.05, z: 40, yaw: 0.75 + Math.PI, tilt: 0 }, scene: looming('Das Rote Rathaus. Hier wird Berlin verwaltet, und Berlin lässt sich das seit Jahren nicht anmerken.', [5, 74, -74], 84) },
  alexanderplatz: { spot: { x: 2325, y: 2.16, z: -300, yaw: -2.2 + Math.PI, tilt: 0 }, scene: turning('Der Alexanderplatz. Er wird umgebaut, seit es ihn gibt, und ist damit planmäßig im Verzug.', [-50, 95, -132], -120, 150, whole([-50, 95, -132], 84)) },
  checkpoint: { spot: { x: 762, y: 0.752, z: 1285, yaw: 0.1 + Math.PI, tilt: 0 }, scene: along('Checkpoint Charlie. Früher brauchte man hier einen Stempel, heute reicht ein Selfie. Den Stempel gibt es um die Ecke.', [10, 20, -110], 84) },
  'hallesches-tor': { spot: { x: 838, y: 2.864, z: 2345, yaw: -0.54 + Math.PI, tilt: 0 }, scene: sharp('Das Hallesche Tor. Ein Tor steht hier seit über hundertfünfzig Jahren nicht mehr. Es ist trotzdem jeden Tag zu.', [0, 7, -46], 84) },
  oranienplatz: { spot: { x: 2434, y: 1.04, z: 1959, yaw: 2.64 + Math.PI, tilt: 0 }, scene: turning('Der Oranienplatz, Herz von Kreuzberg. Hier wurde schon gegen alles demonstriert, einmal sogar aus Versehen dafür.', [-40, 14, -70], -150, 128, cam([4, 3, -42], 16, 9, 56, 32, { fov: 52, up: { wide: 34 } })) },
  hauptbahnhof: { spot: { x: -600, y: 1.386, z: -552, yaw: Math.PI * 2, tilt: 0 }, scene: flying('Der Hauptbahnhof, fünf Ebenen aus Glas. Der Zug hat Verspätung, aber man sieht ihm dabei von überall zu.', [5, 26, -44], 84, [26, 16]) },
  siegessaeule: { spot: { x: -1952, y: 0.446, z: 494, yaw: -2.94 + Math.PI, tilt: 0 }, scene: downward('Die Siegessäule. Oben steht die Goldelse und hält den Verkehr für einen Umzug zu ihren Ehren.', [0, 64, -40], 24, -70) },
  bellevue: { spot: { x: -1660, y: 1.528, z: 163, yaw: -1.92 + Math.PI, tilt: 0 }, scene: looming('Schloss Bellevue. Hier wird jedes Gesetz unterschrieben, sobald jemand den Füller wiedergefunden hat.', [5, 17, -112], 84) },
  hkw: { spot: { x: -965, y: -0.486, z: 118, yaw: Math.PI * 2, tilt: 0 }, scene: around('Das Haus der Kulturen der Welt. Ein Dach wie eine Auster, und die Perle ist seit Jahren in der Abstimmung.', [10, 22, -108], 96, 32, -28) },
  volksbuehne: { spot: { x: 2228.5, y: 3.682, z: -796, yaw: 2.62 + Math.PI, tilt: 0 }, scene: around('Die Volksbühne. Das Publikum geht erst in der Pause und kommt dann aus Protest zurück.', [8, 17, -34], 60, 34, -8, 12) },
  charite: { spot: { x: 110, y: 0.78, z: -700, yaw: -2.8 + Math.PI, tilt: 0 }, scene: downward('Die Charité. Hier wird jeder gesund, der einen Termin überlebt, oder wenigstens die Terminvergabe.', [22, 82, -148], 60, 24) },
  'hackesche-hoefe': { spot: { x: 1674, y: 1.835, z: -594.5, yaw: -1.2 + Math.PI, tilt: 0 }, scene: along('Die Hackeschen Höfe. Hinter jedem Hof kommt noch ein Hof. So stellt man sich in Berlin Fortschritt vor.', [2, 16, -60], 40) },
  // eye to eye with the bear, and then what it stands in
  potsdamer: { spot: { x: -165, y: 1.38, z: 1040, yaw: Math.atan2(-165 - BEAR.x, 1040 - BEAR.z), tilt: 0 }, scene: {
    text: ['Einst der verkehrsreichste Platz Europas, heute mit Bär. Er ist achtzig Meter hoch und sucht noch eine Wohnung.'],
    plan: { beats: [{ rest: 1, cues: [
      ride(0, 4.2, cam([0, 74, -54], 34, -6, 34, 24, { fov: 45 }), cam([0, 73, -54], 8, -2, 38, 27, { fov: 45 })), ride(4.2, 5.8, cam([0, 73, -54], 8, -2, 38, 27, { fov: 45 }), cam([0, 41, -48], -16, -8, 96, 96, { fov: 75, up: { wide: 66 } }), false), sound(1.2, 'ooh', 0.3), sound(4.2, 'whoosh', 0.4),
    ] }] },
  } },
};

/** When all of them are beaten, everything ends where it began. */
export const FINALE_SPOT = ARRIVAL_SPOT;
export const FINALE: CityScene = {
  text: ['Fünfzehn Gegner, fünfzehn Siege. Alle fünfzehn sehen sich als moralische Sieger.', 'Der Himmel leuchtet, die Stadt schläft, und irgendwo tagt noch ein Ausschuss.', 'Damit ist alles entschieden. Bis zur nächsten Wahl.'],
  plan: { cast: { hero: { at: [-0.3, -4], heading: 0, rest: 'stand' } }, beats: [
    { rest: 0.6, cues: [
      walk(0, 'hero', [[0, 0]], 0), look(0, 'hero', 'camera'), ride(0, 3.6, cam([0, 1.5, -1.5], -16, -4, 5.4, 2.9, { fov: 48 }), cam([0, 1.4, 0], -8, -5, 4, 2.4, { fov: 48 })), ride(3.6, 3.4, cam([0, 1.4, 0], -8, -5, 4, 2.4, { fov: 48 }), cam([0, 1.45, 0], 10, -3, 2.6, 1.6, { fov: 48 }), false),
      act(3.8, 'hero', 'taunt'), air(3.9, 'glow', 0, 0), sound(3.9, 'cheer', 0.5), { at: 5.2, do: 'glint', who: 'hero' },
    ] },
    { rest: 0.6, cues: [turn(0, 'hero', 180), look(0, 'hero', [60, 120, -260]), ride(0, 6.6, cam([0.2, 1.7, -1], 12, 3, 5, 2.8, { fov: 50, up: { wide: 4 } }), { ...DRONES, yaw: -6 }), sound(0.6, 'whoosh', 0.4), sound(4, 'cheer', 0.3)] },
    { rest: 2.2, cues: [{ at: 0, do: 'stand', who: 'hero', heading: 0 }, look(0, 'hero', 'camera'), ride(0, 6.2, cam([0, 1.15, 0], -14, -2, 3.6, 2.2, { fov: 46, up: { wide: 1.3, at: [0, 1.15, 0] } }), cam([0, 9, -20], -4, -9, 60, 34, { fov: 50, up: { wide: 20, at: [0, 5, -14] } })), act(1.0, 'hero', 'bow'), rest(3.4, 'hero', 'own')] },
  ] },
};
