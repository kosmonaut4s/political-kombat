"""Cutting, cleaning and measuring of recordings. Everything is an array (samples, channels) of 32-bit floats at 44.1 kHz."""
import functools, json, os, re, subprocess, urllib.request, wave
import numpy as np
from scipy.signal import butter, fftconvolve, resample_poly, sosfilt, sosfiltfilt

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
# The recordings themselves are not part of the repository; what is missing is fetched from the archive they come from.
RAW = os.environ.get('RECORDINGS', os.path.join(ROOT, '..', 'roh-ton', 'clips'))
SOURCES = json.load(open(os.path.join(os.path.dirname(__file__), 'sources.json'), encoding='utf-8'))
ARCHIVE = 'https://huggingface.co/datasets/Fhrozen/FSD50k/resolve/main/clips/{}/{}.wav'
# The files of the game before there were recordings: every sound of the synthesiser, and the loudness each of them had in the mix.
SYNTH = '61da4f9'
# The same for what came later; only the sounds that are not in the one above are taken from here.
LATER = ('0abedc76', '244d2882', 'fba04f8a')
R = 44100


# ------------------------------------------------ in
@functools.lru_cache(maxsize=24)
def rec(id):
    """A recording, by its number."""
    path = os.path.join(RAW, f'{id}.wav')
    if not os.path.exists(path):
        if 'from' in SOURCES[str(id)]: raise FileNotFoundError(f"{path}: {SOURCES[str(id)]['from']}")  # not in the archive, has to be fetched by hand
        os.makedirs(RAW, exist_ok=True)
        with urllib.request.urlopen(ARCHIVE.format(SOURCES[str(id)]['part'], id), timeout=60) as r: data = r.read()
        if data[:4] != b'RIFF': raise ValueError(f'{id}: no recording')
        with open(path, 'wb') as f: f.write(data)
    with wave.open(path) as w:
        if w.getframerate() != R or w.getsampwidth() != 2: raise ValueError(f'{id}: {w.getframerate()} Hz, {w.getsampwidth()} bytes')
        x = np.frombuffer(w.readframes(w.getnframes()), '<i2').reshape(-1, w.getnchannels()).astype('f4') / 32768
    x = x.mean(1, keepdims=True)
    return x - x.mean()


@functools.lru_cache(maxsize=None)
def table():
    read = lambda c: json.loads(subprocess.run(['git', '-C', ROOT, 'show', f'{c}:src/game/audio/stock.json'], capture_output=True, check=True).stdout)['packs']
    return {k: {**v, 'from': c} for c in (*LATER, SYNTH) for k, v in read(c).items() if not v.get('real')}


@functools.lru_cache(maxsize=8)
def pack(name):
    """A file of the game as it was before, decoded, and by how many samples the decoder has moved it."""
    p = table()[name]; return decode(subprocess.run(['git', '-C', ROOT, 'show', f'{p["from"]}:public/assets/audio/{name}.mp3'], capture_output=True, check=True).stdout, p)


def decode(mp3, p):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-threads', '1', '-i', 'pipe:0', '-f', 'f32le', '-ac', str(p['channels']), '-ar', str(p['rate']), '-'], input=mp3, capture_output=True, check=True).stdout
    x = np.frombuffer(raw, 'f4').reshape(-1, p['channels'])
    return x, int(np.argmax(x[:int(.14 * p['rate']), 0])) - p['click']


@functools.lru_cache(maxsize=64)
def synth(key):
    """A sound as the synthesiser makes it."""
    name = next(n for n, p in table().items() if key in p['sounds']); p = table()[name]; x, shift = pack(name); at, n, *mono = p['sounds'][key]
    y = x[at + shift:at + shift + n, :1 if mono else None]
    return resample_poly(y, R, p['rate']).astype('f4') if p['rate'] != R else y.copy()


