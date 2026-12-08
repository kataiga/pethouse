import polyglotI18nProvider from 'ra-i18n-polyglot';
import englishMessages from 'ra-language-english';
import frenchMessages from 'ra-language-french';
import {
  type I18nProvider, mergeTranslations,
} from 'ra-core';
import { en } from './locales/en';
import { fr } from './locales/fr';

export type Locale = 'fr' | 'en';

/** French first, like the app; the locale menu switches to English and remembers the choice. */
export function createI18nProvider (): I18nProvider {
  return polyglotI18nProvider(
    (locale) => (locale === 'en' ? mergeTranslations(englishMessages, en) : mergeTranslations(frenchMessages, fr)),
    'fr',
    [
      {
        locale: 'fr',
        name: 'Français',
      },
      {
        locale: 'en',
        name: 'English',
      },
    ],
  );
}
