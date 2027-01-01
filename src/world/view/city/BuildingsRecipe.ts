/**
 * THE RECIPES: everything that makes a house look like what it is, one entry for each look and in this one place. `lookOf` in BuildingsShape gives every house of the official data its
 * look, so a new district is dressed by itself. Whoever wants another kind of house adds a line to LOOK and a recipe; the shader, the shapes and the horizon read both from here.
 */

/** What a house is made of. The palace is the Reichstag: for the shader a `state` with windows of its own, and so are the last three. */
export const LOOK = { old: 0, stone: 1, brick: 2, slab: 3, glass: 4, office: 5, state: 6, modern: 7, plain: 8, memorial: 9, canopy: 10, palace: 11, baroque: 12, museum: 13, church: 14 } as const;
export type Look = (typeof LOOK)[keyof typeof LOOK];

/** The surfaces, photographed: the layers of the picture that tools/houses/pack.py makes, in its order. */
export const STUFF = { render: 0, rough: 1, worn: 2, bare: 3, ashlar: 4, sand: 5, travertine: 6, brick: 7, clinker: 8, concrete: 9, gravel: 10, sheet: 11, profile: 12, tiles: 13, slates: 14 } as const;
type Stuff = keyof typeof STUFF;
/** For each surface: how many metres its picture is wide and high, how much it shines, and how strong its relief is lit. */
export const SURFACE: Record<Stuff, readonly [number, number, number, number]> = {
  render: [2.2, 2.2, 0, 1.3], rough: [2.2, 2.2, 0, 1.6], worn: [2.6, 2.6, 0, 1.6], bare: [1.85, 1.85, 0, 1.6], ashlar: [5, 3, 0, 3], sand: [1.4, 1.4, 0, 1.5], travertine: [2.6, 1.7, 0.15, 3],
  brick: [1.5, 1.6, 0, 1.5], clinker: [1.9, 1.8, 0.25, 1.6], concrete: [2.8, 2.8, 0, 3], gravel: [1.1, 1.1, 0, 1.2], sheet: [2.4, 2.4, 1, 2], profile: [2, 2, 0.5, 1.2], tiles: [2.6, 2.6, 0, 1.3], slates: [3, 3, 0.2, 1.4],
};

/** What is fixed to the houses as a model, in the order of public/assets/houses/parts.bin, which tools/houses/parts.py and parts.mjs make. The rules for where they are stand in BuildingsParts. */
export const KINDS = ['portal', 'front', 'gate', 'oak', 'glass', 'slide', 'shutter', 'bell', 'lantern', 'lamp', 'eye', 'power', 'lion', 'stack', 'dish', 'mast', 'solar', 'core', 'rack', 'vent', 'flowers', 'rail', 'plate', 'post'] as const;
export type Kind = (typeof KINDS)[number];

/** How the head of a window is cut: a round arch, a flat one, or the whole window is round. */
export const ARCH = 1, FLAT = 2, ROUND = 3;
/** Two windows with a pier of the wall between them; dark panels that tie the windows of a bay together from the ground floor to the eaves, or those of a storey from one end of the wall to the other; BARS times one of BAR says how the glass is divided. */
export const PAIR = 4, UP = 8, ACROSS = 16, BARS = 32;
/** Glazing bars: a T, one upright, a cross, one upright a third from the left, a grid of small panes, three leaves, an upright with two transoms. */
export const BAR = { tee: 1, one: 2, cross: 3, third: 4, grid: 5, three: 6, ladder: 7 } as const;

/** The house doors, each with a model of its own: its width and height in metres, how much of its height a lit fan takes that is not made of wood, whether its head is round, whether it is all of glass, and how wide its model is. */
export const DOORS = {
  portal: { wide: 2.4, high: 3.05, fan: 0, round: 0.55, glass: false, model: 2.9 }, gate: { wide: 2.3, high: 3.05, fan: 0.32, round: 1, glass: false, model: 2.7 }, oak: { wide: 2.1, high: 3.05, fan: 0, round: 0.6, glass: false, model: 2.1 },
  front: { wide: 1.5, high: 2.8, fan: 0.17, round: 0, glass: false, model: 1.5 }, glass: { wide: 1.55, high: 2.62, fan: 0, round: 0, glass: true, model: 1.55 }, slide: { wide: 2.4, high: 2.62, fan: 0, round: 0, glass: true, model: 2.5 },
} as const;
export type Door = keyof typeof DOORS;

