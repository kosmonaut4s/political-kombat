"""Fireworks over the city. What sounds when the light wakes up, something is repaired or people cheer (buff, combo, uiStart, teleport, ooh) lies in `combat` and `interface`."""
from lib import *
from combat import SPLASH, current, near, of
from city import b

PACKS = ('city_boom', 'city_crackle', 'city_glide', 'city_cobble', 'city_plate', 'city_turf', 'city_fountain')
LOOPS = ('glide', 'fountain')
# on old stones as loud as between a dry and a wet step
LEVEL = {'cobble': 1.5, 'plate': -1.5, 'turf': -1}
QUALITY = {'city_boom': (5, 32000), 'city_crackle': (5, 44100), 'city_glide': (6, 32000), 'city_cobble': (5, 32000), 'city_plate': (5, 32000), 'city_turf': (5, 32000), 'city_fountain': (6, 32000)}
# the strike, a second one behind it, and how far away it is
BURSTS = [((198352, .17), (422079, .0)), ((198335, .05), (394174, .008)), ((198331, .17), (212678, .0))]


# below the own feet: a boot on stone slabs, heel and tread, and a shoe on a floor of steel; stairs of steel ring on after it
HEELS = [(273117, 4.437), (273109, 10.961), (273110, .976), (273117, 9.502), (273109, 14.21), (273110, 8.917)]
TREADS = [(273109, 12.589), (273110, 9.725), (273117, 2.3), (273110, 8.113), (273109, 7.33), (273117, 12.034)]
STEEL = [(421134, .018), (392303, 1.147), (421147, .068), (392303, 1.701), (421134, .018), (421147, .068)]
RING = [(258140, .524), (258140, 1.93)]
# a shoe on a wet lawn, each step with the squelch behind it, and bare feet that run through wet blades
LAWN = [(48248, .105), (48248, .588), (48248, 1.043), (48248, 1.533), (48248, 2.005), (48248, 3.6)]
BLADES = [(127955, .31), (127955, .46), (127955, .6), (127955, .88), (127955, 1.18), (127955, 1.325)]


def cobble(key, v, r):
    return mix(.27, (of(HEELS, v, .16, .14, near(r, .06) * .92, 70, 7000), 0, .9), (of(TREADS, v, .14, .1, near(r, .08) * 1.12, 160, 9000), .052 + .022 * r.random(), .6), (of(SPLASH, v, .2, .18, near(r) * 1.1, 900, None, True), .03, .5), (current(key, 1500), 0, .12))[:, :1]


def plate(key, v, r):
    k = .94 + .025 * v; return mix(.5, (of(STEEL, v, .2, .18, near(r), 60, 6000), 0, .6), (of(RING, v, .45, .4, k, 150, 5000, True), .002, .7), (of(HEELS, v, .08, .06, k * 1.2, 500, 9000), 0, .3), (current(key, 700), 0, .14))[:, :1]


def turf(key, v, r):
    return mix(.4, (of(LAWN, v, .38, .34, near(r, .06) * .94, 70, 5200), 0, .9), (of(BLADES, v, .2, .18, near(r, .08), 500, 8000), .012, .4), (current(key, 400, 6000), 0, .14))[:, :1]


def burst(key, v, r):
    (a, s), (c, t) = BURSTS[v]; near_, far = take(a, s, 2.2, 1.6, near(r, .05), 30, None, tight=True), take(c, t, 2.2, 1.6, near(r, .05) * .9, 30, None, tight=True)
    return wet(mix(2.3, (near_, 0, .7), (far, .004, .6), (take(240838, 10.64, 2.2, 1.8, .9, 60, 5000), .03, .16), (peak(synth(key)), 0, .3)), 'street', .22, 2.35)[:, :1]


SOUNDS = {
    'cobble': cobble, 'plate': plate, 'turf': turf,
    # the body of a large fountain, the jets of a small one and what bubbles in its basin
    'fountain': lambda k, v, r: scene(k, 2, .15, (b(387955, lo=120), .8), (b(193784, lo=200), .55), (b(276279, lo=180, hi=7000), .35)),
    # the hum of a cabinet in the street and a welder far behind it, and the note of the synthesiser that carries both
    'glide': lambda k, v, r: scene(k, 1, .8, (b(394731, 1.5, 90, 4000), .5), (b(434344, 2, 200, 6000, clean=False), .3), (b(396240, 1.2, 2500, 9000), .22)),
    'boom': burst,
    'crackle': lambda k, v, r: mix(1.75, (take(349828, .5, 1.7, 1.3, lo=900), 0, .6), (take(349804, 3.94, 1.4, 1.2, 1.1, 1200), .06, .35), (peak(synth(k)), 0, .35))[:, :1],
}
