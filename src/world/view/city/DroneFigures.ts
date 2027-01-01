import type { Figure } from './ShowFigures';
import { again, area, blob, type Part, stroke, type Pen, write } from './ShowFigures';

/** What the swarm of a port draws over its square, in the order of LIGHTS. Nobody in it is a real person. */
const ring = (c: Pen, color: string, wide: number, x: number, y: number, r: number, from = 0, to = 7) => { c.strokeStyle = color; c.lineWidth = wide; c.beginPath(); c.arc(x, y, r, from, to); c.stroke(); };

/** A word of these letters can be read with the few lamps there are, if it is a short one. */
const LOUD = '900 70px "Arial Black", "Segoe UI Black", Arial, sans-serif';

// the reform runs, and gets nowhere
const SWING = [0.5, 0, -0.5, 0] as const;
const paw = (x: number, y: number, from: number, color: string): Part => ({ hold: [x, y], moves: SWING.map((_, i) => [0, 0, SWING[(i + from) % 4]] as const), draw: (c) => stroke(c, color, 10, x, y + 2, x + 2, y + 24) });
const wheel: Figure = {
  frames: 4, beats: again(14, [[0, 0.2, 0], [1, 0.2, 0], [2, 0.2, 0], [3, 0.2, 0]]),
  parts: [
    { draw: (c) => { ring(c, '#1fd0ff', 8, 160, 88, 78); stroke(c, '#3a7cff', 8, 94, 138, 70, 175); stroke(c, '#3a7cff', 8, 226, 138, 250, 175); stroke(c, '#3a7cff', 8, 64, 175, 256, 175); } },
    // a quarter of the way from one spoke to the next with each picture, so that the wheel seems to turn on and on
    { hold: [160, 88], moves: [0, 1, 2, 3].map((i) => [0, 0, (-i * Math.PI) / 12] as const), draw: (c) => { for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; stroke(c, '#7a5cff', 5, 160 + Math.cos(a) * 62, 88 + Math.sin(a) * 62, 160 + Math.cos(a) * 72, 88 + Math.sin(a) * 72); } } },
    paw(138, 122, 2, '#b85a10'), paw(178, 122, 0, '#b85a10'),
    { moves: [[0, 0], [0, -3], [0, 0], [0, -3]], draw: (c) => { blob(c, '#ff9a2e', [152, 106, 36, 25], [188, 92, 21, 19]); blob(c, '#ffe2b0', [156, 117, 24, 11], [197, 99, 10, 8]); blob(c, '#ff6a8a', [178, 73, 8], [208, 94, 4]); blob(c, '#ffffff', [194, 87, 4.5]); area(c, '#ff2f5a', 176, 108, 190, 108, 187, 130, 182, 136, 177, 130); } },
    paw(146, 124, 0, '#ffb35c'), paw(186, 122, 2, '#ffb35c'),
  ],
};

// the turbo is switched on
const snail: Figure = {
  frames: 3, beats: again(5, [[0, 0.9, 0.1], [1, 1.1, 0.1], [2, 0.5, 0.3]]),
  parts: [
    { hold: [60, 168], moves: [[-14, 0], [-14, 0, 0, 1.12, 0.94], [6, 0]], draw: (c) => { c.fillStyle = '#9be23c'; c.beginPath(); c.moveTo(34, 172); c.quadraticCurveTo(70, 146, 130, 150); c.lineTo(214, 150); c.quadraticCurveTo(232, 142, 236, 112); c.quadraticCurveTo(242, 88, 266, 90); c.quadraticCurveTo(290, 96, 284, 124); c.quadraticCurveTo(274, 170, 232, 174); c.lineTo(34, 174); c.fill(); stroke(c, '#9be23c', 6, 256, 94, 246, 62); stroke(c, '#9be23c', 6, 272, 94, 282, 60); blob(c, '#ffffff', [245, 58, 8], [283, 56, 8]); } },
    { hold: [60, 168], moves: [[-14, 0], [-10, -1], [6, 0]], draw: (c) => { blob(c, '#c8401a', [150, 98, 62, 58]); c.strokeStyle = '#ffc24a'; c.lineWidth = 9; c.beginPath(); for (let a = 0; a < 15.5; a += 0.2) c.lineTo(150 + Math.cos(a) * (4 + a * 3.1), 98 + Math.sin(a) * (4 + a * 2.9)); c.stroke(); } },
    // what comes out at the back is mostly noise
    { hold: [82, 112], moves: [[-12, 0, 0, 0.5, 0.5], [-16, 0, 0, 0.9, 0.9], [-2, 0, 0, 1.5, 1.3]], draw: (c) => { area(c, '#ff5a1a', 88, 96, 88, 126, 34, 111); area(c, '#ffe14a', 86, 103, 86, 119, 56, 111); } },
  ],
};

