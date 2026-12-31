import { FONT } from './Atlas';
import { SPINES } from '../under/area';
import { LINES } from '../under/net';
import { countOf, trainAt } from '../under/trains';

const DARK = 'rgb(11 7 24 / 0.85)', middle = ([a, b]: readonly [number, number], [c, d]: readonly [number, number]): [number, number] => [(a + c) / 2, (b + d) / 2];
/** Every line where its tunnels are, from the middle of one platform to that of the next. */
export const STRETCHES = SPINES.map(({ line, at, halls }) => {
  const stops = halls.map((h) => middle(at[h], at[h + 1]));
  return { line, colour: LINES.find((l) => l.id === line)!.colour, stops, ways: stops.slice(1).map((to, i) => [stops[i], ...at.slice(halls[i] + 1, halls[i + 1] + 1), to]) };
});

type Pen = CanvasRenderingContext2D;
/** The lines of the underground below the names of the streets, with a ring for every station. A pixel is `px` metres. */
export function lines(c: Pen, px: number) {
  c.save(); c.lineJoin = c.lineCap = 'round';
  for (const { ways, colour } of STRETCHES) {
    c.beginPath(); ways.flat().forEach(([x, z], i) => (i ? c.lineTo(x, z) : c.moveTo(x, z)));
    for (const [wide, style] of [[9, DARK], [5, colour]] as const) { c.lineWidth = wide * px; c.strokeStyle = style; c.stroke(); }
  }
  for (const { stops } of STRETCHES) for (const [x, z] of stops) { c.beginPath(); c.arc(x, z, 5.5 * px, 0, 7); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 2.5 * px; c.strokeStyle = DARK; c.stroke(); }
  c.restore();
}
/** And the numbers of the lines, over everything that is written there. */
export function numbers(c: Pen, px: number) {
  c.save(); c.font = FONT.street.replace('100px', '13px'); c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const { line, colour, ways } of STRETCHES) for (const w of ways) {
    const a = w[0], b = w[w.length - 1]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 130 * px) continue; const [x, z] = middle(w[(w.length - 1) >> 1], w[w.length >> 1]);
    c.save(); c.translate(x, z); c.scale(px, px); c.fillStyle = colour; c.strokeStyle = DARK; c.lineWidth = 2; c.beginPath(); c.roundRect(-13, -9, 26, 18, 4); c.fill(); c.stroke(); c.fillStyle = '#fff'; c.lineWidth = 2.5; c.strokeText(line, 0, 1); c.fillText(line, 0, 1); c.restore();
  }
  c.restore();
}
/** Every train where it is at `day`, as long as it is. */
export function trains(c: Pen, px: number, day: number) {
  c.save(); c.lineJoin = c.lineCap = 'round';
  for (const { line } of STRETCHES) for (let k = countOf(line); k--;) {
    const { cars } = trainAt(line, k, day); c.beginPath(); cars.forEach(({ x, z }, i) => (i ? c.lineTo(x, z) : c.moveTo(x, z)));
    for (const [wide, style] of [[9, DARK], [5.5, '#ffd84a']] as const) { c.lineWidth = wide * px; c.strokeStyle = style; c.stroke(); }
  }
  c.restore();
}
