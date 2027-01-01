import { ALL, BLIND, chance, type Extra, FORM, LOOK, OWN, QUIET } from './BuildingsShape';

/**
 * CYBER: skins of light for the houses that had none, and the fronts around the shop windows.
 * Beside BuildingsLight, which it follows in everything: the colour of a house comes from ltHue, nothing shines where it has to be quiet, and what
 * is fine is multiplied with F.near. Every name in the GLSL begins with `cy`.
 */
/** Matter of the roof of light over a shop; the numbers from OWN.light on belong to BuildingsLight, which has three. */
export const MARQUEE = OWN.light + 3;

export const CY_FRAG = /* glsl */`
/** A line of the width h (half of it) at distance d with its glow, for a pixel as wide as px. */
float cyLine( float d, float h, float px ) { return within( d, h, px ) * 1.7 + 0.3 * exp( - abs( d ) * 7.0 ); }
/** The second colour of a house: far away from its first one. */
vec3 cyOther( float own ) { return uLtHue[ int( mod( floor( own * 7.99 ) + 3.0, 6.0 ) ) + 4 ]; }
/** A skin for a house that is not lit in any other way. kind from 0 to 1 says which, c and c2 are its colours. */
vec3 cySkin( PkWall F, float kind, float own, vec3 c, vec3 c2, vec3 base ) {
  float u = F.at.x, y = F.at.y - F.ground, px = F.px, t = uTime * ( 1.0 - uCalm ), far = 1.0 - smoothstep( 0.25, 1.2, px ); int k = int( kind * 5.99 ); vec3 o = vec3( 0.0 );
  if ( k == 0 ) {
    // a net of diamonds over the whole front, and pulses that run up through it
    float s = F.bay * 2.0; vec2 q = vec2( u / s + y / s, u / s - y / s ), d = abs( fract( q + 0.5 ) - 0.5 ) * s * 0.7;
    float line = cyLine( min( d.x, d.y ), 0.045, px ), run = exp( - 5.0 * fract( y / 26.0 - t * 0.16 + own ) );
    o = mix( c, c2, smoothstep( 0.0, F.eaves, y ) ) * line * ( 0.5 + 1.5 * run );
  } else if ( k == 1 ) {
    // a printed circuit: lines that climb the piers, change over at some floors, and carry sparks
    float n = floor( u / F.bay + 0.5 ), l = F.cell.y, h1 = hash( vec3( n, l, F.seed + 40.0 ) ), h2 = hash( vec3( floor( u / F.bay ), l, F.seed + 41.0 ) );
    float up = step( 0.3, h1 ) * cyLine( u - n * F.bay, 0.04, F.w.x ), over = step( 0.55, h2 ) * cyLine( min( F.in2.y, F.storey - F.in2.y ), 0.04, F.w.y );
    float pad = 1.0 - smoothstep( 0.1, 0.16 + px, length( vec2( u - n * F.bay, min( F.in2.y, F.storey - F.in2.y ) ) ) );
    float spark = exp( - 9.0 * fract( y / 14.0 - t * ( 0.2 + 0.25 * hash( vec3( n, 7.0, F.seed ) ) ) + h1 * 0.02 + n * 0.37 ) );
    o = c * ( max( up * ( 0.45 + 3.0 * spark ), over * 0.5 ) ) + c2 * pad * 2.0;
  } else if ( k == 2 ) {
    // panels in two tones that breathe in waves from the pavement to the roof
    float h = hash( vec3( F.cell, F.seed + 42.0 ) ), wave = 0.5 + 0.5 * sin( y * 0.32 - t * 1.1 + u * 0.12 + h * 1.6 ), rim = max( joint( F.in2.x - F.bay * 0.5, F.bay, 0.07, F.w.x ), joint( F.in2.y, F.storey, 0.07, F.w.y ) );
    o = mix( c, c2, step( 0.6, h ) ) * ( base * 3.4 * wave * wave + rim * ( 0.25 + 0.9 * wave ) );
  } else if ( k == 3 ) {
    // rain of lamps: a column of small lights on every pier, each with drops of its own
    float s = 0.42, n = floor( u / s ), r = floor( y / s ), h = hash( vec3( n, 3.0, F.seed ) ), drop = exp( - 7.0 * fract( ( r * s ) / 17.0 + t * ( 0.12 + 0.2 * h ) + h * 9.0 ) );
    float dot1 = 1.0 - smoothstep( 0.1, 0.1 + px + 0.03, length( vec2( u - ( n + 0.5 ) * s, y - ( r + 0.5 ) * s ) ) ); dot1 = mix( 0.16, dot1, far );
    o = mix( c, c2, step( 0.7, h ) ) * dot1 * ( 0.12 + 3.2 * drop ) * step( 0.25, h );
  } else if ( k == 4 ) {
    // arrows that point to the roof, lit one after the other
    float s = F.storey * 2.0, w = F.bay * 4.0, v = y - abs( fract( u / w ) - 0.5 ) * w * 0.6, n = floor( v / s ), lit = 0.3 + 1.7 * exp( - 3.0 * fract( n / 7.0 - t * 0.22 + own ) );
    o = mix( c, c2, fract( n * 0.5 ) * 2.0 ) * ( cyLine( ( fract( v / s ) - 0.5 ) * s, 0.09, px ) + base * 2.2 * exp( - abs( fract( v / s ) - 0.5 ) * s ) ) * lit;
  } else {
    // a veil: one colour runs into the other over the height, with slow folds of light
    float fold = 0.5 + 0.5 * sin( u * 0.55 + 1.7 * sin( y * 0.11 + t * 0.35 ) + t * 0.25 );
    o = mix( c, c2, smoothstep( 0.1, 0.9, y / max( F.eaves - F.ground, 1.0 ) + 0.25 * ( fold - 0.5 ) ) ) * base * ( 1.2 + 3.6 * fold * fold );
  }
  return o;
}
/** What is projected onto houses of stone, as large as their front. kind, own, c and c2 as above. */
vec3 cyStone( PkWall F, float kind, float own, vec3 c, vec3 c2, vec3 base ) {
  float u = F.at.x, y = F.at.y - F.ground, px = F.px, t = uTime * ( 1.0 - uCalm ), high = max( F.eaves - F.ground, 1.0 ); int k = int( kind * 4.99 ); vec3 o = vec3( 0.0 );
  if ( k == 0 ) {
    // old stone mended with light: cracks between uneven pieces, and a glow that wanders through them
    vec2 q = vec2( u, F.at.y ) / 3.4 + F.seed, n = floor( q ), f = q - n; float a = 9.0, b = 9.0;
    for ( int i = -1; i <= 1; i ++ ) for ( int j = -1; j <= 1; j ++ ) {
      vec2 g = vec2( float( i ), float( j ) ), m = n + g; float d = length( g + 0.15 + 0.7 * vec2( hash( vec3( m, 1.0 ) ), hash( vec3( m, 2.0 ) ) ) - f );
      if ( d < a ) { b = a; a = d; } else if ( d < b ) b = d;
    }
    float run = 0.5 + 0.5 * sin( u * 0.21 + y * 0.34 - t * 0.9 + own * 6.0 );
    o = mix( vec3( 1.0, 0.68, 0.26 ), c, 0.35 ) * cyLine( ( b - a ) * 1.7, 0.05, px ) * ( 0.35 + 1.5 * run * run ) + c2 * base * 1.2 * run;
  } else if ( k == 1 ) {
    // ivy of light that climbs every pier, with leaves on both sides and blossoms that open
    float n = floor( u / F.bay + 0.5 ), h = hash( vec3( n, 5.0, F.seed ) ), grown = high * ( 0.55 + 0.45 * h ) * ( 0.8 + 0.2 * sin( t * 0.25 + h * 6.0 ) ), x = u - n * F.bay - 0.13 * sin( y * 1.3 + h * 6.0 );
    float r = floor( y / 0.55 ), side = mod( r, 2.0 ) * 2.0 - 1.0; vec2 l = vec2( x * side - 0.2, y - ( r + 0.5 ) * 0.55 ); float in1 = step( y, grown );
    float leaf = 1.0 - smoothstep( 0.1, 0.14 + px, length( l * vec2( 0.7, 1.25 ) ) ), bud = step( 0.78, hash( vec3( n, r, F.seed ) ) );
    o = in1 * ( c * cyLine( x, 0.03, px ) * 0.8 + mix( c, c2 * 1.8, bud ) * leaf * ( 0.7 + 0.5 * sin( t * 0.8 + r + n ) ) );
  } else if ( k == 2 ) {
    // the clockwork of the administration: wheels as large as two storeys that turn against each other
    float s = 6.4; vec2 n = floor( vec2( u, y ) / s ), p = ( fract( vec2( u, y ) / s ) - 0.5 ) * s; float way = mod( n.x + n.y, 2.0 ) * 2.0 - 1.0, r = length( p ), a = atan( p.y, p.x + 1e-4 ) + way * ( t * 0.22 + 0.13 );
    float teeth = smoothstep( -0.25, 0.25, sin( a * 16.0 ) ), edge = r - 2.72 - 0.34 * teeth, rim = within( edge, 0.06, max( px, fwidth( edge ) ) ), hub = within( r - 0.7, 0.06, px ), spoke = within( ( abs( fract( a * 0.9549 ) - 0.5 ) - 0.5 ) * r * 1.047, 0.05, px ) * step( 0.7, r ) * step( r, 2.4 ), ring = within( r - 2.4, 0.04, px );
    o = mix( c, c2, step( 0.0, way ) ) * ( ( rim + hub + ring + spoke * 0.8 ) * 1.5 + base * 2.4 * step( r, 2.9 ) * ( 0.6 + 0.4 * way * sin( t * 0.5 ) ) );
  } else if ( k == 3 ) {
    // an arch over every window and a line along its foot, lit one after the other
    vec2 half2 = vGrid.zw, p = F.in2 - vec2( 0.0, vForm.z + half2.y * 2.0 ); float wide = half2.x + 0.2, step1 = F.cell.x + F.cell.y * 3.0, lit = 0.45 + 1.6 * exp( - 4.0 * fract( step1 / 9.0 - t * 0.35 + own ) );
    float arch = p.y > 0.02 ? abs( length( p * vec2( 1.0, 1.7 ) ) - wide ) : 9.0, sides = p.y < 0.02 && p.y > - half2.y * 2.0 - 0.1 ? abs( abs( p.x ) - wide ) : 9.0, foot = abs( p.x ) < wide + 0.25 ? abs( p.y + half2.y * 2.0 + 0.14 ) : 9.0, d = min( arch, min( sides, foot ) );
    o = mix( c, c2, mod( F.cell.y, 2.0 ) ) * cyLine( d, 0.045, px ) * lit * step( F.ground, F.at.y ) * step( F.at.y, F.top );
  } else {
    // files that rain down the front, sheet by sheet, and never reach a desk
    float s = 2.3, n = floor( u / s ), h = hash( vec3( n, 8.0, F.seed ) ), v = y + t * ( 0.7 + 0.9 * h ) + h * 40.0, r = floor( v / 3.1 ), h2 = hash( vec3( n, r, F.seed + 3.0 ) ), a = ( h2 - 0.5 ) * 1.1 + 0.2 * sin( t + h2 * 9.0 );
    vec2 p = vec2( ( fract( u / s ) - 0.5 ) * s, ( fract( v / 3.1 ) - 0.5 ) * 3.1 ); p = mat2( cos( a ), sin( a ), - sin( a ), cos( a ) ) * p;
    vec2 e = abs( p ) - vec2( 0.56, 0.8 ); float edge = max( e.x, e.y ), in1 = step( edge, 0.0 ), text = joint( p.y, 0.2, 0.05, px ) * step( abs( p.x ), 0.4 ) * step( p.y, 0.45 );
    float stamp = within( length( p - vec2( 0.2, -0.48 ) ) - 0.17, 0.03, px );
    o = step( 0.25, h2 ) * ( mix( c, vec3( 0.9, 0.95, 1.0 ), 0.35 ) * ( within( edge, 0.035, px ) * 1.7 + in1 * ( base * 2.2 + text * 0.7 ) ) + c2 * stamp * 1.8 );
  }
  return o;
}
/** What one lamp of the band above a shop shows; v counts from its foot. */
float cyLamp( int kind, float x, float v, float own, float t ) {
  if ( kind == 0 ) return step( abs( v - 6.0 - 4.0 * sin( x * 0.16 - t * 1.6 ) ), 1.2 ); // a wave
  if ( kind == 1 ) return step( fract( ( x - abs( v - 6.0 ) - floor( t * 14.0 ) ) / 12.0 ), 0.4 ); // arrows
  if ( kind == 2 ) { // columns that dance: they slide from one height to the next, at one blow the whole street would twitch
    float k = floor( t * 2.5 ), n = floor( x / 3.0 ); return step( v, 11.0 * mix( hash( vec3( n, k, own * 50.0 ) ), hash( vec3( n, k + 1.0, own * 50.0 ) ), smoothstep( 0.0, 1.0, t * 2.5 - k ) ) ) * step( 0.5, mod( x, 3.0 ) );
  }
  return step( 0.72, hash( vec3( floor( ( x - floor( t * 8.0 ) ) / 2.0 ), floor( v / 2.0 ), own * 40.0 ) ) ); // blocks that wander, lamp by lamp
}
/** The band for a pixel that is w lamps wide: the share of each lamp in it, and the mean of the picture where it covers many. Without this it sparkles along every street. */
float cyBand( int kind, vec2 q, vec2 w, float own, float t ) {
  vec2 k = clamp( w, 0.01, 1.0 ), a = floor( q - k * 0.5 ), b = floor( q + k * 0.5 ), f = clamp( ( q + k * 0.5 - b ) / k, 0.0, 1.0 ); float many = smoothstep( 0.9, 2.2, max( w.x, w.y ) ), mean = 0.28;
  float m = many < 1.0 ? mix( mix( cyLamp( kind, a.x, a.y, own, t ), cyLamp( kind, b.x, a.y, own, t ), f.x ), mix( cyLamp( kind, a.x, b.y, own, t ), cyLamp( kind, b.x, b.y, own, t ), f.x ), f.y ) : 0.0;
  if ( kind == 0 ) mean = within( q.y - 6.5 - 4.0 * sin( q.x * 0.16 - t * 1.6 ), 1.2, w.y + 0.64 * w.x );
  else if ( kind == 1 ) mean = row( ( q.x - 0.5 - abs( q.y - 6.5 ) - floor( t * 14.0 ) ) / 12.0 + 0.3, 0.4, ( w.x + w.y ) / 12.0 );
  else if ( kind == 2 ) mean = 0.67 * clamp( 1.0 - q.y / 11.0, 0.0, 1.0 );
  return mix( m, mean, many );
}
/** The front of a shop: a gate of light around every window and a band of lamps above it. hole: how much of the pixel is glass. */
vec3 cyShop( PkWall F, float hole, vec3 c, vec3 c2, vec3 base ) {
  float n = max( 1.0, floor( vWall.x / 5.2 + 0.5 ) ), k = vWall.x / n, id = floor( F.at.x / k ), own = hash( vec3( id, 5.0, F.seed ) ), t = uTime; vec2 p = vec2( F.at.x - ( id + 0.5 ) * k, F.at.y );
  vec3 a = own < 0.5 ? c : c2, b = own < 0.5 ? c2 : c, o = vec3( 0.0 ); int kind = int( fract( own * 7.0 ) * 3.99 );
  // the gate: around the window, a hand's breadth beside it; 0.42 to 3.06 is the glass
  vec2 d = abs( p - vec2( 0.0, 1.62 ) ) - vec2( k * 0.5 - 0.24, 1.44 ); float edge = max( d.x, d.y ), way = d.x > d.y ? p.y : p.x + 3.0;
  float gate = within( edge, 0.032, F.px ), spill = exp( - abs( edge ) * 5.0 );
  if ( fract( own * 23.0 ) >= uWlMade[ wlLook() * 4 + 3 ].z ) o += mix( vec3( 1.0, 0.7, 0.42 ), a, 0.45 ) * base * 2.6 * exp( - max( 3.1 - p.y, 0.0 ) * 0.9 ) * step( p.y, 3.2 );
  else if ( kind == 0 ) o += a * ( gate * 2.4 + spill * base * 3.0 );
  else if ( kind == 1 ) o += ( gate * 2.2 + spill * base * 3.0 ) * mix( a, b, 0.5 + 0.5 * sin( way * 2.0 - t * 2.4 ) );
  else if ( kind == 2 ) { float bulb = fract( way / 0.22 ), on = mix( step( 0.5, fract( floor( way / 0.22 ) / 3.0 - floor( t * 4.0 ) / 3.0 + 0.1 ) ), 0.33, smoothstep( 0.2, 0.5, F.px ) ); o += vec3( 1.0, 0.72, 0.36 ) * ( within( edge, 0.05, F.px ) * mix( 0.5, 1.0 - smoothstep( 0.18, 0.4, abs( bulb - 0.5 ) ), F.near * ( 1.0 - smoothstep( 0.05, 0.15, F.px ) ) ) * ( 0.6 + 2.4 * on ) + spill * base * 2.4 ); }
  else o += a * ( gate * 2.4 + within( edge + 0.09, 0.016, F.px ) * 1.6 ) + b * within( edge - 0.08, 0.016, F.px ) * 1.8 + a * spill * base * 3.0;
  // a foot of light below the glass
  if ( fract( own * 23.0 ) < uWlMade[ wlLook() * 4 + 3 ].z ) o += b * within( p.y - 0.1, 0.03, F.w.y ) * 1.5;
  // the band above the shops, 3.12 to 4.35, where no sign lies: lamps with a picture that moves
  if ( p.y > 3.2 && p.y < min( 4.2, F.ground ) && fract( own * 37.0 ) < 0.6 ) {
    vec2 q = vec2( F.at.x, p.y ) / 0.085, w = F.w / 0.085; float round1 = mix( 0.5, 1.0 - smoothstep( 0.28, 0.5, length( fract( q ) - 0.5 ) ), F.near * ( 1.0 - smoothstep( 0.3, 0.8, max( w.x, w.y ) ) ) ); q.y -= 37.0;
    o += mix( a, b, floor( q.y ) / 12.0 ) * round1 * ( 0.05 + 1.1 * cyBand( kind, q, w, own, t ) );
  }
  return o * ( 1.0 - hole );
}
/** Light that is hidden in the house itself: behind the ledge over the shops, from where it climbs the wall, or in the joints between the stones. Nobody sees a lamp, only what it does to the wall. */
vec3 cyHidden( PkWall F, float own, vec3 c, vec3 base ) {
  float up = F.at.y - F.ground - 0.08; if ( up < 0.0 ) return vec3( 0.0 );
  if ( own < 0.6 ) return base * c * 3.4 * exp( - up / 1.5 );
  // below every second ledge on the way up, weaker the higher it is
  float d = mod( up, F.storey * 2.0 ); return base * c * 2.3 * exp( - d / 0.8 ) * ( 0.45 + 0.55 * exp( - up / 12.0 ) );
}
/** Called last for every wall, after ltWall. */
void cyWall( PkWall F, float hole, vec3 base, inout vec3 glow ) {
  bool old = F.look == ${LOOK.state} && vWall.w <= 1.0; // palaces, museums and ministries, which all come as state; not the parliament. BuildingsLight leaves them to this
  if ( has( ${QUIET} ) || F.look > ${LOOK.modern} || uCalm > 0.99 ) return;
  vec3 own = ltOwn(); vec4 hue = ltHue( own.y ), share = uWlMade[ wlLook() * 4 + 3 ]; vec3 c = hue.rgb * hue.a, c2 = cyOther( own.z ) * ( 1.0 - uCalm ); float wears = fract( own.x * 53.0 + own.z * 19.0 );
  if ( F.shops && F.at.y < F.ground ) { glow += cyShop( F, hole, c, c2, base ); return; }
  // blind walls have pictures. Stone has what is projected onto it, unless lines of light run over it already
  bool stone = old || F.look <= ${LOOK.stone} && ( ltKind( own.x ) < 2.0 );
  if ( ltKind( own.x ) >= 0.0 && ! stone || has( ${BLIND} ) || F.eaves < 7.0 || vWall.x < 3.0 || F.at.y < 0.5 || F.at.y > F.eaves - 0.5 ) return;
  if ( wears >= share.x ) { if ( wears < share.x + share.y ) glow += cyHidden( F, fract( wears * 31.0 ), c, base ) * ( 1.0 - hole ); return; }
  float kind = fract( own.x * 17.0 + own.z * 5.0 );
  if ( stone && kind * 4.99 >= 4.0 && distance( vAt.zw, vec2( 1008.0, 285.0 ) ) < 260.0 ) kind = 0.3; // no sheets fall around Bebelplatz, where books were burnt
  glow += ( stone ? 0.6 * cyStone( F, kind, own.y, c, c2, base ) : cySkin( F, kind, own.y, c, c2, base ) ) * ( 1.0 - hole );
}
/** The roof of light over a shop: panels below it, a running line along its edge. */
void cyPart( vec2 at, vec2 w, inout vec3 base, inout vec3 glow ) {
  vec3 own = ltOwn(); vec4 hue = ltHue( own.y ); vec3 c = hue.rgb * hue.a, c2 = cyOther( own.z ) * ( 1.0 - uCalm ); base = vec3( 0.03, 0.03, 0.036 );
  if ( vOut.y < -0.5 ) glow += c * ( 0.5 + 1.3 * joint( at.x, 0.6, 0.16, w.x ) );
  else if ( vOut.y < 0.5 ) glow += mix( c, c2, 0.5 + 0.5 * sin( at.x * 1.3 - uTime * 2.0 ) ) * ( 0.25 + 1.9 * exp( - 5.0 * fract( at.x / 6.0 - uTime * 0.3 ) ) );
}`;

export const cyExtra: Extra = {
  dress(out, { p, h, wide, a, b, eaves, low, blind, front, fine, hides }) {
    const { look, foot, seed } = h;
    // the shader draws shops on the same walls: at a street, down to the pavement, no house of the state
    if (h.bits & QUIET || !fine || blind || !front || low >= 1.5 || look >= LOOK.state || wide <= 6 || eaves <= FORM[look][4] * 1.1) return;
    const n = Math.max(1, Math.floor(wide / 5.2 + 0.5)), k = wide / n;
    for (let i = 0; i < n; i++) {
      const x0 = i * k + 0.35, x1 = (i + 1) * k - 0.35, y = foot + 3.1;
      if (chance(seed + i, 331) < 0.4 && x0 >= a && x1 <= b && !hides(false, x0, x1, y - 0.4, y + 0.5) && !hides(true, x0 - 0.8, x1 + 0.8, y - 0.6, y + 0.8)) out.box(p, h, MARQUEE, ALL, x0, x1, y, y + 0.1, 0, 0.95);
    }
  },
};
