import { CITY_START, GATE, type Place, REICHSTAG } from '../city/places';
import type { Spot } from '../fight/spot';
import { BEAR } from '../view/city/ShowBear';
import type { CityScene } from './CityFilm';
import { act, air, cam, look, rest, ride, sound, turn, walk } from './shots';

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

/** From the hero up, until they are the smallest thing in the square before a house. */
const upwards = (text: string, wide = 84): CityScene => ({ text: [text], plan: { cast: { hero: { at: [0, -19], heading: 180, rest: 'stand' } }, beats: [{ rest: 1, cues: [
      walk(0.2, 'hero', [[0, -24]], 180), look(0, 'hero', [0, 20, -70]), ride(0, 3.4, cam([0.2, 1.4, -21], 20, 2, 5, 2.8, { fov: 45 }), cam([0, 1.6, -25], 8, 4, 6.4, 3.4, { fov: 45 })), ride(3.4, 6, cam([0, 1.6, -25], 8, 4, 6.4, 3.4, { fov: 45 }), cam([0, 14, -46], -5, 8, wide, wide * 0.6, { fov: 52, up: { wide: 46 } }), false), sound(3.4, 'whoosh', 0.35),
    ] }] } });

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
  kanzleramt: { spot: { x: -560, y: 0.86, z: -138, yaw: Math.PI / 2, tilt: 0 }, scene: upwards('Hier wird regiert. Wenn das gerade nicht geht, wird vertagt. Kaffee gibt es in beiden Fällen.') },
  friedrichstrasse: { spot: { x: 647, y: -0.57, z: -48, yaw: 0, tilt: 0 }, scene: upwards('Der Bahnhof Friedrichstraße. Hier fuhr man früher in eine andere Welt. Heute reicht dafür die Umleitung.') },
  gendarmenmarkt: { spot: { x: 934, y: 0.426, z: 625, yaw: Math.PI / 2, tilt: 0 }, scene: upwards('Der Gendarmenmarkt. Links ein Dom, rechts ein Dom, dazwischen Musik. So harmonisch war noch keine Koalition.', 54) },
  museumsinsel: { spot: { x: 1374, y: 1.2, z: 79, yaw: 0, tilt: 0 }, scene: upwards('Die Museumsinsel. Sechstausend Jahre Geschichte, und die Schlange vor der Kasse war von Anfang an dabei.') },
  fernsehturm: { spot: { x: 1985, y: 1.95, z: -60, yaw: 2.35 + Math.PI, tilt: 0 }, scene: upwards('Der Fernsehturm. Er sendet seit 1969 in alle Richtungen, und bis heute hat niemand die Fernbedienung gefunden.') },
  rathaus: { spot: { x: 1950, y: 2.05, z: 40, yaw: 0.75 + Math.PI, tilt: 0 }, scene: upwards('Das Rote Rathaus. Hier wird Berlin verwaltet, und Berlin lässt sich das seit Jahren nicht anmerken.') },
  alexanderplatz: { spot: { x: 2325, y: 2.16, z: -300, yaw: -2.2 + Math.PI, tilt: 0 }, scene: upwards('Der Alexanderplatz. Er wird umgebaut, seit es ihn gibt, und ist damit planmäßig im Verzug.') },
  checkpoint: { spot: { x: 762, y: 0.752, z: 1285, yaw: 0.1 + Math.PI, tilt: 0 }, scene: upwards('Checkpoint Charlie. Früher brauchte man hier einen Stempel, heute reicht ein Selfie. Den Stempel gibt es um die Ecke.') },
  'hallesches-tor': { spot: { x: 838, y: 2.864, z: 2345, yaw: -0.54 + Math.PI, tilt: 0 }, scene: upwards('Das Hallesche Tor. Ein Tor steht hier seit über hundertfünfzig Jahren nicht mehr. Es ist trotzdem jeden Tag zu.') },
  oranienplatz: { spot: { x: 2440, y: 1.134, z: 1961, yaw: 2.64 + Math.PI, tilt: 0 }, scene: upwards('Der Oranienplatz, Herz von Kreuzberg. Hier wurde schon gegen alles demonstriert, einmal sogar aus Versehen dafür.') },
  hauptbahnhof: { spot: { x: -600, y: 1.386, z: -552, yaw: Math.PI * 2, tilt: 0 }, scene: upwards('Der Hauptbahnhof, fünf Ebenen aus Glas. Der Zug hat Verspätung, aber man sieht ihm dabei von überall zu.') },
  siegessaeule: { spot: { x: -1952, y: 0.446, z: 494, yaw: -2.94 + Math.PI, tilt: 0 }, scene: upwards('Die Siegessäule. Oben steht die Goldelse und hält den Verkehr für einen Umzug zu ihren Ehren.') },
  bellevue: { spot: { x: -1660, y: 1.528, z: 163, yaw: -1.92 + Math.PI, tilt: 0 }, scene: upwards('Schloss Bellevue. Hier wird jedes Gesetz unterschrieben, sobald jemand den Füller wiedergefunden hat.') },
  hkw: { spot: { x: -965, y: -0.486, z: 118, yaw: Math.PI * 2, tilt: 0 }, scene: upwards('Das Haus der Kulturen der Welt. Ein Dach wie eine Auster, und die Perle ist seit Jahren in der Abstimmung.') },
  volksbuehne: { spot: { x: 2228.5, y: 3.682, z: -796, yaw: 2.62 + Math.PI, tilt: 0 }, scene: upwards('Die Volksbühne. Das Publikum geht erst in der Pause und kommt dann aus Protest zurück.') },
  charite: { spot: { x: 110, y: 0.78, z: -700, yaw: -2.8 + Math.PI, tilt: 0 }, scene: upwards('Die Charité. Hier wird jeder gesund, der einen Termin überlebt, oder wenigstens die Terminvergabe.', 54) },
  'hackesche-hoefe': { spot: { x: 1674, y: 1.835, z: -594.5, yaw: -1.2 + Math.PI, tilt: 0 }, scene: upwards('Die Hackeschen Höfe. Hinter jedem Hof kommt noch ein Hof. So stellt man sich in Berlin Fortschritt vor.', 54) },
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
