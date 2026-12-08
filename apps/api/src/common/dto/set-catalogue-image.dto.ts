import {
  ApiProperty, ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsOptional, IsString, IsUrl, Matches, MaxLength,
} from 'class-validator';

export class SetCatalogueImageDto {
  @ApiProperty({ example: 'catalogue/plants/12/0f8fad5b-d9cb-469f-a165-70867728950e.jpg' })
  @IsString()
  @MaxLength(255)
  @Matches(/^catalogue\/(plants|animals)\/\d+\/[0-9a-f-]{36}\.(jpg|png|webp)$/)
  storageKey!: string;

  @ApiPropertyOptional({
    nullable: true,
    type: String,
    maxLength: 255,
    example: 'Jane Doe',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  author?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    type: String,
    maxLength: 64,
    example: 'CC BY-SA 4.0',
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  license?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    type: String,
    maxLength: 512,
    example: 'https://commons.wikimedia.org/wiki/File:Anubias_barteri.jpg',
  })
  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'] })
  @MaxLength(512)
  sourceUrl?: string | null;
}
