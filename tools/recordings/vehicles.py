"""Vehicles, the railway, drones and robots. Tyres, rails, doors, brakes and hulls are recorded; what drives them is electric and comes from the synthesiser, so it stays on top."""
from lib import *
from combat import current, follow, near, of
from city import b, tuned

LOOPS = ('moto', 'bike', 'scooter', 'tyres', 'taxi', 'rails', 'boat', 'patrol', 'metro', 'steps', 'whine', 'drone', 'swarm', 'brush', 'servo')
PACKS = tuple(f'city_{i}' for i in (*LOOPS, 'start', 'brake', 'car', 'bus', 'flyer', 'sbahn', 'tram', 'doors', 'horn', 'squeal', 'snap'))
# the player sits on these for minutes: what a phone hears of them more than before is taken back
LEVEL = {'rails': -2, 'metro': -2, 'moto': -2, 'steps': -3, 'bike': -5, 'scooter': -4}
QUALITY = {**{f'city_{i}': (6, 22050) for i in LOOPS}, **{f'city_{i}': (6, 32000) for i in ('bike', 'tyres', 'boat', 'patrol', 'start', 'brake', 'car', 'bus', 'flyer', 'sbahn', 'tram', 'doors', 'horn', 'squeal', 'snap', 'drone', 'swarm', 'brush')}}


def passes(key, *parts, tone=.3, much=.85):
    """Something comes, passes and goes. Each part (id, second of the recording when it is nearest, pitch, gain, lowest, highest) is laid so that it is nearest when the old sound was,
    because the world times it by that, and it comes and goes as quickly."""
    o = synth(key); e = envelope(o, 20); top = int(np.argmax(np.convolve(e, np.ones(9) / 9, 'same'))) * .02; y = np.zeros((len(o), 1), 'f4')
    for id, at, k, gain, lo, hi in parts:
        x = band(pitch(rec(id), k), lo, hi); i = int((at / k - top) * R); x = x[max(0, i):max(0, i) + len(o) - max(0, -i)]; x = np.pad(x, ((max(0, -i), max(0, len(o) - len(x) - max(0, -i))), (0, 0)))[:len(o)]
        y += gain * loud(x, -23, lufs)
    y = loud(follow(y, o, much), -23, lufs) + tone * loud(o, -23, lufs); n = int(.25 * R); y[:n] *= np.linspace(0, 1, n, dtype='f4')[:, None] ** 2; y[-n:] *= np.linspace(1, 0, n, dtype='f4')[:, None] ** 2
    return y


CARS = [[(3179, 4.6, 1.15, 1, 45, None)], [(3180, 6.1, 1.05, 1, 45, None)], [(3181, 3.15, 1.1, 1, 45, None)], [(17926, 1.75, 1, 1, 45, None), (396488, 1.5, 1, .3, 500, None)], [(207118, 1.6, 1, .8, 45, None), (396488, 6, 1.05, .5, 400, None)]]
BUSES = [[(138247, 11.4, 1, .8, 50, None), (336648, 22.5, 1, .6, 45, 4000), (3183, .6, .8, .35, 60, 5000)], [(336648, 15.6, 1, .8, 45, None), (3183, 19.1, .8, .5, 60, 5000)]]
FLYERS = [[(154926, 2.9, 1.15, .7, 90, None), (416418, 1.4, .8, .5, 200, None)], [(161579, 5.2, 1.4, .6, 90, None), (416418, 9, .7, .5, 200, None)], [(154926, 3.6, 1.3, .6, 90, None), (416418, 10.5, .9, .5, 200, None)]]
# a drone in the air, heard from a pole below it; what the recorder itself sings at 600 Hz is taken out
def hover(k, at): return lambda s: bell(b('z4993744', k, 110, 11000, at=at)(s), 600 * k, -20, .04)
# the handle of a car door, a belt that is opened, one that is closed, and a ratchet
LOCKS = [(50697, .06), (379037, 1.66), (418199, .359), (386206, .212)]
SQUEALS = [[(417658, 1.55, 1, 1, 300, None)], [(417657, 6.2, 1, 1, 300, None)]]

