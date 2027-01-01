"""The fight. At the heart of every sound is something that really struck, fell or rustled; over it lies a thin layer of current and glass from the synthesiser."""
from lib import *

PACKS = ('fight', 'special')

# the ground: one shoe on dry stone, on wet stone, and in a large room
STONE = [(422756, .052), (219673, 4.39), (422762, .05), (219673, 6.31), (422756, .532), (219673, 3.95)]
WET = [(404472, .89), (404472, 2.05), (404472, 2.51), (404472, 3.76), (404472, 5.24), (404472, 5.83)]
SPLASH = [(249911, 6.59), (249911, 5.27), (249911, 5.93)]
INDOORS = [(209661, 4.48), (209661, 5.03), (209661, 1.05), (209661, 3.9), (209661, 2.21)]
# single strikes inside the recordings: number, seconds
SLAP = [(326954, 11.821), (395357, .087), (326954, 15.578), (326954, 4.091), (326954, 17.202), (395356, .062), (326954, 10.277), (326954, 14.606), (326954, 18.45), (326954, 19.818), (326954, 9.515)]
FIST = [(413292, .58), (413292, 4.877), (413292, 8.345), (413292, 10.824), (413292, 13.178)]
THUMP = [(369084, .08), (369104, .03), (348243, .01), (369120, .01), (401198, 1.992), (401198, 5.686), (401126, 1.856), (401198, 9.398), (401126, 5.29)]
DEEP = [(400997, 6.042), (400997, 8.802), (400997, 11.078)]
FALL = [(346692, .488), (346695, .638), (346694, .558), (346693, .85)]
CLOTH = [(208689, 3.181), (60381, 2.619), (208689, 8.066), (60381, 3.251), (208689, 11.677), (208689, 15.618), (208689, 11.338), (330963, .729), (208689, 12.598), (60381, 6.351)]
CRACK = [(403642, .11), (403645, .11), (403644, .05), (403644, .15), (164472, .16)]
CLASH = [(340523, 2.078), (340523, 5.687), (340523, 3.902), (340523, 7.414), (340523, .215)]
IRON = [(400866, 5.268), (400866, 3.5), (400866, 1.723), (400866, 7.13)]
GLASS = [(203372, .005), (203373, .0), (203368, .01)]
SPARK = [(396240, .78), (396240, 1.66), (396240, 1.06), (171378, 6.73), (171378, 3.75)]
RUSH = [(60007, 0), (60013, 0), (60002, 0), (395341, 0), (395336, 0)]
FLICK = [(395368, 0), (395352, 0), (395339, 0), (395353, 0), (395342, 0)]


def of(pool, v, *a, **k): return take(*pool[v % len(pool)], *a, **k, tight=pool in (THUMP, FALL, DEEP, WET))
def near(r, by=.05): return 1 + by * (2 * r.random() - 1)
def current(key, lo=2200, hi=None): return peak(band(synth(key), lo, hi, 4))


def blow(key, v, r, seconds, slap, thump, deep=1., cloth=.25, crack=0., fist=.3, air=.22, room=('room', .12)):
    """Skin, body, cloth. `deep` above 1: a heavier body."""
    k = near(r)
    return wet(mix(seconds, (of(SLAP, v, .2, .16, k / deep ** .5, 220, 7500), 0, slap), (of(FIST, v, .08, .06, k, 900), 0, fist),
                   (of(THUMP, v + int(deep * 2), .5, .22 * deep, k * 1.25 / deep, None, 1400 / deep), 0, thump), (of(CLOTH, v, .22, .2, near(r), 300, 6500), .004, cloth, .3 - .6 * r.random()),
                   (of(CRACK, v, .14, .12, .8 * k, 700, 6000) if crack else None, .006, crack), (current(key), 0, air)), *room, seconds)


