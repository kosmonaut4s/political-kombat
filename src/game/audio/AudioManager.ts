import { type AmbienceId, type Place, renderAmbience, SCENES } from './ambience';
import { CITY, type CityId, renderCity } from './city';
import { renderInstrument } from './instruments';
import { Mixer, type Volumes } from './Mixer';
import { compile, OPENING, type SampleNeed, type Score, TrackPlayer } from './Sequencer';
import { renderSfx, SFX, SFX_IDS, type SfxId } from './sfx';
import { type Cut, Stock, whole } from './Stock';
import { BACKGROUND, RenderQueue } from './synth';
import { type MusicId, TRACKS } from './tracks';
import { EFFORT_KINDS, type EffortKind, effortPitch, effortVariants, renderEffort } from './voice';

export type { AmbienceId, EffortKind, MusicId, SfxId, Volumes };

export interface PlayOptions {
  /** -1 left .. 1 right */
  pan?: number;
  gain?: number;
  rate?: number;
}

/** Simultaneous effects and voices; the music has its own limit. */
const SFX_VOICES = 16;
const TICK_MS = 80;
/** Long enough to survive the main-thread stalls of loading a fight. */
const LOOKAHEAD = 0.5;
const GESTURES = ['pointerup', 'touchend', 'click', 'keydown'] as const;
const ENDINGS: readonly MusicId[] = ['finisher', 'victory'];
/** What can follow a track without a loading screen is prepared in advance. Arena tracks are not listed: they lead to an ending. */
const FOLLOW_UPS: Partial<Record<MusicId, readonly MusicId[]>> = { menu: ['select'], select: ['menu'], story: [], berlin: ['street'], finisher: ENDINGS, victory: ENDINGS };
/** Order of rendering, lower is earlier. Everything from BACKGROUND on is preparation. */
const RANK = { asked: 0, interface: 1, opening: 2, fight: 3, music: 4, ambience: BACKGROUND, extras: BACKGROUND + 1, followUps: BACKGROUND + 2 } as const;

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));
/** AudioParams throw on NaN, and a broken number must never stop a fight. */
const finite = (v: number | undefined, fallback: number): number => (v !== undefined && Number.isFinite(v) ? v : fallback);

/** Renderings of one sound that take turns. */
interface Take { cuts: Cut[]; first: Promise<void>; urgent: boolean; last: number; playedAt: number }
interface Sample { users: Map<MusicId, SampleNeed>; ready: Promise<void> }
interface Voice { src: AudioBufferSourceNode; gain: GainNode }
interface Scenery { id: Place; cut: Cut | null }

/** What somebody needs who mixes the sounds of a place on their own, like those of the open city. */
export interface Desk {
  ctx: BaseAudioContext;
  /** the way of the ambience: it follows the same slider and gives way to whatever has to be heard */
  out: AudioNode;
  /** All variants of a sound of the city. Whoever asks keeps them: here nothing of them stays in memory. */
  city(id: CityId): Promise<Cut[]>;
  /** those of an effect of the game that are there already */
  sfx(id: SfxId): readonly Cut[];
}

