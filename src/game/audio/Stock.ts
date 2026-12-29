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

/** Files of music: a track needs a few of their notes, and those are all that stays in memory. Of every other file each sound is used. */
const NOTES = /^(music|title)_/;
/** Samples kept around a note that is copied out: played at another speed, the first and the last one are mixed with their neighbours. */
const RIM = 2;

/** One file: the sounds that are at hand once it has been read. */
interface File { made: Promise<ReadonlyMap<string, Cut> | null>; cuts?: Map<string, Cut> }

/**
 * Sounds that lie ready as files. `tools/render-sounds.mjs` has rendered them with the synthesiser of the game and put those that are needed together
 * into one file. The browser reads it beside the picture, on a thread of its own, so nothing stops for it.
 */
export class Stock {
  private readonly files = new Map<string, File>();
  /** Files that wait for their turn, each with what begins it, and how many have had it and are not there yet. */
  private readonly line = new Map<string, () => void>();
  private busy = 0;
  /** What somebody waits for, file by file, until it has been read. */
  private readonly asked = new Map<string, Set<string>>();
  private readonly soon: (key: string) => boolean;

  /** `soon`: which notes will be needed although nobody has asked for them yet. They are kept when their file is read, so that it is not read again in the middle of a fight. */
  constructor(soon: (key: string) => boolean = () => false) { this.soon = soon; }

  /** Null when there is no such sound, or when its file cannot be fetched or read: then the synthesiser makes it. `later`: there is no hurry. */
  async get(key: string, later = false): Promise<Cut | null> {
    const name = HOME.get(key);
    if (!name) return null;
    const old = this.files.get(name);
    // a file may have been read for other notes only: then it is read once more, and what is known of it stays as it is
    let file = old?.cuts && !old.cuts.has(key) ? undefined : old;
    if (!file?.cuts) { const asked = this.asked.get(name); if (asked) asked.add(key); else this.asked.set(name, new Set([key])); }
    if (!file) {
      const known = old?.cuts, mine: File = file = { made: (later ? this.turn(name, known) : this.open(name, false, known)).catch(() => null) };
      this.files.set(name, mine);
      void mine.made.then((cuts) => {
        if (cuts) mine.cuts = cuts as Map<string, Cut>;
        // whoever asks after a lost connection has better luck
        else if (this.files.get(name) === mine) { this.asked.delete(name); if (old) this.files.set(name, old); else this.files.delete(name); }
      });
      this.next();
    } else if (!later) this.begin(name);
    return (await file.made)?.get(key) ?? null;
  }

  private async turn(name: string, known?: ReadonlyMap<string, Cut>) {
    await new Promise<void>((go) => { this.line.set(name, go); });
    try { return await this.open(name, true, known); } finally { this.busy--; this.next(); }
  }
  private begin(name: string) { const go = this.line.get(name); if (go) { this.line.delete(name); this.busy++; go(); } }
  private next() { for (const name of [...this.line.keys()]) if (this.busy < QUIET) this.begin(name); }

  private async open(name: string, later: boolean, known?: ReadonlyMap<string, Cut>) {
    const { rate, channels, click, sounds } = PACKS[name];
    const r = await fetch(assetUrl(`assets/audio/${name}.mp3`), { priority: later ? 'low' : 'auto' });
    if (!r.ok) throw new Error(`${name}.mp3: ${r.status}`);
    const buffer = await new OfflineAudioContext(channels, 1, rate).decodeAudioData(await r.arrayBuffer());
    // every decoder adds a different bit of silence at the beginning or takes some away; the click at the start of the file tells how much it was
    const d = buffer.getChannelData(0), end = Math.min(d.length, Math.round(0.14 * buffer.sampleRate));
    let peak = 0;
    for (let i = 1; i < end; i++) if (d[i] > d[peak]) peak = i;
    if (d[peak] < 0.4) throw new Error(`${name}.mp3: no click`);
    const shift = peak / buffer.sampleRate - click / rate, notes = NOTES.test(name), cuts = new Map<string, Cut>();
    const wanted = (key: string) => !cuts.has(key) && (!notes || this.asked.get(name)?.has(key) || this.soon(key));
    for (let key; (key = Object.keys(sounds).find(wanted)) !== undefined;) {
      const [from, length, mono] = sounds[key], old = known?.get(key), cut = { buffer, from: from / rate + shift, seconds: length / rate };
      // a panner is louder for one channel than for two that are the same
      cuts.set(key, old ?? (mono && buffer.numberOfChannels > 1 ? copy(cut, 0, 1) : notes ? copy(cut, RIM) : cut));
      // a picture may be drawn between two notes, and whoever asks meanwhile is served as well
      if (notes && !old) await new Promise((go) => { setTimeout(go); });
    }
    this.asked.delete(name);
    return cuts;
  }

  /** Frees the memory of files nobody needs any more. */
  drop(gone: (name: string) => boolean) { for (const name of this.files.keys()) if (gone(name) && !this.line.has(name)) this.files.delete(name); }
  /** Frees the notes nobody needs any more. */
  trim(used: (key: string) => boolean) {
    for (const [name, { cuts }] of this.files) {
      if (!cuts || !NOTES.test(name)) continue;
      for (const key of cuts.keys()) if (!used(key)) cuts.delete(key);
      if (!cuts.size) this.files.delete(name);
    }
  }
}

/** The same piece in a buffer of its own, so that the rest of the recording can go. */
function copy({ buffer, from, seconds }: Cut, rim: number, channels = buffer.numberOfChannels): Cut {
  const { sampleRate } = buffer, start = Math.round(from * sampleRate), at = Math.max(0, start - rim), length = Math.min(buffer.length, start + Math.round(seconds * sampleRate) + rim) - at;
  const own = new AudioBuffer({ length, numberOfChannels: channels, sampleRate });
  for (let c = 0; c < channels; c++) own.copyToChannel(buffer.getChannelData(c).subarray(at, at + length) as Float32Array<ArrayBuffer>, c);
  return rim ? { buffer: own, from: from - at / sampleRate, seconds } : whole(own);
}