SOUNDS = {
    'hitLight': lambda k, v, r: blow(k, v, r, .26, .8, .5),
    'hitKick': lambda k, v, r: blow(k, v + 2, r, .3, .6, .8, 1.15, .4, fist=.15),
    'hitHeavy': lambda k, v, r: mix(.72, (blow(k, v + 1, r, .72, .75, .95, 1.5, .3, .16, .25, .2, ('street', .16)), 0, 1), (of(FALL, v, .5, .4, .9), .004, .45), (current(k, None, 90), 0, .4)),
    'hitKickHeavy': lambda k, v, r: mix(.76, (blow(k, v + 4, r, .76, .6, 1, 1.7, .5, .1, .12, .18, ('street', .18)), 0, 1), (of(FALL, v + 2, .5, .4, .8), .006, .5), (current(k, None, 90), 0, .4)),
    'hitCrush': lambda k, v, r: mix(1.1, (blow(k, v, r, 1.1, .8, 1, 1.9, .3, .34, .25, .3, ('hall', .2)), 0, 1), (take(54850, [1.495, .19, 2.923][v], .4, .3, .8, None, 3500), .002, .5), (of(GLASS, v, .5, .4, .8, 2500), .02, .1, .4), (current(k, None, 90), 0, .5)),
    'block': lambda k, v, r: wet(mix(.2, (take(321810, .1, .16, .14, near(r), 90, 5000, True), 0, .8), (of(SLAP, v + 3, .1, .08, .7 * near(r), 200, 2600), 0, .5), (of(THUMP, v, .2, .12, 1.5, 120, 900), 0, .5), (of(CLOTH, v + 2, .18, .16, near(r), 400, 6000), .003, .4), (current(k), 0, .15)), 'room', .12, .22),
    'blockHeavy': lambda k, v, r: wet(mix(.6, (take(133282, .09, .3, .25, .9 * near(r), 60, 3000), 0, .7), (of(SLAP, v + 7, .16, .12, .6, 200, 2400), 0, .5), (of(THUMP, v + 4, .4, .25, 1, None, 800), 0, .8), (of(CLOTH, v + 5, .22, .2, 1, 300, 6000), .004, .4), (of(IRON, v, .5, .35, 1.3, 250, 4000), .002, .16), (current(k, 1500), 0, .25)), 'street', .16, .6),
    'parry': lambda k, v, r: wet(mix(.95, (of(CLASH, v, .5, .4, 1.06 ** v, 900), 0, .5), (take(66876, .05, .28, .3, .6, 800), .004, .35, .2), (of(SLAP, v + 1, .1, .08, 1.1, 400, 6000), 0, .45), (of(FLICK, v, .2, None, 1.2, 500), .01, .3), (current(k, 900), 0, .5)), 'hall', .12, 1.05),
    'counter': lambda k, v, r: mix(.9, (blow(k, v + 5, r, .9, .8, .8, 1.2, .3, .2, .4, .0, ('hall', .16)), 0, 1), (of(CLASH, v + 2, .4, .3, .8, 1200), 0, .3, -.3), (of(SPARK, v, .2, .18, 1, 1500), .01, .35, .3), (current(k, 1100), 0, .5)),
    'armor': lambda k, v, r: wet(mix(.7, (take(54850, [4.348, .19, 1.495][v], .35, .28, .85, None, 4000), 0, .6), (take(340533, [3.53, 2.568, 4.898][v], .35, .3, .8, 150), .002, .4), (of(THUMP, v + 3, .4, .25, .9, None, 700), 0, .7), (current(k, 1500), 0, .25)), 'street', .16, .75),
    'tech': lambda k, v, r: wet(mix(.3, (of(CLOTH, v, .2, .2, 1.1, 300), 0, .8, -.3), (of(CLOTH, v + 3, .2, .2, 1.2, 300), .07, .6, .3), (of(SLAP, v + 9, .12, .1, .9, 300, 6000), .012, .5), (take(398412, .002, .3, .3, 1.3, 1500), .03, .16), (current(k, 1200), 0, .35)), 'room', .12, .34),
    'grab': lambda k, v, r: wet(mix(.26, (take(396429, .63, .24, .22, near(r), 200) if v == 1 else of(CLOTH, v, .24, .22, near(r), 200), 0, .9), (of(SLAP, v + 8, .1, .08, .7, 200, 2500), .008, .5), (take(381656, 6.634, .1, .1, near(r), 500), .03, .35, .4), (current(k), 0, .2)), 'room', .1, .28),
    'fall': lambda k, v, r: wet(mix(.5, (take(187136, .369, .3, .25, [1, .9, 1.08, .84][v], 60, 6000), 0, .8), (of(FALL, v, .4, .3, near(r)), 0, .7), (of(CLOTH, v + 1, .3, .28, .9, 250), .01, .4, .3), (take(187136, .684, .2, .2, near(r), 80, 5000), .12 + .03 * v, .3, -.3), (current(k), 0, .1)), 'street', .12, .52),
    'knockdown': lambda k, v, r: wet(mix(.9, (take(187136, .369, .4, .35, [.8, .7, .75][v], 50, 5000), 0, .8), (of(DEEP, v, .6, .5, 1.1), 0, .8), (of(FALL, v + 1, .5, .4, .8), .01, .6), (of(CLOTH, v + 4, .4, .4, .8, 250), .02, .4, -.3), (take(187136, .684, .25, .25, .8, 60, 4500), .2 + .04 * v, .35, .3), (current(k), 0, .12), (current(k, None, 80), 0, .3)), 'street', .2, .95),
    'whiffLight': lambda k, v, r: mix(.26, (sweep(FLICK[v][0], .06, .24, 1.3, 400), 0, .9, -.3), (sweep(FLICK[(v + 2) % 5][0], .08, .24, 1.6, 900), 0, .35, .4), (of(CLOTH, v, .14, .14, 1.3, 1200), .02, .1), (current(k, 2500), 0, .3)),
    'whiffHeavy': lambda k, v, r: mix(.44, (sweep([60002, 60007, 60013, 60028][v], .14, .42, .95 * near(r), 120, None, [None, None, None, .61][v], .3), 0, 1, -.25), (sweep(FLICK[v][0], .17, .42, .8, 300), 0, .4, .4), (sweep(208689, .15, .4, 1, 900, 7000, CLOTH[2 * (v % 3)][1], .2), 0, .14), (current(k, 2000), 0, .25)),
    'whiffKick': lambda k, v, r: mix(.4, (sweep([395341, 60013, 395336, 60007][v], .13, .38, .85 * near(r), 120), 0, 1, .25), (sweep([381954, 330963][v % 2], .14, .36, [1.1, .9][v % 2], 250, None, [2.64, .729, 5.07, 1.14][v], .1), 0, .3, -.3), (current(k, 2000), 0, .22)),
    'jump': lambda k, v, r: mix(.36, (take(219673, [3.95, 4.39, 6.31][v], .14, .12, 1.1, 150, 5000, True), 0, .45), (sweep(FLICK[v][0], .12, .34, .8, 200), 0, .7), (of(CLOTH, v + 2, .22, .25, 1.1, 300), .03, .4), (current(k, 2000), 0, .2)),
    'land': lambda k, v, r: mix(.16, (take(219673, [3.42, 4.39, 5.32, 6.31][v], .15, .12, near(r), 60, 6000, True), 0, .8), (of(THUMP, v, .15, .1, 1.5, 70, 500), 0, .5), (of(CLOTH, v, .12, .12, 1.1, 800), .01, .12))[:, :1],
    'stepStone': lambda k, v, r: mix(.18, (of(STONE, v, .16, .14, near(r, .04), 70, 7000, True), 0, .9), (take(219673, 5.32, .14, .12, near(r), 200, 5000, True), .012, .2), (current(k, 1500), 0, .08))[:, :1],
    'stepWet': lambda k, v, r: mix(.2, (of(WET, v, .18, .16, near(r, .04), 90, 9000, True), 0, .8), (of(STONE, v, .12, .1, near(r), 150, 5000, True), 0, .4), (of(SPLASH, v, .18, .18, near(r), 700, None, True), .004, .5))[:, :1],
    'stepHall': lambda k, v, r: wet(mix(.3, (of(INDOORS, v, .2, .18, near(r, .04), 80, 8000, True), 0, .8), (of(STONE, v + 2, .12, .1, near(r), 80, 5000, True), 0, .5)), 'hall', .28, .42)[:, :1],
    'dodge': lambda k, v, r: mix(.38, (sweep([395352, 395353, 395368][v], .08, .34, 1.1, 300), 0, .9, -.4 + .4 * v), (of(CLOTH, v + 4, .25, .25, 1.15, 400), .01, .45), (take(208689, [15.618, 12.598, 3.34][v], .25, .25, 1.3, 1200), .06, .2, .3), (current(k, 1800), 0, .5)),
    'ko': lambda k, v, r: wet(mix(2.9, (blow(k, v, r, 1.2, .8, 1, 2, .3, .3, .25, 0, ('space', .3)), 0, 1), (of(DEEP, v, .9, .8, .8), 0, .9), (of(IRON, v, 1.2, 1, .7, None, 2500), 0, .35), (peak(synth(k)), 0, .75), (take(375531, .1, 2.6, 4, 1), .01, .25)), 'space', .14, 2.95),
    'hitEnergy': lambda k, v, r: mix(.72, (blow(k, v + 3, r, .72, .6, .8, 1.3, .2, 0, .2, 0, ('hall', .16)), 0, .8), (of(SPARK, v, .35, .3, 1, 300), 0, .5, -.3), (of(SPARK, v + 2, .25, .22, 1.2, 1500), .05, .3, .4), (current(k, 500), 0, .6)),
    'hitFire': lambda k, v, r: mix(.66, (blow(k, v + 6, r, .66, .5, .8, 1.3, .2, 0, .1, 0, ('street', .14)), 0, .8), (take([386379, 386385][v % 2], .01, .6, .6, [1, 1.1, .9, 1][v]), 0, .8), (take(234856, [9.85, 8.82, 11.33, 9.85][v], .5, .5, 1, 800), .03, .22, .3), (current(k, 1200), 0, .3)),
    'hitWind': lambda k, v, r: mix(.75, (blow(k, v, r, .7, .4, .6, 1.2, .3, 0, .1, 0, ('hall', .14)), 0, .55), (sweep([60028, 60021, 60007, 60002][v], .05, .7, [.8, .8, .7, .7][v], 90, None, [.61, .63, .2, .2][v], .25), 0, .9, .2), (sweep(381954, .09, .6, .9, 200, None, [2.64, 5.07, 4.59, 2.64][v], .3), 0, .3, -.4), (current(k, 1200), 0, .35)),
    'hitShock': lambda k, v, r: mix(.5, (blow(k, v + 2, r, .5, .5, .7, 1.2, .2, 0, .2, 0), 0, .7), (of(SPARK, v, .3, .25, .9, 200), 0, .8, -.2), (of(SPARK, v + 1, .2, .2, 1.1, 800), .07, .5, .3), (take(171378, 22.33, .3, .25, 1, 100), .0, .35), (current(k, 700), 0, .4)),
    'hitMetal': lambda k, v, r: mix(.85, (blow(k, v + 1, r, .7, .6, .8, 1.4, .2, 0, .2, 0, ('hall', .14)), 0, .75), (of(IRON, v, .7, .6, 1.1 * near(r), 120), 0, .75), (take(340496, [3.434, 7.53, .528, 6.554][v], .5, .5, .8, 400), .001, .3, .3), (current(k, 1500), 0, .25)),
    'special': lambda k, v, r: mix(.4, (sweep([395336, 60007][v], .18, .38, .8, 120, fall=.25), 0, .8), (take(262510, 7.13, .2, .2, 1.2, 300), .0, .25), (sweep(396240, .2, .36, 1, 1500, None, .78, .1), 0, .25, .3), (peak(synth(k)), 0, .6)),
    'ultimate': lambda k, v, r: wet(mix(3., (peak(synth(k)), 0, .8), (sweep(60002, .5, 1.1, .5, 80), .73, .5), (of(DEEP, 0, 1, .9, .8), 1.23, .9), (take(394070, .35, 1.7, 1.6, .9, None, 4000), 1.23, .5), (take(171378, 6.73, .5, .4, .8, 200), 1.24, .3, -.3), (take(396240, 1.66, .5, .4, .9, 800), 1.3, .25, .3), (take(262510, 7.13, .9, 1, .8, None, 5000), .0, .35)), 'space', .12, 3.05),
    'spawn': lambda k, v, r: wet(mix(.4, (peak(synth(k)), 0, .7), (take(84526, [.26, .89, 1.23][v], .35, .4, 1, 1500), 0, .25, .3), (of(SPARK, v, .2, .2, 1.2, 1500), 0, .25, -.3), (sweep(FLICK[v][0], .06, .3, 1, 300), 0, .5)), 'room', .1, .42),
    'expire': lambda k, v, r: wet(mix(.38, (peak(synth(k)), 0, .6), (take(84526, [.89, 1.23, .26][v], .35, .35, 1.1, 2000), 0, .4, -.2), (take(133448, .01, .3, .3, [1, 1.2, .9][v], 1500), 0, .25, .3)), 'room', .1, .4),
    'teleport': lambda k, v, r: wet(mix(.85, (peak(synth(k)), 0, .7), (sweep([60028, 60021][v], .555, .75, .9, 150, None, [.61, .63][v], .25), 0, .7), (of(SPARK, v + 1, .3, .25, 1, 800), .55, .35, .3), (of(GLASS, v, .25, .2, 1.2, 3000), .555, .08, -.4)), 'hall', .1, .9),
    'combo': lambda k, v, r: wet(mix(1.3, (peak(synth(k)), 0, .8), (take(84526, .26, .8, .8, 1, 1500), 0, .15, .4), (take(398412, .002, .3, .3, 1.2, 1500), .2, .08)), 'hall', .08, 1.35),
    'noEnergy': lambda k, v, r: mix(.3, (peak(synth(k)), 0, .8), (take(249931, .71, .12, .12, .7, 250, None, True), 0, .35), (take(249931, 1.07, .12, .12, .6, 250, None, True), .15, .3))[:, :1],
    'heal': lambda k, v, r: wet(mix(1.9, (peak(synth(k)), 0, .8), (take(84526, .26, 1.4, 1.6, .8, 1000), .1, .12, -.4), (take(84526, 1.23, 1.2, 1.4, .9, 1000), .5, .12, .4), (sweep(60013, .5, 1., .5, 200), 0, .2)), 'hall', .1, 1.95),
    'buff': lambda k, v, r: wet(mix(1.45, (peak(synth(k)), 0, .8), (take(262510, 7.13, 1., .9, .9, None, 6000), .4, .4), (sweep(60002, .4, .8, .6, 120), 0, .35), (of(SPARK, 1, .3, .3, 1, 1200), .41, .15, .3)), 'hall', .1, 1.5),
    'finisherStart': lambda k, v, r: wet(mix(3.2, (peak(synth(k)), 0, .8), (take(375531, .1, 3.1, 5, .8), 0, .5), (of(DEEP, 1, 1, .9, .8), 0, .6), (sweep(414064, .8, 2.8, 1, None, None, 10.71, 1, 4), .1, .3)), 'space', .12, 3.25),
    'finisherHit': lambda k, v, r: wet(mix(1.85, (blow(k, v + 2, r, 1.2, .8, 1, 2, .3, .36, .3, 0, ('space', .22)), 0, 1), (of(IRON, v + 1, 1., .8, .8, None, 4000), 0, .5), (of(GLASS, v + 1, .7, .6, .8, 1800), .015, .22, .4), (take(171378, [6.73, 22.33][v], .5, .4, .9, 200), .01, .4, -.3), (take(394070, .35, 1.4, 1.2, 1, None, 4000), .02, .45), (peak(synth(k)), 0, .6)), 'space', .12, 1.9),
    'thunder': lambda k, v, r: mix(3.8, (pitch(cut([rec(394070), rec(240791)][v], [.05, .84][v], 3.8, 0, 1.2), 1), 0, 1.1), (cut(rec(394071), 9.84, 3.7, 0, 1.6), .04, .9, -.4), (peak(cut(rec(414064), [10.5, 1.2][v], 3.7, 0, 1.4)), .1, .55, .3), (current(k, None, 120), 0, .35)),
    'cheer': lambda k, v, r: crowd([(267247, 1.0, 1), (267249, 0, 1.06), (267246, .6, .97)][v], [(182571, 1.5, .96), (267248, .3, 1.04), (267247, 5, 1)][v], [(400587, .3, 1.02), (400587, 1.4, .95), (346689, 6, 1.05)][v], k, 3.1),
    'ooh': lambda k, v, r: gasp(k, v, r),
    'cameraFlash': lambda k, v, r: wet(mix(.26, (take(*[(338219, .38), (157812, 1.91), (271010, 1.15), (157812, .91), (338219, .01)][v], .22, .2, near(r), 500), 0, .9), (take(398412, .002, .24, .3, 1.4, 2500), .02, .2, .3), (current(k, 4000), 0, .2)), 'room', .08, .27),
}


