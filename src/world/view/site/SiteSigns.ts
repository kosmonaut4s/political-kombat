import { CanvasTexture, Group, Sprite, SpriteMaterial, SRGBColorSpace } from 'three';
import type { Ground } from '../../core/Ground';
import type { Extra, View } from '../../WorldSession';
import { MODELS } from '../city/CarsTraffic';

// Only for development, like SiteWorks.

/** Things that move about and are worked on as a kind: no site can stand round them. */
export type Target = 'robots' | 'people' | 'cars';
/** How many carry a sign at most, metres to the furthest of them, and metres of a sign. */
const MOST = 10, FAR = 45, WIDE = 1.7;
interface Spot { x: number; y: number; z: number }

/** Where the signs are: above the nearest of all that are meant. */
export function nearest(all: readonly Spot[], x: number, z: number): Spot[] {
  const far = (o: Spot) => Math.hypot(o.x - x, o.z - z); return all.filter((o) => far(o) < FAR).sort((a, b) => far(a) - far(b)).slice(0, MOST);
}

function paint(): CanvasTexture {
  const c = document.createElement('canvas'), w = c.width = 512, h = c.height = 208, g = c.getContext('2d')!, low = h - 34; g.fillStyle = '#15161c'; g.beginPath(); g.moveTo(w / 2 - 26, low - 2); g.lineTo(w / 2, h - 2); g.lineTo(w / 2 + 26, low - 2); g.fill();
  g.beginPath(); g.roundRect(2, 2, w - 4, low - 4, 16); g.fill(); g.save(); g.clip(); g.fillStyle = '#ffc21a'; g.fillRect(10, 10, w - 20, low - 20); g.fillStyle = '#15161c'; for (let i = -1; i < 14; i++) for (const y of [10, low - 34]) { g.beginPath(); g.moveTo(i * 44, y + 24); g.lineTo(i * 44 + 22, y + 24); g.lineTo(i * 44 + 46, y); g.lineTo(i * 44 + 24, y); g.fill(); } g.restore();
  g.fillStyle = '#15161c'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 78px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillText('BALD BIN ICH NEU', w / 2, low / 2 + 3, w - 40); const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t;
}

/** "Bald bin ich neu" above everybody and everything of a kind that is worked on right now. */
export class SiteSigns implements Extra {
  readonly group = new Group(); hidden = false; want: readonly Target[] = [];
  private readonly look = new SpriteMaterial({ map: paint(), transparent: true, depthWrite: false, fog: false, color: '#c8c8c8' }); private readonly signs = Array.from({ length: MOST }, () => new Sprite(this.look)); private t = 0;
  constructor(private readonly view: View, private readonly ground: Ground) { 
    // right in front of the camera it would hide everything
    this.look.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('gl_Position = projectionMatrix * mvPosition;', 'mvPosition.xy = mix( modelViewMatrix[ 3 ].xy, mvPosition.xy, smoothstep( 2.5, 6.0, - mvPosition.z ) ); gl_Position = projectionMatrix * mvPosition;'); };
    this.group.userData.layer = true; for (const s of this.signs) { s.scale.set(WIDE, (WIDE * 208) / 512, 1); s.center.set(0.5, 0); s.visible = false; this.group.add(s); }
  }
  private all(kind: Target, x: number, z: number): Spot[] {
    const { life, people, cars } = this.view;
    if (kind === 'robots') return (life?.robots.all ?? []).filter((r) => r.there).map((r) => ({ x: r.x, y: r.y + 1.35, z: r.z }));
    if (kind === 'people') return (people?.crowd.people ?? []).filter((p) => people!.shows(p)).map((p) => ({ x: p.x, y: p.y + 2.05, z: p.z }));
    const fleet = cars?.traffic, at: [number, number] = [0, 0], out: Spot[] = []; if (!fleet) return out;
    for (let i = 0; i < fleet.count; i++) if (fleet.spot(i, at) && Math.hypot(at[0] - x, at[1] - z) < FAR) { const m = MODELS[fleet.kind![i]]; out.push({ x: at[0], y: (this.ground.height(...at) ?? 0) + m.low + m.more + m.high + 0.15, z: at[1] }); }
    return out;
  }
  update(dt: number, x: number, z: number) {
    this.t += dt; this.group.visible = !this.hidden && this.want.length > 0; if (!this.group.visible) return;
    const at = nearest(this.want.flatMap((k) => this.all(k, x, z)), x, z); this.signs.forEach((s, i) => { const o = at[i]; s.visible = !!o; if (o) s.position.set(o.x, o.y + 0.05 * Math.sin(this.t * 2 + i), o.z); });
  }
  dispose() { this.group.removeFromParent(); this.look.map?.dispose(); this.look.dispose(); }
}
