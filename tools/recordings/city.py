"""The city and its people. Every loop is a place that was recorded; the hum of the grid, the displays and the electric cars come from the synthesiser and stay, quieter."""
from lib import *
from combat import current, near

LOOPS = ('wind', 'draught', 'rain', 'leaves', 'roof', 'traffic', 'crowd', 'water', 'crickets', 'vent', 'stall', 'rotor', 'throng', 'factory', 'hall', 'neon', *(f'place/{i}' for i in ('storm', 'night', 'hall', 'plaza', 'studio', 'press', 'lobby')))
BEDS = tuple(i for i in LOOPS if '/' not in i)
PLACES = tuple(i for i in LOOPS if '/' in i)
PACKS = tuple(f'city_{i}' for i in (*BEDS, 'pigeons', 'laughM', 'laughF', 'clock', 'clank')) + tuple(i.replace('/', '_') for i in PLACES)
# What was hardly more than a hum below the range of a phone is heard there now. So that the city does not become noisier by it, these stand further back.
LEVEL = {'traffic': -2, 'factory': -3, 'hall': -3, 'vent': -2, 'neon': -2, 'wind': -5, 'rotor': -3, 'place/night': -2, 'place/lobby': -1, 'place/plaza': -1}
# what hisses needs the high tones, what rolls and hums does not
QUALITY = {**{f'city_{i}': (6, 22050) for i in BEDS}, **{f'city_{i}': (6, 32000) for i in ('rain', 'leaves', 'stall', 'crickets', 'water', 'pigeons', 'laughM', 'laughF', 'clank', 'clock')}, **{i.replace('/', '_'): (6, 32000) for i in PLACES}}


def b(id, *a, **k): return lambda s: bed(id, s, *a, **k)
def two(id, other=None, *a, **k): return lambda s: both(bed(id, s, *a, **k), bed(other, s, *a, **k) if other else bed(id, s, *a, other=True, **k))


def laugh(key, id, at, seconds, k=1.):
    """Somebody is glad about something, a few steps away."""
    return wet(peak(band(pitch(cut(rec(id), at, seconds * k, .05, .18), k), 140, 9000)), 'street', .1, seconds + .1)[:, :1]


def flock(key, v, r):
    """One after the other they leave the ground: the same few wings, each bird with a beat of its own."""
    wing = [take(153277, .45, .5, None, 1.1, 250), take(240476, .16, .45, None, 1., 300, None, True), take(330963, .729, .3, .3, 1.1, 250), take(120107, 1.44, .5, None, 1.3, 250, None, True), take(120107, 2.95, .5, None, 1.4, 250, None, True)]
    return mix(1.15, *[(pitch(wing[(i + 2 * v) % 5], .85 + .4 * r.random()), .02 + .08 * i + .05 * r.random(), .5 + .4 * r.random()) for i in range(8)], (peak(synth(key)), 0, .35))[:, :1]


def tuned(id, at, seconds, hz):
    """A bell, brought to the nearest octave of a note."""
    x = take(id, at, seconds, None, out=1.); w = np.abs(np.fft.rfft(x[:, 0] * np.hanning(len(x)))); f = np.fft.rfftfreq(len(x), 1 / R); top = f[np.argmax(np.where((f > 90) & (f < 1500), w, 0))]
    return pitch(x, 2 ** -(np.log2(top / hz) - round(np.log2(top / hz))))