def crowd(a, b, c, key, seconds):
    """Three rooms full of people, near and far; they swell and die away as the computed ones did."""
    def part(id, at, k): return peak(pitch(cut(rec(id), at, seconds * k + .05, 0, .01), k))
    y = mix(seconds, (part(*a), 0, .8, -.35), (part(*b), 0, .55, .45), (part(*c), 0, .45, 0))
    return wet(follow(y, synth(key)), 'hall', .1, seconds)


def gasp(key, v, r):
    """A breath of surprise through the rows: the same few people again and again, each a little different."""
    y = mix(2.1, *[(peak(pitch(cut(rec([333412, 333396][i % 2]), [.25, .05][i % 2], 1.9, 0, .3), .8 + .5 * r.random())), .12 + .3 * r.random(), .25, 2 * r.random() - 1) for i in range(14)], (peak(cut(rec(267251), 2 + 3 * v, 2.1, 0, .4)), 0, .3), (peak(synth(key)), 0, .4))
    return wet(y, 'hall', .25, 2.2)


def follow(x, y, much=.8):
    """Gives `x` the rise and fall of `y`."""
    n = int(.12 * R); w = np.hanning(n) / (n / 2)
    def e(z): return np.sqrt(fftconvolve((z ** 2).mean(1), w, 'same').clip(0) + 1e-7)
    a, b = e(x), e(y[:len(x)]); b = np.pad(b, (0, len(x) - len(b)), 'edge')
    return (x * np.clip((b / b.max()) / (a / a.max()), 0, 4)[:, None] ** much).astype('f4')
