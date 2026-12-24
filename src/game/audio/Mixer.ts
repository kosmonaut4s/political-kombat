import { reverb } from './synth';

export interface Volumes { master: number; music: number; sfx: number; voice: number }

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
  readonly ambience: GainNode;
  readonly sfx: GainNode;
  readonly voice: GainNode;
  private readonly ctx: BaseAudioContext;
  private readonly duckable: GainNode;
  private readonly musicLevel: GainNode;
  private readonly effects: GainNode;
  private readonly speech: GainNode;
  private readonly master: GainNode;

  constructor(ctx: BaseAudioContext, volumes: Volumes) {
    const bus = (gain: number, to?: AudioNode) => { const g = ctx.createGain(); g.gain.value = gain; if (to) g.connect(to); return g; };
    this.ctx = ctx;
    this.master = bus(loudness(volumes.master), ctx.destination);
    const sum = this.dynamics();
    this.effects = bus(loudness(volumes.sfx), sum);
    this.speech = bus(loudness(volumes.voice), sum);
    this.sfx = bus(1, this.effects);
    this.voice = bus(1, this.speech);
    this.duckable = bus(1, sum);
    this.musicLevel = bus(loudness(volumes.music), this.duckable);
    this.music = bus(1, this.musicLevel);
    // the effects slider also controls the ambience, but only the ambience can be ducked
    this.ambience = bus(loudness(volumes.sfx), this.duckable);
    const hall = reverb(ctx, 'hall');
    hall.output.connect(bus(1.35, this.musicLevel));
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
    this.glide(this.master.gain, loudness(v.master));
    this.glide(this.musicLevel.gain, loudness(v.music));
    for (const g of [this.effects, this.ambience]) this.glide(g.gain, loudness(v.sfx));
    this.glide(this.speech.gain, loudness(v.voice));
  }

  /** Music and ambience keep only `level` (0 = silent, 1 = unchanged) for `seconds`. The latest call wins, so `duck(1, 0)` ends a long one. */
  duck(level: number, seconds: number) {
    const p = this.duckable.gain, t = this.ctx.currentTime;
    p.cancelScheduledValues(t);
    p.setTargetAtTime(Math.min(1, Math.max(0, level)), t, 0.02);
    p.setTargetAtTime(1, t + seconds, 0.25);
  }
}
