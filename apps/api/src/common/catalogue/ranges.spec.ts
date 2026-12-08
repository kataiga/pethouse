import { BadRequestException } from '@nestjs/common';
import { assertOrderedRanges } from './ranges';

describe('assertOrderedRanges', () => {
  it('accepts ordered, equal and open ranges', () => {
    expect(() => assertOrderedRanges([
      {
        label: 'temperature',
        min: 20,
        max: 28,
      },
      {
        label: 'pH',
        min: 7,
        max: 7,
      },
      {
        label: 'size',
        min: null,
        max: 3,
      },
      {
        label: 'volume',
        min: 10,
        max: undefined,
      },
    ])).not.toThrow();
  });

  it('names the inverted range', () => {
    expect(() => assertOrderedRanges([{
      label: 'pH',
      min: 8,
      max: 6,
    }])).toThrow(new BadRequestException('The minimum pH must not exceed the maximum'));
  });
});
