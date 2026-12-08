import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsOptional, IsString, MaxLength,
} from 'class-validator';

/** Common names to write. Omit a language to leave it alone; send null or "" to remove it. */
export class LocalizedNamesInputDto {
  @ApiPropertyOptional({
    nullable: true,
    type: String,
    maxLength: 120,
    example: 'Anubias nain',
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  fr?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    type: String,
    maxLength: 120,
    example: 'Dwarf anubias',
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  en?: string | null;
}
