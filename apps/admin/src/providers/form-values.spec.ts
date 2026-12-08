import {
  animalBody, animalCreateBody, imageUpload, plantCreateBody,
} from './form-values';

describe('form values', () => {
  it('builds an animal creation body only once the required fields are there', () => {
    expect(animalCreateBody({ scientificName: 'Betta splendens' })).toBeNull();
    expect(animalCreateBody({
      scientificName: '  ',
      animalGroup: 'FISH',
    })).toBeNull();
    expect(animalCreateBody({
      scientificName: ' Betta splendens ',
      animalGroup: 'FISH',
      temperament: 'SEMI_AGGRESSIVE',
      adultSizeCm: 7,
    })).toMatchObject({
      scientificName: 'Betta splendens',
      animalGroup: 'FISH',
      temperament: 'SEMI_AGGRESSIVE',
      adultSizeCm: 7,
      commonNames: {
        fr: null,
        en: null,
      },
    });
  });

  it('builds a plant creation body from the scientific name alone', () => {
    expect(plantCreateBody({})).toBeNull();
    expect(plantCreateBody({ scientificName: 'Anubias barteri' })).toMatchObject({ scientificName: 'Anubias barteri' });
  });

  it('clears values the form emptied and leaves out the read-only ones', () => {
    const body = animalBody({
      id: 5,
      commonName: 'Combattant',
      image: { url: 'http://storage.test/photo' },
      scientificName: 'Betta splendens',
      animalGroup: 'FISH',
      temperament: '',
      minPh: null,
      maxPh: 'not a number',
    });

    expect(body).toEqual({
      scientificName: 'Betta splendens',
      commonNames: {
        fr: null,
        en: null,
      },
      animalGroup: 'FISH',
      temperament: null,
      minPh: null,
      maxPh: null,
    });
  });

  it('reads the picked file and its credit', () => {
    const file = new File(['x'], 'photo.webp', { type: 'image/webp' });

    expect(imageUpload({})).toBeNull();
    expect(imageUpload({ upload: { src: 'http://storage.test/photo' } })).toBeNull();
    expect(imageUpload({
      upload: { rawFile: file },
      imageCredit: {
        author: ' Jane ',
        license: '',
      },
    })).toEqual({
      file,
      author: 'Jane',
      license: undefined,
      sourceUrl: undefined,
    });
  });
});
