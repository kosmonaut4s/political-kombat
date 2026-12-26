import { CanvasTexture, SRGBColorSpace } from 'three';
import { tr } from '@/i18n';

/** What is printed on the things of the effect lab: paper, coins, notes, the board. Drawn once while the fight loads. */
type Ink = CanvasRenderingContext2D;
const TAU = Math.PI * 2, SANS = 'sans-serif';

/** `sharp` multiplies the resolution, the drawing stays the same. */
function print(w: number, h: number, sharp: number, paint: (c: Ink, w: number, h: number) => void, anisotropy = 4): CanvasTexture {
  const el = document.createElement('canvas'); el.width = Math.round(w * sharp); el.height = Math.round(h * sharp);
  const c = el.getContext('2d')!; c.scale(sharp, sharp); paint(c, w, h);
  const t = new CanvasTexture(el); t.colorSpace = SRGBColorSpace; t.anisotropy = anisotropy; return t;
}

/** Urgent motion, or a ballot paper with an empty circle. */
export const paper = (ballot: boolean, sharp: number) => print(384, 512, sharp, (c, w, h) => {
  c.fillStyle = '#fcf8ed'; c.fillRect(0, 0, w, h); c.fillStyle = '#142a48'; c.fillRect(20, 15, 344, 8);
  c.font = `bold 38px ${SANS}`; c.fillText(tr(ballot ? 'WAHLZETTEL' : 'EILANTRAG'), 24, 70); c.fillRect(22, 87, 340, 3);
  for (const [i, f] of ['#13161c', '#cf2923', '#f2b72d'].entries()) { c.fillStyle = f; c.fillRect(24 + i * 112, 100, 112, 10); }
  if (ballot) {
    c.strokeStyle = '#151c39'; c.lineWidth = 7; c.beginPath(); c.arc(192, 264, 118, 0, TAU); c.stroke();
    c.font = `bold 39px ${SANS}`; c.textAlign = 'center'; c.fillStyle = '#1c2541'; c.fillText(tr('ZWEITSTIMME'), 192, 462);
  } else {
    for (let i = 0; i < 15; i++) { c.fillStyle = i % 5 ? '#798596' : '#2f4162'; c.fillRect(23, 136 + i * 21, 190 + (i * 71) % 140, i % 5 ? 6 : 10); }
    c.translate(184, 302); c.rotate(-0.34); c.strokeStyle = '#ba2017'; c.lineWidth = 8; c.strokeRect(-128, -50, 256, 98); c.fillStyle = '#b21b17'; c.font = `900 53px ${SANS}`; c.textAlign = 'center'; c.fillText(tr('EILT!'), 0, 21);
  }
});

/** Brake disc with the sign of the euro. */
export const disc = (sharp: number) => print(512, 512, sharp, (c) => {
  c.fillStyle = '#182539'; c.beginPath(); c.arc(256, 256, 252, 0, TAU); c.fill(); c.translate(256, 256);
  for (const r of [174, 195, 232, 248]) { c.strokeStyle = '#fcc75d'; c.lineWidth = r === 248 ? 7 : 3; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke(); }
  for (let i = 0; i < 36; i++) { c.rotate(TAU / 36); c.fillStyle = i % 3 ? '#c39151' : '#fff8c2'; c.fillRect(-4, 202, 8, i % 3 ? 11 : 24); }
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `900 316px ${SANS}`; c.fillStyle = '#ffda77'; c.fillText('€', 0, 11);
});

/** The board on which the votes light up. `landslide`: a vote that leaves no choice. */
export const board = (landslide: boolean, sharp: number) => print(1024, 288, sharp, (c, w, h) => {
  const bg = c.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#303c58'); bg.addColorStop(1, '#070c1c'); c.fillStyle = bg; c.fillRect(0, 0, w, h);
  c.strokeStyle = '#ebbf72'; c.lineWidth = 9; c.strokeRect(6, 6, w - 12, h - 12); c.strokeStyle = '#61748f'; c.lineWidth = 3; c.strokeRect(20, 20, w - 40, h - 40);
  c.fillStyle = '#f9e7bd'; c.font = `900 60px ${SANS}`; c.textAlign = 'center'; c.fillText(tr(landslide ? 'ABSTIMMUNG' : 'MISSTRAUENSVOTUM'), w / 2, 81); c.fillStyle = '#9fafc3'; c.fillRect(57, 100, w - 114, 3);
  c.textAlign = 'left'; c.fillStyle = '#ff5065'; c.font = `900 65px ${SANS}`; c.fillText(tr(landslide ? 'JA' : 'NEIN'), 55, 208); c.textAlign = 'right'; c.fillStyle = landslide ? '#ff5065' : '#76d7ca'; c.fillText(tr(landslide ? 'JA!' : 'JA'), w - 55, 208);
});