# ------------------------------------------------ measuring
def weigh(x, fs=R):
    """The filter of BS.1770: how loud a tone seems."""
    from scipy.signal import lfilter
    f0, G, Q = 1681.974450955533, 3.999843853973347, .7071752369554196; K = np.tan(np.pi * f0 / fs); Vh = 10 ** (G / 20); Vb = Vh ** .4996667741545416; a0 = 1 + K / Q + K * K
    x = lfilter([(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0], [1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0], x, axis=0)
    f0, Q = 38.13547087602444, .5003270373238773; K = np.tan(np.pi * f0 / fs); a0 = 1 + K / Q + K * K
    return lfilter([1, -2, 1], [1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0], x, axis=0)


def lufs(x, fs=R):
    """Loudness; whatever is shorter than a block counts as if it were spread over one."""
    y = weigh(np.asarray(x, 'f8'), fs) ** 2; n = int(.4 * fs)
    if len(y) < n: e = np.array([y.sum() / n])
    else: c = np.vstack([np.zeros((1, y.shape[1])), np.cumsum(y, 0)]); e = ((c[n::n // 4] - c[:-n:n // 4]) / n).sum(1)
    e = e[e > 1e-9]
    return -99. if not len(e) else float(-.691 + 10 * np.log10(e[e > e.mean() * .1].mean()))


def strength(x):
    """How loud a single sound seems: its loudest 0.4 seconds. Silence after it counts for nothing, so sounds of different length can be compared."""
    n = int(.4 * R); y = (weigh(np.pad(np.asarray(x, 'f8'), ((0, n), (0, 0)))) ** 2).sum(1); c = np.concatenate([[0], np.cumsum(y)])
    return float(-.691 + 10 * np.log10(((c[n:] - c[:-n]) / n).max() + 1e-12))


def envelope(x, ms=4):
    """The level in short steps, in dB."""
    h = int(R * ms / 1000); n = len(x) // h
    return 10 * np.log10((x[:n * h, 0].reshape(n, h) ** 2).mean(1) + 1e-10)


def hits(x, rise=14, apart=.12, least=-34):
    """Where something strikes: seconds, loudest first. `rise`: dB above what was there before, `least`: dB below the loudest one."""
    e = envelope(x); top = e.max(); found = []
    for i in range(1, len(e) - 1):
        before = np.median(e[max(0, i - 15):i]) if i else -100
        if e[i] > top + least and e[i] - before > rise and e[i] >= e[max(0, i - 2):i + 3].max() - 3: found.append((e[i:i + 4].max(), i))
    out = []
    for level, i in sorted(found, reverse=True):
        if all(abs(i - j) * .004 > apart for _, j in out): out.append((level, i))
    return [onset(x, i * .004) for _, i in out]


def onset(x, at):
    """The sample at which a blow near `at` begins, in seconds: the first one above a tenth of its peak."""
    a = max(0, int((at - .03) * R)); part = np.abs(x[a:a + int(.07 * R), 0])
    return (a + int(np.argmax(part > part.max() * .1))) / R


# ------------------------------------------------ shaping
def band(x, lo=None, hi=None, order=2):
    nyq = R / 2 * .98
    if lo and hi: s = butter(order, [lo, min(hi, nyq)], 'bandpass', fs=R, output='sos')
    elif lo: s = butter(order, lo, 'highpass', fs=R, output='sos')
    elif hi and hi < nyq: s = butter(order, hi, 'lowpass', fs=R, output='sos')
    else: return x
    return sosfilt(s, x, axis=0).astype('f4')


def bell(x, f, db, width=1.):
    """More or less of what lies around `f`; `width` in octaves to both sides."""
    s = butter(1, [f / 2 ** width, min(f * 2 ** width, R * .49)], 'bandpass', fs=R, output='sos')
    return (x + (10 ** (db / 20) - 1) * sosfiltfilt(s, x, axis=0)).astype('f4')


def fades(x, into=.001, out=.02):
    y = x.copy(); a, b = min(len(y), max(1, int(into * R))), min(len(y), max(1, int(out * R)))
    y[:a] *= np.linspace(0, 1, a, dtype='f4')[:, None]; y[-b:] *= np.cos(np.linspace(0, np.pi / 2, b, dtype='f4'))[:, None] ** 2
    return y


def cut(x, at, seconds, before=.0015, out=.03, fall=None):
    """A piece. `fall`: seconds after which it has lost 60 dB more than in the recording, which also takes the room and the hiss away."""
    a = int((at - before) * R); n = int(seconds * R); y = np.zeros((n, x.shape[1]), 'f4'); s = x[max(0, a):max(0, a + n)]; y[max(0, -a):max(0, -a) + len(s)] = s
    if fall: y *= (10 ** (-3 * np.maximum(0, np.arange(n) / R - .012) / fall)).astype('f4')[:, None]
    return fades(y, .0008, out)


def take(id, at, seconds=.3, fall=.25, k=1., lo=None, hi=None, clean=False, before=.0015, out=.03, tight=False):
    """One strike out of a recording, its peak at 1. `k`: faster and higher; `clean`: without the noise of the recording; `tight`: a dull blow that
    takes its time is entered so late that it hits together with the others."""
    x = rec(id)
    if tight: a = int(at * R); at += max(0, int(np.argmax(np.convolve(x[a:a + int(.14 * R), 0] ** 2, np.ones(176), 'same'))) / R - .006)
    if clean: a = max(0, int((at - 1) * R)); x = np.vstack([np.zeros((a, 1), 'f4'), quiet(x[a:int((at + seconds * k + 1) * R)])])
    return peak(pitch(band(cut(x, at, seconds * k, before, out, fall and fall * k), lo, hi), k))


def sweep(id, top, seconds, k=1., lo=None, hi=None, at=None, width=None, fall=None):
    """What rushes past, its loudest moment `top` seconds after the beginning. `at`, `width`: where in the recording to look; `fall`: seconds in which it
    is gone afterwards, as in `cut`."""
    x = pitch(rec(id), k); a, b = (0, len(x)) if at is None else (int((at - width) / k * R) if at > width else 0, int((at + width) / k * R)); e = np.convolve(x[a:b, 0] ** 2, np.hanning(int(.03 * R)), 'same'); m = a + int(np.argmax(e))
    y = band(cut(x, m / R - top, seconds, 0, .08), lo, hi); y *= (10 ** (-3 * np.maximum(0, np.arange(len(y)) / R - top - .03) / (fall or seconds))).astype('f4')[:, None]; n = max(1, int(min(top, .05) * R)); y[:n] *= np.linspace(0, 1, n, dtype='f4')[:, None]
    return peak(y)


def quiet(x, noise=None, depth=.08, more=1.6):
    """Takes the steady noise away: what it is, is measured where the recording is quietest (or in `noise`, seconds from and to)."""
    n, h = 1024, 256; w = np.hanning(n + 1)[:n].astype('f4'); y = np.pad(x[:, 0], (n, n + h)); k = (len(y) - n) // h; S = np.fft.rfft(np.lib.stride_tricks.sliding_window_view(y, n)[::h][:k] * w, axis=1); A = np.abs(S)
    if noise: m = A[max(0, int((noise[0] * R + n) / h)):int((noise[1] * R + n) / h) + 1].mean(0)
    else: e = A[4:-5].sum(1) if len(A) > 12 else A.sum(1); body = A[4:-5] if len(A) > 12 else A; m = body[np.argsort(e)[:max(3, len(e) // 12)]].mean(0)
    g = np.clip(1 - (more * m / (A + 1e-9)) ** 2, depth ** 2, 1) ** .5
    g = np.apply_along_axis(lambda q: np.convolve(q, np.ones(5) / 5, 'same'), 1, g)
    z = np.zeros(len(y), 'f4'); f = (np.fft.irfft(S * g, n, axis=1) * w).astype('f4')
    for i in range(k): z[i * h:i * h + n] += f[i]
    return (z[n:n + len(x)] / 1.5)[:, None]


def pitch(x, k):
    """Faster and higher, or slower and deeper."""
    if abs(k - 1) < .002: return x
    n = int(len(x) / k); t = np.arange(n) * k; i = np.minimum(t.astype(int), len(x) - 2); f = (t - i)[:, None]
    if k > 1: x = band(x, hi=R / 2 / k * .95, order=6)
    return (x[i] * (1 - f) + x[i + 1] * f).astype('f4')


def drive(x, k=2.):
    """Rounds the peaks off and makes the body denser."""
    p = np.abs(x).max() + 1e-9
    return (np.tanh(x / p * k) / np.tanh(k) * p).astype('f4')


def swell(n, top=.5, power=2):
    """An arch over `n` samples with its highest point at `top`."""
    t = np.linspace(0, 1, n); return (np.where(t < top, t / top, (1 - t) / (1 - top)) ** power).astype('f4')[:, None]


def loud(x, level, how=lufs):
    """To this loudness."""
    return x * 10 ** ((level - how(x)) / 20)


def balance(x, like, much=.6, at=350):
    """Brings what lies above and below `at` towards the relation it has in `like`: nothing booms in a headphone that cannot be heard on a phone."""
    s = butter(2, at, 'lowpass', fs=R, output='sos'); part = lambda z: (lambda lo: (lo, z - lo))(sosfiltfilt(s, np.pad(z, ((0, R // 5), (0, 0))), axis=0)[:len(z)])
    a, b = part(x), part(like); d = (strength(b[1]) - strength(b[0])) - (strength(a[1]) - strength(a[0])); d = np.clip(d * much, -7, 7)
    return (a[0] * 10 ** (-d / 40) + a[1] * 10 ** (d / 40)).astype('f4')


def peak(x, level=1.):
    return x * (level / (np.abs(x).max() + 1e-9))


def soft(x, top, most=5.):
    """Rounds off what stands out above `top`, by up to `most` dB: a blow keeps its edge and loses only the needle on it."""
    p = np.abs(x).max()
    if p <= top: return x
    goal = max(top, p / 10 ** (most / 20)); knee = .6 * goal; a = np.abs(x); over = np.maximum(a - knee, 0) / (p - knee); s = (p - knee) / (goal - knee)
    return np.where(a > knee, np.sign(x) * (knee + (goal - knee) * (1 - (1 - over) ** s)), x).astype('f4')


def limit(x, top=.89):
    """Holds the peaks below `top` without a crack: the gain sinks a little before them and comes back slowly."""
    m = np.abs(x).max(1)
    if m.max() <= top: return x
    need = np.minimum(1, top / np.maximum(m, 1e-9)); ahead = int(.0015 * R); g = np.lib.stride_tricks.sliding_window_view(np.pad(need, (ahead, ahead), constant_values=1), 2 * ahead + 1).min(1)
    out = np.empty(len(g)); v, back = 1., 1 - np.exp(-1 / (.05 * R))
    for i, q in enumerate(g): v = q if q < v else v + (q - v) * back; out[i] = v
    out = np.convolve(np.pad(out, ahead // 2, 'edge'), np.ones(ahead // 2 * 2 + 1) / (ahead // 2 * 2 + 1), 'valid')
    return np.clip(x * out[:len(x), None], -top, top).astype('f4')


# ------------------------------------------------ the room, one for everything
ROOMS = {'street': (.5, .011, 5200), 'hall': (1.1, .018, 4600), 'space': (2.2, .028, 3800), 'room': (.28, .005, 6200), 'tunnel': (1.7, .009, 3000)}


@functools.lru_cache(maxsize=None)
def echo(room):
    """Two different ears, first a few walls and then the tail, which gets darker on its way."""
    sec, first, top = ROOMS[room]; r = np.random.default_rng(len(room) * 7 + int(top)); n = int(sec * R); t = np.arange(n) / R; y = r.standard_normal((n, 2)) * np.exp(-6.9 * t / sec)[:, None]
    dark = sosfilt(butter(1, 900, 'lowpass', fs=R, output='sos'), y, axis=0); y = band(y, 160, top) * np.exp(-3 * t / sec)[:, None] + dark * .8
    y[:int(first * R)] = 0
    for k in range(7): a = int(first * R * (1 + k * 1.37 + r.random())); y[a, k % 2] += (1 - k * .11) * 9
    return (y / np.sqrt((y ** 2).sum(0))).astype('f4')


def wet(x, room='street', much=.15, seconds=None):
    """In the room. It becomes as long as it needs, or `seconds`."""
    h = echo(room); two = np.repeat(x, 2, 1) if x.shape[1] == 1 else x; n = int(seconds * R) if seconds else len(x) + len(h); y = np.zeros((n, 2), 'f4'); m = min(n, len(two)); y[:m] = two[:m]
    tail = fftconvolve(two, h, axes=0)[:n]; y[:len(tail)] += much * tail
    return y


def mix(seconds, *layers):
    """Layers, each (sound, seconds from the beginning, gain) or (…, side from -1 to 1)."""
    n = int(seconds * R); y = np.zeros((n, 2), 'f4')
    for x, at, gain, *side in layers:
        if x is None: continue
        a = int(at * R); two = np.repeat(x, 2, 1) if x.shape[1] == 1 else x; two = two[max(0, -a):]; a = max(0, a); two = two[:n - a]
        if side: p = (side[0] + 1) * np.pi / 4; two = two * np.array([np.cos(p), np.sin(p)], 'f4') * 2 ** .5
        y[a:a + len(two)] += two * gain
    return y


def level(x, lo=1.2):
    """Evens out what swells by chance in a bed of sound: the slower half of what the level does is taken away."""
    n = int(lo * R); e = np.sqrt(fftconvolve(np.pad(x[:, 0] ** 2, n, 'reflect'), np.hanning(2 * n + 1) / n, 'valid')[:len(x)] + 1e-10)
    return (x * np.clip(np.median(e) / e, .1, 6)[:, None] ** .7).astype('f4')


def steady(x):
    """`level` for the deep, the middle and the high tones one by one: a lorry far away in one half of a loop would come back with every round."""
    a = sosfiltfilt(butter(2, 220, 'lowpass', fs=R, output='sos'), x, axis=0); c = sosfiltfilt(butter(2, 1800, 'highpass', fs=R, output='sos'), x, axis=0)
    return level(a) + level(x - a - c) + level(c)


def loop(x, seconds, over=1.):
    """Goes round without a seam: what comes after the end lies over the beginning, both at the same power."""
    n, o = round(seconds * R), int(over * R)
    if len(x) < n + o: raise ValueError(f'{len(x) / R:.1f} s are too short for {seconds} + {over}')
    y = x[:n].copy(); t = np.linspace(0, np.pi / 2, o, dtype='f4')[:, None]; y[:o] = y[:o] * np.sin(t) + x[n:n + o] * np.cos(t)
    return y


def longer(x, seconds, over=.6, seed=1, always=False):
    """A bed of sound that is longer than its recording: pieces of it in another order, laid over each other."""
    need = int(seconds * R); o = int(over * R)
    if len(x) >= need and not always: return x[:need]
    r = np.random.default_rng(seed); size = min(len(x), int(4.5 * R)); t = np.linspace(0, np.pi / 2, o, dtype='f4')[:, None]; a = int(r.integers(0, max(1, len(x) - size))) if always else 0; y = x[a:a + size].copy()
    while len(y) < need: a = int(r.integers(0, max(1, len(x) - size))); p = x[a:a + size]; y = np.vstack([y[:-o], y[-o:] * np.cos(t) + p[:o] * np.sin(t), p[o:]])
    return y[:need]


def even(x, n):
    """Where in `x` the most even stretch of `n` samples begins: nobody walks past, nothing falls."""
    h = R // 10; e = np.maximum(envelope(x, 100), -90); w = n // h
    if len(e) <= w + 1: return 0
    s = np.lib.stride_tricks.sliding_window_view(e, w); return int(np.argmin(s.std(1) + .25 * (s.max(1) - np.median(s, 1)))) * h


def bed(id, seconds, k=1., lo=None, hi=None, at=None, flat=True, clean=False, other=False):
    """A stretch of a place, as loud as every other one (-23 LUFS). `at`: where it begins, otherwise where it is most even; `other`: in another order, for the second ear."""
    x = rec(id); x = quiet(x) if clean else x; x = band(pitch(x, k), lo, hi); n = int(seconds * R)
    if other: x = longer(x, seconds, seed=2, always=True)
    elif len(x) < n: x = longer(x, seconds)
    else: a = int(at / k * R) if at is not None else even(x, n); x = x[a:a + n] if a + n <= len(x) else x[-n:]
    if flat: x = steady(x); x = soft(x, 6 * float(np.sqrt((x ** 2).mean())), 60)
    return loud(x, -23)


def scene(key, times, tone, *beds, over=1.2, lo=None, room=None):
    """A loop: what was recorded, each (sound, gain) as made by a function of its length, and over it the loop of the synthesiser, `times` times."""
    o = synth(key); n = len(o) * times; sec = n / R; y = None
    for make, gain in beds: b = make(sec + over + .01) * gain; y = b if y is None else y + b
    if room: m = min(len(y), 2 * R); y = wet(np.vstack([y[-m:], y]), *room, (len(y) + m) / R)[m:]; y = y if o.shape[1] == 2 else y.mean(1, keepdims=True)
    y = loop(y, sec, over); return y[:, :o.shape[1]] + tone * loud(np.tile(band(np.vstack([o, o]), lo)[len(o):] if lo else o, (times, 1)), -23)


def both(a, b):
    """Two stretches for two ears, a little of each in the other one."""
    return np.hstack([a + .35 * b, b + .35 * a]) * .9


def names(pattern):
    """All sounds of before whose name fits."""
    return [k for p in table().values() for k in p['sounds'] if re.search(pattern, k)]
