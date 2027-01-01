import { CanvasTexture, NoColorSpace, RedFormat, RepeatWrapping, Vector4 } from 'three';
import { tr } from '@/i18n';
import type { Flash } from '../../guide/headlines';
import { WIDE } from './Press';

/** All that is written in the news, on one canvas with a single channel: the headline on the left, "EILMELDUNG" and the place to the right of it, and below what runs through, which goes around without a seam. */
export const PAPER = { w: 2048, h: 400 } as const;
const HEAVY = '900 100px "Arial Black", Roboto, "Helvetica Neue", sans-serif', SLANT = 'italic 800 100px "Barlow Condensed", "Arial Narrow", "Roboto Condensed", Arial, sans-serif';
/** In points: how wide the headline may be, how high one of its lines, and the space between two. */
const HEAD = { w: 900, line: 100, gap: 10 } as const, NEXT = 930, TAPE = { y: 340, h: 56 } as const;
/** Places on the canvas, as left, bottom, width and height from 0 to 1. */
export interface Sheet { texture: CanvasTexture; head: Vector4; flash: Vector4; place: Vector4; tape: Vector4 }

export function sheet(): Sheet {
  const el = document.createElement('canvas'); el.width = PAPER.w; el.height = PAPER.h;
  const texture = new CanvasTexture(el); texture.format = RedFormat; texture.colorSpace = NoColorSpace; texture.wrapS = RepeatWrapping;
  return { texture, head: new Vector4(0, 0, 1, 1), flash: new Vector4(0, 0, 1, 1), place: new Vector4(0, 0, 1, 1), tape: new Vector4(0, 0, 1, 1) };
}
/** Writes the news. Every line is as large as its room allows and never squeezed. */
export function print({ texture, head, flash, place, tape }: Sheet, news: Flash): void {
  const el = texture.image as HTMLCanvasElement, c = el.getContext('2d', { alpha: false })!, cell = (to: Vector4, x: number, y: number, w: number, h: number) => to.set(x / PAPER.w, 1 - (y + h) / PAPER.h, w / PAPER.w, h / PAPER.h);
  c.fillStyle = '#000'; c.fillRect(0, 0, PAPER.w, PAPER.h); c.fillStyle = '#fff'; c.textBaseline = 'alphabetic';
  /** Gives back how wide and high its ink is. */
  const put = (font: string, text: string, x: number, y: number, w: number, h: number, squeeze = 1): [number, number] => {
    c.font = font; const m = c.measureText(text), wide = m.actualBoundingBoxLeft + m.actualBoundingBoxRight || 1, high = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent || 1, k = Math.min(w / (wide * squeeze), h / high);
    c.save(); c.translate(x + m.actualBoundingBoxLeft * k * squeeze, y + m.actualBoundingBoxAscent * k); c.scale(k * squeeze, k); c.fillText(text, 0, 0); c.restore(); return [wide * k * squeeze, high * k];
  };
  let y = 0, most = 0; for (const line of tr(news.head).split('|')) { const [w, h] = put(HEAVY, line, 0, y, HEAD.w, HEAD.line); most = Math.max(most, w); y += h + HEAD.gap; }
  cell(head, 0, 0, most, y - HEAD.gap);
  const a = put(HEAVY, tr('EILMELDUNG'), NEXT, 0, 700, 90), b = put(SLANT, `LIVE · ${tr(news.place).toUpperCase()}`, NEXT, 110, 1100, 80); cell(flash, NEXT, 0, ...a); cell(place, NEXT, 110, ...b);
  // as often as it fits, then drawn a little wider or narrower, so that its end meets its beginning
  const text = `${tr(news.more).toUpperCase()}   +++   `; c.font = SLANT; const k = TAPE.h / 90, one = c.measureText(text).width * k, n = Math.max(1, Math.round(PAPER.w / one));
  for (let i = 0; i < n; i++) { c.save(); c.translate((i * PAPER.w) / n, TAPE.y + TAPE.h * 0.84); c.scale((PAPER.w / n / one) * k, k); c.fillText(text, 0, 0); c.restore(); }
  cell(tape, 0, TAPE.y, PAPER.w, TAPE.h); texture.needsUpdate = true;
}

