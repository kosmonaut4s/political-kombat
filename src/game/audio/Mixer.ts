import { type Channel, CHANNELS, type Way } from './routing';
import { reverb } from './synth';

/** Sliders from 0 to 1. `muted` silences everything and leaves the sliders where they are. */
export type Volumes = Record<Channel | 'master', number> & { muted: boolean };

/** Makes the way of a slider feel even; half way is about half as loud. */
const loudness = (v: number): number => Math.min(1, Math.max(0, v)) ** 1.6;

const CEILING = 0.97;
/** Straight up to 0.7, then bends towards the ceiling. Covers inputs from -2 to 2. */
const SOFT_CLIP = Float32Array.from({ length: 2049 }, (_, i) => {
  const x = i / 512 - 2, a = Math.abs(x), room = CEILING - 0.7;
  return a <= 0.7 ? x : Math.sign(x) * (0.7 + room * Math.tanh((a - 0.7) / room));
});

/** Bus structure. Everything passes the same glue compressor, limiter and safety clipper. */
export class Mixer {
  readonly music: GainNode;
  readonly musicSend: GainNode;
  /** where everything but the music enters */
  readonly ways: Readonly<Record<Way, GainNode>>;
  private readonly ctx: BaseAudioContext;
  private readonly duckable: GainNode;
  /** what the sliders move; two of them where only a part gives way */
  private readonly levels: Readonly<Record<Channel, readonly GainNode[]>>;
  private readonly master: GainNode;

  constructor(ctx: BaseAudioContext, volumes: Volumes) {
    const bus = (gain: number, to?: AudioNode) => { const g = ctx.createGain(); g.gain.value = gain; if (to) g.connect(to); return g; };
    this.ctx = ctx;
    this.master = bus(volumes.muted ? 0 : loudness(volumes.master), ctx.destination);
    const sum = this.dynamics();
    this.duckable = bus(1, sum);
    const level = (c: Channel, to: AudioNode) => bus(loudness(volumes[c]), to), music = level('music', this.duckable);
    this.ways = { ui: level('ui', sum), combat: level('combat', sum), special: level('special', sum), voice: level('voice', sum), ambience: level('ambience', this.duckable), scene: level('ambience', sum) };
    const { ui, combat, special, voice, ambience, scene } = this.ways;
    this.levels = { music: [music], ui: [ui], combat: [combat], special: [special], voice: [voice], ambience: [ambience, scene] };
    this.music = bus(1, music);
    const hall = reverb(ctx, 'hall');
    hall.output.connect(bus(1.35, music));
    this.musicSend = hall.input;
  }

  private dynamics(): AudioNode {
    const { ctx } = this, input = ctx.createGain(), glue = ctx.createDynamicsCompressor(), limiter = ctx.createDynamicsCompressor();
    const half = ctx.createGain(), ceiling = ctx.createWaveShaper();
    // the compressors add 7.6 dB of make-up gain, of which 3 dB are wanted
    input.gain.value = 0.59;
    glue.threshold.value = -16; glue.knee.value = 8; glue.ratio.value = 2.5; glue.attack.value = 0.012; glue.release.value = 0.16;
    limiter.threshold.value = -4; limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = 0.001; limiter.release.value = 0.07;
    half.gain.value = 0.5;
    ceiling.curve = SOFT_CLIP;
    input.connect(glue).connect(limiter).connect(half).connect(ceiling).connect(this.master);
    return input;
  }

  private glide(p: AudioParam, to: number, tau = 0.03) {
    const t = this.ctx.currentTime;
    p.cancelScheduledValues(t);
    p.setTargetAtTime(to, t, tau);
  }

  setVolumes(v: Volumes) {
    this.glide(this.master.gain, v.muted ? 0 : loudness(v.master));
    for (const c of CHANNELS) for (const g of this.levels[c]) this.glide(g.gain, loudness(v[c]));
  }

  /** Music and ambience keep only `level` (0 = silent, 1 = unchanged) for `seconds`. The latest call wins, so `duck(1, 0)` ends a long one. */
  duck(level: number, seconds: number) {
    const p = this.duckable.gain, t = this.ctx.currentTime;
    p.cancelScheduledValues(t);
    p.setTargetAtTime(Math.min(1, Math.max(0, level)), t, 0.02);
    p.setTargetAtTime(1, t + seconds, 0.25);
  }
}
