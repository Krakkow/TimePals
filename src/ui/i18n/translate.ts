// Message lookup with placeholders, niqqud handling (UD-12) and LTR isolation (FR-096).
import type { ContentBundle } from '../../application/ports.ts';
import { isolateLtr } from '../../domain/locale/locale.ts';
import { displayTimeWords, stripNiqqud } from '../../domain/phrases/index.ts';
import { formatDigital } from '../../domain/time/time.ts';
import type { BandPreset, Lang, Time12 } from '../../domain/types.ts';
import type { MessageKey } from '../../i18n/messages/en.ts';

export type Vars = Record<string, string | number>;

export interface Translator {
  readonly lang: Lang;
  readonly dir: 'rtl' | 'ltr';
  /** Child-facing text: vowelled for Bands A/B in Hebrew. */
  t(key: MessageKey, vars?: Vars): string;
  /** Adult-facing text: always plain. */
  plain(key: MessageKey, vars?: Vars): string;
  has(key: string): boolean;
  digital(t: Time12): string;
  words(t: Time12, form?: 'phrase' | 'sentence'): string;
}

function fill(text: string, vars: Vars | undefined): string {
  if (vars === undefined) {
    return text;
  }
  return text.replace(/\{(\w+)\}/gu, (whole, name: string) => {
    const v = vars[name];
    return v === undefined ? whole : String(v);
  });
}

export function createTranslator(
  content: ContentBundle,
  lang: Lang,
  preset: BandPreset,
): Translator {
  const messages = content.messages[lang];
  const rules = content.phraseRules[lang];
  const niqqud = lang === 'he' && preset.showNiqqud;
  return {
    lang,
    dir: lang === 'he' ? 'rtl' : 'ltr',
    t(key, vars) {
      const text = fill(messages[key], vars);
      return niqqud ? text : stripNiqqud(text);
    },
    plain(key, vars) {
      return stripNiqqud(fill(messages[key], vars));
    },
    has(key) {
      return key in messages;
    },
    digital(t) {
      return lang === 'he' ? isolateLtr(formatDigital(t)) : formatDigital(t);
    },
    words(t, form) {
      return displayTimeWords(t, rules, preset, form);
    },
  };
}
