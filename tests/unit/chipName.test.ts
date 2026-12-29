import { expect, test } from 'vitest';
import { chipName } from '@/game/rendering/quality';

test('the chip is named as a player knows it', () => {
  expect(chipName('ANGLE (NVIDIA, NVIDIA GeForce RTX 2070 SUPER (0x00001E84) Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('NVIDIA GeForce RTX 2070 SUPER');
  expect(chipName('ANGLE (Intel, Intel(R) UHD Graphics 630 (0x00003E98) Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('Intel(R) UHD Graphics 630');
  expect(chipName('ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)')).toBe('ANGLE Metal Renderer: Apple M2');
  expect(chipName('Adreno (TM) 740')).toBe('Adreno (TM) 740');
});