/** `uFlash`: seconds since it began, seconds it lasts, 1 while it is on, and 1 once there is a picture of the player. */
export const NEWS_GLSL = /* glsl */`uniform vec4 uFlash, uHead, uUrgent, uPlace, uTape; uniform sampler2D uPaper, uPress;`;
/** The show for it, in the words of MediaShows.ts. It begins with one burst of red and never flashes again: a whole street of walls does the same at once. */
export const NEWS = /* glsl */`${NEWS_GLSL}
const vec3 RED = vec3( 0.82, 0.012, 0.03 ); const float SHAPE = ${WIDE.toFixed(2)};
float cut( vec4 at, vec2 p, vec2 c, vec2 s ) { vec2 q = ( p - c ) / s + 0.5; if ( q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0 ) return 0.0; return smoothstep( 0.3, 0.7, textureLod( uPaper, at.xy + q * at.zw, log2( max( at.w * ${PAPER.h}.0 * e / s.y, 1.0 ) ) ).r ); }
vec2 room( vec4 at, vec2 most ) { float wide = at.z * ${PAPER.w}.0 / ( at.w * ${PAPER.h}.0 ), h = min( most.y, most.x / wide ); return vec2( h * wide, h ); }
/** What the camera sees, in a box of the half size b around c, the face lifted above its middle and that many times as large, with what a machine knows about it. */
vec3 portrait( vec2 p, vec2 c, vec2 b, float lift, float large, float s, float still ) {
  float k = max( b.x / ( SHAPE * b.y ), 1.0 ) * large, zoom = 1.0 + ( 0.14 - 0.008 * s ) * ( 1.0 - still ); vec2 q = ( p - c ) / ( b.y * k * zoom ), uv = vec2( q.x / SHAPE, q.y ) * 0.5 + vec2( 0.5, clamp( 0.645 - lift * 0.5 / ( b.y * k ), 0.5 / k, 1.0 - 0.5 / k ) ), lamp = vec2( e / SHAPE, e ) * 0.5 / ( b.y * k * zoom );
  if ( uFlash.w < 0.5 ) return A * 0.05;
  vec3 f = vec3( texture2D( uPress, uv + vec2( lamp.x, 0.0 ) ).r, texture2D( uPress, uv ).g, texture2D( uPress, uv - vec2( lamp.x, 0.0 ) ).b ); 
  // the camera brings a lamp of its own: the streets are dark, and the face is the news
  vec2 off = ( uv - vec2( 0.5, 0.63 ) ) * vec2( SHAPE, 1.0 ); float lit = exp( - 22.0 * dot( off, off ) ); f = 1.0 - exp( - max( f, 0.0 ) * ( 1.25 + 1.35 * lit ) ); f = mix( f, f * f * ( 3.0 - 2.0 * f ), 0.6 );
  float grey = dot( f, vec3( 0.25, 0.65, 0.1 ) ), scan = 0.86 + 0.14 * step( 0.5, fract( p.y / e * 0.5 ) ), line = fract( p.y * 0.5 + 0.5 - t * 0.21 ); f = mix( f, mix( vec3( 0.01, 0.02, 0.09 ), vec3( 0.75, 1.0, 1.0 ), grey ), 0.32 - 0.2 * lit ) * scan + vec3( 0.0, 0.35, 0.42 ) * exp( - 70.0 * line ) * ( 1.0 - still );
  // corners around the face, and a ring that goes round and finds nothing
  vec2 h = abs( uv - vec2( 0.5, 0.645 ) ) - vec2( 0.085, 0.122 ) * ( 1.0 + 0.5 * exp( - 2.0 * max( s - 1.8, 0.0 ) ) ); vec2 w = lamp * 1.3; float corner = max( step( abs( h.x ), w.x ) * step( h.y, w.y ) * step( -0.05, h.y ), step( abs( h.y ), w.y ) * step( h.x, w.x ) * step( -0.03, h.x ) );
  f = mix( f, vec3( 0.3, 1.0, 0.95 ), 0.9 * corner * step( 1.8, s ) ); return f;
}
vec3 breaking( vec2 p ) {
  float s = uFlash.x, left = uFlash.y - s, still = uStill, top = 0.7, low = -0.74, split = a > 1.75 ? a - 2.0 * min( 1.3, a * 0.48 ) : - a; vec3 c;
  if ( p.y > top ) {
    // the red band: what this is, and where; where there is no room for both they take turns
    bool both = a > 1.5; float other = both ? 0.0 : step( 0.55, fract( s / 6.0 ) ), dotted = 0.55 + 0.45 * sin( t * 3.0 ) * ( 1.0 - still ); vec2 most = vec2( both ? a * 0.92 : a * 1.66, 0.19 ), u = room( uUrgent, most ), v = room( uPlace, most - vec2( 0.1, 0.03 ) );
    c = RED * ( 0.8 + 0.5 * smoothstep( top, 1.0, p.y ) ); c += W * 0.95 * cut( uUrgent, p, vec2( - a * 0.94 + u.x * 0.5, 0.85 ), u ) * ( 1.0 - other );
    float at = both ? a * 0.94 - v.x * 0.5 : - a * 0.94 + 0.12 + v.x * 0.5, on_ = both ? 1.0 : other; c += on_ * ( W * 0.95 * cut( uPlace, p, vec2( at, 0.85 ), v ) + W * dotted * on( length( p - vec2( at - v.x * 0.5 - 0.075, 0.85 ) ) - 0.04 ) );
  } else if ( p.y < low ) {
    // what runs through, by whole lamps
    float h = 0.2, x = ( floor( ( p.x + s * 0.62 ) / e ) * e ) / ( h * uTape.z * ${PAPER.w}.0 / ( uTape.w * ${PAPER.h}.0 ) ), y = ( p.y + 0.87 ) / h + 0.5, m = y < 0.0 || y > 1.0 ? 0.0 : smoothstep( 0.3, 0.7, textureLod( uPaper, vec2( x, uTape.y + y * uTape.w ), log2( max( uTape.w * ${PAPER.h}.0 * e / h, 1.0 ) ) ).r );
    c = mix( vec3( 0.8, 0.84, 0.9 ), vec3( 0.0 ), m ); c = mix( c, RED, on( abs( p.y - low ) - e ) );
  } else {
    bool wide = split > - a; vec2 most = wide ? vec2( split + a - 0.14, 1.2 ) : vec2( a * 1.82, 0.72 ), size = room( uHead, most ), mid = wide ? vec2( ( split - a ) * 0.5, -0.02 ) : vec2( - a * 0.91 + size.x * 0.5, low + 0.08 + size.y * 0.5 );
    c = portrait( p, vec2( ( split + a ) * 0.5, -0.02 ), vec2( ( a - split ) * 0.5, 0.72 ), wide ? 0.1 : 0.38, wide ? 1.15 : 1.5, s, still );
    if ( wide ) { if ( p.x < split ) { float far = length( ( p - mid ) * vec2( 0.6, 1.0 ) ); c = mix( RED * 0.34, vec3( 0.03, 0.002, 0.01 ), smoothstep( 0.1, 1.3, far ) ) + RED * 0.1 * step( 0.5, fract( ( p.x + p.y ) * 2.5 - t * 0.12 * ( 1.0 - still ) ) ); } c = mix( c, W * 0.9, on( abs( p.x - split ) - e ) ); }
    else c *= 1.0 - 0.86 * ( 1.0 - smoothstep( mid.y + size.y * 0.5, mid.y + size.y * 0.5 + 0.28, p.y ) );
    // line by line it comes in from the side, each with a hard edge of light in front of it
    float row = clamp( floor( ( mid.y + size.y * 0.5 - p.y ) / size.y * 3.0 ), 0.0, 2.0 ), come = clamp( ( s - 1.9 - row * 0.22 ) / 0.45, 0.0, 1.0 ), ease = 1.0 - pow( max( 0.0, 1.0 - come ), 3.0 ), edge = mid.x - size.x * 0.5 + size.x * 1.04 * ease;
    if ( p.x < edge ) { c = mix( c * mix( 1.0, 0.35, cut( uHead, p, mid + vec2( 0.03, -0.03 ), size ) ), W, cut( uHead, p, mid, size ) ); }
    if ( come > 0.0 && come < 1.0 && abs( p.y - mid.y ) < size.y * 0.5 ) c += W * 0.8 * exp( - 16.0 * abs( p.x - edge ) );
  }
  // it breaks in: red from the middle outwards, the word as large as the wall, then strip by strip the picture
  float word_ = clamp( s / 0.5, 0.0, 1.0 ), ease = 1.0 - pow( max( 0.0, 1.0 - word_ ), 4.0 ), strip_ = floor( ( p.x + a ) / 0.22 ) * 0.22 / ( 2.0 * a ), gone = step( 1.35 + 0.4 * strip_, s );
  if ( gone < 0.5 ) { vec2 u = room( uUrgent, vec2( a * 1.8, 0.7 ) ) * mix( 2.4, 1.0, still > 0.5 ? 1.0 : ease ); vec3 r = RED * ( 0.62 + 0.3 * step( 0.5, fract( ( p.x * 0.7 + p.y ) * 1.6 - s * 0.8 * ( 1.0 - still ) ) ) ); r = mix( r, W, cut( uUrgent, p, vec2( 0.0 ), u ) * smoothstep( 0.05, 0.3, s ) ); float ring = length( p / vec2( a, 1.0 ) ) - s * 4.5; c = ring < 0.0 ? r : RED * exp( - 5.0 * ring ); }
  else c += RED * 2.2 * exp( - 9.0 * ( s - 1.35 - 0.4 * strip_ ) ) * ( 1.0 - still );
  // and goes like an old set: to a line, and out
  float shut = clamp( left / 0.45, 0.0, 1.0 ); return mix( W * 0.9 * step( abs( p.y ), e * 2.0 ) * step( 0.02, shut ), c, step( abs( p.y ), shut * shut * 1.05 ) );
}
vec3 show( vec2 p, vec3 o, vec3 d ) { return breaking( p ); }
`;
