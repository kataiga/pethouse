import {
  ApiProperty, ApiPropertyOptional,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean, IsEnum, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateNested,
} from 'class-validator';
import { LocalizedNamesInputDto } from '@common/dto/localized-names-input.dto';
import {
  GrowthRate, LightRequirement, PlantPlacement,
} from '../entity/plant-traits.enum';

/** A catalogue plant written by an administrator. Every trait is optional: unknown stays null. */
export class CreatePlantSpeciesDto {
  @ApiProperty({
    example: 'Anubias barteri var. nana',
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

  @ApiPropertyOptional({
    enum: LightRequirement,
    nullable: true,
  })
  @IsOptional()
  @IsEnum(LightRequirement)
  lightRequirement?: LightRequirement | null;

  @ApiPropertyOptional({
    enum: GrowthRate,
    nullable: true,
  })
  @IsOptional()
  @IsEnum(GrowthRate)
  growthRate?: GrowthRate | null;

  @ApiPropertyOptional({
    nullable: true,
    type: Boolean,
  })
  @IsOptional()
  @IsBoolean()
  co2Required?: boolean | null;

  @ApiPropertyOptional({
    enum: PlantPlacement,
    nullable: true,
  })
  @IsOptional()
  @IsEnum(PlantPlacement)
  placement?: PlantPlacement | null;

  @ApiPropertyOptional({
    nullable: true,
    type: Number,
    minimum: 0,
    maximum: 40,
    example: 22,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(40)
  minTemperatureC?: number | null;

  @ApiPropertyOptional({
    nullable: true,
    type: Number,
    minimum: 0,
    maximum: 40,
    example: 28,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(40)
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
}
