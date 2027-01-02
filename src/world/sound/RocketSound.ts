import { audio } from '@/game/audio/AudioManager';

/** The engines of the rocket, worked out instead of recorded: a roar that opens up with the thrust, a rumble below it, and the crackle of a real launch. Without air only what comes through the hull is left. */
export class RocketSound {
  private parts: { ctx: BaseAudioContext; all: GainNode; low: BiquadFilterNode; roar: GainNode; rumble: GainNode; crack: GainNode; stop: () => void } | null = null;
  private open() {
    const desk = audio.desk; if (this.parts || !desk) return this.parts; const { ctx, out } = desk, rate = ctx.sampleRate, n = Math.floor(rate * 5), noise = ctx.createBuffer(2, n, rate), snaps = ctx.createBuffer(2, n, rate);
    for (let c = 0; c < 2; c++) {
      const a = noise.getChannelData(c), b = snaps.getChannelData(c); let brown = 0, snap = 0, sign = 1; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; brown = (brown + 0.03 * w) / 1.01; a[i] = brown * 2.6 + w * 0.12; if (Math.random() < 90 / rate) { snap = 0.35 + 0.65 * Math.random(); sign = Math.random() < 0.5 ? -1 : 1; } snap *= 0.986; b[i] = sign * snap * (0.4 + 0.6 * Math.abs(w)); }
      // its end runs into its beginning
      const m = Math.floor(rate * 0.3); for (let i = 0; i < m; i++) { const k = i / m; for (const d of [a, b]) d[n - m + i] = d[n - m + i] * (1 - k) + d[i] * k * 0.999; }
    }
    const gain = (v: number, to: AudioNode) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; }, all = gain(0, out), low = ctx.createBiquadFilter(), deep = ctx.createBiquadFilter(), roar = gain(0.8, all), rumble = gain(0.9, all), crack = gain(0, all); low.type = deep.type = 'lowpass'; low.frequency.value = 300; deep.frequency.value = 75; deep.Q.value = 2; low.connect(roar); deep.connect(rumble);
    const from = Math.min(0.3, noise.duration / 4), play = (b: AudioBuffer, to: AudioNode, speed = 1) => { const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = from; s.loopEnd = b.duration; s.playbackRate.value = speed; s.connect(to); s.start(0, from); return s; }, run = [play(noise, low), play(noise, deep, 0.7), play(snaps, crack)];
    return this.parts = { ctx, all, low, roar, rumble, crack, stop: () => { const t = ctx.currentTime; all.gain.setTargetAtTime(0, t, 0.15); for (const s of run) s.stop(t + 0.9); run[0].onended = () => all.disconnect(); } };
  }
  /** `thrust` from 0 to over 1; `air` 0 in space; `near` how much of it arrives. */
  update(thrust: number, air: number, near = 1) {
    if (!this.parts && thrust * near < 0.01) return; const p = this.open(); if (!p) return; const t = p.ctx.currentTime, k = Math.min(1.6, Math.max(0, thrust)), set = (a: AudioParam, v: number) => a.setTargetAtTime(v, t, 0.12);
    set(p.all.gain, near * (0.24 + 0.3 * air) * Math.min(1, k * 1.6)); set(p.low.frequency, 110 + (260 + 2900 * air) * k); set(p.roar.gain, 0.35 + 0.55 * k); set(p.rumble.gain, 0.5 + 0.7 * k); set(p.crack.gain, 0.5 * air * Math.max(0, k - 0.35));
  }
  /** Notes of the board computer, one after the other. */
  tell(notes: readonly number[], level = 0.16, each = 0.085) {
    const desk = audio.desk; if (!desk) return; const { ctx, out } = desk; notes.forEach((hz, i) => { const t = ctx.currentTime + i * each, o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = hz; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.008); g.gain.setTargetAtTime(0, t + each * 0.6, 0.06); o.connect(g).connect(out); o.start(t); o.stop(t + 0.6); o.onended = () => g.disconnect(); });
  }
  dispose() { this.parts?.stop(); this.parts = null; }
}
