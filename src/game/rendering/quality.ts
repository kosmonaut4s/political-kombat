import type { WebGLRenderer } from 'three';

export type QualityId = 'LOW' | 'MEDIUM' | 'HIGH' | 'ULTRA';
export type QualitySetting = QualityId | 'AUTO';
export const QUALITY_ORDER: readonly QualityId[] = ['LOW', 'MEDIUM', 'HIGH', 'ULTRA'];

export interface QualityProfile {
  id: QualityId;
  /** upper bounds for the internal resolution */
  pixelRatio: number;
  maxPixels: number;
  /** lowest factor dynamic resolution may use */
  minScale: number;
  msaa: 0 | 2 | 4;
  shadow: 0 | 1024 | 2048 | 4096;
  /** number of bloom mips, 0 = off */
  bloom: 0 | 3 | 5 | 6;
  /** size of the planar reflection, 0 = environment map only */
  reflection: 0 | 384 | 640 | 1024;
  /** reflect the whole arena instead of only the fighters */
  reflectWorld: boolean;
  particles: number;
  texture: 512 | 1024 | 2048;
  /** largest texture of a figure that is only seen from afar, for scenes with many of them */
  figure?: number;
  anisotropy: number;
  /** bump maps and other per-pixel extras */
  detail: boolean;
  /** amount of decoration, crowd and background animation */
  density: number;
}

export const PROFILES: Record<QualityId, QualityProfile> = {
  LOW: { id: 'LOW', pixelRatio: 1, maxPixels: 0.75e6, minScale: 0.6, msaa: 0, shadow: 0, bloom: 0, reflection: 0, reflectWorld: false, particles: 0.35, texture: 512, anisotropy: 1, detail: false, density: 0.35 },
  MEDIUM: { id: 'MEDIUM', pixelRatio: 1.5, maxPixels: 1.5e6, minScale: 0.6, msaa: 2, shadow: 1024, bloom: 3, reflection: 384, reflectWorld: false, particles: 0.6, texture: 1024, anisotropy: 2, detail: false, density: 0.65 },
  HIGH: { id: 'HIGH', pixelRatio: 1.75, maxPixels: 3.2e6, minScale: 0.6, msaa: 4, shadow: 2048, bloom: 5, reflection: 640, reflectWorld: true, particles: 1, texture: 2048, anisotropy: 8, detail: true, density: 1 },
  ULTRA: { id: 'ULTRA', pixelRatio: 2, maxPixels: 8.4e6, minScale: 0.7, msaa: 4, shadow: 4096, bloom: 6, reflection: 1024, reflectWorld: true, particles: 1.4, texture: 2048, anisotropy: 16, detail: true, density: 1 },
};

export const isTouchDevice = (): boolean => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;

function gpuText(renderer: WebGLRenderer): string {
  const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
  return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
}
const gpuName = (renderer: WebGLRenderer): string => gpuText(renderer).toLowerCase();
/** The chip that draws, as a player knows it: without what the browser writes around its name. */
export const chipName = (text: string): string => (/^ANGLE \([^,]*, *(.+?) *(?:\(0x|Direct3D|,|\)$)/.exec(text)?.[1] ?? text).trim();
export const chipOf = (renderer: WebGLRenderer): string => chipName(gpuText(renderer));
/** No graphics chip at work: the processor paints every pixel. */
export const isSoftware = (renderer: WebGLRenderer): boolean => /swiftshader|llvmpipe|software|basic render/.test(gpuName(renderer));

/** Best guess for the first start; the frame-rate monitor corrects it afterwards. */
export function detectQuality(renderer: WebGLRenderer): QualityId {
  if (isSoftware(renderer)) return 'LOW';
  const gpu = gpuName(renderer);
  const nav = navigator as Navigator & { deviceMemory?: number };
  const cores = nav.hardwareConcurrency || 4, memory = nav.deviceMemory ?? 8;
  if (isTouchDevice()) {
    if (memory <= 3 || cores <= 4 || /adreno \(tm\) [3-5]\d\d|mali-(t|g[3-6]\d\b)|powervr|apple a(9|1[0-2])\b/.test(gpu)) return 'LOW';
    return 'MEDIUM';
  }
  if (/rtx|radeon rx [6-9]|radeon rx 5[7-9]|apple m[1-9]|arc a7/.test(gpu)) return 'HIGH';
  if (/intel|uhd|iris|vega \d\b|mali|adreno/.test(gpu)) return 'MEDIUM';
  return cores >= 8 ? 'HIGH' : 'MEDIUM';
}

export const lowerQuality = (q: QualityId): QualityId => QUALITY_ORDER[Math.max(0, QUALITY_ORDER.indexOf(q) - 1)];
