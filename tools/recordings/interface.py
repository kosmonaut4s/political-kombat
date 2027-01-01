"""The menus. What is touched is a real switch, a latch or a sheet of paper; the tones of the synthesiser stay over it, because they belong to the music there."""
from lib import *
from combat import DEEP, IRON, SPARK, blow, current, near, of

PACKS = ('interface',)
BUTTON = [(202909, 2.329), (202909, 4.209), (202909, 7.802), (202909, 9.595), (202909, .588), (202909, 5.973)]
GAVEL = [(80448, 2.611), (80448, 5.401), (80448, 5.068)]


def over(key, seconds, tone, *layers, room=('room', .06)):
    """The sound of before with `tone` and what is real in it."""
    return wet(mix(seconds, (peak(synth(key)), 0, tone), *layers), *room, seconds)


SOUNDS = {
    'uiMove': lambda k, v, r: over(k, .2, .5, (of(BUTTON, v, .08, .07, near(r, .03), 300), 0, .5), (take(249931, .714, .05, .05, .8 + .06 * v, 500, 9000, True), .001, .2)),
    'uiConfirm': lambda k, v, r: over(k, .32, .6, (take(202909, [2.187, 4.064, 7.63][v], .22, .25, 1, 120), 0, .6), (take(414763, .156, .1, .1, .7 + .05 * v, 200), .001, .35)),
    'uiBack': lambda k, v, r: over(k, .29, .6, (take(202909, [2.329, 7.802][v], .1, .1, .75, 120), 0, .55), (take(211246, .646, .2, .2, 1.3, 500), .02, .2)),
    'uiError': lambda k, v, r: over(k, .4, .8, (take(50893, 1.662, .12, .1, .9, None, 5000), 0, .4), (take(50893, 1.662, .12, .1, .8, None, 5000), .13, .4), (take(419023, .013, .2, None, .8, 300), .13, .12)),
    'uiStart': lambda k, v, r: over(k, 1.6, .75, (take(262510, 7.142, 1.5, 1.6, .9), 0, .9), (of(DEEP, 0, 1, .8, .9), 0, .5), (of(SPARK, 0, .4, .4, .9, 1200), .03, .2, .4), (take(84526, .257, 1, 1.2, .8, 1500), .1, .08, -.4), room=('space', .1)),
    'uiToggle': lambda k, v, r: over(k, .14, .45, (take(249931, [.714, 1.069][v], .08, .08, .7, 200, None, True), 0, .7), (of(BUTTON, v + 1, .08, .07, .8, 120), 0, .45))[:, :1],
    'uiSlide': lambda k, v, r: mix(.045, (peak(synth(k)), 0, .5), (take(267915, [.04, .327, .04][v], .04, .04, [1, 1, .9][v], 700, 9000), 0, .5))[:, :1],
    'uiPage': lambda k, v, r: over(k, .62, .5, (sweep([211246, 426815][v], .2, .55, 1, 300, 9000, [.646, 2.249][v], .2), 0, .7, .2), (take(202909, 2.187, .15, .15, .8, 150), .2, .2)),
    'uiOnline': lambda k, v, r: over(k, 1.7, .8, (take(204465, 3.908, .4, None, 1.1, 600), .02, .12), (take(262510, 7.142, .8, .8, 1.1), .46, .3), (take(84526, .257, 1, 1.2, .9, 1500), .47, .1, .4), room=('hall', .08)),
    'uiFight': lambda k, v, r: over(k, 1.1, .55, (blow(k, 1, r, .9, .7, 1, 1.8, .3, .3, .3, 0, ('hall', .18)), 0, .9), (of(IRON, 2, .9, .7, .8, None, 5000), 0, .55), (take(434339, 5.746, .5, .4, .7, 800), 0, .18, .3), room=('hall', .12)),
    'uiArena': lambda k, v, r: over(k, 1.5, .65, (take(401041, [3.562, .236, 3.562][v], 1., .9, [1.3, 1.4, 1.5][v]), 0, .8), (take(195849, [16.894, 10.89, 4.35][v], .5, .5, 1), 0, .5), (sweep(60002, .3, 1, .5, 100), 0, .2), room=('space', .14)),
    'uiLock': lambda k, v, r: over(k, 1.25, .7, (take(386196, .185, .1, .1, .5, 200, 6000), 0, .35), (take(386196, .185, .1, .1, .42, 200, 6000), .085, .4), (take(401041, 3.562, .9, .7, 1.3), .17, .8), (take(262510, 7.142, .8, .8, 1), .17, .4), room=('hall', .12)),
    'uiBoss': lambda k, v, r: over(k, 3.1, .75, (take(171378, 6.73, .5, .6, .8, 200), .05, .3, -.3), (take(375531, .095, 2.4, 4, .7), .68, .6), (of(IRON, 0, 1.4, 1.2, .6, None, 4000), .68, .5), (of(DEEP, 1, 1, .9, .8), .68, .8), (take(262510, 7.142, 1.5, 1.6, .7), .68, .3, .3), room=('space', .14)),
    'uiLegend': lambda k, v, r: over(k, 3., .8, (sweep(60002, .7, 1.2, .5, 120), .02, .25), (take(375531, .095, 2.2, 4, 1), .72, .35), (take(84526, .257, 2, 2.4, .7, 1000), .74, .14, -.4), (take(84526, .887, 1.6, 2, .8, 1000), 1.04, .12, .4), room=('space', .14)),
    'gong': lambda k, v, r: wet(mix(2.1, (peak(synth(k)), 0, .5), *[(take(*GAVEL[i], .3, .2, [1.06, 1.03, .96][i], 120, 7000), .16 * i, [.5, .65, 1][i]) for i in range(3)], (of(DEEP, 0, .9, .8, 1), .32, .55), (take(375531, .095, 1.7, 3, .8), .32, .3)), 'space', .16, 2.15),
    'tick': lambda k, v, r: over(k, .13, .5, (take(80447, 2.244, .08, .06, .9, 200, 6000), 0, .6), (of(BUTTON, 2, .08, .08, .7, 120), 0, .4))[:, :1],
    'whoosh': lambda k, v, r: mix(.78, (sweep([60002, 60007, 60013][v], .33, .75, [.5, .55, .5][v], 100, fall=.6), 0, .9, [-.3, .3, 0][v]), (sweep(208689, .3, .7, .8, 800, 7000, [8.066, 11.338, 3.181][v], .2), 0, .12), (current(k, 300), 0, .4)),
}
