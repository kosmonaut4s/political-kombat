"""Makes the pictures of the city from above for the loading screen out of the photographs that foto.mjs has taken.
Usage: python tools/luftbild/bild.py <folder with x_y.png> [public/assets/ui/berlin]
Every photograph shows STEP metres and BORDER more on each side; where two of them meet they are blended, so that no seam is seen."""
import os, sys
from PIL import Image, ImageChops, ImageEnhance, ImageFilter

STEP, BORDER, NX, NY = 500, 70, 10, 6
FINE, ROUGH = 800, 238  # pixels of a piece: for whoever comes near, and in the picture of the whole city
CITY = (4750 / STEP, 3750 * 0.788010753606722 / STEP)  # how many pieces the city itself is wide and high
NIGHT = (4, 5, 15)
SOFT = 14  # pixels in which one photograph goes over into the next

def main(source, target):
    os.makedirs(target, exist_ok=True)
    side = round(FINE * (STEP + 2 * BORDER) / STEP); b = (side - FINE) // 2
    whole = Image.new('RGB', (NX * FINE + 2 * b, NY * FINE + 2 * b))
    # a narrow soft edge in the middle of what two of them share, so that no house is seen twice; beside each other they add up to one
    def ramp(first, last):
        k = [min(1, max(0, (i - b + SOFT / 2 + 0.5) / SOFT)) if not first else 1 for i in range(side // 2)]
        return k + [min(1, max(0, (i - b + SOFT / 2 + 0.5) / SOFT)) if not last else 1 for i in reversed(range(side - side // 2))]
    def edge(ix, iy):
        x = Image.new('L', (side, 1)); x.putdata([round(255 * v) for v in ramp(ix == 0, ix == NX - 1)]); y = Image.new('L', (1, side)); y.putdata([round(255 * v) for v in ramp(iy == 0, iy == NY - 1)])
        return ImageChops.multiply(x.resize((side, side), Image.NEAREST), y.resize((side, side), Image.NEAREST))
    for iy in range(NY):
        for ix in range(NX):
            p = Image.open(os.path.join(source, f'{ix}_{iy}.png')).convert('RGB').resize((side, side), Image.LANCZOS); other = os.path.join(source, f'{ix}_{iy}_b.png')
            if os.path.exists(other):
                # where lamps glare, and around them as far as they shine
                glare = p.convert('L').filter(ImageFilter.GaussianBlur(5)).point(lambda v: 255 if v > 205 else 0).filter(ImageFilter.MaxFilter(9)).resize((side // 8, side // 8)).filter(ImageFilter.MaxFilter(13)).filter(ImageFilter.GaussianBlur(3)).resize((side, side), Image.BICUBIC)
                q = Image.open(other).convert('RGB').resize((side, side), Image.LANCZOS); p = Image.composite(ImageChops.darker(p, q), p, glare)
            at = (ix * FINE, iy * FINE)
            whole.paste(ImageChops.add(whole.crop((*at, at[0] + side, at[1] + side)), Image.composite(p, Image.new('RGB', p.size), edge(ix, iy))), at)
    whole = whole.crop((b, b, b + NX * FINE, b + NY * FINE))
    # outside of the city it is night
    w, h = round(CITY[0] * FINE), round(CITY[1] * FINE); mask = Image.new('L', whole.size, 0); mask.paste(255, (110, 110, w - 110, h - 110)); mask = mask.filter(ImageFilter.GaussianBlur(50))
    whole = Image.composite(whole, Image.new('RGB', whole.size, NIGHT), mask)
    whole = ImageEnhance.Color(whole).enhance(1.12)
    whole.resize((NX * ROUGH, NY * ROUGH), Image.LANCZOS).save(os.path.join(target, 'all.webp'), quality=66, method=6)
    total = os.path.getsize(os.path.join(target, 'all.webp')); print('all.webp', total)
    for iy in range(NY):
        for ix in range(NX):
            f = os.path.join(target, f'{ix}_{iy}.webp'); whole.crop((ix * FINE, iy * FINE, (ix + 1) * FINE, (iy + 1) * FINE)).save(f, quality=74, method=6); total += os.path.getsize(f)
    print('together', total)

main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else 'public/assets/ui/berlin')
