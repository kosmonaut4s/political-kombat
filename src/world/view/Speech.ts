import { AlwaysDepth, type Camera, LessEqualDepth, Vector2, Vector3 } from 'three';
import { clearOf, glide, type Part } from './clearOf';
import type { Kit, Screen } from './EggKit';

/** Metres of the sheet on which their words are written, and to the camera, from where on they do not get any larger. */
export const WORDS = { x: 2.7, y: 0.92 }; const READS = 4;
const mid = new Vector3();
/** Who says something: seconds that it is still there, how many it were, and how large it is for somebody who is not right before them. */
export interface Speaker { says: number; since: number; size: number }
/** The eye of the player, and what lies over their picture: signs, and the map. */
export interface Lens { lens: Camera; covers(): readonly Part[] }

/** A speech bubble with one to three lines. */
function bubble(c: CanvasRenderingContext2D, w: number, h: number, state: string | number): { wide: number; high: number } {
  const words = String(state).split(' '), lines: string[] = []; if (!state) return { wide: w, high: h }; c.font = '700 74px "Barlow Condensed", "Arial Narrow", Arial, sans-serif'; for (const e of words) { const last = lines.at(-1); if (last !== undefined && c.measureText(`${last} ${e}`).width < w * 0.86) lines[lines.length - 1] = `${last} ${e}`; else lines.push(e); }
  const size = lines.length > 2 ? 62 : 74, high = lines.length * size * 1.08 + 40, wide = Math.min(w - 8, Math.max(...lines.map((l) => c.measureText(l).width)) * (size / 74) + 76), x = (w - wide) / 2, y = h - high - 34;
  c.fillStyle = '#f6f1e4'; c.strokeStyle = '#14161b'; c.lineWidth = 9; c.beginPath(); c.roundRect(x, y, wide, high, 26); c.moveTo(w / 2 - 24, y + high - 5); c.lineTo(w / 2 + 6, h - 4); c.lineTo(w / 2 + 28, y + high - 5); c.stroke(); c.fill();
  c.fillStyle = '#14161b'; c.font = `700 ${size}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; lines.forEach((l, i) => c.fillText(l, w / 2, y + 22 + size * 1.08 * (i + 0.5), w * 0.94)); return { wide: wide + 10, high: h - y + 5 };
}

/** What somebody of the city says, over their head. */
export function speech(kit: Kit, a: () => Speaker, host: Lens): Screen {
  const ink = { wide: 1, high: 1 }, aside = new Vector2(), late = new Vector2(), words = kit.screen(WORDS.x, WORDS.y, 768, (c, w, h, state) => { const { wide, high } = bubble(c, w, h, state); ink.wide = wide / w; ink.high = high / h; }, '', { bright: 0.92 }), { mesh } = words; mesh.renderOrder = 5; mesh.visible = false; let was = 0;
  // it always faces whoever looks; and of somebody right before the camera the words would cover the whole picture
  mesh.onBeforeRender = (_, __, camera) => { mesh.quaternion.copy(kit.group.quaternion).invert().multiply(camera.quaternion); mesh.scale.setScalar(a().size * Math.min(1, mid.setFromMatrixPosition(mesh.matrixWorld).distanceTo(camera.position) / READS)); mesh.updateMatrixWorld();
    // what somebody says at the edge of the picture steps out from behind the signs there, but not before their own face; `aside` is how far it has to, `late` what it still lacks
    if (camera !== host.lens) return; const { elements: e } = mesh.matrixWorld, { elements: p } = camera.projectionMatrix, deep = -mid.setFromMatrixPosition(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse).z, x = 0.5 + (mid.x * p[0]) / deep / 2, y = 0.5 - (mid.y * p[5]) / deep / 2, half = (mesh.scale.x * WORDS.x * ink.wide * p[0]) / deep / 4, high = (mesh.scale.y * WORDS.y * p[5]) / deep / 2;
    const in_ = deep > 0.3 && x > 0 && x < 1 && y > -high && y < 1, to = in_ ? clearOf({ left: x - half, right: x + half, top: y + high * (0.5 - ink.high), bottom: y + high / 2 }, [...host.covers(), { left: x - (0.45 * p[0]) / deep / 2, right: x + (0.45 * p[0]) / deep / 2, top: y + high / 2, bottom: y + high / 2 + (0.9 * p[5]) / deep / 2 }], p[5] / p[0], aside) : { x: 0, y: 0 }, now = performance.now(); if (a().says > a().since - 0.1) late.set(0, 0); else glide(late, aside, to, Math.min(0.1, (now - was) / 1000)); was = now; aside.copy(to);
    const right = ((aside.x + late.x) * 2 * deep) / p[0], up = (-(aside.y + late.y) * 2 * deep) / p[5], { elements: c } = camera.matrixWorld; for (let i = 0; i < 3; i++) e[12 + i] += c[i] * right + c[4 + i] * up;
    /* there it could stand in the ground or in somebody */ mesh.material.depthFunc = aside.lengthSq() + late.lengthSq() > 1e-5 ? AlwaysDepth : LessEqualDepth;
  };
  return words;
}
