"""Packs five CC0 materials of ambientCG (see ASSET_REGISTER.md) for the ground: python -I tools/ground/pack.py <folder with the unpacked archives>
Each becomes one grey picture of four squares: slope to the east and to the south above, brightness and height below. In grey nothing of one is mixed into the other when it is packed."""
import glob, os, site, sys
sys.path.append(site.getusersitepackages())
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'assets', 'ground')
# name: folder, texels along a side, quality, middle and spread of the brightness that the shader expects of each
WORK = {'tar': ('Asphalt031', 1024, 58, 0.42, 0.17), 'mosaic': ('PavingStones151', 1024, 74, 0.5, 0.2), 'cobble': ('PavingStones070', 1024, 62, 0.5, 0.19),
        'grit': ('Granite002A', 512, 72, 0.5, 0.17), 'plate': ('MetalPlates015A', 1024, 74, 0.5, 0.2)}


def read(folder, kind, n, mode):
    f = glob.glob(os.path.join(sys.argv[1], folder, f'*_{kind}.jpg'))
    return np.asarray(Image.open(f[0]).convert(mode).resize((n, n), Image.LANCZOS), dtype=np.float32) / 255 if f else None


for name, (folder, n, quality, middle, spread) in WORK.items():
    colour, normal, shade, high = read(folder, 'Color', n, 'RGB'), read(folder, 'NormalGL', n, 'RGB'), read(folder, 'AmbientOcclusion', n, 'L'), read(folder, 'Displacement', n, 'L')
    tone = colour @ np.array([0.3, 0.55, 0.15], dtype=np.float32)
    # large stains would repeat in sight: what is wider than a fifth of the picture is taken out, without a seam at its edges
    f = np.fft.rfft2(tone); y, x = np.meshgrid(np.fft.fftfreq(n) * n, np.fft.rfftfreq(n) * n, indexing='ij'); d = np.hypot(x, y); f[(d > 0) & (d < 4)] *= 0.25; tone = np.fft.irfft2(f, (n, n))
    tone = (tone - tone.mean()) / tone.std() * spread + middle
    if shade is not None: tone *= 0.35 + 0.65 * shade
    # joints stay low and stones high, however the whole piece lies: for the water in the joints only the difference to what is around counts
    if name != 'plate':
        f = np.fft.rfft2(high) * np.exp(-(d / (n / 90)) ** 2); high = 0.72 + (high - np.fft.irfft2(f, (n, n))) / high.std() * (0.3 if name in ('mosaic', 'cobble') else 0.16)
    else: low, top = np.percentile(high, [0.5, 99.5]); high = (high - low) / (top - low)
    # polished granite has no slopes at all, that of a kerb is hammered
    if name == 'grit': normal = np.dstack([0.5 + (np.roll(tone, 1, 1) - np.roll(tone, -1, 1)) * 0.5, 0.5 - (np.roll(tone, 1, 0) - np.roll(tone, -1, 0)) * 0.5])
    # green points up in the picture, and down in it is south
    squares = [Image.fromarray((np.clip(s, 0, 1) * 255 + 0.5).astype(np.uint8), 'L') for s in (normal[..., 0], 1 - normal[..., 1], tone, high)]
    # the fine ones are for the two upper levels only, a phone takes half as many texels
    for side, end in ((n, '-fine' if n > 512 else ''), *(((512, ''),) if n > 512 else ())):
        sheet, f = Image.new('L', (side * 2, side * 2)), os.path.join(OUT, f'{name}{end}.webp')
        for i, s in enumerate(squares): sheet.paste(s if side == n else s.resize((side, side), Image.BOX), (i % 2 * side, i // 2 * side))
        sheet.save(f, quality=quality, method=6); print(name + end, side, 'tone', round(float(tone.mean()), 3), 'slope', round(float(np.abs(normal[..., :2] - 0.5).mean()), 3), os.path.getsize(f) // 1024, 'KB')
