import type { Voice } from '@/game/cinematic/Dialogue';
import { useSettings } from '@/store/settings';

/**
 * Optional match announcer. It uses the generic speech synthesis built into the browser; no voice of a
 * real person is recorded, cloned or imitated.
 */
let voice: SpeechSynthesisVoice | null = null;
const pickVoice = () => { voice = speechSynthesis.getVoices().find((v) => v.lang.startsWith('de')) ?? null; };
export const announcerAvailable = (): boolean => typeof speechSynthesis !== 'undefined';
if (announcerAvailable()) { pickVoice(); speechSynthesis.addEventListener?.('voiceschanged', pickVoice); }

export function announce(text: string) {
  const a = useSettings.getState().audio;
  if (!a.announcer || !text || !announcerAvailable() || a.master * a.voice === 0) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'de-DE'; u.voice = voice; u.pitch = 0.55; u.rate = 1.05; u.volume = Math.min(1, a.master * a.voice * 1.1);
  speechSynthesis.speak(u);
}

/** Reads the story out, where the announcer is switched on and the browser has a German voice. It is the narrator's voice; the figures never speak. */
export function narrator(): Voice | null {
  if (!useSettings.getState().audio.announcer || !announcerAvailable()) return null;
  pickVoice();
  if (!voice) return null;
  let busy = false, turn = 0;
  return {
    get busy() { return busy; },
    say(text) {
      const { master, voice: level } = useSettings.getState().audio, mine = ++turn, done = () => { if (mine === turn) busy = false; };
      speechSynthesis.cancel(); busy = false;
      if (master * level === 0) return;
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'de-DE'; u.voice = voice; u.pitch = 0.8; u.rate = 1; u.volume = Math.min(1, master * level * 1.1); u.onend = u.onerror = done;
      busy = true; speechSynthesis.speak(u);
    },
    stop() { turn++; busy = false; speechSynthesis.cancel(); },
  };
}
