import { Language } from '@common/enums/language.enum';

/**
 * Common names sent by an admin. Per language: `undefined` leaves the name alone, `null` or a
 * blank string removes it, anything else sets it.
 */
export type LocalizedNamesInput = Partial<Record<Language, string | null>>;

/** The found names of the languages an entry does not have yet: completing never overwrites. */
export function missingNames (
  found: Partial<Record<Language, string>>,
  present: Iterable<Language>,
): LocalizedNamesInput {
  const existing = new Set(present);
  const names: LocalizedNamesInput = {};

  for (const language of Object.values(Language)) {
    const name = found[language];

    if (name && !existing.has(language)) {
      names[language] = name;
    }
  }

  return names;
}

export interface NamesChange {
  set: [Language, string][];
  remove: Language[];
}

/** What to write so the stored names match the input. Unchanged names produce nothing. */
export function namesChange (current: ReadonlyMap<Language, string>, input: LocalizedNamesInput): NamesChange {
  const change: NamesChange = {
    set: [],
    remove: [],
  };

  for (const language of Object.values(Language)) {
    const value = input[language];

    if (value === undefined) {
      continue;
    }

    const name = value?.trim() ?? '';

    if (name === '') {
      if (current.has(language)) {
        change.remove.push(language);
      }
    } else if (current.get(language) !== name) {
      change.set.push([language, name]);
    }
  }

  return change;
}
