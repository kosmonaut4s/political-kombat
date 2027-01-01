import type { Voice } from '@/game/cinematic/Dialogue';
import { useSettings } from '@/store/settings';
import { getLanguage, tr, type Language, locale } from '@/i18n';

/**
 * Optional match announcer. It uses the generic speech synthesis built into the browser; no voice of a
 * real person is recorded, cloned or imitated.
 */
const VOICES: Record<Language, string> = { de: 'de-DE', en: 'en-US', lt: 'lt-LT', ru: 'ru-RU' };
let voice: SpeechSynthesisVoice | null = null;
const pickVoice = () => { const lang = getLanguage(); voice = speechSynthesis.getVoices().find((v) => v.lang.startsWith(lang)) ?? null; return voice; };
export const announcerAvailable = (): boolean => typeof speechSynthesis !== 'undefined';
if (announcerAvailable()) { pickVoice(); speechSynthesis.addEventListener?.('voiceschanged', pickVoice); }

export function announce(text: string) {
  const a = useSettings.getState().audio;
  if (!a.announcer || !text || !announcerAvailable() || a.muted || a.master * a.voice === 0) return;
  speechSynthesis.cancel();
  pickVoice();
  // few devices have a Lithuanian or Russian voice, and a German one cannot read it
  if (!voice && locale()) return;
  const u = new SpeechSynthesisUtterance(tr(text));
  u.lang = VOICES[getLanguage()]; u.voice = voice; u.pitch = 0.55; u.rate = 1.05; u.volume = Math.min(1, a.master * a.voice * 1.1);
  speechSynthesis.speak(u);
}

/** Tells somebody in a train where it stops, in the voice of the browser as it is, where the announcer is switched on. */
export function inform(text: string) {
  const { announcer, muted, master, voice: level } = useSettings.getState().audio; if (!announcer || muted || master * level === 0 || !announcerAvailable()) return; pickVoice(); if (!voice) return;
  const u = new SpeechSynthesisUtterance(text); u.lang = voice.lang; u.voice = voice; u.pitch = 1.05; u.rate = 0.95; u.volume = Math.min(1, master * level); speechSynthesis.cancel(); speechSynthesis.speak(u);
}

/** Reads the story out, where the announcer is switched on and the browser has a voice for the chosen language. It is the narrator's voice; the figures never speak. */
export function narrator(): Voice | null {
  if (!useSettings.getState().audio.announcer || !announcerAvailable()) return null;
  pickVoice();
  if (!voice) return null;
  let busy = false, turn = 0;
  return {
    get busy() { return busy; },
    say(text) {
      const { master, muted, voice: level } = useSettings.getState().audio, mine = ++turn, done = () => { if (mine === turn) busy = false; };
      speechSynthesis.cancel(); busy = false;
      if (muted || master * level === 0) return;
      pickVoice();
      const u = new SpeechSynthesisUtterance(tr(text));
      u.lang = VOICES[getLanguage()]; u.voice = voice; u.pitch = 0.8; u.rate = 1; u.volume = Math.min(1, master * level * 1.1); u.onend = u.onerror = done;
      busy = true; speechSynthesis.speak(u);
    },
    stop() { turn++; busy = false; speechSynthesis.cancel(); },
  };
}
