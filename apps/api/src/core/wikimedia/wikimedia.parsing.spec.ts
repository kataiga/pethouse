import { Language } from '@common/enums/language.enum';
import {
  parseImageInfo, parseSearchIds, parseTaxa, plainText, WikimediaProtocolError,
} from './wikimedia.parsing';

function claim (value: unknown, rank = 'normal'): unknown {
  return {
    rank,
    mainsnak: {
      snaktype: 'value',
      datavalue: { value },
    },
  };
}

function terms (values: Record<string, string>): Record<string, { language: string;
  value: string }> {
  return Object.fromEntries(Object.entries(values).map(([language, value]) => [language, {
    language,
    value,
  }]));
}

const betta = {
  id: 'Q549',
  labels: terms({
    fr: 'combattant',
    en: 'Siamese fighting fish',
  }),
  descriptions: terms({
    fr: 'espèce de poissons',
    en: 'species of fish',
  }),
  claims: {
    P225: [claim('Betta splendens')],
    P18: [claim('Bojownik syjamski.jpg')],
    P1843: [
      claim({
        text: 'Siamese fighting fish',
        language: 'en',
      }),
      claim({
        text: 'Betta',
        language: 'en',
      }, 'preferred'),
      claim({
        text: 'poisson combattant',
        language: 'fr',
      }, 'deprecated'),
      claim({
        text: 'Kampffisch',
        language: 'de',
      }),
    ],
  },
};

const anubias = {
  id: 'Q244012',
  labels: terms({
    fr: 'Anubias barteri var. nana',
    en: 'Anubias barteri var. nana',
  }),
  descriptions: terms({ en: 'variety of plant' }),
  claims: { P225: [claim('Anubias barteri var. nana')] },
};

const film = {
  id: 'Q16864688',
  labels: terms({ fr: 'Les Combattants' }),
  claims: { P18: [claim('Poster.jpg')] },
};

describe('parseSearchIds', () => {
  it('keeps the ids in ranking order', () => {
    expect(parseSearchIds({
      search: [{ id: 'Q549' }, { label: 'no id' }, { id: 'Q4164940' }],
    })).toEqual(['Q549', 'Q4164940']);
  });

  it('turns an error body into a protocol error', () => {
    expect(() => parseSearchIds({
      error: {
        code: 'ratelimited',
        info: 'slow down',
      },
    })).toThrow(WikimediaProtocolError);
    expect(() => parseSearchIds([])).toThrow(WikimediaProtocolError);
  });
});

describe('parseTaxa', () => {
  it('keeps taxa only, in the order asked, labelled in the requested language', () => {
    const taxa = parseTaxa({
      entities: {
        Q16864688: film,
        Q549: betta,
        Q244012: anubias,
        Q1: {
          id: 'Q1',
          missing: '',
        },
      },
    }, ['Q244012', 'Q16864688', 'Q1', 'Q549'], Language.FR);

    expect(taxa.map((taxon) => taxon.wikidataId)).toEqual(['Q244012', 'Q549']);
    expect(taxa[1]).toEqual({
      wikidataId: 'Q549',
      scientificName: 'Betta splendens',
      label: 'combattant',
      description: 'espèce de poissons',
      commonNames: {
        fr: 'Combattant',
        en: 'Betta',
      },
      imageFile: 'Bojownik syjamski.jpg',
    });
  });

  it('prefers a vernacular name, skips deprecated ones and never repeats the scientific name', () => {
    const [taxon] = parseTaxa({ entities: { Q244012: anubias } }, ['Q244012'], Language.FR);

    expect(taxon.commonNames).toEqual({});
    expect(taxon.imageFile).toBeNull();
    expect(taxon.description).toBe('variety of plant');
  });

  it('falls back to the label when there is no vernacular name in that language', () => {
    const [taxon] = parseTaxa({
      entities: {
        Q1: {
          id: 'Q1',
          labels: terms({ fr: 'néon bleu' }),
          claims: { P225: [claim('Paracheirodon innesi')] },
        },
      },
    }, ['Q1'], Language.EN);

    expect(taxon.commonNames).toEqual({ fr: 'Néon bleu' });
    expect(taxon.label).toBeNull();
  });

  it('drops a taxon whose name does not fit the catalogue', () => {
    expect(parseTaxa({
      entities: {
        Q1: {
          id: 'Q1',
          claims: { P225: [claim('x'.repeat(121))] },
        },
      },
    }, ['Q1'], Language.EN)).toEqual([]);
  });
});

describe('parseImageInfo', () => {
  const page = (info: Record<string, unknown>): unknown => ({
    query: {
      pages: [{
        title: 'File:Anubia nana.jpg',
        imageinfo: [info],
      }],
    },
  });

  it('reads the rendition and the credit as plain text', () => {
    expect(parseImageInfo(page({
      url: 'https://upload.wikimedia.org/a/Anubia_nana.jpg',
      thumburl: 'https://upload.wikimedia.org/thumb/a/1280px-Anubia_nana.jpg',
      descriptionurl: 'https://commons.wikimedia.org/wiki/File:Anubia_nana.jpg',
      extmetadata: {
        Artist: { value: '<a href="//commons.wikimedia.org/wiki/User:Carlos" class="new">Carlos &amp; Ana</a>' },
        LicenseShortName: { value: 'CC BY-SA 3.0' },
      },
    }))).toEqual({
      downloadUrl: 'https://upload.wikimedia.org/thumb/a/1280px-Anubia_nana.jpg',
      author: 'Carlos & Ana',
      license: 'CC BY-SA 3.0',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Anubia_nana.jpg',
    });
  });

  it('falls back to the original, the credit line and the short page URL', () => {
    expect(parseImageInfo(page({
      url: 'https://upload.wikimedia.org/a/small.png',
      descriptionurl: `https://commons.wikimedia.org/wiki/File:${'a'.repeat(600)}.png`,
      descriptionshorturl: 'https://commons.wikimedia.org/w/index.php?curid=1',
      extmetadata: { Credit: { value: '<span>Own work</span>' } },
    }))).toEqual({
      downloadUrl: 'https://upload.wikimedia.org/a/small.png',
      author: 'Own work',
      license: null,
      sourceUrl: 'https://commons.wikimedia.org/w/index.php?curid=1',
    });
  });

  it('is null for a missing file', () => {
    expect(parseImageInfo({
      query: {
        pages: [{
          title: 'File:Nope.jpg',
          missing: true,
        }],
      },
    })).toBeNull();
    expect(() => parseImageInfo({ batchcomplete: true })).toThrow(WikimediaProtocolError);
  });
});

describe('plainText', () => {
  it('strips tags, decodes entities and collapses whitespace', () => {
    expect(plainText('<b>Jane</b>&nbsp;&#68;oe\n &#x26; <i>co</i> &unknown;')).toBe('Jane Doe & co &unknown;');
  });
});
