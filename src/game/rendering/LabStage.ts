import { Color, DoubleSide, Mesh, MeshBasicMaterial, type PerspectiveCamera, RingGeometry, Vector3 } from 'three';
import type { Shot } from '@/game/camera/FightCamera';
import type { LabPicture } from '@/game/core/SkillLab';

/** What the skill lab adds to the picture of a fight: the camera of the supplied lab, a ring where it has met, and room for the panel. */
export class LabStage {
  readonly shot: Shot = { position: new Vector3(0, 2.74, 6.65), target: new Vector3(0, 1.02, 0), fov: 39 };
  /** null: the camera of the fight goes on */
  view: Shot | null = null;
  readonly ring = new Mesh(new RingGeometry(0.16, 0.174, 30), new MeshBasicMaterial({ color: new Color('#d0b494'), transparent: true, opacity: 0.5, depthWrite: false, side: DoubleSide }));
  private camera: PerspectiveCamera;
  private below = 0; private right = 0;

  constructor(camera: PerspectiveCamera) { this.camera = camera; this.ring.renderOrder = 40; this.ring.frustumCulled = false; }

  /** `at`: where the effect has met */
  show(p: LabPicture, at: Vector3 | undefined) {
    this.shot.position.z = p.distance; this.shot.target.y = p.look; this.view = p.own ? this.shot : null; this.fit();
    this.ring.visible = !!at && p.ring > 0;
    if (!at) return;
    this.ring.position.copy(at); this.ring.position.z += 0.012; this.ring.material.opacity = p.ring;
  }
  /** The camera has its place for this picture. */
  face() { this.ring.quaternion.copy(this.camera.quaternion); }
  /** Something covers these shares of the picture. */
  cover(below: number, right: number) { this.below = below; this.right = right; }
  /** The fighters stand a little above what covers the lower edge, smaller by about half of what is missing, in the middle of the rest. */
  private fit() {
    const { below, right, camera } = this;
    if (below <= 0 && right <= 0) { camera.clearViewOffset(); return; }
    // upright there is height to spare; where the feet are without any panel is up to the camera
    const tall = camera.aspect < 1, size = tall ? 1 : 1 / (1 - 0.55 * below), feet = this.view ? 0.74 : tall ? 0.79 : 0.88;
    camera.setViewOffset(1, 1, 0.5 - (size * (1 - right)) / 2, Math.max(0, feet - size * (0.955 - below)), size, size);
  }

  dispose() { this.camera.clearViewOffset(); this.ring.removeFromParent(); this.ring.geometry.dispose(); this.ring.material.dispose(); }
}
