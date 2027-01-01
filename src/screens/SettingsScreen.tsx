import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { TouchControls } from '@/components/touch/TouchControls';
import { Backdrop } from '@/components/ui/Backdrop';
import { Choice, Field, Range, Toggle } from '@/components/ui/fields';
import { Screen } from '@/components/ui/Screen';
import { audio } from '@/game/audio/AudioManager';
import { type Action, ACTION_LABEL, ACTIONS, keyName, loadKeyboardLayout, padName } from '@/game/input/actions';
import { gamepads } from '@/game/input/gamepads';
import type { QualitySetting } from '@/game/rendering/quality';
import { announce, announcerAvailable } from '@/services/announcer';
import { useBack } from '@/hooks/useBack';
import { useFocus } from '@/hooks/useFocus';
import { useMedia } from '@/hooks/useMedia';
import { useMusic } from '@/hooks/useMusic';
import { eraseAll } from '@/services/storage';
import { useProgress } from '@/store/progress';
import { useEnergy } from '@/store/energy';
import { useGuide } from '@/store/guide';
import { useWallet } from '@/store/wallet';
import { type LiveMenuSetting, useSettings } from '@/store/settings';
import { useT } from '@/hooks/useT';
import { loadLanguage, type Language } from '@/i18n';

const TABS = [['graphics', 'Grafik'], ['audio', 'Ton'], ['controls', 'Steuerung'], ['touch', 'Touch'], ['game', 'Spielregeln']] as const;
type Tab = (typeof TABS)[number][0];
const QUALITY: readonly (readonly [QualitySetting, string])[] = [['AUTO', 'Auto'], ['LOW', 'Niedrig'], ['MEDIUM', 'Mittel'], ['HIGH', 'Hoch'], ['ULTRA', 'Ultra']];
const STAGE: readonly (readonly [LiveMenuSetting, string])[] = [['AUTO', 'Auto'], ['ON', 'An'], ['OFF', 'Aus']];
const LEVELS = [[0.1, 'Ortsverein'], [0.45, 'Landtag'], [0.75, 'Bundestag'], [1, 'Kanzleramt']] as const;

/** All settings; also shown inside the pause menu. */
export function SettingsPanel() {
  const [tab, setTab] = useState<Tab>('graphics'), s = useSettings(), t = useT();
  return (
    <div>
      <Field label="Sprache" hint="Menü, Texte und Ansage. 3D-Schilder wechseln beim nächsten Kampf und beim nächsten Besuch in Berlin."><Choice label="Sprache" value={s.general.language} options={[['de', 'Deutsch'], ['en', 'English'], ['lt', 'Lietuvių'], ['ru', 'Русский']] as const} onChange={(language: Language) => void loadLanguage(language).then(() => s.patch('general', { language }))} /></Field>
      <div className="seg my-3" role="tablist" aria-label={t('Bereich')}>{TABS.map(([id, name]) => <button key={id} type="button" role="tab" aria-selected={tab === id} aria-pressed={tab === id} onClick={() => setTab(id)}>{t(name)}</button>)}</div>
      {tab === 'graphics' && <Graphics />}{tab === 'audio' && <Sound />}{tab === 'controls' && <Controls />}{tab === 'touch' && <Touch />}{tab === 'game' && <Rules />}
      <button type="button" className="btn mt-5" onClick={() => s.reset(tab)}>{t('Bereich zurücksetzen')}</button>
    </div>
  );
}