type Four = readonly [number, number, number, number];
type Paint = readonly [string, Stuff];
export interface Recipe {
  /** width of a bay, height of a storey, width and height of a window; height of the ground floor, depth of the reveal, height of the sill, share of lit windows (more than 1: all of them, in the same warm light) */
  form: readonly [number, number, number, number, number, number, number, number];
  /** eight walls as Berlin has them, each a colour and the surface that has it */
  walls: readonly [Paint, Paint, Paint, Paint, Paint, Paint, Paint, Paint];
  /** four ways to build the windows, the first is the one `form` describes: width and height in metres (0: as in `form`; a width below 0: so much less than the bay; a height below 0: the head is so far below the ceiling), height of the sill above the floor (below 0: as in `form`), and the style */
  ways?: readonly [Four, Four, Four, Four];
  /** surfaces of the ground floor, of what stands forward (pilasters, bands, frames), and of the two roofs such a house may have */
  made: readonly [Stuff, Stuff, Stuff, Stuff];
  /** how the front stands forward, in metres: the wall lies so far behind everything else (0: it is flat); half the width of a pilaster between two bays; half the height of a band at every floor; width of the frame around a window */
  relief: Four;
  /** height of what crowns a window (0: nothing); how rich it may be (1: a ledge, 2: gables and arches as well); width of the corner stones; height of a course of stones (0: none) */
  crown: Four;
  /** the cyber note, in shares of the houses: a picture of light over the whole front; light hidden behind ledges and in joints; gates of light around the shop windows (0 to 1 of the shops); machines and cables on the walls */
  cyber: Four;
  /** the three doors such a house may have, and the lamp beside them */
  doors?: readonly [Door, Door, Door];
  lamp?: 'lantern' | 'lamp';
  /** share of the windows of the lower floors that have a box with geraniums */
  flowers?: number;
  /** what stands near the corners of a flat roof, in shares of these places: chimneys, dishes, solar panels, machines that shine; the rest are vents. And what such a roof is covered with, and how many of them are green */
  roof?: Four;
  deck: readonly [Stuff, number];
}

