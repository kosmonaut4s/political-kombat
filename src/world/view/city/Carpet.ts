import { CanvasTexture, MathUtils, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { OUTSIDE } from '../../plan/Atlas';

/** How bright it is beside the city itself. */
const DIM = 0.42;

/**
 * The plan of the whole city as a floor. Only the pieces around whoever looks have streets, water and grass; further away there are nothing but plain blocks, and from high above one
 * would see the night between them.
 */
export class Carpet {
  readonly texture: CanvasTexture;
  readonly mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly rim: Mesh<PlaneGeometry, MeshBasicMaterial>;
  constructor(plan: HTMLCanvasElement, { x0, z0, x1, z1 }: { x0: number; z0: number; x1: number; z1: number }) {
    this.texture = new CanvasTexture(plan); this.texture.colorSpace = SRGBColorSpace; this.texture.anisotropy = 4;
    // drawn right after the sky and before everything else, which covers it wherever there is something: so the two floors never fight about which one lies above
    this.mesh = new Mesh(new PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: this.texture, depthTest: false, depthWrite: false }));
    this.mesh.position.set((x0 + x1) / 2, 1, (z0 + z1) / 2); this.mesh.renderOrder = -50; this.mesh.userData.layer = true; this.mesh.visible = false;
    // around the city it is as dark as around its plan
    const flat = new PlaneGeometry(2e4, 2e4).rotateX(-Math.PI / 2); this.rim = new Mesh(flat, new MeshBasicMaterial({ color: OUTSIDE, depthTest: false, depthWrite: false })); this.rim.renderOrder = -51; this.mesh.add(this.rim);
  }
  /** `down`: 1 for whoever looks straight down. It comes with that, out of the dark. */
  show(down: number): boolean { const k = MathUtils.smoothstep(down, 0.9, 0.999); this.mesh.material.color.setScalar(DIM * k); return this.mesh.visible = k > 0; }
  dispose() { this.mesh.removeFromParent(); for (const m of [this.mesh, this.rim]) { m.geometry.dispose(); m.material.dispose(); } this.texture.dispose(); }
}
