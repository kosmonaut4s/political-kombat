/** Build tool: renders every sound the game can ask for. Driven by tools/render-sounds.mjs. */
import { inventory } from '@/game/audio/inventory';
import { effortPitch } from '@/game/audio/voice';
import { ROSTER } from '@/game/characters/roster';

const pieces = inventory(ROSTER.map((c) => effortPitch(c.voice)));
/** Seconds: silence between two sounds, so that nothing of the next one is heard in the file format's short echo, and what a loop is lengthened by at both ends. */
const GAP = 0.06, SEAM = 0.25;

/** All sounds of a file one after the other. `click` says where the peak is by which the game finds out how much silence its decoder adds or takes away. */
async function render(pack: string) {
  const list = pieces.filter((p) => p.pack === pack), done: { key: string; loop: boolean; b: AudioBuffer }[] = [];
  for (const p of list) done.push({ key: p.key, loop: !!p.loop, b: await p.render() });
  const rate = done[0].b.sampleRate, channels = Math.max(...done.map((d) => d.b.numberOfChannels)), gap = Math.round(GAP * rate), seam = Math.round(SEAM * rate), click = Math.round(0.08 * rate);
  if (done.some((d) => d.b.sampleRate !== rate)) throw new Error(`${pack}: more than one sample rate`);
  const sounds: Record<string, [from: number, length: number, mono?: 1]> = {};
  let at = click + gap;
  for (const { key, loop, b } of done) { const from = at + (loop ? seam : 0); sounds[key] = b.numberOfChannels < channels ? [from, b.length, 1] : [from, b.length]; at = from + b.length + (loop ? seam : 0) + gap; }
  const pcm = new Float32Array(at * channels);
  for (let c = 0; c < channels; c++) {
    for (let i = -30; i <= 30; i++) pcm[(click + i) * channels + c] = 0.85 * Math.exp(-((i / 8) ** 2));
    for (const { key, loop, b } of done) {
      const d = b.getChannelData(Math.min(c, b.numberOfChannels - 1)), [from] = sounds[key], n = d.length, more = loop ? seam : 0;
      for (let i = -more; i < n + more; i++) pcm[(from + i) * channels + c] = d[(i + n) % n];
    }
  }
  let text = ''; const bytes = new Uint8Array(pcm.buffer);
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return { rate, channels, click, sounds, pcm: btoa(text) };
}

Object.assign(window, { packs: [...new Set(pieces.map((p) => p.pack))], renderPack: render });
