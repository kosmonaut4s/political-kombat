import { assetUrl } from '@/services/assetUrl';
import table from './stock.json';

/** A piece of a recording: where it begins and how long it is, in seconds. */
export interface Cut { buffer: AudioBuffer; from: number; seconds: number }
export const whole = (buffer: AudioBuffer): Cut => ({ buffer, from: 0, seconds: buffer.duration });

/** `click` and the places of the sounds are counted in samples at `rate`. */
interface Pack { rate: number; channels: number; click: number; sounds: Record<string, readonly number[]> }
const PACKS = table.packs as Record<string, Pack>;
const HOME = new Map(Object.entries(PACKS).flatMap(([name, p]) => Object.keys(p.sounds).map((key) => [key, name] as const)));

/** Files on their way at the same time while nobody waits for a sound. Figures and arenas come over the same line, and those are missed first. */
const QUIET = 1;

/** The file a sound lies in. */
export const packOf = (key: string): string | undefined => HOME.get(key);

/**
 * Sounds that lie ready as files. `tools/render-sounds.mjs` has rendered them with the synthesiser of the game and put those that are needed together
 * into one file. The browser reads it beside the picture, on a thread of its own, so nothing stops for it.
 */
export class Stock {
  private readonly packs = new Map<string, Promise<{ buffer: AudioBuffer; shift: number } | null>>();
  /** Files that wait for their turn, each with what begins it, and how many have had it and are not there yet. */
  private readonly line = new Map<string, () => void>();
  private busy = 0;

  /** Null when there is no such sound, or when its file cannot be fetched or read: then the synthesiser makes it. `later`: there is no hurry. */
  async get(key: string, later = false): Promise<Cut | null> {
    const name = HOME.get(key);
    if (!name) return null;
    let made = this.packs.get(name);
    if (!made) {
      made = (later ? this.turn(name) : this.open(name, false)).catch(() => null);
      this.packs.set(name, made);
      // whoever asks after a lost connection has better luck
      void made.then((p) => { if (!p && this.packs.get(name) === made) this.packs.delete(name); });
      this.next();
    } else if (!later) this.begin(name);
    const p = await made;
    if (!p) return null;
    const { rate, sounds } = PACKS[name], { buffer, shift } = p, [from, length, mono] = sounds[key], cut = { buffer, from: from / rate + shift, seconds: length / rate };
    if (!mono || buffer.numberOfChannels < 2) return cut;
    // a panner is louder for one channel than for two that are the same
    const at = Math.round(cut.from * buffer.sampleRate), one = new AudioBuffer({ length: Math.round(cut.seconds * buffer.sampleRate), numberOfChannels: 1, sampleRate: buffer.sampleRate });
    one.copyToChannel(buffer.getChannelData(0).subarray(at, at + one.length) as Float32Array<ArrayBuffer>, 0);
    return whole(one);
  }

  private async turn(name: string) {
    await new Promise<void>((go) => { this.line.set(name, go); });
    try { return await this.open(name, true); } finally { this.busy--; this.next(); }
  }
  private begin(name: string) { const go = this.line.get(name); if (go) { this.line.delete(name); this.busy++; go(); } }
  private next() { for (const name of [...this.line.keys()]) if (this.busy < QUIET) this.begin(name); }

  private async open(name: string, later: boolean) {
    const { rate, channels, click } = PACKS[name];
    const r = await fetch(assetUrl(`assets/audio/${name}.mp3`), { priority: later ? 'low' : 'auto' });
    if (!r.ok) throw new Error(`${name}.mp3: ${r.status}`);
    const buffer = await new OfflineAudioContext(channels, 1, rate).decodeAudioData(await r.arrayBuffer());
    // every decoder adds a different bit of silence at the beginning or takes some away; the click at the start of the file tells how much it was
    const d = buffer.getChannelData(0), end = Math.min(d.length, Math.round(0.14 * buffer.sampleRate));
    let peak = 0;
    for (let i = 1; i < end; i++) if (d[i] > d[peak]) peak = i;
    if (d[peak] < 0.4) throw new Error(`${name}.mp3: no click`);
    return { buffer, shift: peak / buffer.sampleRate - click / rate };
  }

  /** Frees the memory of files nobody needs any more. */
  drop(gone: (name: string) => boolean) { for (const name of this.packs.keys()) if (gone(name) && !this.line.has(name)) this.packs.delete(name); }
}
