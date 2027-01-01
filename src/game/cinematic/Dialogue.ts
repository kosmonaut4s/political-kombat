/** One subtitle: when it comes, how long it stays. */
export interface Line { text: string; at: number; for: number }

/** Somebody who reads the lines out. The scene waits for a voice that needs longer than the eye. */
export interface Voice { say(text: string): void; stop(): void; readonly busy: boolean }

/** What fits into two rows on a phone. */
const LONGEST = 92;
/** Characters a second somebody reads who also looks at a picture. */
const READ = 15.5;
const PAUSE = 0.18;
/** How much longer than reading a voice may take before the scene goes on without it. */
const PATIENCE = 1.7;

/** Cuts a sentence that is too long where somebody who reads it out would take a breath. */
function breathe(s: string): string[] {
  if (s.length <= LONGEST) return [s];
  let best = -1, far = Infinity;
  for (const m of s.matchAll(/[,:;] | (?=(?:und|oder|aber|dass|ob) )/g)) {
    const i = m.index + (m[0].length > 1 ? 1 : 0), d = Math.abs(i - s.length / 2);
    if (d < far && i > 18 && s.length - i > 18) { far = d; best = i; }
  }
  if (best < 0) best = s.lastIndexOf(' ', LONGEST);
  return best <= 0 ? [s] : [...breathe(s.slice(0, best).trim()), ...breathe(s.slice(best).trim())];
}

/** A paragraph as subtitles: whole sentences where they fit, short ones together. Nothing is left out and nothing is reworded. */
export function subtitles(text: string): string[] {
  const out: string[] = [];
  for (const s of text.match(/(?:\bDr\.\s|[^.!?])+(?:[.!?]+[“”"]?(?=\s|$)|[.!?](?=\S)|$)+/g) ?? [text]) {
    for (const part of breathe(s.trim())) {
      const last = out[out.length - 1];
      if (last && last.length + part.length + 1 <= LONGEST && (last.length < 34 || part.length < 34)) out[out.length - 1] = `${last} ${part}`;
      else if (part) out.push(part);
    }
  }
  return out;
}

/** The same with times, one after the other from `from` seconds on. */
export function schedule(text: string, from = 0): Line[] {
  let at = from;
  return subtitles(text).map((t) => { const l = { text: t, at, for: Math.max(2, 0.9 + t.length / READ) }; at += l.for + PAUSE; return l; });
}

/**
 * The narrator of a scene. Only the narrator speaks: the figures are caricatures of real people, and a sentence in their mouth could be
 * taken for something they have said.
 */
export class DialogueController {
  readonly lines: Line[];
  /** what is on the screen now */
  line: string | null = null;
  private next = 0;
  private waited = 0;
  private voice: Voice | null;

  constructor(text: string, from = 0, voice: Voice | null = null) { this.lines = schedule(text, from); this.voice = voice; }
  /** seconds until the last line is over */
  get length(): number { const l = this.lines[this.lines.length - 1]; return l ? l.at + l.for : 0; }

  /** `t` is the time of the beat. Comes back with false while the voice has not finished a line whose time is up: then the beat has to wait. */
  update(t: number, dt: number): boolean {
    const now = this.next ? this.lines[this.next - 1] : null, later = this.lines[this.next];
    if (now && t >= now.at + now.for) {
      if (this.voice?.busy && this.waited < now.for * (PATIENCE - 1)) { this.waited += dt; return false; }
      this.line = null;
    }
    if (later && t >= later.at) { this.next++; this.waited = 0; this.line = later.text; this.voice?.say(later.text); }
    return true;
  }
  /** The voice falls silent with a picture that stands still, and begins its sentence again when it goes on. */
  hush(on: boolean) { if (on) this.voice?.stop(); else if (this.line) this.voice?.say(this.line); }
  stop() { this.line = null; this.next = this.lines.length; this.voice?.stop(); }
}
