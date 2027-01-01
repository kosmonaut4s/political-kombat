# The surfaces of the houses on one strip: pack.py <folder with the pictures> [check.jpg]
# Every field is one layer of the array that BuildingsStone.ts loads, lowest row first. The brightness of a pixel is the tone (half: the mean of the surface),
# its two chroma parts are the relief along x and y, so WebP keeps both apart; alpha is how much of the pixel has the second colour (mortar, bare bricks, patina).
# Sources: ASSET_REGISTER.md, all CC0. Runs isolated: python -I tools/houses/pack.py …
import site, sys; sys.path.append(site.getusersitepackages())
from pathlib import Path
import numpy as np
from PIL import Image

SRC, OUT, N = Path(sys.argv[1]), Path(__file__).parents[2] / 'public/assets/houses', 768
# the picture of the slates has the ridge of its roof along its upper edge
RIDGE = 0.1006
# name of the source; how strong its clouds stay (0 none, 1 all); contrast of the tone; strength of the relief; the second colour: none, or what the pixel must be like to have it
LAYERS = [
    ('Plaster001', 0.3, 1.5, 1.6, None),                     # 0 fine render, drawn with a float
    ('PaintedPlaster017', 0.3, 1.3, 1.2, None),              # 1 roughcast with hairlines
    ('yellow_plaster', 0.6, 1.2, 1.5, 'pale'),               # 2 old paint with patina
    ('damaged_plaster', 0.7, 1.0, 1.0, 'red'),               # 3 render that has come off its bricks
    ('Tiles143', 0.5, 1.1, 1.0, None),                       # 4 ashlar of shell limestone, courses of 0.5 m
    ('Concrete040', 0.4, 1.2, 1.3, None),                    # 5 sandstone with pores
    ('Travertine004', 0.5, 0.36, 1.0, None),                 # 6 travertine in layers
    ('red_brick', 0.5, 1.0, 1.0, 'grey'),                    # 7 bricks, smooth and even
    ('brick_wall_10', 0.5, 1.0, 1.0, 'light'),               # 8 clinker, dark and uneven
    ('concrete_wall_009', 0.5, 1.2, 1.2, None),              # 9 fair-faced concrete with the marks of its boards
    ('Concrete049', 0.3, 1.0, 1.0, None),                    # 10 washed concrete
    ('Metal046B', 0.4, 0.5, 1.0, None),                      # 11 sheet of metal without seams
    ('box_profile_metal_sheet', 0.5, 1.0, 1.0, None),        # 12 profiled sheet
    ('clay_roof_tiles_03', 0.5, 1.0, 1.0, None),             # 13 beaver tail tiles
    ('roof_slates_03', 0.5, 1.0, 1.0, None),                 # 14 slates
]

def read(name: str, part: str, mode: str):
    f = SRC / f'{name}_{part}.jpg'
    if not f.exists(): return None
    im = Image.open(f).convert(mode); w, h = im.size
    return np.asarray((im.crop((0, int(h * RIDGE), w, h)) if name == 'roof_slates_03' else im).resize((N, N), Image.LANCZOS), np.float32) / 255
def soft(a, r: float):
    """A wide blur that goes on around the edges, as the tile does."""
    k = np.exp(-0.5 * (np.fft.fftfreq(N) * N / r) ** 2); return np.real(np.fft.ifft2(np.fft.fft2(a) * k[:, None] * k[None, :]))

