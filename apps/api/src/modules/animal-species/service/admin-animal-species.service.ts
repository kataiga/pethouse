import {
  ConflictException, Injectable,
} from '@nestjs/common';
import {
  ForeignKeyConstraintViolationException, UniqueConstraintViolationException,
} from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs';
import {
  LocalizedNamesInput, missingNames, namesChange,
} from '@common/catalogue/localized-names';
import { assertOrderedRanges } from '@common/catalogue/ranges';
import { RequestCatalogueImageUploadDto } from '@common/dto/request-catalogue-image-upload.dto';
import { SetCatalogueImageDto } from '@common/dto/set-catalogue-image.dto';
import { WikidataLinkDto } from '@common/dto/wikidata-link.dto';
import {
  CatalogueImagesService, PreparedImageUpload,
} from '@core/storage/catalogue-images.service';
import {
  ImportedImage, WikidataService,
} from '@modules/wikidata/service/wikidata.service';
import { CreateAnimalSpeciesDto } from '../dto/create-animal-species.dto';
import { ImportAnimalSpeciesDto } from '../dto/import-animal-species.dto';
import { UpdateAnimalSpeciesDto } from '../dto/update-animal-species.dto';
import { AnimalSpeciesName } from '../entity/animal-species-name.entity';
import { AnimalSpecies } from '../entity/animal-species.entity';
import { AnimalSpeciesRepository } from '../repository/animal-species.repository';
import { AnimalSpeciesService } from './animal-species.service';

type Traits = Omit<UpdateAnimalSpeciesDto, 'scientificName' | 'commonNames'>;

export function imagePrefix (species: AnimalSpecies): string {
  return `catalogue/animals/${species.id}/`;
}

/** Writes to the animal catalogue, for administrators. Reads go through AnimalSpeciesService. */
@Injectable()
export class AdminAnimalSpeciesService {
  constructor (
    @InjectRepository(AnimalSpecies)
    private readonly species: AnimalSpeciesRepository,
    private readonly reader: AnimalSpeciesService,
    private readonly images: CatalogueImagesService,
    private readonly wikidata: WikidataService,
  ) {}

  async create (dto: CreateAnimalSpeciesDto): Promise<AnimalSpecies> {
    const species = this.species.create({
      scientificName: dto.scientificName.trim(),
      animalGroup: dto.animalGroup,
      isSystem: true,
    });
    this.applyTraits(species, dto);
    this.applyNames(species, dto.commonNames);

    await this.flush(species);

    return this.reader.get(species.id);
  }

  async update (id: number, dto: UpdateAnimalSpeciesDto): Promise<AnimalSpecies> {
    const species = await this.reader.get(id);

    if (dto.scientificName !== undefined) {
      species.scientificName = dto.scientificName.trim();
    }

    this.applyTraits(species, dto);

    if (dto.commonNames) {
      this.applyNames(species, dto.commonNames);
    }

    await this.flush(species);

    return this.reader.get(id);
  }

  /** A new entry from a Wikidata taxon: scientific name, common names and the main image. */
  async importFromWikidata (dto: ImportAnimalSpeciesDto): Promise<AnimalSpecies> {
    await this.assertNotImported(dto.wikidataId);
    const taxon = await this.wikidata.taxon(dto.wikidataId);
    // Fetched before anything is written, so a Commons failure leaves nothing half-imported.
    const image = await this.wikidata.image(taxon);
    const species = this.species.create({
      scientificName: taxon.scientificName,
      wikidataId: taxon.wikidataId,
      animalGroup: dto.animalGroup,
      isSystem: true,
    });
    this.applyNames(species, taxon.commonNames);
    await this.flush(species);

    if (image) {
      try {
        await this.attachImage(species, image);
      } catch (error) {
        await this.species.getEntityManager().removeAndFlush(species);
        throw error;
      }
    }

    return this.reader.get(species.id);
  }

  /**
   * Links an existing entry to Wikidata and fills what it lacks: names in missing languages, the
   * image if it has none. Nothing already there is overwritten.
   */
  async completeFromWikidata (id: number, dto: WikidataLinkDto): Promise<AnimalSpecies> {
    const species = await this.reader.get(id);

    if (species.wikidataId !== dto.wikidataId) {
      await this.assertNotImported(dto.wikidataId);
    }

    const taxon = await this.wikidata.taxon(dto.wikidataId);
    const image = species.imageKey ? null : await this.wikidata.image(taxon);

    species.wikidataId = taxon.wikidataId;
    this.applyNames(species, missingNames(taxon.commonNames, species.names.getItems().map((name) => name.language)));
    await this.flush(species);

    if (image) {
      await this.attachImage(species, image);
    }

    return this.reader.get(id);
  }

