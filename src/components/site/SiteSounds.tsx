import { useEffect, useRef, useState } from 'react';
import { audio } from '@/game/audio/AudioManager';
import { inventory, type Piece } from '@/game/audio/inventory';
import { Stock, whole } from '@/game/audio/Stock';

// Only for development and only in German, like the rest of the board.

/** Every sound that has a recording in it since 0.20: what it is called here, and its name in the game. */
export const TRIALS: readonly (readonly [group: string, sounds: Readonly<Record<string, string>>])[] = [
  ['Kampf', {
    hitLight: 'Leichter Schlag', hitHeavy: 'Schwerer Schlag', hitKick: 'Tritt', hitKickHeavy: 'Schwerer Tritt', hitCrush: 'Wuchtiger Treffer', block: 'Block', blockHeavy: 'Schwerer Block', parry: 'Parade', counter: 'Konter', grab: 'Griff', fall: 'Sturz', knockdown: 'Niederschlag',
    whiffLight: 'Schlag ins Leere', whiffHeavy: 'Schwerer Schlag ins Leere', whiffKick: 'Tritt ins Leere', jump: 'Sprung', land: 'Landung', dodge: 'Ausweichen', hitMetal: 'Treffer: Metall', hitEnergy: 'Treffer: Energie', hitFire: 'Treffer: Hitze', hitWind: 'Treffer: Wind', hitShock: 'Treffer: Strom',
    armor: 'Panzerung', tech: 'Griff gelöst', special: 'Spezialtechnik', ultimate: 'Ultimate', finisherStart: 'Finisher beginnt', finisherHit: 'Finisher trifft', ko: 'K. o.', spawn: 'Auftritt', expire: 'Verglühen', noEnergy: 'Keine Energie', heal: 'Erholung', thunder: 'Donner', cheer: 'Jubel', ooh: 'Raunen', cameraFlash: 'Kamera',
  }],
  ['Oberfläche und Menü', { uiMove: 'Auswahl', uiConfirm: 'Bestätigen', uiBack: 'Zurück', uiError: 'Geht nicht', uiStart: 'Start', uiToggle: 'Schalter', uiSlide: 'Regler', uiPage: 'Neue Seite', uiOnline: 'Online', uiFight: 'Kampf beginnt', uiArena: 'Arena', uiLock: 'Gewählt', uiBoss: 'Boss', uiLegend: 'Legende', gong: 'Hammer im Plenum', tick: 'Zeit', whoosh: 'Wischen' }],
  ['Schritte, Regen, Stadt, Menschen', {
    stepStone: 'Schritte, trocken', stepWet: 'Schritte, nass', stepHall: 'Schritte in der Halle', cobble: 'Schritte auf Kopfstein', plate: 'Schritte auf Metall', turf: 'Schritte auf Gras', rain: 'Regen', roof: 'Regen auf dem Dach', wind: 'Wind', draught: 'Zugluft', leaves: 'Blätter', water: 'Wasser', fountain: 'Brunnen am Alexanderplatz', crickets: 'Grillen', traffic: 'Verkehr', crowd: 'Menschen', throng: 'Gedränge in der Halle', stall: 'Imbiss', pigeons: 'Tauben', laughM: 'Lachen (Mann)', laughF: 'Lachen (Frau)', clock: 'Turmuhr', neon: 'Leuchtschrift', vent: 'Lüftung', factory: 'Fabrik', clank: 'Metall in der Ferne', hall: 'Bahnhofshalle',
    'place/storm': 'Arena: Unwetter', 'place/night': 'Arena: Nacht', 'place/hall': 'Arena: Saal', 'place/plaza': 'Arena: Platz', 'place/studio': 'Arena: Studio', 'place/press': 'Arena: Presse', 'place/lobby': 'Foyer',
  }],
  ['Fahrzeuge und Bahn', { car: 'Auto fährt vorbei', bus: 'Bus fährt vorbei', moto: 'Motorrad', bike: 'Fahrrad', scooter: 'Roller', tyres: 'Reifen auf nasser Straße', start: 'Anfahren', brake: 'Bremse', horn: 'Hupe', taxi: 'Flugtaxi', flyer: 'Flugtaxi fliegt vorbei', rotor: 'Fluggerät in der Ferne', drone: 'Drohne', swarm: 'Drohnenschwarm', brush: 'Kehrroboter', servo: 'Roboter fährt', snap: 'Platte am Robotertaxi rastet ein', boat: 'Boot', patrol: 'Streifenboot', rails: 'Straßenbahn', tram: 'Glocke der Straßenbahn', sbahn: 'S-Bahn', metro: 'U-Bahn, innen', whine: 'U-Bahn, Antrieb', squeal: 'U-Bahn in der Kurve', doors: 'Türen', steps: 'Rolltreppe' }],
  ['Licht, Reparatur, Partys', { glide: 'Lichtlauf am Bordstein', buff: 'Das Licht erwacht', combo: 'Repariert', teleport: 'Lichtsprung', boom: 'Feuerwerk', crackle: 'Funkenregen' }],
];
interface Kit { ctx: AudioContext; stock: Stock; old: Map<string, AudioBuffer>; turn: Map<string, number>; src?: AudioBufferSourceNode; /** what was tapped last: whatever arrives later than that is not wanted any more */ asked: string }
/** The variants of a sound. */
export const piecesOf = (id: string, all: readonly Piece[]) => all.filter((p) => p.key === id || p.key.startsWith(`${id}/`) || p.key.startsWith(`city/${id}/`));

