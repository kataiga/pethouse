import { ApiProperty } from '@nestjs/swagger';
import { CatalogueImageDto } from '@common/dto/catalogue-image.dto';

export enum SpeciesKind {
  ANIMAL = 'ANIMAL',
  PLANT = 'PLANT',
}

/** A catalogue photo and whom the app owes it to. */
export class PhotoCreditDto {
  @ApiProperty({ enum: SpeciesKind })
  readonly kind: SpeciesKind;

  @ApiProperty({ example: 12 })
  readonly speciesId: number;

  @ApiProperty({ example: 'Betta splendens' })
  readonly scientificName: string;

  @ApiProperty({
    example: 'Combattant',
    description: 'Common name in the caller\'s language, English as fallback, scientific name as last resort.',
  })
  readonly commonName: string;

  @ApiProperty({ type: () => CatalogueImageDto })
  readonly image: CatalogueImageDto;

  constructor (credit: PhotoCreditDto) {
    this.kind = credit.kind;
    this.speciesId = credit.speciesId;
    this.scientificName = credit.scientificName;
    this.commonName = credit.commonName;
    this.image = credit.image;
  }
}
