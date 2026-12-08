import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { WikidataLinkDto } from '@common/dto/wikidata-link.dto';
import { AnimalGroup } from '../entity/animal-group.enum';

/** Wikidata does not say which of the app's groups an animal belongs to; the administrator does. */
export class ImportAnimalSpeciesDto extends WikidataLinkDto {
  @ApiProperty({ enum: AnimalGroup })
  @IsEnum(AnimalGroup)
  animalGroup!: AnimalGroup;
}
