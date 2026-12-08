import { ApiProperty } from '@nestjs/swagger';
import type { TaxonCandidate } from '../service/wikidata.service';
import { TaxonNamesDto } from './taxon-names.dto';

/** A taxon found on Wikidata, and whether the catalogue already has it. */
export class WikidataTaxonCandidateDto {
  @ApiProperty({ example: 'Q549' })
  readonly wikidataId: string;

  @ApiProperty({ example: 'Betta splendens' })
  readonly scientificName: string;

  @ApiProperty({
    nullable: true,
    type: String,
    example: 'combattant',
    description: 'Wikidata label in the caller\'s language, English when missing.',
  })
  readonly label: string | null;

  @ApiProperty({
    nullable: true,
    type: String,
    example: 'espèce de poissons',
    description: 'Tells homonyms apart (a genus, a species, a variety).',
  })
  readonly description: string | null;

  @ApiProperty({ type: () => TaxonNamesDto })
  readonly commonNames: TaxonNamesDto;

  @ApiProperty({
    nullable: true,
    type: String,
    description: 'Small rendition of the main image, served by Wikimedia Commons.',
  })
  readonly previewUrl: string | null;

  @ApiProperty({
    nullable: true,
    type: Number,
    description: 'The animal already imported from this item, if any.',
  })
  readonly animalSpeciesId: number | null;

  @ApiProperty({
    nullable: true,
    type: Number,
    description: 'The plant already imported from this item, if any.',
  })
  readonly plantSpeciesId: number | null;

  constructor (candidate: TaxonCandidate) {
    this.wikidataId = candidate.taxon.wikidataId;
    this.scientificName = candidate.taxon.scientificName;
    this.label = candidate.taxon.label;
    this.description = candidate.taxon.description;
    this.commonNames = new TaxonNamesDto(candidate.taxon.commonNames);
    this.previewUrl = candidate.previewUrl;
    this.animalSpeciesId = candidate.animalSpeciesId;
    this.plantSpeciesId = candidate.plantSpeciesId;
  }
}
