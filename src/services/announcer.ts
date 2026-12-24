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
