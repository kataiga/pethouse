import { Language } from '@common/enums/language.enum';
import {
  missingNames, namesChange,
} from './localized-names';

describe('namesChange', () => {
  const current = new Map([[Language.FR, 'Anubias nain'], [Language.EN, 'Dwarf anubias']]);

  it('leaves omitted languages alone', () => {
    expect(namesChange(current, {})).toEqual({
      set: [],
      remove: [],
    });
  });

  it('removes a name sent as null or blank, and ignores removing one that does not exist', () => {
    expect(namesChange(current, {
      fr: null,
      en: '   ',
    })).toEqual({
      set: [],
      remove: [Language.FR, Language.EN],
    });
    expect(namesChange(new Map(), { fr: null })).toEqual({
      set: [],
      remove: [],
    });
  });

  it('sets new and changed names, trimmed, and skips unchanged ones', () => {
    expect(namesChange(current, {
      fr: '  Anubias nain  ',
      en: 'Anubias',
    })).toEqual({
      set: [[Language.EN, 'Anubias']],
      remove: [],
    });
    expect(namesChange(new Map(), { fr: 'Néon' })).toEqual({
      set: [[Language.FR, 'Néon']],
      remove: [],
    });
  });
});

describe('missingNames', () => {
  it('keeps only the languages the entry lacks', () => {
    expect(missingNames({
      fr: 'Combattant',
      en: 'Betta',
    }, [Language.FR])).toEqual({ en: 'Betta' });
    expect(missingNames({ fr: 'Combattant' }, [])).toEqual({ fr: 'Combattant' });
    expect(missingNames({}, [])).toEqual({});
  });
});
