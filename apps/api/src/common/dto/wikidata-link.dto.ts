import { ApiProperty } from '@nestjs/swagger';
import { Matches } from 'class-validator';

export const WIKIDATA_ID_PATTERN = /^Q[1-9]\d{0,14}$/;

/** A Wikidata item to import from, or to complete an existing entry with. */
export class WikidataLinkDto {
  @ApiProperty({
    example: 'Q549',
    pattern: WIKIDATA_ID_PATTERN.source,
  })
  @Matches(WIKIDATA_ID_PATTERN, { message: 'wikidataId must be a Wikidata item id such as Q549' })
  wikidataId!: string;
}
