import { creditLine } from './credit-line';

describe('creditLine', () => {
  const image = {
    url: 'http://storage.test/x.jpg',
    sourceUrl: null,
  };

  it('shows whichever of author and licence is known', () => {
    expect(creditLine({
      ...image,
      author: 'Jane',
      license: 'CC BY-SA 4.0',
    })).toBe('© Jane · CC BY-SA 4.0');
    expect(creditLine({
      ...image,
      author: 'Jane',
      license: null,
    })).toBe('© Jane');
    expect(creditLine({
      ...image,
      author: null,
      license: 'CC0',
    })).toBe('CC0');
    expect(creditLine({
      ...image,
      author: null,
      license: null,
    })).toBeNull();
  });
});
