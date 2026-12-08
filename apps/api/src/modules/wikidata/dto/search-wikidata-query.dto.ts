import {
  ApiProperty, ApiPropertyOptional,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt, IsOptional, IsString, Length, Matches, Max, Min,
} from 'class-validator';

export class SearchWikidataQueryDto {
  @ApiProperty({
    example: 'combattant',
    minLength: 2,
    maxLength: 100,
    description: 'Scientific or common name, in French or English.',
  })
  @IsString()
  @Length(2, 100)
  @Matches(/\S/)
  query!: string;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: 20,
    default: 10,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  limit: number = 10;
}
