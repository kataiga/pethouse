import {
  ApiProperty, ApiPropertyOptional,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateNested,
} from 'class-validator';
import { LocalizedNamesInputDto } from '@common/dto/localized-names-input.dto';
import {
  AnimalGroup, Temperament,
} from '../entity/animal-group.enum';

/** A catalogue animal written by an administrator. Apart from its group, unknown traits stay null. */
export class CreateAnimalSpeciesDto {
  @ApiProperty({
    example: 'Betta splendens',
    maxLength: 120,
  })
  @IsString()
  @MaxLength(120)
  @Matches(/\S/, { message: 'scientificName must not be blank' })
  scientificName!: string;

  @ApiProperty({ type: () => LocalizedNamesInputDto })
  @ValidateNested()
  @Type(() => LocalizedNamesInputDto)
  commonNames!: LocalizedNamesInputDto;

  @ApiProperty({ enum: AnimalGroup })
  @IsEnum(AnimalGroup)
  animalGroup!: AnimalGroup;

  @ApiPropertyOptional({
    nullable: true,
    type: Number,
    minimum: 0,
    maximum: 50,
    example: 24,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(50)
  minTemperatureC?: number | null;

  @ApiPropertyOptional({
    nullable: true,
    type: Number,
    minimum: 0,
    maximum: 50,
    example: 28,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(50)
  maxTemperatureC?: number | null;

  @ApiPropertyOptional({
    nullable: true,
    type: Number,
    minimum: 0,
    maximum: 14,
    example: 6,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(14)
  minPh?: number | null;

  @ApiPropertyOptional({
    nullable: true,
    type: Number,
    minimum: 0,
    maximum: 14,
    example: 7.5,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(14)
  maxPh?: number | null;

  @ApiPropertyOptional({
    nullable: true,
    type: Number,
    minimum: 0,
    maximum: 1000,
    example: 6,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1000)
  adultSizeCm?: number | null;

  @ApiPropertyOptional({
    nullable: true,
    type: Number,
    minimum: 0,
    maximum: 100000,
    example: 20,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100000)
  minTankVolumeL?: number | null;

  @ApiPropertyOptional({
    enum: Temperament,
    nullable: true,
  })
  @IsOptional()
  @IsEnum(Temperament)
  temperament?: Temperament | null;
}
