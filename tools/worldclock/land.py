"""
Where there is land. `python -I tools/worldclock/land.py <land-50m.json>` turns the land of Natural Earth, as the npm package world-atlas 2.0.2 has it, into land.png beside this file: 7200 x 3600 points of black and white, longitude -180..180 from left to right, latitude 90..-90 from top to bottom.
`land(w, h)` gives it in the size somebody needs, with the great lakes, which that map does not have, drawn by hand.
"""
import json, os, site, sys
sys.path.append(site.getusersitepackages())
import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'land.png'); W, H = 7200, 3600; p = lambda t: [tuple(float(v) for v in q.split(',')) for q in t.split()]
WATER = [p(t) for t in (
    # Superior, Michigan, Huron, Erie, Ontario
    '-92.1,46.7 -90.8,46.9 -90.4,46.6 -89.2,46.9 -88.5,47.2 -87.8,47.45 -88.2,47 -88.5,46.8 -87.6,46.6 -86.6,46.45 -85.9,46.7 -85,46.75 -84.6,46.5 -84.7,46.9 -84.9,47.9 -86.2,48.7 -87.3,48.8 -88.2,48.9 -88.6,48.5 -89.3,48.3 -89.6,48 -90.6,47.7 -91.5,47.2',
    '-87.6,41.65 -87,41.7 -86.5,42.1 -86.2,42.8 -86.5,43.6 -86.25,44.7 -85.6,45 -85.4,45.3 -85,45.4 -84.8,45.75 -85.5,46.05 -86.5,45.9 -87,45.7 -87.6,45.1 -88,44.6 -87.1,45.2 -87.5,44.5 -87.7,43.7 -87.9,43 -87.8,42.3',
    '-84.7,45.8 -84.2,45.65 -83.4,45.2 -83.3,44.8 -83.35,44.3 -83.9,43.7 -83.3,43.95 -82.9,44.05 -82.5,43.4 -82.4,43 -81.7,43.3 -81.7,44 -81.3,44.6 -81.6,45.2 -81.1,44.9 -80.9,44.6 -80.1,44.5 -79.8,44.8 -80.3,45.4 -81,45.95 -82.5,46.15 -83.9,46.1',
    '-83.4,41.7 -82.7,41.5 -81.7,41.5 -80.5,42 -79,42.7 -78.9,42.9 -80,42.85 -80.4,42.6 -81.3,42.65 -82.4,42 -83.1,42.1', '-79.8,43.3 -79,43.25 -77.5,43.25 -76.5,43.5 -76.2,43.9 -76.5,44.15 -77.5,43.95 -78.5,43.9 -79.4,43.65',
    # Winnipeg, Great Bear, Great Slave, Nicaragua
    '-97.1,50.4 -96.3,50.6 -96.6,51.3 -97,51.9 -97.6,52.5 -97.9,53.2 -98,53.8 -98.7,53.8 -99.2,53.3 -98.9,52.7 -98.3,52.2 -97.3,51.5', '-124.5,66 -121,66.9 -119.5,66.3 -118,66.2 -120.5,65.4 -121.5,64.9 -123,65.1', '-117,61.1 -115.5,60.9 -114,61.2 -112,61.6 -110,62.6 -109.5,62.9 -111.5,62.8 -113.5,62.1 -115,62.3 -116,61.4', '-86,11.9 -85.2,11.1 -84.8,11.1 -85.3,11.8 -85.7,12.1',
    # Victoria, Tanganyika, Malawi
    '31.75,-.6 31.85,-1.5 31.9,-2.4 32.8,-2.5 33.5,-2.2 33.9,-1.5 34.2,-.5 34,.1 33.3,.4 32.5,.2 32,-.2', '29.3,-3.4 29.7,-4.5 30.1,-5.8 30.6,-7 31.1,-8.6 30.6,-8.7 30.1,-7.6 29.5,-6.5 29.2,-5.4 29.3,-4.3 29.1,-3.5', '34,-9.5 34.5,-10.5 34.7,-12 35,-13.5 35.2,-14.4 34.8,-14.2 34.3,-13.2 34.1,-12 34.1,-10.6',
    # Baikal, Balkhash, Ladoga, Onega, Vaenern
    '103.7,51.6 104.8,51.5 105.9,51.9 106.6,52.4 108,53 109,53.7 109.7,54.7 109.8,55.7 109.2,55.7 109.2,54.9 108.3,54.1 107.3,53.5 106,52.8 105,51.95', '73.9,45.4 74.2,46 75.5,46.7 77,46.5 79,46.4 79,46.7 77,46.8 75,46.8 73.7,46.2', '30.9,59.95 32,60.1 32.8,60.6 32.6,61.1 31.6,61.5 30.9,61.7 30.2,61.1 30.1,60.7 30.9,60.6', '35.1,61.1 35.7,60.9 36.4,61.2 36,61.9 35.3,62.6 34.8,62.5 35,61.9 34.4,61.8', '12.4,58.5 13.2,58.5 14.1,58.8 13.8,59.3 13.1,59.3 12.6,58.9')]


def rings(topo):
    """all outlines in degrees; an outline that crosses the 180th meridian goes on beyond it, one around a pole is closed below it"""
    (sx, sy), (tx, ty) = topo['transform']['scale'], topo['transform']['translate']; arcs = [np.cumsum(np.array(a, float), 0) * (sx, sy) + (tx, ty) for a in topo['arcs']]
    for shape in topo['objects']['land']['geometries']:
        for part in shape['arcs']:
            for ring in part:
                q = np.concatenate([(arcs[i] if i >= 0 else arcs[~i][::-1])[1 if k else 0:] for k, i in enumerate(ring)]); q[:, 0] = np.unwrap(q[:, 0], period=360); round_ = q[-1, 0] - q[0, 0]
                yield np.concatenate([q, [(q[-1, 0], -90), (q[0, 0], -90)]]) if abs(round_) > 180 else q


def draw(path):
    im = Image.new('L', (W * 2, H * 2)); d = ImageDraw.Draw(im); area = lambda q: abs(np.dot(q[:-1, 0], q[1:, 1]) - np.dot(q[1:, 0], q[:-1, 1])) / 2
    turn = lambda q: np.dot(np.append(q[:, 0], q[0, 0])[:-1], np.append(q[:, 1], q[0, 1])[1:]) - np.dot(np.append(q[:, 0], q[0, 0])[1:], np.append(q[:, 1], q[0, 1])[:-1])
    # the largest first: what lies inside of it is water, and what lies in that is an island again
    for q in sorted(rings(json.load(open(path, encoding='utf8'))), key=area, reverse=True):
        for over in (-360, 0, 360): d.polygon([((x + over + 180) / 360 * W * 2, (90 - y) / 180 * H * 2) for x, y in q], fill=255 if turn(q) < 0 else 0)
    im.resize((W, H), Image.BOX).point(lambda v: 255 * (v > 127)).convert('1').save(HERE, optimize=True)


def land(w=3600, h=1800):
    im = Image.open(HERE).convert('L'); d = ImageDraw.Draw(im)
    for q in WATER: d.polygon([((x + 180) / 360 * W, (90 - y) / 180 * H) for x, y in q], fill=0)
    return np.asarray(im.resize((w, h), Image.BOX), np.float32) / 255


if __name__ == '__main__':
    draw(sys.argv[1])