// it is blown up before the election, and after it there is a bang
const balloon: Figure = {
  frames: 4, beats: again(3, [[0, 0.5, 0.5], [1, 1.1, 0.25], [2, 1.1, 1.3], [3, 0.24, 1.1]]),
  parts: [
    { hold: [160, 140], moves: [[0, 0, 0, 0.34, 0.34], [0, 0, 0, 0.7, 0.7], [0, 0, 0, 1.04, 1.04], [0, 30, 0, 2.3, 1.7, true]], draw: (c) => { c.fillStyle = '#ff1f4b'; c.beginPath(); c.ellipse(160, 72, 92, 66, 0, 0, 7); c.fill(); area(c, '#ff1f4b', 150, 134, 170, 134, 176, 146, 144, 146); c.globalCompositeOperation = 'destination-out'; write(c, 'BALD', LOUD, 160, 76, 146); c.globalCompositeOperation = 'source-over'; } },
    { hold: [160, 140], moves: [[0, 0, 0, 0.34, 0.34], [0, 0, 0, 0.7, 0.7], [0, 0, 0, 1.04, 1.04], [0, 30, 0, 0.5, 0.5, true]], draw: (c) => write(Object.assign(c, { fillStyle: '#ffffff' }), 'BALD', LOUD, 160, 76, 134) },
    { draw: (c) => stroke(c, '#7fe4ff', 4, 160, 148, 154, 158, 166, 167, 160, 178) },
    // the word that is left when it has burst
    { hold: [160, 90], moves: [[0, 50, 0, 0.1, 0.1, true], [0, 50, 0, 0.1, 0.1, true], [0, 50, 0, 0.1, 0.1, true], [0, 0]], draw: (c) => { c.fillStyle = '#ffd23a'; write(c, 'PENG', LOUD, 160, 92, 220); } },
  ],
};

// it points to where the wind comes from, and the wind turns
const vane: Figure = {
  frames: 1, beats: [[0, 0, 24]], turn: 4,
  parts: [{ draw: (c) => {
    stroke(c, '#7fa8ff', 7, 160, 176, 160, 118); stroke(c, '#35e0ff', 8, 66, 118, 254, 118); area(c, '#35e0ff', 254, 100, 284, 118, 254, 136); area(c, '#35e0ff', 66, 118, 46, 102, 62, 102, 82, 118, 62, 134, 46, 134);
    c.fillStyle = '#ffb020'; c.beginPath(); c.moveTo(150, 112); c.quadraticCurveTo(116, 108, 110, 66); c.quadraticCurveTo(128, 88, 150, 74); c.quadraticCurveTo(176, 62, 180, 34); c.quadraticCurveTo(206, 34, 208, 52); c.quadraticCurveTo(212, 104, 172, 112); c.fill(); c.fillStyle = '#ff5a1a'; c.beginPath(); c.moveTo(110, 66); c.quadraticCurveTo(76, 44, 74, 92); c.quadraticCurveTo(96, 78, 122, 94); c.fill();
    blob(c, '#ff1f3a', [184, 26, 6], [195, 21, 7], [206, 26, 6], [212, 66, 5, 9]); area(c, '#ffe14a', 208, 44, 226, 50, 208, 56); blob(c, '#ffffff', [197, 42, 4.5]);
  } }],
};