/** Every sound as it was and as it is now. What it was, the synthesiser of the game works out at once: its recipes are still there, for when a file is missing. */
export function SiteSounds() {
  const [on, setOn] = useState(''), [all] = useState(() => inventory([])), kit = useRef<Kit | null>(null);
  useEffect(() => { audio.music(null, 0.3); audio.ambience('none'); return () => { void kit.current?.ctx.close(); kit.current = null; }; }, []);
  const play = async (id: string, fresh: boolean) => {
    const name = `${id}|${fresh ? 'neu' : 'vorher'}`, k: Kit = (kit.current ??= { ctx: new AudioContext(), stock: new Stock(), old: new Map(), turn: new Map(), asked: '' }), again = on === name;
    k.src?.stop(); k.src = undefined; k.asked = again ? '' : name; setOn(k.asked);
    if (again) return;
    void k.ctx.resume();
    const list = piecesOf(id, all), n = k.turn.get(name) ?? 0, piece = list[n % list.length]; k.turn.set(name, n + 1);
    const cut = fresh ? await k.stock.get(piece.key) : whole(k.old.get(piece.key) ?? await piece.render());
    if (k.asked !== name) return;
    if (!cut) { k.asked = ''; setOn(''); return; }
    if (!fresh) k.old.set(piece.key, cut.buffer);
    const src = k.ctx.createBufferSource(), gain = k.ctx.createGain();
    // the beds of the city are made to lie far below everything else; both of a pair are raised alike
    src.buffer = cut.buffer; gain.gain.value = piece.loop ? 2.5 : 0.9; src.connect(gain).connect(k.ctx.destination);
    if (piece.loop) { src.loop = true; src.loopStart = cut.from; src.loopEnd = cut.from + cut.seconds; src.start(0, cut.from); } else src.start(0, cut.from, cut.seconds);
    src.onended = () => { if (k.src === src) { k.src = undefined; setOn(''); } }; k.src = src;
  };
  return (
    <section className="sheet mt-4 p-5" data-testid="site-sounds">
      <p className="label text-gold">Hörprobe</p>
      <h2 className="title text-2xl">Alle Klänge: vorher und neu</h2>
      <p className="mt-1">Tippe auf „Vorher“ oder „Neu“. Noch einmal tippen hält den Klang an. Viele Klänge haben mehrere Fassungen: Jedes Tippen spielt die nächste.</p>
      {TRIALS.map(([group, sounds]) => (
        <details key={group} className="mt-3 border-t border-edge pt-3">
          <summary className="cursor-pointer text-lg">{group} ({Object.keys(sounds).length})</summary>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">{Object.entries(sounds).map(([id, title]) => (
            <li key={id} className="flex items-center justify-between gap-3"><span>{title}</span><span className="seg shrink-0">{([false, true] as const).map((fresh) => { const name = fresh ? 'neu' : 'vorher'; return <button key={name} type="button" aria-pressed={on === `${id}|${name}`} aria-label={`${title}: ${name}`} data-sound="none" data-trial={`${id}|${name}`} onClick={() => void play(id, fresh)}>{fresh ? 'Neu' : 'Vorher'}</button>; })}</span></li>
          ))}</ul>
        </details>
      ))}
    </section>
  );
}