/** In this order the shader finds them, so it is the one of LOOK. */
export const RECIPES: Record<keyof typeof LOOK, Recipe> = {
  // the tenement house of 1890: render and stucco. Ochre, old rose, sage, grey-blue, cream, oxblood, grey that nobody has painted for long, sand
  old: {
    form: [2.7, 3.9, 1.2, 2.25, 4.6, 0.28, 0.75, 0.3],
    walls: [['#d8a94a', 'render'], ['#d58e84', 'worn'], ['#8fb07e', 'render'], ['#7f9fc4', 'rough'], ['#eadbb4', 'render'], ['#b4553f', 'rough'], ['#a39c92', 'bare'], ['#d2b98c', 'worn']],
    // as it is; narrow doors to a balcony under round arches; twins under one flat arch; wide with three leaves
    ways: [[0, 0, -1, BARS * BAR.tee], [1, -0.5, 0.25, ARCH + BARS * BAR.cross], [2, 0, -1, FLAT + PAIR + BARS * BAR.ladder], [1.9, 1.95, 0.9, BARS * BAR.three]],
    made: ['render', 'render', 'tiles', 'slates'], relief: [0.12, 0.27, 0.15, 0.17], crown: [0.34, 2, 0.62, 0], cyber: [0.16, 0.5, 0.4, 0.05],
    doors: ['gate', 'portal', 'front'], lamp: 'lantern', flowers: 0.07, roof: [0.42, 0.2, 0.08, 0.05], deck: ['sheet', 0.12],
  },
  // the bank and the department store: sandstone in yellow, grey and red, shell limestone, travertine, a dark green stone, buff, pale limestone
  stone: {
    form: [3.1, 3.7, 1.55, 2.4, 4.8, 0.4, 0.55, 0.32],
    walls: [['#d6b77c', 'sand'], ['#a9a69c', 'sand'], ['#bd7c5a', 'sand'], ['#c0b6a0', 'ashlar'], ['#e4d2ac', 'travertine'], ['#75857e', 'travertine'], ['#cba26a', 'sand'], ['#e4dfd2', 'ashlar']],
    // as it is; two tall slits between piers that run up the whole front; square holes with a cross; wide ones in dark bands
    ways: [[0, 0, -1, BARS * BAR.tee], [1.9, -0.55, 0.3, PAIR + UP], [1.7, 1.75, 0.95, BARS * BAR.cross], [-0.9, 1.9, 0.9, ACROSS + BARS * BAR.three]],
    made: ['sand', 'sand', 'slates', 'sheet'], relief: [0.14, 0.3, 0.14, 0.15], crown: [0.28, 1, 0, 0.42], cyber: [0.14, 0.5, 0.4, 0.03],
    doors: ['gate', 'portal', 'gate'], lamp: 'lantern', roof: [0.2, 0.14, 0.14, 0.14], deck: ['gravel', 0.2],
  },
  // the factory and the school: red, orange, dark red, yellow, clinker that is nearly violet, red, yellow, brown
  brick: {
    form: [2.5, 3.6, 1.4, 2.1, 4.8, 0.3, 0.7, 0.34],
    walls: [['#ab4631', 'brick'], ['#c76a38', 'brick'], ['#75372b', 'clinker'], ['#d0a652', 'brick'], ['#4d3344', 'clinker'], ['#b8543c', 'brick'], ['#d8b464', 'brick'], ['#8e583e', 'clinker']],
    // under flat arches; the wide windows of a workshop with small panes; slits between piers; twins under a round arch
    ways: [[0, 0, -1, FLAT + BARS * BAR.cross], [-0.5, 2.5, 0.55, FLAT + BARS * BAR.grid], [0.9, -0.3, 0.3, UP + BARS * BAR.ladder], [1.9, 2.3, 0.6, ARCH + PAIR + BARS * BAR.one]],
    made: ['brick', 'brick', 'tiles', 'slates'], relief: [0.12, 0.24, 0.12, 0.11], crown: [0, 0, 0, 0], cyber: [0.16, 0.45, 0.45, 0.06],
    doors: ['front', 'gate', 'oak'], lamp: 'lamp', flowers: 0.04, roof: [0.4, 0.18, 0.12, 0.07], deck: ['gravel', 0.2],
  },
  // slabs of concrete: concrete, washed gravel, brown tiles, white; and renovated: yellow, green, blue and salmon render
  slab: {
    form: [3.4, 3, 2, 1.45, 3.9, 0.16, 0.9, 0.34],
    walls: [['#9b9da0', 'concrete'], ['#baa986', 'gravel'], ['#8e684a', 'render'], ['#cdcfcc', 'gravel'], ['#dfc370', 'rough'], ['#98c492', 'rough'], ['#82a0c0', 'rough'], ['#d99a7c', 'rough']],
    // as it is; a ribbon from end to end; small square holes; wide ones in dark bands
    ways: [[0, 0, -1, BARS * BAR.one], [-0.14, 1.35, 1, BARS * BAR.three], [1.2, 1.3, 1, 0], [2.4, 1.5, 0.85, ACROSS + BARS * BAR.three]],
    made: ['gravel', 'concrete', 'sheet', 'sheet'], relief: [0.06, 0.02, 0.02, 0.07], crown: [0, 0, 0, 0], cyber: [0.25, 0.35, 0.5, 0.07],
    doors: ['glass', 'front', 'glass'], lamp: 'lamp', flowers: 0.02, roof: [0.02, 0.28, 0.2, 0.12], deck: ['gravel', 0.3],
  },
  // what holds the glass: graphite, steel blue, bronze, silver, bottle green, copper, teal, warm grey
  glass: {
    form: [1.5, 3.6, 1.42, 2.95, 4.9, 0.1, 0.32, 0.36],
    walls: [['#555b6b', 'sheet'], ['#4d74a4', 'sheet'], ['#96703f', 'sheet'], ['#9aa1ab', 'sheet'], ['#35584b', 'sheet'], ['#b3612f', 'sheet'], ['#2c6b78', 'sheet'], ['#787068', 'sheet']],
    // as it is; bands of glass and bands of metal; narrow panes between fins; nothing but glass
    ways: [[0, 0, -1, 0], [0, 1.7, 1, 0], [-0.42, -0.12, 0.12, 0], [-0.05, -0.08, 0.08, 0]],
    made: ['sheet', 'sheet', 'sheet', 'sheet'], relief: [0.08, 0.035, 0.05, 0], crown: [0, 0, 0, 0], cyber: [0.4, 0.3, 0.6, 0],
    doors: ['slide', 'slide', 'glass'], roof: [0, 0.1, 0.24, 0.34], deck: ['gravel', 0.3],
  },
  // panels of a curtain wall: graphite, bronze, aluminium, travertine, night blue, petrol, oxide red, concrete
  office: {
    form: [2.7, 3.6, 2.15, 2.5, 4.7, 0.42, 0.5, 0.36],
    walls: [['#50535f', 'sheet'], ['#9a783f', 'sheet'], ['#aab1b6', 'sheet'], ['#d0c09a', 'travertine'], ['#33508a', 'sheet'], ['#36888a', 'sheet'], ['#8a3c30', 'sheet'], ['#8d8982', 'concrete']],
    // as it is; ribbons; strips of glass between piers; square holes
    ways: [[0, 0, -1, BARS * BAR.third], [-0.1, 1.6, 1.1, 0], [1.3, 2.3, 0.6, UP], [1.5, 1.5, 1.1, BARS * BAR.cross]],
    made: ['sheet', 'sheet', 'sheet', 'sheet'], relief: [0.1, 0.05, 0.05, 0.05], crown: [0, 0, 0, 0], cyber: [0.3, 0.35, 0.6, 0.03],
    doors: ['slide', 'glass', 'slide'], lamp: 'lamp', roof: [0, 0.14, 0.24, 0.26], deck: ['gravel', 0.3],
  },
  // the state builds in stone and none of it is loud: sandstone in yellow, limestone, travertine, red sandstone, buff, a grey-green one, dark tuff, and a limestone that is nearly white
  state: {
    form: [3.9, 4.6, 1.6, 3, 5.2, 0.5, 0.8, 0.24],
    walls: [['#cdb07a', 'sand'], ['#a9a79f', 'sand'], ['#ddd0b2', 'travertine'], ['#b0826a', 'sand'], ['#c2a172', 'ashlar'], ['#9aa192', 'sand'], ['#857f78', 'concrete'], ['#e2ded2', 'ashlar']],
    // as it is; twins; tall round arches; tall slits between piers
    ways: [[0, 0, -1, BARS * BAR.tee], [1.9, 0, -1, PAIR + BARS * BAR.ladder], [1.9, -0.6, 0.7, ARCH + BARS * BAR.cross], [1.2, -0.5, 0.5, UP + BARS * BAR.ladder]],
    made: ['sand', 'sand', 'sheet', 'slates'], relief: [0.16, 0.34, 0.14, 0.2], crown: [0.36, 1, 0, 0.45], cyber: [0.14, 0.5, 0, 0],
    doors: ['oak', 'portal', 'gate'], lamp: 'lantern', roof: [0.16, 0.1, 0.26, 0.1], deck: ['sheet', 0.25],
  },
  // plates of pale stone, fibre cement and fair-faced concrete
  modern: {
    form: [3.6, 3.7, 3.05, 2.95, 4.6, 0.35, 0.35, 0.36],
    walls: [['#d9d9d4', 'travertine'], ['#a8acb1', 'render'], ['#8f908c', 'concrete'], ['#d8c9a6', 'travertine'], ['#b9bcbf', 'render'], ['#c9c6bd', 'sand'], ['#9da3aa', 'concrete'], ['#e2dfd6', 'concrete']],
    // as it is; ribbons; two slits from floor to ceiling between piers; square panes
    ways: [[0, 0, -1, BARS * BAR.third], [-0.1, 2.2, 1, 0], [2.4, -0.2, 0.2, PAIR + UP], [2.2, 2.2, 0.8, 0]],
    made: ['concrete', 'concrete', 'sheet', 'sheet'], relief: [0, 0, 0, 0], crown: [0, 0, 0, 0], cyber: [0.3, 0.4, 0, 0.02],
    doors: ['slide', 'glass', 'slide'], lamp: 'lamp', roof: [0, 0.1, 0.34, 0.24], deck: ['gravel', 0.45],
  },
  // sheds and plant: concrete, grey render, zinc sheet, green sheet, bricks, rusty sheet, cream render, blue sheet
  plain: {
    form: [6, 4.5, 2.2, 0.9, 4.2, 0.12, 2.6, 0.12],
    walls: [['#5d6066', 'concrete'], ['#6d6a64', 'bare'], ['#737a82', 'profile'], ['#3f5a4c', 'profile'], ['#7c4a3a', 'brick'], ['#7a4f36', 'profile'], ['#8d856f', 'worn'], ['#48607a', 'profile']],
    made: ['concrete', 'concrete', 'profile', 'tiles'], relief: [0, 0, 0, 0], crown: [0, 0, 0, 0], cyber: [0, 0, 0, 0.05],
    doors: ['front', 'front', 'front'], lamp: 'lamp', roof: [0.05, 0.12, 0.2, 0], deck: ['sheet', 0.1],
  },
  // the memorial, the roofs on posts and the parliament have the four colours they always had, twice
  memorial: {
    form: [9, 9, 0, 0, 9, 0, 0, 0],
    walls: [['#4a4c50', 'concrete'], ['#505257', 'concrete'], ['#45474b', 'concrete'], ['#4d4f53', 'concrete'], ['#4a4c50', 'concrete'], ['#505257', 'concrete'], ['#45474b', 'concrete'], ['#4d4f53', 'concrete']],
    made: ['concrete', 'concrete', 'concrete', 'concrete'], relief: [0, 0, 0, 0], crown: [0, 0, 0, 0], cyber: [0, 0, 0, 0],
    deck: ['concrete', 0],
  },
  canopy: {
    form: [1.5, 3.6, 1.42, 2.95, 4.9, 0.1, 0.32, 0.36],
    walls: [['#3a3f4a', 'sheet'], ['#3a3f4a', 'sheet'], ['#343945', 'sheet'], ['#404552', 'sheet'], ['#3a3f4a', 'sheet'], ['#3a3f4a', 'sheet'], ['#343945', 'sheet'], ['#404552', 'sheet']],
    made: ['sheet', 'sheet', 'sheet', 'sheet'], relief: [0, 0, 0, 0], crown: [0, 0, 0, 0], cyber: [0, 0, 0, 0],
    deck: ['sheet', 0],
  },
  palace: {
    form: [6.2, 8.3, 2.5, 5.4, 6.2, 0.7, 1.4, 5],
    walls: [['#b5a58a', 'sand'], ['#b5a58a', 'sand'], ['#b5a58a', 'sand'], ['#b5a58a', 'sand'], ['#b5a58a', 'sand'], ['#b5a58a', 'sand'], ['#b5a58a', 'sand'], ['#b5a58a', 'sand']],
    made: ['sand', 'sand', 'sheet', 'sheet'], relief: [0, 0, 0, 0], crown: [0, 0, 0, 0.62], cyber: [0, 0, 0, 0],
    deck: ['sheet', 0],
  },
  // the baroque city: render in yellow, old rose, pale green, white, ochre, pink, apricot and grey-blue
  baroque: {
    form: [3.3, 5.3, 1.35, 3.3, 5, 0.32, 0.9, 0.42],
    walls: [['#e2c36c', 'render'], ['#d99a90', 'render'], ['#b9c69a', 'worn'], ['#ece4cf', 'render'], ['#d8a94a', 'worn'], ['#dda3a0', 'render'], ['#e3b888', 'worn'], ['#a9b8c6', 'render']],
    made: ['render', 'render', 'sheet', 'slates'], relief: [0.16, 0.36, 0.16, 0.2], crown: [0.44, 2, 0.8, 0], cyber: [0.1, 0.5, 0, 0],
    doors: ['portal', 'gate', 'oak'], lamp: 'lantern', flowers: 0.03, roof: [0.4, 0, 0.06, 0], deck: ['sheet', 0.1],
  },
  // pale stone, a little yellow or grey, and a red sandstone
  museum: {
    form: [4.8, 7.2, 1.7, 4.4, 6.4, 0.6, 1.5, 0.2],
    walls: [['#e0d3b4', 'sand'], ['#cfc6b2', 'ashlar'], ['#e6dcc2', 'sand'], ['#bdb6a6', 'sand'], ['#d8c496', 'sand'], ['#c9c3b8', 'ashlar'], ['#c08e70', 'sand'], ['#ece6d6', 'sand']],
    made: ['sand', 'sand', 'sheet', 'sheet'], relief: [0.2, 0.45, 0.2, 0.26], crown: [0.5, 2, 0, 0.5], cyber: [0.14, 0.4, 0, 0],
    doors: ['oak', 'portal', 'oak'], lamp: 'lantern', roof: [0.1, 0, 0.2, 0], deck: ['sheet', 0.15],
  },
  church: {
    form: [6, 12, 2, 8.4, 4.6, 0.7, 2.2, 0.6],
    walls: [['#d6cdb8', 'sand'], ['#c4bda9', 'sand'], ['#dfd6c0', 'sand'], ['#b8b0a0', 'sand'], ['#d6cdb8', 'sand'], ['#c4bda9', 'sand'], ['#dfd6c0', 'sand'], ['#b8b0a0', 'sand']],
    made: ['sand', 'sand', 'sheet', 'slates'], relief: [0.2, 0.5, 0.2, 0.26], crown: [0, 0, 0, 0.5], cyber: [0, 0, 0, 0],
    doors: ['oak', 'oak', 'oak'], lamp: 'lantern', deck: ['sheet', 0],
  },
};
/** For each look what its recipe calls `form`. */
export const FORM = Object.values(RECIPES).map((r) => r.form);