// whoever sits on it wants to get up at any time
const chair: Figure = {
  frames: 3, beats: again(4, [[0, 0.5, 1], [1, 0.8, 0.45], [2, 0.16, 0.1], [0, 0.16, 0.5]]),
  parts: [
    { hold: [160, 170], moves: [[0, 0], [0, -20, 0.04], [0, 3]], draw: (c) => { c.fillStyle = '#8a3cff'; c.beginPath(); c.moveTo(102, 16); c.quadraticCurveTo(160, -12, 218, 16); c.lineTo(222, 108); c.lineTo(98, 108); c.fill();
      // where somebody sits there is no chair to be seen, as lamps do not hide each other
      c.globalCompositeOperation = 'destination-out'; blob(c, '#000', [160, 38, 26, 32]); area(c, '#000', 130, 58, 190, 58, 222, 110, 98, 110); c.globalCompositeOperation = 'source-over'; area(c, '#5a1fd0', 92, 110, 228, 110, 224, 128, 96, 128); stroke(c, '#c0a0ff', 7, 160, 132, 160, 150); stroke(c, '#c0a0ff', 7, 118, 166, 160, 150, 202, 166); blob(c, '#ffffff', [116, 170, 6], [204, 170, 6]); } },
    { hold: [160, 170], moves: [[0, 0], [0, -32, -0.03], [0, 5]], draw: (c) => { blob(c, '#ffc89a', [160, 42, 17, 20]); area(c, '#ff8a1a', 142, 36, 146, 20, 174, 20, 178, 36, 172, 30, 148, 30); area(c, '#1fb0ff', 136, 68, 184, 68, 190, 112, 130, 112); area(c, '#ffffff', 153, 66, 167, 66, 160, 92); area(c, '#ff2040', 157, 70, 163, 70, 165, 98, 160, 104, 155, 98); stroke(c, '#1fb0ff', 12, 136, 76, 110, 98); stroke(c, '#1fb0ff', 12, 184, 76, 210, 98); stroke(c, '#2f5cff', 13, 142, 134, 134, 158); stroke(c, '#2f5cff', 13, 178, 134, 186, 158); } },
    // threads of glue
    { hold: [160, 170], moves: [[0, -52, 0, 1, 0.1, true], [0, -22, 0, 1, 1], [0, -50, 0, 1, 0.1, true]], draw: (c) => { for (const x of [134, 147, 173, 186]) stroke(c, '#e8ff5a', 4, x, 112, x + (x < 160 ? -4 : 4), 146); } },
  ],
};

// two talk, and nobody listens
const bubble = (c: Pen, color: string, x: number, flip: number) => { c.strokeStyle = color; c.lineWidth = 6; c.lineJoin = 'round'; c.beginPath(); c.roundRect(x - 62, 12, 124, 66, 18); c.stroke(); area(c, color, x - 14 * flip, 80, x + 12 * flip, 80, x - 20 * flip, 102); };
const head = (x: number, flip: number, color: string, hair: string): Part => ({ draw: (c) => { blob(c, color, [x, 132, 24, 27]); area(c, color, x + 20 * flip, 126, x + 33 * flip, 138, x + 20 * flip, 142); blob(c, hair, [x - 5 * flip, 111, 26, 11], [x - 19 * flip, 124, 9, 16]); area(c, hair, x - 32, 178, x - 22, 161, x + 22, 161, x + 32, 178); blob(c, '#ffffff', [x + 11 * flip, 126, 4]); } });
const talk: Figure = {
  frames: 3, beats: again(5, [[0, 0.35, 0.9], [1, 0.35, 0.9], [2, 0.3, 1.5]]),
  parts: [
    head(62, 1, '#ffb47a', '#ff4a1a'), head(258, -1, '#ffb47a', '#2f8cff'),
    { hold: [62, 96], moves: [[0, 0], [0, 0, 0, 0.5, 0.5], [0, 0]], draw: (c) => { bubble(c, '#ff6a2a', 84, 1); c.fillStyle = '#ffd0a0'; write(c, 'ICH', LOUD, 84, 46, 88); } },
    { hold: [258, 96], moves: [[0, 0, 0, 0.5, 0.5], [0, 0], [0, 0]], draw: (c) => { bubble(c, '#3aa0ff', 236, -1); c.fillStyle = '#c0e6ff'; write(c, 'ICH', LOUD, 236, 46, 88); } },
  ],
};
export const DRONE_FIGURES: readonly Figure[] = [wheel, snail, balloon, vane, chair, talk];
