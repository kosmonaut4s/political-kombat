"""python tools/recordings/check.py [pack ...] measures the finished MP3 files the way the game cuts them: no peak may reach the top, every loop must go on over its seam, a pack may be neither silent nor empty."""
import sys, importlib
from lib import *
from build import STOCK, cuts

NOW = json.load(open(STOCK, encoding='utf-8'))['packs']  # as it is now; table() is the one from before the recordings
LOOPS = {i for g in ('city', 'vehicles', 'light') if importlib.util.find_spec(g) for i in getattr(importlib.import_module(g), 'LOOPS', ())}


def seam(x, r):
    """click: the step over the seam, measured by the largest steps inside. jump: dB by which the level changes over the seam; usual: by which it changes inside anyway."""
    d = np.abs(np.diff(x, axis=0)); m = int(.06 * r); e = np.sqrt((x[:len(x) // m * m].reshape(-1, m * x.shape[1]) ** 2).mean(1)) + 1e-9; db = 20 * np.log10(e)
    return np.abs(x[0] - x[-1]).max() / (np.quantile(d, .999) + 1e-9), 20 * np.log10(np.sqrt((x[:m] ** 2).mean()) / np.sqrt((x[-m:] ** 2).mean())), np.quantile(np.abs(np.diff(db)), .98)


if __name__ == '__main__':
    bad = []; count = 0
    for pack in sys.argv[1:] or [k for k, v in NOW.items() if v.get('real')]:
        r, all = NOW[pack]['rate'], cuts(pack, NOW[pack]); name = lambda k: k if k.startswith('place/') else k.removeprefix('city/').split('/')[0]; top = max(np.abs(x).max() for x in all.values())
        print(f'{pack:16} {len(all):3} sounds, highest peak {top:.2f}'); count += len(all)
        for k, x in all.items():
            if np.abs(x).max() > .99 or np.abs(x).max() < .005: bad.append(f'{k}: peak {np.abs(x).max():.3f}')
            if name(k) in LOOPS:
                click, jump, usual = seam(x, r); ok = click < 1.5 and abs(jump) < max(3, 1.5 * usual); print(f'    {k:16} {len(x) / r:5.1f} s, step over the seam {click:.2f} of the usual largest, level {jump:+.1f} dB (inside up to {usual:.1f})')
                if not ok: bad.append(f'{k}: seam {click:.2f}, {jump:+.1f} dB')
    if not count: bad.append('nothing was measured')
    print(f'{count} sounds,', 'all good' if not bad else 'NOT GOOD: ' + '; '.join(bad)); sys.exit(bool(bad))
