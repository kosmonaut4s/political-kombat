import { SRGBColorSpace, TextureLoader } from 'three';
import { assetUrl } from '../../../services/assetUrl';
import type { Uniforms } from './BuildingsShape';
import type { Shared } from './shared';

/** The shops behind the glass, made by tools/shops: two sheets of COLS by ROWS fields, one with the rooms and one with what stands in the window. */
const COLS = 4, ROWS = 6;
/** What a picture shows of the plane of the glass in metres, how high it begins, and how far the camera stood before it. */
const WIDE = 5.8, HIGH = 3.2, FOOT = 0.1, EYE = 5;

export const SH_FRAG = /* glsl */`
uniform sampler2D uShopBack, uShopFront;
bool shThere() { return textureSize( uShopBack, 0 ).x > 1 && textureSize( uShopFront, 0 ).x > 1; }
vec4 shLayer( sampler2D sheet, int id, vec2 p, vec2 r, float deep, float wide, float px ) {
  // where the ray meets the layer, as the camera of the picture saw that point on the glass
  vec2 c = vec2( 0.0, ${(FOOT + HIGH / 2).toFixed(2)} ), q = ( p + r * deep + c * deep / ${EYE}.0 ) / ( 1.0 + deep / ${EYE}.0 ), uv = vec2( q.x / ( ${WIDE.toFixed(1)} * wide ) + 0.5, ( q.y - ${FOOT.toFixed(1)} ) / ${HIGH.toFixed(1)} );
  vec2 field = vec2( textureSize( sheet, 0 ) ) / vec2( ${COLS}.0, ${ROWS}.0 ); float lod = clamp( log2( px * field.x / ${WIDE.toFixed(1)} ) - 0.5, 0.0, 6.0 );
  vec2 edge = 0.5 * exp2( ceil( lod ) ) / field, in2 = clamp( uv, edge, 1.0 - edge ), off = abs( uv - in2 );
  vec4 t = textureLod( sheet, ( vec2( float( id % ${COLS} ), float( ${ROWS - 1} - id / ${COLS} ) ) + in2 ) / vec2( ${COLS}.0, ${ROWS}.0 ), lod );
  return t * vec4( vec3( exp( - 5.0 * ( off.x + off.y ) ) ), 1.0 - smoothstep( 0.0, 0.03, off.x + off.y - edge.x - edge.y ) );
}
/** The light of a shop. p on the glass from the middle and from the pavement, r the way of the ray for each metre of depth. */
vec3 shShop( vec2 p, vec2 r, float col, float seed, float half1, float px ) {
  int id = int( mod( abs( col ) * 5.0 + floor( hash( vec3( seed, 3.0, 11.0 ) ) * ${COLS * ROWS}.0 ), ${COLS * ROWS}.0 ) ); // no two neighbours are the same
  float wide = max( 1.0, half1 / 2.6 ); r /= 1.0 + 0.5 * length( r ); // at a flat angle one still sees into the shop and not only its side wall
  vec4 front = shLayer( uShopFront, id, p, r, 0.6, wide, px );
  return 0.75 * mix( shLayer( uShopBack, id, p, r, 2.9, wide, px ).rgb, front.rgb, front.a );
}
`;
export const shUniforms = (s: Shared): Uniforms => {
  const sheet = (name: string) => {
    const t = new TextureLoader().load(assetUrl(`assets/shops/${name}.webp`), ({ image }: { image: HTMLImageElement }) => {
      if (s.q.id !== 'LOW') return;
      // a quarter of the memory is enough for a phone
      const el = document.createElement('canvas'); el.width = image.width / 2; el.height = image.height / 2; el.getContext('2d')!.drawImage(image, 0, 0, el.width, el.height); t.image = el as unknown as HTMLImageElement;
    }, undefined, () => { console.warn('Die Schaufenster ließen sich nicht laden.'); });
    t.colorSpace = SRGBColorSpace; return { value: t };
  };
  return { uShopBack: sheet('back'), uShopFront: sheet('front') };
};