function Graphics() {
  const g = useSettings((s) => s.graphics), patch = useSettings((s) => s.patch), set = (c: Partial<typeof g>) => patch('graphics', c);
  return (
    <>
      <Field label="Qualität" hint="Auto misst die Bildrate und senkt die Stufe, wenn es ruckelt."><Choice label="Qualität" value={g.quality} options={QUALITY} onChange={(quality) => set({ quality })} /></Field>
      <Field label="Lebendiges Menü" hint="Bewegte Figuren hinter den Menüs und die Story als 3D-Szenen. Auto lässt beides weg, wo Gerät oder Verbindung dafür zu schwach sind; gilt ab dem nächsten Start."><Choice label="Lebendiges Menü" value={g.liveMenu} options={STAGE} onChange={(liveMenu) => set({ liveMenu })} /></Field>
      <Field label="Bildrate anzeigen"><Toggle label="Bildrate anzeigen" value={g.showFps} onChange={(showFps) => set({ showFps })} /></Field>
      <Field label="Kameraabstand"><Range label="Kameraabstand" min={0.85} max={1.3} step={0.05} value={g.distance} onChange={(distance) => set({ distance })} /></Field>
      <Field label="Kamerawackeln"><Range label="Kamerawackeln" value={g.shake} onChange={(shake) => set({ shake })} /></Field>
      <Field label="Zoom bei schweren Treffern"><Range label="Zoom bei schweren Treffern" value={g.punch} onChange={(punch) => set({ punch })} /></Field>
      <Field label="Ruhige Darstellung" hint="Schwächt Blitze, Wackeln und Bildeffekte ab."><Toggle label="Ruhige Darstellung" value={g.reducedMotion} onChange={(reducedMotion) => set({ reducedMotion })} /></Field>
    </>
  );
}
function Sound() {
  const a = useSettings((s) => s.audio), patch = useSettings((s) => s.patch), set = (c: Partial<typeof a>) => patch('audio', c);
  return (
    <>
      <Field label="Ton" hint="Aus macht alles stumm. Deine Regler bleiben, wie sie sind."><Toggle label="Ton" value={!a.muted} onChange={(on) => set({ muted: !on })} /></Field>
      <Field label="Gesamt"><Range label="Gesamtlautstärke" value={a.master} onChange={(master) => set({ master })} /></Field>
      <Field label="Musik"><Range label="Musik" value={a.music} onChange={(music) => set({ music })} /></Field>
      <Field label="Oberfläche" hint="Knöpfe, Auswahl und Hinweise"><Range label="Oberfläche" value={a.ui} onChange={(ui) => { set({ ui }); audio.play('uiConfirm'); }} /></Field>
      <Field label="Kampf" hint="Schläge, Tritte, Blocks und Stürze"><Range label="Kampf" value={a.combat} onChange={(combat) => { set({ combat }); audio.play('hitHeavy'); }} /></Field>
      <Field label="Spezialeffekte" hint="Techniken, Ultimates und Finisher"><Range label="Spezialeffekte" value={a.special} onChange={(special) => { set({ special }); audio.play('hitEnergy'); }} /></Field>
      <Field label="Umgebung" hint="Stadt, Wetter, Publikum und Schritte"><Range label="Umgebung" value={a.ambience} onChange={(ambience) => { set({ ambience }); audio.play('ooh', { gain: 0.6 }); }} /></Field>
      <Field label="Stimmen" hint="Synthetische Rufe ohne Worte"><Range label="Stimmen" value={a.voice} onChange={(voice) => { set({ voice }); audio.effort(140, 'light'); }} /></Field>
      <Field label="Sparsamer Klang" hint="Weniger Stimmen und Schichten gleichzeitig. Auto schaltet ihn auf schwachen Handys ein."><Choice label="Sparsamer Klang" value={a.lean} options={[['AUTO', 'Auto'], ['ON', 'An'], ['OFF', 'Aus']] as const} onChange={(lean) => set({ lean })} /></Field>
      <Field label="Ansage" hint={announcerAvailable() ? 'Liest Runden, Ergebnisse und die Story mit der Computerstimme Deines Geräts vor.' : 'Dieser Browser hat keine Sprachausgabe.'}>{announcerAvailable() && <Toggle label="Ansage" value={a.announcer} onChange={(announcer) => { set({ announcer }); if (announcer) setTimeout(() => announce('Debatte eröffnet!'), 50); }} />}</Field>
    </>
  );
}
/** Buttons that are down at this moment, on every controller. */
const pressed = () => new Set(gamepads().flatMap((g) => g.buttons.flatMap((b, i) => (b.pressed ? [`${g.index}:${i}`] : []))));
/** `held`: what was down already when the field was opened. It counts again once it has been let go. */
interface Capture { kind: 'key' | 'pad'; player: 0 | 1; action: Action; held: Set<string> }
function Controls() {
  const c = useSettings((s) => s.controls), { patch, bindKey, bindPad } = useSettings.getState(), [wait, setWait] = useState<Capture | null>(null), [, relabel] = useState(0), t = useT();
  useEffect(() => { void loadKeyboardLayout().then(() => relabel(1)); }, []);
  useEffect(() => {
    if (!wait) return;
    const key = (e: KeyboardEvent) => {
      e.preventDefault(); e.stopImmediatePropagation();
      if (wait.kind === 'key' && (e.code !== 'Escape' || wait.action === 'pause')) bindKey(wait.player, wait.action, e.code);
      setWait(null);
    };
    addEventListener('keydown', key, true);
    let raf = 0; const held = new Set(wait.held);
    const poll = () => {
      raf = requestAnimationFrame(poll);
      const now = pressed();
      for (const n of now) if (!held.has(n)) { bindPad(wait.action, Number(n.split(':')[1])); setWait(null); return; }
      for (const n of held) if (!now.has(n)) held.delete(n);
    };
    if (wait.kind === 'pad') raf = requestAnimationFrame(poll);
    return () => { removeEventListener('keydown', key, true); cancelAnimationFrame(raf); };
  }, [wait, bindKey, bindPad]);
  const cell = (kind: 'key' | 'pad', player: 0 | 1, action: Action, text: string) => {
    const on = wait?.kind === kind && wait.player === player && wait.action === action;
    return <button type="button" className={`min-h-10 w-full px-2 ${on ? 'bg-signal text-white' : 'bg-[#232730] hover:bg-[#30353f]'}`} data-capture={on ? '' : undefined} aria-label={`${t(ACTION_LABEL[action])}, ${kind === 'pad' ? 'Gamepad' : t('Tastatur {n}', { n: player + 1 })}: ${text}`} onClick={() => setWait(on ? null : { kind, player, action, held: pressed() })}>{on ? t(kind === 'pad' ? 'Knopf drücken' : 'Taste drücken') : text}</button>;
  };
  return (
    <>
      <p className="mb-3 text-[0.95rem] text-mute">{t('Feld anklicken und die neue Taste drücken. Gamepads werden erkannt, sobald ein Knopf gedrückt wurde.')}</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[34rem] border-separate border-spacing-1 text-[0.95rem]">
          <thead><tr className="label text-left text-mute"><th className="font-semibold">{t('Aktion')}</th><th>{t('Tastatur 1')}</th><th>{t('Tastatur 2')}</th><th>{t('Gamepad')}</th></tr></thead>
          <tbody>{ACTIONS.map((a) => <tr key={a}><td className="pr-3 font-semibold">{t(ACTION_LABEL[a])}</td><td>{cell('key', 0, a, c.keys[0][a].map((k) => t(keyName(k))).join(' / ') || '–')}</td><td>{cell('key', 1, a, c.keys[1][a].map((k) => t(keyName(k))).join(' / ') || '–')}</td><td>{cell('pad', 0, a, c.pad[a].map((b) => t(padName(b))).join(' / ') || '–')}</td></tr>)}</tbody>
        </table>
      </div>
      <Field label="Totzone der Sticks"><Range label="Totzone" min={0.1} max={0.9} value={c.deadZone} onChange={(deadZone) => patch('controls', { deadZone })} /></Field>
      <Field label="Vibration"><Toggle label="Vibration" value={c.vibration} onChange={(vibration) => patch('controls', { vibration })} /></Field>
    </>
  );
}
/** The arrangement of the buttons, over the whole screen. Going back ends it and leaves the settings below it open. */
function Arrange({ onDone }: { onDone: () => void }) {
  const t = useT(), box = useRef<HTMLDivElement>(null);
  useBack(onDone); useFocus(box);
  return <div ref={box} className="fixed inset-0 z-50" data-modal=""><TouchControls edit /><button type="button" className="btn btn-red absolute top-4 left-1/2 -translate-x-1/2" onClick={onDone}>{t('Fertig')}</button></div>;
}
function Touch() {
  const touch = useSettings((s) => s.touch), patch = useSettings((s) => s.patch), [edit, setEdit] = useState(false), t = useT();
  return (
    <>
      <Field label="Größe"><Range label="Größe der Knöpfe" min={0.7} max={1.4} value={touch.scale} onChange={(scale) => patch('touch', { scale })} /></Field>
      <Field label="Deckkraft"><Range label="Deckkraft" min={0.15} max={1} value={touch.opacity} onChange={(opacity) => patch('touch', { opacity })} /></Field>
      <Field label="Taste zum Springen" hint="Springen geht auch mit dem Steuerkreuz nach oben."><Toggle label="Taste zum Springen" value={touch.jump} onChange={(jump) => patch('touch', { jump })} /></Field>
      <Field label="Anordnung" hint="Jeden Knopf mit dem Finger dorthin ziehen, wo er hinsoll."><button type="button" className="btn" onClick={() => setEdit(true)}>{t('Anordnung ändern')}</button></Field>
      {edit && <Arrange onDone={() => setEdit(false)} />}
    </>
  );
}
function Rules() {
  const g = useSettings((s) => s.game), patch = useSettings((s) => s.patch), set = (c: Partial<typeof g>) => patch('game', c), clear = useProgress((s) => s.clear), [sure, setSure] = useState(false), t = useT();
  return (
    <>
      <Field label="Rundensiege zum Gewinn"><Choice label="Rundensiege" value={g.rounds} options={[[1, '1'], [2, '2'], [3, '3']] as const} onChange={(rounds) => set({ rounds })} /></Field>
      <Field label="Redezeit pro Runde"><Choice label="Redezeit" value={g.time} options={[[45, '45'], [60, '60'], [99, '99'], [0, 'Ohne']] as const} onChange={(time) => set({ time })} /></Field>
      <Field label="Stärke des Computers"><Choice label="Stärke" value={LEVELS.reduce((a, b) => (Math.abs(b[0] - g.difficulty) < Math.abs(a[0] - g.difficulty) ? b : a))[0]} options={LEVELS} onChange={(difficulty) => set({ difficulty })} /></Field>
      <Field label="Schlussworte" hint="Slapstick-Finisher nach dem letzten Rundensieg. Jeder Angriffsknopf überspringt sie."><Toggle label="Schlussworte" value={g.finishers} onChange={(finishers) => set({ finishers })} /></Field>
      <Field label="Erfundene Namen" hint="Zeigt Bezeichnungen wie „Der Schweiger“ statt der Namen."><Toggle label="Erfundene Namen" value={g.fictional} onChange={(fictional) => set({ fictional })} /></Field>
      <Field label="Passanten sprechen mich an" hint="Fremde fordern Dich heraus oder greifen an. Aus: Nur Du fängst an."><Toggle label="Passanten sprechen mich an" value={g.encounters} onChange={(encounters) => set({ encounters })} /></Field>
      <Field label="Berlin mit anderen Spielern" hint="Aus: Du spielst Berlin offline und allein. Nichts wird gesendet, und niemand sieht Dich."><Toggle label="Berlin mit anderen Spielern" value={g.online} onChange={(online) => set({ online })} /></Field>
      <Field label="Kombo-Hinweise im Kampf" hint="Eine kleine Zeile im unteren Teil des Bildes zeigt abwechselnd die Kombos Deiner Figur, während Du spielst."><Toggle label="Kombo-Hinweise" value={g.comboHints} onChange={(comboHints) => set({ comboHints })} /></Field>
      <Field label="Eingaben im Training zeigen"><Toggle label="Eingaben zeigen" value={g.inputDisplay} onChange={(inputDisplay) => set({ inputDisplay })} /></Field>
      <Field label="Spielstand" hint="Rekorde, Kapitel, Siege und Credits, auch im Profil."><button type="button" className="btn" onClick={() => { if (sure) { clear(); useWallet.getState().reset(); useGuide.getState().reset(); useEnergy.getState().fill(); } setSure(!sure); }}>{t(sure ? 'Wirklich löschen' : 'Spielstand löschen')}</button></Field>
    </>
  );
}

/** Only on the page of the settings, not in the pause menu: the game starts anew afterwards. */
function Erase() {
  const [sure, setSure] = useState(false), t = useT();
  return <Field label="Alle Daten" hint="Löscht alles aus diesem Browser, auch den Zugang zu Deinem Profil und Deinen Nachrichten. Ein Profil ohne Passwort ist danach verloren. Vom Server löschst Du es unter „Profil“."><button type="button" className="btn" onClick={() => { if (!sure) { setSure(true); return; } eraseAll(); location.reload(); }}>{t(sure ? 'Wirklich löschen' : 'Alle Daten löschen')}</button></Field>;
}

export function SettingsScreen() {
  const go = useNavigate(), narrow = useMedia('(max-width: 640px)');
  useMusic('menu');
  return (
    <Screen title="Settings" sub="Geschäftsordnung" onBack={useCallback(() => void go('/menue'), [go])}>
      <Backdrop dim mood="quiet" />
      <div className="scroll min-h-0 flex-1 px-3 pb-6 sm:px-14"><div className={`sheet max-w-4xl ${narrow ? 'p-3' : 'p-6'}`}><SettingsPanel /><div className="mt-6 border-t border-edge pt-2"><Erase /></div></div></div>
    </Screen>
  );
}