  /** Refused while a tank, even a retired entry, refers to the species. */
  async delete (id: number): Promise<void> {
    const species = await this.reader.get(id);
    const imageKey = species.imageKey;

    try {
      await this.species.getEntityManager().removeAndFlush(species);
    } catch (error) {
      if (error instanceof ForeignKeyConstraintViolationException) {
        throw new ConflictException('This species is used by a tank and cannot be deleted');
      }

      throw error;
    }

    if (imageKey) {
      await this.images.delete(imageKey);
    }
  }

  async prepareImageUpload (id: number, dto: RequestCatalogueImageUploadDto): Promise<PreparedImageUpload> {
    const species = await this.reader.get(id);

    return this.images.prepareUpload(imagePrefix(species), dto.contentType, dto.sizeBytes);
  }

  /** Points the species at an uploaded image, with its credit, and drops the previous one. */
  async setImage (id: number, dto: SetCatalogueImageDto): Promise<AnimalSpecies> {
    const species = await this.reader.get(id);
    await this.images.confirm(imagePrefix(species), dto.storageKey);

    const previous = species.imageKey;
    species.imageKey = dto.storageKey;
    species.imageAuthor = dto.author?.trim() || null;
    species.imageLicense = dto.license?.trim() || null;
    species.imageSourceUrl = dto.sourceUrl ?? null;
    await this.species.getEntityManager().flush();

    if (previous && previous !== dto.storageKey) {
      await this.images.delete(previous);
    }

    return species;
  }

  async removeImage (id: number): Promise<AnimalSpecies> {
    const species = await this.reader.get(id);
    const previous = species.imageKey;

    species.imageKey = null;
    species.imageAuthor = null;
    species.imageLicense = null;
    species.imageSourceUrl = null;
    await this.species.getEntityManager().flush();

    if (previous) {
      await this.images.delete(previous);
    }

    return species;
  }

  private applyTraits (species: AnimalSpecies, traits: Traits): void {
    if (traits.animalGroup !== undefined) {
      species.animalGroup = traits.animalGroup;
    }

    if (traits.minTemperatureC !== undefined) {
      species.minTemperatureC = traits.minTemperatureC;
    }

    if (traits.maxTemperatureC !== undefined) {
      species.maxTemperatureC = traits.maxTemperatureC;
    }

    if (traits.minPh !== undefined) {
      species.minPh = traits.minPh;
    }

    if (traits.maxPh !== undefined) {
      species.maxPh = traits.maxPh;
    }

    if (traits.adultSizeCm !== undefined) {
      species.adultSizeCm = traits.adultSizeCm;
    }

    if (traits.minTankVolumeL !== undefined) {
      species.minTankVolumeL = traits.minTankVolumeL;
    }

    if (traits.temperament !== undefined) {
      species.temperament = traits.temperament;
    }

    assertOrderedRanges([
      {
        label: 'temperature',
        min: species.minTemperatureC,
        max: species.maxTemperatureC,
      },
      {
        label: 'pH',
        min: species.minPh,
        max: species.maxPh,
      },
    ]);
  }

  private applyNames (species: AnimalSpecies, input: LocalizedNamesInput): void {
    const current = species.names.isInitialized() ? species.names.getItems() : [];
    const change = namesChange(new Map(current.map((name) => [name.language, name.commonName])), input);
    const em = this.species.getEntityManager();

    for (const [language, commonName] of change.set) {
      const existing = current.find((name) => name.language === language);

      if (existing) {
        existing.commonName = commonName;
      } else {
        species.names.add(em.create(AnimalSpeciesName, {
          species,
          language,
          commonName,
        }));
      }
    }

    for (const language of change.remove) {
      const existing = current.find((name) => name.language === language);

      if (existing) {
        species.names.remove(existing);
        em.remove(existing);
      }
    }
  }

  private async assertNotImported (wikidataId: string): Promise<void> {
    const existing = await this.species.findOne({ wikidataId });

    if (existing) {
      throw new ConflictException(`This Wikidata item is already in the catalogue as ${existing.scientificName}`);
    }
  }

  private async attachImage (species: AnimalSpecies, image: ImportedImage): Promise<void> {
    species.imageKey = await this.images.store(imagePrefix(species), image.body, image.contentType);
    species.imageAuthor = image.author;
    species.imageLicense = image.license;
    species.imageSourceUrl = image.sourceUrl;
    await this.species.getEntityManager().flush();
  }

  private async flush (species: AnimalSpecies): Promise<void> {
    const em = this.species.getEntityManager();

    try {
      await em.persistAndFlush(species);
    } catch (error) {
      if (error instanceof UniqueConstraintViolationException) {
        throw new ConflictException('An animal species with this scientific name already exists');
      }

      throw error;
    }
  }
}
