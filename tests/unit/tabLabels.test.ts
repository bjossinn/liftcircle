import { describe, expect, it } from 'vitest';
import { tabLabelText } from '@/app/tabLabels';
import { t } from '@/i18n';

describe('tabLabelText (locale-aware tab soft hyphens)', () => {
  it('returns the plain label when the row is not tight', () => {
    expect(tabLabelText('nav.progress', 'is', 'Framfarir', false)).toBe('Framfarir');
  });

  it('adds soft hyphens by translation key and language when tight', () => {
    for (const key of ['nav.progress', 'nav.feed', 'nav.train', 'nav.coach'] as const) {
      const label = t(key, undefined, 'is');
      const out = tabLabelText(key, 'is', label, true);
      expect(out).toContain('­');
      expect(out.replaceAll('­', '')).toBe(label);
    }
  });

  it('is keyed by translation key, not rendered text', () => {
    // The same text under another key, or in another language, gets no break.
    expect(tabLabelText('nav.today', 'is', 'Framfarir', true)).toBe('Framfarir');
    expect(tabLabelText('nav.progress', 'en', 'Framfarir', true)).toBe('Framfarir');
    expect(tabLabelText('nav.progress', 'en', t('nav.progress', undefined, 'en'), true)).not.toContain('­');
  });

  it('ignores a stale entry whose text no longer matches the translation', () => {
    expect(tabLabelText('nav.progress', 'is', 'Árangur', true)).toBe('Árangur');
  });
});