/** A note of one billion. It never looks like real money. */
export const money = (label: string, gilt: boolean, sharp: number) => print(512, 256, sharp, (c, w, h) => {
  const [ground, line, bar, ink] = gilt ? ['#ffe9a8', '#c08a1e', '#7a4c08', '#6a3f06'] : ['#c8efd0', '#379e98', '#155766', '#104554'];
  c.fillStyle = ground; c.fillRect(0, 0, w, h); c.strokeStyle = line; c.lineWidth = 3;
  for (let i = 0; i < 30; i++) { c.beginPath(); c.ellipse(w * 0.3, h * 0.5, 186, 55, 0.22 * i, 0, TAU); c.stroke(); }
  c.fillStyle = bar; c.fillRect(421, 0, 21, h); c.strokeStyle = ink; c.lineWidth = 11; c.strokeRect(9, 9, w - 18, h - 18);
  c.fillStyle = ink; c.font = `900 118px ${SANS}`; c.fillText('1', 32, 142); c.font = `bold 70px ${SANS}`; c.fillText(tr('MRD.'), 116, 140); c.font = `bold 31px ${SANS}`; c.fillText(tr(label), 31, 208, 372);
  c.fillStyle = '#cba444'; c.fillRect(455, 18, 27, 218);
});

/** Slip that has already been marked. */
export const slip = (sharp: number) => print(192, 256, sharp, (c, w, h) => {
  c.fillStyle = '#fff8e8'; c.fillRect(0, 0, w, h); c.fillStyle = '#12264d'; c.fillRect(14, 14, w - 28, 12); c.font = `900 35px ${SANS}`; c.fillText(tr('STIMME'), 21, 71);
  c.strokeStyle = '#172b5a'; c.lineWidth = 6; c.beginPath(); c.arc(96, 151, 54, 0, TAU); c.stroke();
  c.strokeStyle = '#da263e'; c.lineWidth = 12; c.beginPath(); c.moveTo(54, 116); c.lineTo(129, 189); c.moveTo(126, 116); c.lineTo(54, 185); c.stroke();
  for (const [i, f] of ['#14243d', '#df233d', '#f7b730'].entries()) { c.fillStyle = f; c.fillRect(17 + i * 53, 223, 53, 13); }
});

export const minted = (sign: string, sharp: number) => print(256, 256, sharp, (c, w, h) => {
  const g = c.createRadialGradient(94, 75, 10, 128, 128, 157); g.addColorStop(0, '#fffad5'); g.addColorStop(0.52, '#ffd26a'); g.addColorStop(0.79, '#ab5a13'); g.addColorStop(1, '#ffdf72'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.translate(128, 128); c.strokeStyle = '#744318'; c.lineWidth = 6; c.beginPath(); c.arc(0, 0, 97, 0, TAU); c.stroke();
  for (let i = 0; i < 24; i++) { c.rotate(TAU / 24); c.fillStyle = '#fff4b3'; c.fillRect(-4, 103, 8, 14); }
  c.fillStyle = '#803a18'; c.textAlign = 'center'; c.font = `900 164px ${SANS}`; c.fillText(sign, 0, 60);
});

/** Pillar of light that is soft at all sides. */
export const pillar = () => print(96, 192, 1, (c, w, h) => {
  const g = c.createLinearGradient(0, 0, w, 0); for (const [x, a] of [[0, 0], [0.19, 0.15], [0.45, 0.74], [0.49, 1], [0.52, 0.91], [0.72, 0.18], [1, 0]]) g.addColorStop(x, `rgba(255,255,255,${a})`);
  c.fillStyle = g; c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'destination-in';
  const v = c.createLinearGradient(0, 0, 0, h); v.addColorStop(0, '#ffffff00'); v.addColorStop(0.18, '#ffffff'); v.addColorStop(0.8, '#ffffff'); v.addColorStop(1, '#ffffff00'); c.fillStyle = v; c.fillRect(0, 0, w, h);
});

/** Honeycomb of the dome. */
export const comb = (sharp: number) => print(1024, 288, sharp, (c, w, h) => {
  c.fillStyle = 'rgba(255,238,153,.05)'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(255,228,149,.51)'; c.lineWidth = 2;
  for (let r = -1; r < 11; r++) for (let i = -1; i <= 32; i++) {
    const x = i * 32 + (r % 2) * 16, y = r * 29; c.beginPath();
    for (let j = 0; j < 6; j++) { const a = (j * TAU) / 6 + Math.PI / 6; c.lineTo(x + Math.cos(a) * 18.5, y + Math.sin(a) * 19.25); }
    c.closePath(); c.stroke();
  }
  c.fillStyle = '#ffedb8'; c.fillRect(0, h - 18, w, 4); c.fillRect(0, h - 8, w, 7);
});