/**
 * The only door between the game and WebAudio. Before `unlock()` and without WebAudio every method
 * is a harmless no-op; wanted music and ambience are remembered and start with the unlock.
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private mixer: Mixer | null = null;
  private volumes: Volumes = { master: 0.85, music: 0.7, sfx: 0.9, voice: 0.8 };
  private readonly stock = new Stock((key) => this.notes.has(key));
  private readonly queue = new RenderQueue();
  private readonly takes = new Map<string, Take>();
  private playing: Voice[] = [];
  private held = false;
  private waking: Promise<unknown> = Promise.resolve();

  private readonly scores = new Map<MusicId, Score>();
  private readonly samples = new Map<string, Sample>();
  private readonly bank = new Map<string, Cut>();
  private wantedMusic: MusicId | null = null;
  private playingMusic: MusicId | null = null;
  private arenaMusic: MusicId | null = null;
  private kept: ReadonlySet<MusicId> = new Set();
  /** All notes of these tracks and of what is being prepared. */
  private notes: ReadonlySet<string> = new Set();
  private player: TrackPlayer | null = null;
  private intensity = 0;

  /** the most recent loop stays in memory for a rematch */
  private scenery: Scenery | null = null;
  private wantedAmbience: AmbienceId = 'none';
  private loop: (Voice & { id: Place; next: number }) | null = null;

  private place: Desk | null = null;

  get ready(): boolean { return this.ctx?.state === 'running'; }
  /** Only there while something can be heard. */
  get desk(): Desk | null { return this.ready ? this.place : null; }

  /** Must be called from a user gesture. Safe to call again at any time. */
  async unlock(): Promise<void> {
    if (!this.ctx) {
      if (typeof AudioContext === 'undefined' || typeof OfflineAudioContext === 'undefined') return;
      try {
        this.ctx = new AudioContext({ latencyHint: 'interactive' });
        this.boot(this.ctx);
      } catch { this.ctx = null; return; }
    }
    await this.wake();
  }

  private boot(ctx: AudioContext) {
    const silence = ctx.createBufferSource();
    silence.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    silence.connect(ctx.destination);
    silence.start();
    this.mixer = new Mixer(ctx, this.volumes);
    this.place = { ctx, out: this.mixer.ambience, city: (id) => this.city(id), sfx: (id) => this.take(id).cuts };
    // a phone call or a trip to the home screen interrupts the context; the next touch brings it back
    for (const g of GESTURES) addEventListener(g, () => void this.wake(), { passive: true, capture: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden) void ctx.suspend(); else void this.wake(); });
    setInterval(() => this.tick(), TICK_MS);
    for (const id of SFX_IDS) this.take(id);
    const { wantedMusic, wantedAmbience } = this;
    this.wantedMusic = null;
    this.wantedAmbience = 'none';
    this.music(wantedMusic);
    this.ambience(wantedAmbience);
  }

  private async wake() {
    const { ctx } = this;
    if (!ctx || this.held || document.hidden || ctx.state === 'running') return;
    // without a gesture browsers leave this promise pending, so nobody may wait for it forever
    this.waking = Promise.race([ctx.resume().catch(() => undefined), new Promise((r) => setTimeout(r, 400))]);
    await this.waking;
  }

  suspend() { this.held = true; void this.ctx?.suspend(); }
  resume() { this.held = false; void this.wake(); }

  /** Sliders from 0 to 1; a missing one keeps its value. */
  setVolumes(v: Partial<Volumes>) {
    const old = this.volumes;
    this.volumes = { master: finite(v.master, old.master), music: finite(v.music, old.music), sfx: finite(v.sfx, old.sfx), voice: finite(v.voice, old.voice) };
    this.mixer?.setVolumes(this.volumes);
  }

  /** Music and ambience keep only `level` (0 = silent, 1 = unchanged) for `seconds`; `duck(1, 0)` ends it early. */
  duck(level: number, seconds: number) { this.mixer?.duck(finite(level, 1), Math.max(0, finite(seconds, 0))); }

  // ------------------------------------------------ effects
  play(id: SfxId, o: PlayOptions = {}) {
    if (this.mixer) this.fire(this.take(id), this.mixer.sfx, o, SFX[id].variants > 1 ? 0.045 : 0, SFX[id].priority < 2 ? 0.6 : 0.15);
  }

  /** Short synthetic exclamation. `baseHz` is the voice pitch of the fighter. */
  effort(baseHz: number, kind: EffortKind, pan = 0) {
    if (!this.mixer) return;
    this.fire(this.cry(effortPitch(finite(baseHz, 120)), kind), this.mixer.voice, { pan }, 0.03, 0.2);
  }
  /** The voices of a fight that is being loaded, so that the first cry is not late. */
  voices(pitches: readonly number[]) { if (this.mixer) for (const hz of pitches) for (const kind of EFFORT_KINDS) this.cry(effortPitch(hz), kind); }
  private cry(hz: number, kind: EffortKind): Take { return this.renderTake(`${kind}:${hz}`, effortVariants(kind), RANK.fight, (v) => renderEffort(hz, kind, v)); }

  private take(id: SfxId): Take {
    const { variants, priority } = SFX[id];
    return this.renderTake(id, variants, priority < 2 ? RANK.interface : priority < 3 ? RANK.fight : RANK.extras, (v) => renderSfx(id, v));
  }

  private renderTake(key: string, variants: number, rank: number, render: (variant: number) => Promise<AudioBuffer>): Take {
    const known = this.takes.get(key);
    if (known) return known;
    const take: Take = { cuts: [], first: Promise.resolve(), urgent: false, last: -1, playedAt: 0 };
    const jobs = Array.from({ length: variants }, (_, v) => this.fetch(`${key}/${v}`, () => (take.urgent && !v ? RANK.asked : rank + v * 0.1), () => render(v), (c) => take.cuts.push(c)));
    take.first = jobs[0];
    this.takes.set(key, take);
    return take;
  }

  /** From the stock if it is there; otherwise the synthesiser makes it when its turn has come. */
  private async fetch(key: string, rank: () => number, render: () => Promise<AudioBuffer>, take: (c: Cut) => void) {
    const cut = await this.stock.get(key, rank() >= RANK.fight);
    if (cut) take(cut); else await this.queue.add(rank, async () => take(whole(await render())));
  }

  /** `patience`: how late (s) the sound may start if it still has to be rendered or the context is waking up. */
  private fire(take: Take, bus: AudioNode, o: PlayOptions, jitter: number, patience: number) {
    const asked = performance.now();
    const start = () => { if (this.ready && take.cuts.length && performance.now() - asked <= patience * 1000) this.start(take, bus, o, jitter); };
    if (this.ready && take.cuts.length) { start(); return; }
    take.urgent = true;
    this.queue.kick();
    void Promise.all([take.first, this.waking]).then(start);
  }

  private start(take: Take, bus: AudioNode, o: PlayOptions, jitter: number) {
    const ctx = this.ctx!, t = ctx.currentTime;
    // both fighters often cause the same sound in the same frame; two copies would only be louder
    if (t - take.playedAt < 0.025 && take.playedAt > 0) return;
    take.playedAt = t;
    const n = take.cuts.length;
    take.last = n > 1 ? (take.last + 1 + Math.floor(Math.random() * (n - 1))) % n : 0;
    if (this.playing.length >= SFX_VOICES) {
      const old = this.playing.shift()!;
      old.gain.gain.setTargetAtTime(0, t, 0.004);
      old.src.stop(t + 0.03);
    }
    const src = ctx.createBufferSource(), gain = ctx.createGain(), voice = { src, gain };
    const cut = take.cuts[take.last];
    src.buffer = cut.buffer;
    src.playbackRate.value = finite(o.rate, 1) * (1 + (Math.random() * 2 - 1) * jitter);
    gain.gain.value = finite(o.gain, 1) * (jitter ? 0.9 + Math.random() * 0.1 : 1);
    let out: AudioNode = src.connect(gain);
    if (o.pan) { const p = ctx.createStereoPanner(); p.pan.value = clamp(o.pan, -1, 1); out = out.connect(p); }
    out.connect(bus);
    src.onended = () => { out.disconnect(); this.playing = this.playing.filter((v) => v !== voice); };
    src.start(0, cut.from, cut.seconds);
    this.playing.push(voice);
  }

  // ------------------------------------------------ music
  /** The new track enters on its first beat while the old one fades out. */
  music(id: MusicId | null, fadeSeconds = 1.2) {
    if (id === this.wantedMusic) return;
    this.wantedMusic = id;
    if (!this.ctx) return;
    if (!id) { this.player?.stop(fadeSeconds); this.player = null; this.playingMusic = null; return; }
    if (!FOLLOW_UPS[id]) this.arenaMusic = id;
    else if (!ENDINGS.includes(id)) this.arenaMusic = null;
    this.kept = new Set([id, ...(FOLLOW_UPS[id] ?? ENDINGS), ...(this.arenaMusic ? [this.arenaMusic] : [])]);
    this.notes = this.notesOf(this.kept);
    const opening = this.request(id).filter((s) => { const need = s.users.get(id)!; return !need.layer && need.first < OPENING; });
    this.queue.kick();
    // what may follow has to wait until everything of this track is there
    void Promise.all(this.request(id).map((s) => s.ready)).then(() => { if (this.wantedMusic === id) for (const k of this.kept) this.request(k); });
    void Promise.all(opening.map((s) => s.ready)).then(() => {
      if (this.wantedMusic !== id || this.playingMusic === id) return;
      this.player?.stop(fadeSeconds);
      this.player = new TrackPlayer(this.ctx!, this.score(id), this.bank, this.mixer!.music, this.mixer!.musicSend);
      this.player.setIntensity(this.intensity, 0);
      this.player.start(this.ctx!.currentTime + 0.06);
      this.playingMusic = id;
      this.tick();
      this.forget();
    });
  }

  /** Fetches what will be heard soon. Before the first touch nothing sounds, and a fight that is being loaded has other things to do first. */
  prepare(id: MusicId) {
    if (typeof OfflineAudioContext === 'undefined') return;
    // a file that is read now has to give what follows this track as well, and what only the end of a fight needs is read last: the fight itself then reads nothing
    const next = this.notesOf(FOLLOW_UPS[id] ?? ENDINGS);
    this.notes = new Set([...this.notesOf([...this.kept, id]), ...next]);
    const effects = (inMenus: boolean) => (this.ctx ? [] : SFX_IDS.filter((x) => SFX[x].priority < 2 === inMenus).map((x) => `${x}/0`));
    for (const key of [...effects(true), ...[...this.score(id).samples].sort((a, b) => a.first - b.first).map((x) => x.key), ...effects(false), ...(FOLLOW_UPS[id] ? [] : next)]) void this.stock.get(key, true);
  }

  /** 0 = calm, 1 = last bit of health: adds percussion and lead layers. */
  setIntensity(v: number) {
    const next = clamp(finite(v, this.intensity), 0, 1);
    if (Math.abs(next - this.intensity) < 0.01) return;
    this.intensity = next;
    this.player?.setIntensity(next);
  }

  private score(id: MusicId): Score {
    let s = this.scores.get(id);
    if (!s) this.scores.set(id, s = compile(TRACKS[id]));
    return s;
  }

  private notesOf(ids: Iterable<MusicId>): Set<string> { return new Set([...ids].flatMap((id) => this.score(id).samples.map((s) => s.key))); }

  private request(id: MusicId): Sample[] {
    return this.score(id).samples.map((need) => {
      let s = this.samples.get(need.key);
      if (!s) {
        const users = new Map<MusicId, SampleNeed>();
        users.set(id, need);
        s = { users, ready: this.fetch(need.key, () => this.rank(users), () => renderInstrument(need.inst, need.zone, need.variant), (c) => this.bank.set(need.key, c)) };
        this.samples.set(need.key, s);
      }
      s.users.set(id, need);
      return s;
    });
  }

  private rank(users: ReadonlyMap<MusicId, SampleNeed>): number {
    const need = this.wantedMusic && users.get(this.wantedMusic);
    if (need) return need.layer || need.first >= OPENING ? RANK.music + need.layer * 0.3 + need.first * 0.001 : RANK.opening + need.first * 0.01;
    return this.keeps(users) ? RANK.followUps : Infinity;
  }

  private keeps(users: ReadonlyMap<MusicId, SampleNeed>): boolean { return [...users.keys()].some((id) => this.kept.has(id)); }

  /** Frees the samples of tracks that are not coming back soon. */
  private forget() {
    for (const [key, s] of this.samples) if (this.bank.has(key) && !this.keeps(s.users)) { this.bank.delete(key); this.samples.delete(key); }
    this.stock.trim((key) => this.notes.has(key) || this.samples.has(key));
  }

  // ------------------------------------------------ ambience
  ambience(id: AmbienceId | null) {
    const next = id ?? 'none';
    if (next === this.wantedAmbience) return;
    this.wantedAmbience = next;
    const { ctx } = this;
    if (!ctx) return;
    if (this.loop) {
      const { gain, src } = this.loop, t = ctx.currentTime;
      gain.gain.cancelScheduledValues(t);
      gain.gain.setTargetAtTime(0, t, 0.35);
      src.stop(t + 2);
      this.loop = null;
    }
    if (next === 'none') return;
    const enter = () => { if (this.wantedAmbience === next && !this.loop && this.scenery?.cut) this.enter(next, this.scenery.cut); };
    if (this.scenery?.id === next) { enter(); return; }
    const scenery: Scenery = { id: next, cut: null };
    this.scenery = scenery;
    void this.fetch(`place/${next}`, () => (this.scenery === scenery ? RANK.ambience : Infinity), () => renderAmbience(next), (c) => { scenery.cut = c; }).then(() => { this.stock.drop((name) => name.startsWith('place_')); enter(); });
  }

  private enter(id: Place, { buffer, from, seconds }: Cut) {
    const ctx = this.ctx!, src = ctx.createBufferSource(), gain = ctx.createGain(), t = ctx.currentTime;
    src.buffer = buffer;
    src.loop = true; src.loopStart = from; src.loopEnd = from + seconds;
    gain.gain.setValueAtTime(0, t);
    gain.gain.setTargetAtTime(1, t, 0.6);
    src.connect(gain).connect(this.mixer!.ambience);
    src.start(t, from + Math.random() * seconds);
    this.loop = { id, src, gain, next: t + 1 };
  }

  private async city(id: CityId): Promise<Cut[]> {
    const cuts = await Promise.all(Array.from({ length: CITY[id].variants }, (_, v) => new Promise<Cut>((take) => { void this.fetch(`city/${id}/${v}`, () => RANK.ambience, () => renderCity(id, v), take); })));
    this.stock.drop((name) => name === `city_${id}`);
    return cuts;
  }

  private tick() {
    const { ctx, loop, mixer } = this;
    if (!ctx || !mixer || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    this.player?.pump(now + LOOKAHEAD);
    const sprinkle = loop && SCENES[loop.id].sprinkle;
    if (!sprinkle || now < loop.next) return;
    loop.next = now + sprinkle.gap[0] + Math.random() * (sprinkle.gap[1] - sprinkle.gap[0]);
    this.fire(this.take(sprinkle.id), mixer.ambience, { pan: Math.random() * 1.6 - 0.8, gain: sprinkle.gain * (0.5 + Math.random() * 0.5) }, 0.08, 0.1);
  }
}

export const audio = new AudioManager();
