import type { Language, MessageKey } from '@/i18n';

/**
 * Where a tab label may break when the five-tab row is too tight for its longest whole word (see Shell's useTightTabs).
 * Keyed by language and translation key, never by rendered text, so a label that reads the same in two languages or a
 * key whose wording changes can't pick up the wrong break. Each entry is the translated label with soft hyphens
 * (U+00AD) at the allowed break points; an entry whose text no longer matches the translation is ignored.
 */
const TAB_BREAKS: Readonly<Partial<Record<Language, Partial<Record<MessageKey, string>>>>> = {
  is: {
    'nav.progress': 'Fram­farir',
    'nav.feed': 'Frétta­veita',
    'nav.train': 'Æf­ingar',
    'nav.coach': 'Þjálf­ari',
  },
};

/** The label to render for tab `key`: with its soft hyphens when the row is `tight`, otherwise the plain `label`. */
export function tabLabelText(key: MessageKey, language: Language, label: string, tight = false): string {
  if (!tight) return label;
  const broken = TAB_BREAKS[language]?.[key];
  return broken && broken.replaceAll('­', '') === label ? broken : label;
}
