import { BadRequestException } from '@nestjs/common';

export interface Range {
  label: string;
  min: number | null | undefined;
  max: number | null | undefined;
}

/** Rejects a range whose lower bound exceeds its upper bound; an open side is always valid. */
export function assertOrderedRanges (ranges: Range[]): void {
  for (const range of ranges) {
    if (range.min !== null && range.min !== undefined && range.max !== null && range.max !== undefined
      && range.min > range.max) {
      throw new BadRequestException(`The minimum ${range.label} must not exceed the maximum`);
    }
  }
}
