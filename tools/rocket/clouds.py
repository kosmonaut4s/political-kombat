"""python -P tools/rocket/clouds.py <out.webp>: a bank of clouds with a gap in the middle, lit from above and behind. What one falls through on the way down to Berlin."""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

N, R = 768, np.random.default_rng(7)
def noise(beta):
    f = np.hypot(np.fft.fftfreq(N)[:, None], np.fft.rfftfreq(N)[None]); f[0, 0] = 1
    n = np.fft.irfft2(np.fft.rfft2(R.standard_normal((N, N))) / f ** beta * (f > 2.5 / N), s=(N, N)); return (n - n.mean()) / n.std()
y, x = np.mgrid[0:N, 0:N]; a, b = noise(1.9), noise(1.9)
# billows: what bends back on itself, in three sizes
puffs = sum(w * np.sqrt(0.02 + np.abs(map_coordinates(noise(p), [y + 34 * a, x + 34 * b], order=1, mode='wrap'))) for w, p in ((1, 2.1), (0.45, 1.8), (0.16, 1.5)))
puffs = (puffs - puffs.mean()) / puffs.std(); r = np.hypot(x - N / 2, y - N / 2) / (N / 2)
deep = puffs * 0.5 + 0.55 * a + 2.1 * np.clip((r - 0.42) / 0.5, -0.8, 1) - 0.5
alpha = 1 / (1 + np.exp(-3.2 * deep)) * np.clip((1.02 - r) / 0.24, 0, 1) ** 1.3
gy, gx = np.gradient(gaussian_filter(puffs, 3)); light = np.clip(0.62 + 5.5 * (gy * 0.8 + gx * 0.35) + 0.13 * gaussian_filter(puffs, 2) - 0.1 * gaussian_filter(deep, 20), 0.12, 1)
Image.fromarray(np.dstack([np.clip(light * k * 255, 0, 255) for k in (0.93, 0.96, 1.0)] + [alpha * 255]).astype('uint8'), 'RGBA').save(sys.argv[1], quality=58, alpha_quality=70, method=6)
