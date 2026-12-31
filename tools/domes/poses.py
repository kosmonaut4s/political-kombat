"""How the two figures on the domes stand. Directions are those of the game: x to her left, y up, z ahead."""


def grip(s, e):
    """The thumb closes over the fingers: once they are where they belong."""
    at = {b: s.at(f'{b}_{e}') for b in ('thumb_01', 'thumb_02', 'thumb_03', 'index_02', 'index_03', 'middle_02', 'middle_03', 'hand')}; out = at['index_02'] - at['hand']; to = (at['index_02'] + at['index_03']) / 2; far = (at['middle_02'] + at['middle_03']) / 2; n = (at['index_03'] - at['index_02']); n = n / (n @ n) ** .5
    s.aim(f'thumb_01_{e}', to - at['thumb_01'] + n * .035); s.aim(f'thumb_02_{e}', to - at['thumb_02'] + n * .012); s.turn[f'thumb_03_{e}'] = s.turn[f'thumb_02_{e}'].slerp(s.turn[f'thumb_02_{e}'], 1); s.aim(f'thumb_03_{e}', far - to - n * .01 + out * .0, f'thumb_02_{e}')


def fist(s, e, thumb=(30, 25, 35), bend=((62, 78, 50), (66, 80, 50), (70, 82, 50), (72, 82, 50))):
    for f, d in zip(('index', 'middle', 'ring', 'pinky'), bend): s.curl(e, f, *d)
    s.curl(e, 'thumb', *thumb)


def religion(s):
    """Triumphant Religion: the right arm holds up the palm, the left hand an open book; the left foot rests on a skull."""
    s.by('pelvis', y=5, z=-3); s.by('spine_01', z=2); s.by('spine_02', z=2, y=-3, x=-2); s.by('spine_03', y=-4, x=-3, z=2); s.by('neck_01', y=3, x=4); s.by('head', y=4, x=1, z=-3)
    s.aim('thigh_r', (-.07, -1, .0)); s.aim('calf_r', (-.03, -1, -.05)); s.aim('foot_r', (-.35, -.42, .9)); s.aim('thigh_l', (.20, -.80, .62)); s.aim('calf_l', (.03, -1, -.16)); s.aim('foot_l', (.3, -.42, .95))
    s.by('clavicle_r', z=-16); s.aim('upperarm_r', (-.80, .40, .40)); s.aim('lowerarm_r', (-.20, 1, .24)); s.hand('r', (.10, .80, .30), (.45, -.15, .9)); fist(s, 'r')
    s.aim('upperarm_l', (.34, -1, .06)); s.aim('lowerarm_l', (.02, .12, 1)); s.hand('l', (-.18, .20, 1), (-.10, 1, .05))
    for f, d in zip(('index', 'middle', 'ring', 'pinky'), ((14, 12, 8), (16, 14, 10), (18, 16, 10), (22, 18, 10))): s.curl('l', f, *d)


def virtue(s):
    """Victorious Virtue on her globe: the right hand is open and low, the left one holds the palm that lies at her shoulder."""
    s.by('pelvis', y=-4, z=3); s.by('spine_01', z=-3); s.by('spine_02', z=-3, x=-1); s.by('spine_03', x=-3, y=3); s.by('neck_01', y=6, x=4, z=3); s.by('head', y=10, x=4, z=2)
    s.aim('thigh_l', (.03, -1, .02)); s.aim('calf_l', (-.03, -1, -.04)); s.aim('foot_l', (.3, -.55, .9)); s.aim('thigh_r', (-.06, -1, .24)); s.aim('calf_r', (.02, -1, -.26)); s.aim('foot_r', (-.35, -.6, .85))
    s.aim('upperarm_r', (-.46, -1, .12)); s.aim('lowerarm_r', (-.55, -1, .42)); s.hand('r', (-.70, -.50, .70), (.1, .35, 1))
    for f, d in zip(('index', 'middle', 'ring', 'pinky'), ((8, 8, 5), (16, 14, 8), (22, 18, 10), (26, 20, 12))): s.curl('r', f, *d)
    s.aim('upperarm_l', (.36, -1, .02)); s.aim('lowerarm_l', (.14, -.86, .62)); s.hand('l', (.02, -.70, .75), (-1, -.1, .25)); fist(s, 'l', (20, 30, 40), ((52, 66, 40), (60, 72, 42), (64, 74, 44), (66, 74, 44)))


def seated(s):
    """One of the women who sit on the corners of the towers: a scroll in the right hand on her lap, the left one beside her on the seat."""
    s.by('pelvis', x=-4); s.by('spine_01', x=2, z=3); s.by('spine_02', x=4, z=2, y=4); s.by('spine_03', x=3, y=4, z=-2); s.by('neck_01', x=4, y=6); s.by('head', x=5, y=12, z=-4)
    s.aim('thigh_r', (-.24, -.02, 1)); s.aim('calf_r', (-.02, -1, .02)); s.aim('foot_r', (-.25, -.42, .95)); s.aim('thigh_l', (.26, .05, 1)); s.aim('calf_l', (.02, -1, .22)); s.aim('foot_l', (.3, -.42, .95))
    s.aim('upperarm_r', (-.30, -1, .30)); s.aim('lowerarm_r', (.42, -.12, 1)); s.hand('r', (.45, -.05, .8), (.3, -.5, -.1)); fist(s, 'r', (25, 25, 35), ((50, 66, 40), (54, 70, 42), (58, 72, 42), (60, 72, 42)))
    s.aim('upperarm_l', (.50, -1, -.12)); s.aim('lowerarm_l', (.16, -1, .22)); s.hand('l', (.35, -.12, 1), (0, -1, .1))
    for f, d in zip(('index', 'middle', 'ring', 'pinky'), ((10, 14, 10), (12, 16, 10), (14, 18, 12), (18, 20, 12))): s.curl('l', f, *d)
