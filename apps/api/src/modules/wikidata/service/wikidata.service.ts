import {
  Injectable, Logger, NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@mikro-orm/nestjs';
import { Language } from '@common/enums/language.enum';
import {
  CATALOGUE_IMAGE_TYPES, CatalogueImageType, MAX_CATALOGUE_IMAGE_BYTES,
} from '@common/dto/request-catalogue-image-upload.dto';
import {
  FileTooLargeError, WikimediaClient,
} from '@core/wikimedia/wikimedia.client';
import type { WikidataTaxon } from '@core/wikimedia/wikimedia.types';
import { AnimalSpecies } from '@modules/animal-species/entity/animal-species.entity';
import { AnimalSpeciesRepository } from '@modules/animal-species/repository/animal-species.repository';
import { PlantSpecies } from '@modules/plant-species/entity/plant-species.entity';
import { PlantSpeciesRepository } from '@modules/plant-species/repository/plant-species.repository';

/** A search result, with what the catalogue already holds for it. */
export interface TaxonCandidate {
  taxon: WikidataTaxon;
  previewUrl: string | null;
  animalSpeciesId: number | null;
  plantSpeciesId: number | null;
}

/** An image fetched from Commons, ready to store, with its credit. */
export interface ImportedImage {
  body: Buffer;
  contentType: CatalogueImageType;
  author: string | null;
  license: string | null;
  sourceUrl: string;
}

/** Looks taxa up on Wikidata and fetches their images, for the catalogue's import routes. */
@Injectable()
export class WikidataService {
  private readonly logger = new Logger(WikidataService.name);

  constructor (
    private readonly client: WikimediaClient,
    @InjectRepository(AnimalSpecies)
    private readonly animals: AnimalSpeciesRepository,
    @InjectRepository(PlantSpecies)
    private readonly plants: PlantSpeciesRepository,
  ) {}

  async search (query: string, language: Language, limit: number): Promise<TaxonCandidate[]> {
    const taxa = await this.client.searchTaxa(query.trim(), language, limit);

    if (taxa.length === 0) {
      return [];
    }

    const ids = taxa.map((taxon) => taxon.wikidataId);
    const [animals, plants] = await Promise.all([
      this.animals.find({ wikidataId: { $in: ids } }),
      this.plants.find({ wikidataId: { $in: ids } }),
    ]);
    const animalIds = new Map(animals.map((species) => [species.wikidataId, species.id]));
    const plantIds = new Map(plants.map((species) => [species.wikidataId, species.id]));

    return taxa.map((taxon) => ({
      taxon,
      previewUrl: taxon.imageFile ? this.client.previewUrl(taxon.imageFile) : null,
      animalSpeciesId: animalIds.get(taxon.wikidataId) ?? null,
      plantSpeciesId: plantIds.get(taxon.wikidataId) ?? null,
    }));
  }

  async taxon (wikidataId: string): Promise<WikidataTaxon> {
    const taxon = await this.client.getTaxon(wikidataId);

    if (!taxon) {
      throw new NotFoundException('No taxon with this Wikidata id');
    }

    return taxon;
  }

  /**
   * The taxon's main image, or null when it has none the catalogue can hold (no image, a format
   * phones do not show, too heavy): an import is still worth having without it.
   */
  async image (taxon: WikidataTaxon): Promise<ImportedImage | null> {
    if (!taxon.imageFile) {
      return null;
    }

    const info = await this.client.getImageInfo(taxon.imageFile);

    if (!info) {
      return null;
    }

    let file;

    try {
      file = await this.client.download(info.downloadUrl, MAX_CATALOGUE_IMAGE_BYTES);
    } catch (error: unknown) {
      if (error instanceof FileTooLargeError) {
        this.logger.warn(`Image of ${taxon.wikidataId} skipped: ${error.message}`);

        return null;
      }

      throw error;
    }

    const contentType = CATALOGUE_IMAGE_TYPES.find((type) => type === file.contentType);

    if (!contentType) {
      this.logger.warn(`Image of ${taxon.wikidataId} skipped: unsupported type ${file.contentType}`);

      return null;
    }

    return {
      body: file.body,
      contentType,
      author: info.author,
      license: info.license,
      sourceUrl: info.sourceUrl,
    };
  }
}
