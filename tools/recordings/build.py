"""
Builds the sound files that have recordings in them and enters them in src/game/audio/stock.json. Needs Python with numpy and scipy, and ffmpeg with libmp3lame.
  python tools/recordings/build.py combat            a whole group
  python tools/recordings/build.py combat fight      one file of it
  python tools/recordings/build.py combat hitLight   only measures these sounds and writes them to OUT as WAV
The names, the loudness of each sound and its place in time stay as the synthesiser had them; the game does not know the difference.
"""
import importlib, sys, zlib
from concurrent.futures import ProcessPoolExecutor
from lib import *

HIGHEST = .97  # of a peak in the finished file
AUDIO, STOCK = os.path.join(ROOT, 'public', 'assets', 'audio'), os.path.join(ROOT, 'src', 'game', 'audio', 'stock.json')
# as in tools/sounds.ts: silence between two sounds, what a loop is lengthened by at both ends, where the click is
GAP, SEAM, CLICK = .06, .25, .08
TOP = .9


def split(key):
    """Which sound it is and which variant: hitLight/2, city/rain/0, place/storm."""
    if key.startswith('place/'): return key, 0
    id, _, v = key.removeprefix('city/').partition('/'); return id, int(v or 0)


@functools.lru_cache(maxsize=None)
def level_of(group, id):
    """How loud a sound has to be: the middle of its variants before, and by how much the group wants it otherwise."""
    how = lufs if id in getattr(group, 'LOOPS', ()) else strength
    return float(np.median([how(synth(k)) for k in names(f'^(city/)?{re.escape(id)}(/|$)')])) + getattr(group, 'LEVEL', {}).get(id, 0)


def finish(x, want, loop, like, much):
    """One last time over every sound: no rumble, a little less of what booms, the wanted loudness, no peak above TOP, no silence at the end."""
    x = x - x.mean(0)
    if loop: n = len(x); m = min(n, R); x = bell(band(np.vstack([x[-m:], x, x[:m]]), 34), 330, -1.5)[m:m + n]
    else: x = balance(bell(band(x, 34), 330, -1.5), like, much)
    how = lufs if loop else strength
    for _ in range(6):
        x = limit(soft(loud(x, want, how), TOP), TOP)
        if abs(how(x) - want) < .2: break
    if loop: return x
    e = np.abs(x).max(1); last = np.nonzero(e > e.max() * .0016)[0][-1] + 1
    return fades(x[:last], .0004, min(.03, last / R / 4))


def one(job):
    """A finished sound, by the name of its group and its key."""
    group, key = job; g = importlib.import_module(group); id, v = split(key); loops = getattr(g, 'LOOPS', ()); old = synth(key)
    x = g.SOUNDS[id](key, v, np.random.default_rng(zlib.crc32(key.encode()))) if id in g.SOUNDS else None
    if x is None: return key, old, id in loops
    return key, finish(x[:, :1] if old.shape[1] == 1 else x, level_of(g, id), id in loops, old, getattr(g, 'BALANCE', {}).get(id, .6)), id in loops


def cuts(name, pack):
    """The sounds of a finished file, cut out the way the game does it."""
    y = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-threads', '1', '-i', os.path.join(AUDIO, f'{name}.mp3'), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, 'f4').reshape(-1, pack['channels'])
    shift = int(np.argmax(y[:round(.14 * pack['rate']), 0])) - pack['click']  # as in Stock.ts
    return {k: y[v[0] + shift:v[0] + shift + v[1]] for k, v in pack['sounds'].items()}


