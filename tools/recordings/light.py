"""Fireworks over the city. What sounds when the light wakes up, something is repaired or people cheer (buff, combo, uiStart, teleport, ooh) lies in `combat` and `interface`."""
from lib import *
from combat import near

PACKS = ('city_boom', 'city_crackle')
QUALITY = {'city_boom': (5, 32000), 'city_crackle': (5, 44100)}
# the strike, a second one behind it, and how far away it is
BURSTS = [((198352, .17), (422079, .0)), ((198335, .05), (394174, .008)), ((198331, .17), (212678, .0))]


def burst(key, v, r):
    (a, s), (c, t) = BURSTS[v]; near_, far = take(a, s, 2.2, 1.6, near(r, .05), 30, None, tight=True), take(c, t, 2.2, 1.6, near(r, .05) * .9, 30, None, tight=True)
    return wet(mix(2.3, (near_, 0, .7), (far, .004, .6), (take(240838, 10.64, 2.2, 1.8, .9, 60, 5000), .03, .16), (peak(synth(key)), 0, .3)), 'street', .22, 2.35)[:, :1]


SOUNDS = {
    'boom': burst,
    'crackle': lambda k, v, r: mix(1.75, (take(349828, .5, 1.7, 1.3, lo=900), 0, .6), (take(349804, 3.94, 1.4, 1.2, 1.1, 1200), .06, .35), (peak(synth(k)), 0, .35))[:, :1],
}
