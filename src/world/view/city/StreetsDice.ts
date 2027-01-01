/** Two numbers from 0 to 1 for a field of the ground, in whole numbers and therefore the same on every graphics chip and here: what lies there can be heard as well. Both halves belong together. */
export const DICE = `vec2 dice( vec2 c ) {
  uvec2 k = uvec2( ivec2( floor( c ) ) ) * uvec2( 1597334677u, 3812015801u ); uint n = ( k.x ^ k.y ) * 1597334677u; n = ( n ^ ( n >> 15u ) ) * 2246822519u; n ^= n >> 13u;
  return vec2( n >> 16u, n & 65535u ) / 65536.0;
}`;
export function dice(x: number, y: number): [number, number] {
  let n = Math.imul(Math.imul(Math.floor(x), 1597334677) ^ Math.imul(Math.floor(y), 3812015801), 1597334677); n = Math.imul(n ^ (n >>> 15), 2246822519); n ^= n >>> 13;
  return [(n >>> 16) / 65536, (n & 65535) / 65536];
}
