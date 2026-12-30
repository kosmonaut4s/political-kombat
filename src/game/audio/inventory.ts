import { type Place, renderAmbience, SCENES } from './ambience';
import { CITY, CITY_IDS, renderCity } from './city';
import { renderInstrument } from './instruments';
import { PARTS, partVariants, renderSignature, SIGNATURES } from './recipes/signatures';
import { compile, OPENING } from './Sequencer';
import { renderSfx, SFX, SFX_IDS } from './sfx';
import { type MusicId, TRACKS } from './tracks';
import { EFFORT_KINDS, effortVariants, renderEffort, STREET } from './voice';

/** One sound and the file it belongs to. `loop`: it is played round and round. */
export interface Piece { key: string; pack: string; loop?: boolean; render(): Promise<AudioBuffer> }

/**
 * Every sound the game can ask for. Only `tools/render-sounds.mjs`, which writes them into files, and the test that looks whether one is missing need
 * this list; the game itself asks by key and works out what it does not find. `voices`: the pitches of all fighters; those of the street come on top.
 */
export function inventory(voices: readonly number[]): Piece[] {
  const all = new Map<string, Piece>(), add = (p: Piece) => { if (!all.has(p.key)) all.set(p.key, p); };
  for (const id of SFX_IDS) for (let v = 0; v < SFX[id].variants; v++) add({ key: `${id}/${v}`, pack: SFX[id].priority < 2 ? 'interface' : SFX[id].priority < 3 ? 'fight' : 'special', render: () => renderSfx(id, v) });
  // who is chosen is heard in the menu; the techniques lie in a file for each figure, and a fight fetches two of them
  for (const id of Object.keys(SIGNATURES)) { add({ key: `pick:${id}/0`, pack: 'picks', render: () => renderSignature(id, 'pick', 0) }); for (const part of PARTS) for (let v = 0; v < partVariants(part); v++) add({ key: `sig:${id}:${part}/${v}`, pack: `sig_${id}`, render: () => renderSignature(id, part, v) }); }
  // The menu is heard first of all, while everything else is still on its way: what its music begins with lies in files of its own, 300 KB instead of 1.8 MB.
  for (const id of ['menu', ...Object.keys(TRACKS)] as MusicId[]) for (const s of compile(TRACKS[id]).samples) add({ key: s.key, pack: `${id === 'menu' && !s.layer && s.first < OPENING ? 'title' : 'music'}_${s.inst.toLowerCase()}`, render: () => renderInstrument(s.inst, s.zone, s.variant) });
  for (const id of Object.keys(SCENES) as Place[]) add({ key: `place/${id}`, pack: `place_${id}`, loop: true, render: () => renderAmbience(id) });
  // each in a file of its own: most of them are only fetched where they are heard
  for (const id of CITY_IDS) for (let v = 0; v < CITY[id].variants; v++) add({ key: `city/${id}/${v}`, pack: `city_${id}`, loop: CITY[id].loop, render: () => renderCity(id, v) });
  for (const hz of new Set([...voices, ...STREET.m, ...STREET.f])) for (const kind of EFFORT_KINDS) for (let v = 0; v < effortVariants(kind); v++) add({ key: `${kind}:${hz}/${v}`, pack: `voice_${hz}`, render: () => renderEffort(hz, kind, v) });
  return [...all.values()];
}