SOUNDS = {
    'wind': lambda k, v, r: scene(k, 2, .3, (b(422859, flat=False), 1), (b(420323, lo=60), .45), (b(411846, lo=350, hi=7000), .3)),
    'draught': lambda k, v, r: scene(k, 2, .4, (b(407010, lo=200, flat=False), .7), (b(422866, .95, flat=False), .2), (b(422859, lo=200), .6), room=('hall', .2)),
    'rain': lambda k, v, r: scene(k, 2, .3, (b(416961), 1), (b(380153, lo=400), .45), (b(398742, lo=300), .25)),
    'leaves': lambda k, v, r: scene(k, 2, .3, (b(382582, hi=5000), 1), (b(368453, lo=900, hi=7000), .25)),
    'roof': lambda k, v, r: scene(k, 2, .2, (b(415236), .7), (b(397409), .8), (b(73260), .4)),
    'traffic': lambda k, v, r: scene(k, 2, .4, (b(319184), 1), (b(344573), .5), (b(337635, hi=1500), .4)),
    'crowd': lambda k, v, r: scene(k, 2, .12, (b(267251), .9), (b(244947), .6), (b(260123, clean=True), .35)),
    'water': lambda k, v, r: scene(k, 2, .45, (b(420554, clean=True, hi=4000), .5), (b(411843, lo=120), .9), (b(394304, .8, None, 2500), .12)),
    'crickets': lambda k, v, r: scene(k, 2, .3, (b(134772, at=4), .9), (b(220281, lo=300), .28)),
    'neon': lambda k, v, r: scene(k, 2, .7, (b(434344, clean=False, lo=80), .35), (b(394731, lo=90), .5)),
    'vent': lambda k, v, r: scene(k, 3, .25, (b(330265, lo=50), .8), (b(372548, lo=50), .6)),
    'stall': lambda k, v, r: scene(k, 3, .15, (b(417995, hi=6500), .35), (b(232696, lo=250, hi=7500), .9), (b(137258, lo=300, hi=8000), .3)),
    'rotor': lambda k, v, r: scene(k, 2, .4, (b(416418, .85, 120, 6000, at=8.2), 1)),
    'throng': lambda k, v, r: scene(k, 2, .3, (b(199340, lo=120, hi=2500), .8), (b(174229, .95, 120, 1600), .7), (b(244947, .92, 120, 1800), .5), room=('hall', .3)),
    'factory': lambda k, v, r: scene(k, 2, .55, (b(423448, hi=3000), .7), (b(394731, .7, 40, 900), .4), (b(395042, .8, 90, 2500, flat=False), .35), room=('hall', .3)),
    'hall': lambda k, v, r: scene(k, 2, .3, (b(363732), .9), (b(363735), .6), (b(406448), .4)),
    'pigeons': flock,
    'laughM': lambda k, v, r: laugh(k, *[(203719, .2, 1.25), (389640, 4.68, 1.35)][v]),
    'laughF': lambda k, v, r: laugh(k, *[(433921, .68, 1.3, .96), (93775, .3, 1.25)][v]),
    'clock': lambda k, v, r: mix(6.6, (peak(synth(k)), 0, .6), (tuned(402382, [3.8, 10.69][v], 2.9, 146.83), 3.55, .7))[:, :1],
    'clank': lambda k, v, r: wet(mix(2.3 if v < 2 else 2.9, (take(164561, .245, .8, .9, [.75, 1, .55][v]), [.03, .03, .7][v], .6), (take(401041, [3.562, .236, 3.562][v], .9, .9, [1.3, 1.6, 1.1][v]), [.03, .03, .7][v], .6), (peak(synth(k)), 0, .45)), 'space', .35, 2.3 if v < 2 else 2.95)[:, :1],

    'place/storm': lambda k, v, r: scene(k, 2, .35, (two(382582, 241195), .9), (two(320063, 380153), .6), (b(414064, flat=False, at=0), .45)),
    'place/night': lambda k, v, r: scene(k, 2, .55, (two(344573), .8), (two(337635, 154858), .5), (b(398820, lo=35), .25)),
    'place/hall': lambda k, v, r: scene(k, 2, .3, (two(267251, 267250), .7), (two(69307, 17123), .45), (b(260123, clean=True), .4), room=('hall', .25)),
    'place/plaza': lambda k, v, r: scene(k, 2, .4, (two(199340, 274349), .6), (two(244947), .5), (two(319184, 378258), .5)),
    'place/studio': lambda k, v, r: scene(k, 2, .55, (two(406448, 350288), .8), (two(413566), .3), (b(390833, flat=False, clean=True), .3), (b(260121, .95, 150, 1600, clean=True), .3)),
    'place/press': lambda k, v, r: scene(k, 2, .35, (two(69307, 17123), .8), (two(260123, 260122, clean=True), .5)),
    'place/lobby': lambda k, v, r: scene(k, 2, .5, (two(363735, 363732), .7), (two(260122, 260121, hi=2500, clean=True), .35), (b(388579, flat=False, hi=4000, clean=True), .3), room=('hall', .2)),
}
