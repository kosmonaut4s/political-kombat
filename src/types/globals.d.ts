declare const __APP_VERSION__: string;
/** content hash of every model and texture, by path */
declare const __ASSET_REVISIONS__: Record<string, string | undefined>;

/** three.js ships this part of the meshoptimizer library without types. */
declare module 'three/examples/jsm/libs/meshopt_simplifier.module.js' {
  export const MeshoptSimplifier: {
    supported: boolean; ready: Promise<void>;
    simplifyWithAttributes(indices: Uint32Array, positions: Float32Array, stride: number, attributes: Float32Array, attributeStride: number, weights: number[], lock: Uint8Array | null, target: number, error: number, flags?: ('LockBorder' | 'Sparse' | 'ErrorAbsolute' | 'Prune' | 'Regularize')[]): [Uint32Array<ArrayBuffer>, number];
  };
}