def write(name, done, quality, rate, tries=4):
    """One file: the click by which the game finds the beginning, then the sounds with silence between them."""
    channels = max(x.shape[1] for _, x, _ in done); gap, seam, click = round(GAP * rate), round(SEAM * rate), round(CLICK * rate); parts, sounds, at = [], {}, click + gap
    i = np.arange(-30, 31); head = np.zeros((at, channels), 'f4'); head[click - 30:click + 31] = (.85 * np.exp(-((i / 8) ** 2)))[:, None]; parts.append(head)
    for key, x, loop in done:
        if rate != R: n = len(x); p = R // 5 if loop else 0; x = resample_poly(np.vstack([x[-p:], x, x[:p]]) if loop else x, rate, R).astype('f4'); q = round(p * rate / R); x = x[q:q + round(n * rate / R)] if loop else x
        start = at + (seam if loop else 0); sounds[key] = [start, len(x), 1] if x.shape[1] < channels else [start, len(x)]
        y = np.repeat(x, channels, 1) if x.shape[1] < channels else x
        if loop: y = np.vstack([y[-seam:], y, y[:seam]])
        parts += [y, np.zeros((gap, channels), 'f4')]; at += len(y) + gap
    pcm = np.vstack(parts).astype('<f4'); path = os.path.join(AUDIO, f'{name}.mp3')
    subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-threads', '1', '-y', '-f', 'f32le', '-ar', str(rate), '-ac', str(channels), '-i', 'pipe:0', '-c:a', 'libmp3lame', '-q:a', str(quality), '-compression_level', '0', '-map_metadata', '-1', '-id3v2_version', '0', '-fflags', '+bitexact', path], input=pcm.tobytes(), check=True)
    pack = {'real': 1, 'rate': rate, 'channels': channels, 'click': click, 'sounds': sounds}
    # packing as MP3 moves the peaks a little: what comes out too high goes in lower
    high = {k: np.abs(x).max() for k, x in cuts(name, pack).items() if np.abs(x).max() > HIGHEST}
    if high and tries: return write(name, [(k, limit(x, np.abs(x).max() * .97 * HIGHEST / high[k]) if k in high else x, l) for k, x, l in done], quality, rate, tries - 1)
    return pack, os.path.getsize(path), len(pcm) / rate


def enter(made):
    s = json.load(open(STOCK, encoding='utf-8')); s['packs'].update(made)
    lines = ',\n'.join(f'    "{k}": ' + json.dumps(v, separators=(',', ':'), ensure_ascii=False) for k, v in s['packs'].items())
    with open(STOCK, 'w', encoding='utf-8', newline='\n') as f: f.write(f'{{\n  "recipes": "{s["recipes"]}",\n  "packs": {{\n{lines}\n  }}\n}}\n')


def tell(key, x):
    o = synth(key); f = lambda q: (lambda w, h: (h * w).sum() / w.sum())(np.abs(np.fft.rfft(q[:, 0])) ** 2, np.fft.rfftfreq(len(q), 1 / R)); t = lambda q: np.argmax(envelope(q, 5)) * 5
    return f'{key:16} {len(o) / R:5.2f} -> {len(x) / R:5.2f} s  {strength(o):6.1f} -> {strength(x):6.1f} LUFS  small speaker {strength(band(o, 350, None, 4)):6.1f} -> {strength(band(x, 350, None, 4)):6.1f}  peak {np.abs(o).max():.2f} -> {np.abs(x).max():.2f}  centre {f(o):5.0f} -> {f(x):5.0f} Hz  top at {t(o):4.0f} -> {t(x):4.0f} ms'


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8'); group, *only = sys.argv[1:]; g = importlib.import_module(group); packs = [p for p in g.PACKS if not only or p in only]
    with ProcessPoolExecutor(3) as ex:
        if not packs:
            out = os.environ.get('OUT')
            for key, x, _ in ex.map(one, [(group, k) for p in g.PACKS for k in table()[p]['sounds'] if split(k)[0] in only]):
                print(tell(key, x))
                if out:
                    with wave.open(os.path.join(out, key.replace('/', '_').replace(':', '_') + '.wav'), 'wb') as w: w.setparams((x.shape[1], 2, R, 0, 'NONE', '')); w.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes())
        jobs = [(group, k) for p in packs for k in table()[p]['sounds']]; ready = ex.map(one, jobs)
        for p in packs:
            done = [next(ready) for _ in table()[p]['sounds']]; quality, rate = getattr(g, 'QUALITY', {}).get(p, (5, R)); made, size, seconds = write(p, done, quality, rate); enter({p: made})  # file and table together, even if the next one fails
            for key, x, _ in done: print(tell(key, x))
            print(f'{p}.mp3: {len(done)} sounds, {seconds:.1f} s, {size / 1024:.0f} KB')