strip = np.zeros((N * len(LAYERS), N, 4), np.uint8); facts = []
for i, (name, clouds, contrast, steep, second) in enumerate(LAYERS):
    c, n, ao = read(name, 'color', 'RGB'), read(name, 'normal', 'RGB'), read(name, 'ao', 'L')
    lin = c ** 2.2; lum = lin @ np.array([0.3, 0.5, 0.2], np.float32); mean = lin.reshape(-1, 3).mean(0)
    sat = (c[..., 0] - c[..., 2]) / (c.max(-1) + 0.02)
    edge = lambda v, lo, hi: np.clip((v - lo) / (hi - lo), 0, 1)
    low, high = np.percentile(sat, [8, 92]); dark, light = np.percentile(lum, [8, 92])
    mask = np.zeros((N, N)) if second is None else {'grey': 1 - edge(sat, low + 0.25 * (high - low), low + 0.6 * (high - low)), 'light': edge(lum, dark + 0.55 * (light - dark), dark + 0.95 * (light - dark)),
        'red': edge(sat, np.percentile(sat, 70), np.percentile(sat, 92)), 'pale': edge(soft(lum, 60) * 0.4 + lum * 0.6, np.percentile(lum, 50), np.percentile(lum, 95))}[second]
    if ao is not None: lum = lum * (0.35 + 0.65 * ao)
    # the part that has the second colour is measured by itself: what the two differ in is said by the colours and not by the tone
    own = lum if second is None else lum / (np.average(lum, weights=1 - mask + 1e-4) * (1 - mask) + np.average(lum, weights=mask + 1e-4) * mask)
    own = own / own.mean(); wide = soft(own, 5); own = own - (1 - clouds) * (wide - 1); own = 1 + (own - own.mean()) * contrast
    tone = np.clip(own * 0.5, 0.02, 0.98); nx, ny = ((n[..., k] * 2 - 1) * steep for k in (0, 1)); nx -= nx.mean(); ny -= ny.mean()
    # the relief may take what the brightness leaves of the room of a colour
    room = np.minimum(tone, 1 - tone); nx, ny = (np.clip(v, -1, 1) * 0.30 for v in (nx, ny))
    r, g, b = tone + 1.402 * ny, tone - 0.344 * nx - 0.714 * ny, tone + 1.772 * nx
    px = np.stack([r, g, b, 0.3 + 0.7 * mask], -1); lost = ((px[..., :3] < 0) | (px[..., :3] > 1)).any(-1).mean()
    strip[i * N:(i + 1) * N] = (np.clip(px, 0, 1)[::-1] * 255 + 0.5).astype(np.uint8)
    facts.append((i, name, [round(float(v), 3) for v in mean], f'zweite {mask.mean():.2f}', [round(float(v), 3) for v in (lin * mask[..., None]).reshape(-1, 3).sum(0) / max(mask.sum(), 1)], f'beschnitten {lost:.3f}', f'Ton ±{tone.std():.3f}', f'Relief ±{np.hypot(nx, ny).mean() / 0.3:.3f}'))
OUT.mkdir(parents=True, exist_ok=True); im = Image.fromarray(strip, 'RGBA')
for file, n, q in (('walls', N, 84), ('walls-s', N // 2, 82)):
    # each field is made smaller by itself, or its edge would mix with the next one
    small = im if n == N else Image.new('RGBA', (n, n * len(LAYERS)))
    if n != N:
        for i in range(len(LAYERS)): small.paste(im.crop((0, i * N, N, (i + 1) * N)).resize((n, n), Image.BOX), (0, i * n))
    small.save(OUT / f'{file}.webp', quality=q, method=6, alpha_quality=60, exact=True); print(file, small.size, f'{(OUT / f"{file}.webp").stat().st_size / 1e3:.0f} KB')
for f in facts: print(*f)
if len(sys.argv) > 2:
    back = np.asarray(Image.open(OUT / 'walls.webp').convert('RGBA'), np.float32) / 255; sheet = Image.new('RGB', (5 * 400, 6 * 400))
    for i in range(len(LAYERS)):
        f = back[i * N:(i + 1) * N][::-1]; y = f[..., :3] @ np.array([0.299, 0.587, 0.114]); nx, ny = (f[..., 2] - y) / 1.772 / 0.3, (f[..., 0] - y) / 1.402 / 0.3
        lit = np.clip(y * (1 + 0.9 * ny + 0.5 * nx), 0, 1)
        for k, v in enumerate((lit, (f[..., 3] - 0.3) / 0.7)): sheet.paste(Image.fromarray((np.clip(v, 0, 1) * 255).astype(np.uint8)).resize((396, 396)), (i % 5 * 400, (i // 5 * 2 + k) * 400))
    sheet.save(sys.argv[2], quality=88)
