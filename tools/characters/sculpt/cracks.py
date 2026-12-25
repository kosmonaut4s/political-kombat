"""Paints over a crack that a supplied model has in its cloth: colour, relief and roughness are filled in from both sides.

Only the finished textures are needed. The lines are given in texture coordinates of the 2048 pictures, each with half its width in
pixels. What touches such a band without being of the same cloth, a white cuff for instance, does not run into it.
Usage: cracks.py <id> [out]    (without `out` the pictures of the game are replaced)
"""
import os
import sys

import cv2
import numpy as np
from PIL import Image

T = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'public', 'assets', 'textures')
# where the crack runs; Merz: once round the left upper arm, 14 cm below the shoulder
LINES = {
    'merz': [
        ([(276, 1040), (266, 1068), (258, 1092), (250, 1112), (246, 1130), (232, 1152), (220, 1172), (208, 1192), (200, 1204)], 15),
        ([(406, 322), (400, 336), (396, 352), (392, 374), (391, 392), (394, 406)], 16),
    ],
}
QUALITY = {'c': 90, 'n': 88, 'm': 85}


def band(lines, size):
    k = size / 2048
    m = np.zeros((size, size), np.uint8)
    for line, half in lines: cv2.polylines(m, [np.int32(np.round(np.float32(line) * k))], False, 255, max(1, round(2 * half * k)))
    return m


def main():
    who, out = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else T
    light = np.asarray(Image.open(f'{T}/sculpt_{who}_c.webp').convert('L')).astype(np.float32)
    full = band(LINES[who], light.shape[0]) > 0
    foreign = cv2.dilate((np.abs(light - np.median(light[full])) > 26).astype(np.uint8), np.ones((5, 5), np.uint8))
    for key in 'cnm':
        path = f'{T}/sculpt_{who}_{key}.webp'
        im = np.asarray(Image.open(path).convert('RGB')).copy()
        size = im.shape[0]
        mask = band(LINES[who], size)
        other = cv2.resize(foreign, (size, size), interpolation=cv2.INTER_NEAREST) * 255
        near = cv2.dilate(mask, np.ones((61, 61), np.uint8))
        new = cv2.inpaint(im, mask | (other & near), 4 * size / 2048, cv2.INPAINT_TELEA).astype(np.float32)
        # a filled strip is too smooth: it gets the weave of the cloth next to it
        soft = cv2.GaussianBlur(im.astype(np.float32), (0, 0), 3 * size / 2048)
        weave = im - soft
        shift = round(34 * size / 2048)
        for sx, sy in ((shift, shift // 2), (-shift, -shift // 2)): new += 0.5 * np.roll(weave, (sy, sx), (0, 1)) * (np.abs(np.roll(weave, (sy, sx), (0, 1))).max(-1, keepdims=True) < 10)
        a = cv2.GaussianBlur(mask.astype(np.float32) / 255, (0, 0), 1.5 * size / 2048)[..., None]
        new = im * (1 - a) + new * a
        if key == 'n':
            v = new / 127.5 - 1
            new = (v / np.maximum(1e-3, np.linalg.norm(v, axis=-1, keepdims=True)) + 1) * 127.5
            new = np.where(a > 0, new, im)
        res = Image.fromarray(np.clip(new + 0.5, 0, 255).astype(np.uint8))
        res.save(f'{out}/sculpt_{who}_{key}.webp', quality=QUALITY[key], method=6)
        back = np.asarray(Image.open(f'{out}/sculpt_{who}_{key}.webp').convert('RGB')).astype(np.float32)
        far = a[..., 0] == 0
        print(who, key, size, f'{(mask > 0).sum()} pixels filled, {os.path.getsize(f"{out}/sculpt_{who}_{key}.webp") // 1024} KB, elsewhere off by {np.abs(back - im)[far].mean():.2f} of 255')


main()
