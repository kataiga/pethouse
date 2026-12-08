import { ApiProperty } from '@nestjs/swagger';
import {
  IsIn, IsInt, Max, Min,
} from 'class-validator';

export const CATALOGUE_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export type CatalogueImageType = typeof CATALOGUE_IMAGE_TYPES[number];

export const MAX_CATALOGUE_IMAGE_BYTES = 15 * 1024 * 1024;

export class RequestCatalogueImageUploadDto {
  @ApiProperty({
    enum: CATALOGUE_IMAGE_TYPES,
    example: 'image/jpeg',
  })
  @IsIn(CATALOGUE_IMAGE_TYPES)
  contentType!: CatalogueImageType;

  @ApiProperty({
    example: 412_331,
    minimum: 1,
    maximum: MAX_CATALOGUE_IMAGE_BYTES,
    description: 'Exact size of the file; the upload URL is bound to it.',
  })
  @IsInt()
  @Min(1)
  @Max(MAX_CATALOGUE_IMAGE_BYTES)
  sizeBytes!: number;
}
