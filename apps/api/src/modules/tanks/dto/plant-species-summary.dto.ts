import { ApiProperty } from '@nestjs/swagger';
import { CatalogueImageDto } from '@common/dto/catalogue-image.dto';
import { Language } from '@common/enums/language.enum';
import { PlantPlacement } from '@modules/plant-species/entity/plant-traits.enum';
import { PlantSpecies } from '@modules/plant-species/entity/plant-species.entity';

/** Enough of the species to render a row without a second request. */
export class PlantSpeciesSummaryDto {
  @ApiProperty({ example: 12 })
  readonly id: number;

  @ApiProperty({ example: 'Anubias barteri var. nana' })
  readonly scientificName: string;

  @ApiProperty({ example: 'Anubias nain' })
  readonly commonName: string;

  @ApiProperty({
    nullable: true,
    enum: PlantPlacement,
  })
  readonly placement: PlantPlacement | null;

  @ApiProperty({
    type: () => CatalogueImageDto,
    nullable: true,
    description: 'The species photo, with the credit its licence requires.',
  })
  readonly image: CatalogueImageDto | null;

  constructor (species: PlantSpecies, language: Language, publicUrl: (key: string) => string) {
    this.id = species.id;
    this.scientificName = species.scientificName;
    this.commonName = species.commonName(language);
    this.placement = species.placement ?? null;
    this.image = CatalogueImageDto.of(species, publicUrl);
  }
}