SOUNDS = {
    'moto': lambda k, v, r: scene(k, 3, .45, (b(432304, 1.2, 50), .7), (lambda s: loud(band(drive(loud(b(432304, 1.2, 90)(s), -12), 2.5), 250, 4500), -23), .5)),
    'bike': lambda k, v, r: scene(k, 3, .3, (b(426732, hi=6000, at=7), .35), (b(378899, lo=90, hi=3500, at=9), .9)),
    'scooter': lambda k, v, r: scene(k, 4, .8, (b(378899, .85, 80, 1800), .5)),
    'tyres': lambda k, v, r: scene(k, 3, .2, (b(396489, lo=60), 1)),
    'taxi': lambda k, v, r: scene(k, 3, .7, (b(161579, 1, 60, 3000, at=3), .6), (b(416418, .7, 120, 5000), .4)),
    'rails': lambda k, v, r: scene(k, 3, .3, (b(340457, lo=35, at=7.2), 1)),
    'boat': lambda k, v, r: scene(k, 3, .3, (b(253606, lo=40), .7), (b(420482, lo=120), .7)),
    'patrol': lambda k, v, r: scene(k, 3, .5, (b(55025, lo=40), .5), (b(253606, 1.15, 40), .5), (b(420482, lo=150), .6)),
    'metro': lambda k, v, r: scene(k, 3, .3, (b(363737, lo=35, at=8), .8), (b(341264, lo=60), .5)),
    'steps': lambda k, v, r: scene(k, 3, .6, (b(423448, 1.1, 50, 3500), .7), (b(372548, lo=60), .4)),
    'whine': lambda k, v, r: scene(k, 3, .8, (b(363737, lo=60, at=12), .55)),
    'start': lambda k, v, r: mix(.95, (follow(cut(band(rec(340717), 60), .24, .95, .01, .2), synth(k)), 0, .5), (peak(synth(k)), 0, .7))[:, :1],
    'brake': lambda k, v, r: mix(.72, (cut(band(rec(267904), 250, 8000), [.03, 6.68][v], .7, .01, .2), 0, .6), (take(173007, .1, .5, None, lo=200), 0, .25), (peak(synth(k)), 0, .25))[:, :1],
    'car': lambda k, v, r: passes(k, *CARS[v], tone=.3),
    'bus': lambda k, v, r: passes(k, *BUSES[v], tone=.35),
    'flyer': lambda k, v, r: passes(k, *FLYERS[v], tone=.7),
    'sbahn': lambda k, v, r: passes(k, (380685, 6.2, 1, 1, 40, None), (380681, 6.4, .97, .4, 40, None), tone=.3, much=.7),
    'squeal': lambda k, v, r: passes(k, *SQUEALS[v], tone=.25),
    'drone': lambda k, v, r: scene(k, 3, .32, (hover(1, 4), 1)),
    # the same drone four times, each smaller than the one before: nobody hears one of them any more
    'swarm': lambda k, v, r: scene(k, 2, .5, (hover(1.45, 2), .6), (hover(1.8, 22), .6), (hover(2.25, 34), .5), (hover(2.7, 8), .4)),
    'brush': lambda k, v, r: scene(k, 2, .4, (b('c120080006', 1.12, 380, 11000, at=.5), 1)),
    'servo': lambda k, v, r: scene(k, 3, .55, (b(50890, .95, 130, 8000, at=.5), .8)),
    'snap': lambda k, v, r: mix(.2, (of(LOCKS, v, .18, .14, near(r, .05), 300, None), 0, .7), (take(50697, .06, .16, .12, .72, 70, 900), .003, .5), (current(k, 900), 0, .3))[:, :1],
    # two strokes on a gong under the floor
    'tram': lambda k, v, r: mix(1.5, (tuned(402382, 3.8, .9, 1174.66 * .5), 0, .5), (tuned(402382, 10.69, 1.1, 1174.66 * .5), .25, .55), (peak(synth(k)), 0, .5))[:, :1],
    'doors': lambda k, v, r: wet(mix(1.9, (take(379368, .08, .35, None, [1, .85][v], 300), 0, .45), (cut(band(rec(418494), 90), [1.28, 1.2][v], 1.55, .05, .3), .04, .6), (take(146207, [.19, .56][v], .5, None, lo=60), 1.28, .4), (peak(synth(k)), 0, .35)), 'room', .12, 1.9)[:, :1],
    'horn': lambda k, v, r: wet(mix(1.6, (cut(band(rec(433578), 180), 0, .13, .003, .05), 0, .7), (follow(longer(band(rec(431841), 120)[int(5.3 * R):int(7 * R)], 1.1), synth(k)[int(.3 * R):]), .3, .7), (cut(band(rec(433578), 180), 0, .5, .003, .2), .3, .5), (peak(synth(k)), 0, .25)), 'street', .2, 1.9)[:, :1],
}
