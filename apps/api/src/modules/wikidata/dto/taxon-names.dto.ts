import { ApiPropertyOptional } from '@nestjs/swagger';
import { Language } from '@common/enums/language.enum';

/** Common names Wikidata knows, by language; a language may be missing. */
export class TaxonNamesDto {
  @ApiPropertyOptional({ example: 'Combattant' })
  readonly fr?: string;

  @ApiPropertyOptional({ example: 'Siamese fighting fish' })
  readonly en?: string;

  constructor (names: Partial<Record<Language, string>>) {
    this.fr = names.fr;
    this.en = names.en;
  }
}
