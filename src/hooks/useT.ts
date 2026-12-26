import { useSettings } from '../store/settings';
import { translate, type Language } from '../i18n';

/** Translator bound to the settings language; components re-render when it changes. */
export function useT(): (text: string, values?: Record<string, string | number>) => string {
  const language = useSettings((s) => s.general.language);
  return (text, values) => translate(text, language, values);
}
export const useLanguage = (): Language => useSettings((s) => s.general.language);
