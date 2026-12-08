import {
  BadGatewayException, BadRequestException, ConflictException,
} from '@nestjs/common';
import {
  ForeignKeyConstraintViolationException, UniqueConstraintViolationException,
} from '@mikro-orm/core';
import { Language } from '@common/enums/language.enum';
import { CatalogueImagesService } from '@core/storage/catalogue-images.service';
import type { WikidataTaxon } from '@core/wikimedia/wikimedia.types';
import {
  ImportedImage, WikidataService,
} from '@modules/wikidata/service/wikidata.service';
import { PlantSpeciesName } from '../entity/plant-species-name.entity';
import { PlantSpecies } from '../entity/plant-species.entity';
import {
  LightRequirement, PlantPlacement,
} from '../entity/plant-traits.enum';
import { PlantSpeciesRepository } from '../repository/plant-species.repository';
import { AdminPlantSpeciesService } from './admin-plant-species.service';
import { PlantSpeciesService } from './plant-species.service';

/**
 * Stands in for the names collection: a real Collection needs the ORM's metadata, and the
 * service only lists, adds and removes.
 */
function withNames (species: PlantSpecies, entries: [Language, string][] = []): PlantSpecies {
  const items = entries.map(([language, commonName]) => Object.assign(new PlantSpeciesName(), {
    species,
    language,
    commonName,
  }));

  Object.defineProperty(species, 'names', {
    value: {
      isInitialized: () => true,
      getItems: () => [...items],
      add: (name: PlantSpeciesName) => items.push(name),
      remove: (name: PlantSpeciesName) => items.splice(items.indexOf(name), 1),
    },
  });

  return species;
}

describe('AdminPlantSpeciesService', () => {
  const em = {
    persistAndFlush: jest.fn(),
    flush: jest.fn(),
    removeAndFlush: jest.fn(),
    remove: jest.fn(),
    create: jest.fn((_entity: unknown, data: Partial<PlantSpeciesName>) => Object.assign(new PlantSpeciesName(), data)),
  };
  const repository = {
    create: jest.fn((data: Partial<PlantSpecies>) => withNames(Object.assign(new PlantSpecies(), { id: 12 }, data))),
    findOne: jest.fn(),
    getEntityManager: () => em,
  };
  const reader = { get: jest.fn() };
  const images = {
    confirm: jest.fn(),
    delete: jest.fn(),
    prepareUpload: jest.fn(),
    store: jest.fn(),
  };
  const wikidata = {
    taxon: jest.fn(),
    image: jest.fn(),
  };
  const taxon: WikidataTaxon = {
    wikidataId: 'Q244012',
    scientificName: 'Anubias barteri var. nana',
    label: 'Anubias barteri var. nana',
    description: 'variety of plant',
    commonNames: {
      fr: 'Anubias nain',
      en: 'Dwarf anubias',
    },
    imageFile: 'Anubia nana.jpg',
  };
  const image: ImportedImage = {
    body: Buffer.from('jpeg'),
    contentType: 'image/jpeg',
    author: 'Carlos',
    license: 'CC BY-SA 3.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Anubia_nana.jpg',
  };
  let service: AdminPlantSpeciesService;

  function stored (overrides: Partial<PlantSpecies> = {}): PlantSpecies {
    return withNames(Object.assign(new PlantSpecies(), {
      id: 12,
      scientificName: 'Anubias barteri',
      isSystem: true,
    }, overrides), [[Language.FR, 'Anubias'], [Language.EN, 'Anubias']]);
  }

  function names (species: PlantSpecies): Record<string, string> {
    return Object.fromEntries(species.names.getItems().map((name) => [name.language, name.commonName]));
  }

  beforeEach(() => {
    jest.clearAllMocks();
    reader.get.mockImplementation((id: number) => Promise.resolve(Object.assign(new PlantSpecies(), { id })));
    service = new AdminPlantSpeciesService(
      repository as unknown as PlantSpeciesRepository,
      reader as unknown as PlantSpeciesService,
      images as unknown as CatalogueImagesService,
      wikidata as unknown as WikidataService,
    );
    repository.findOne.mockResolvedValue(null);
    wikidata.taxon.mockResolvedValue(taxon);
    wikidata.image.mockResolvedValue(image);
    images.store.mockResolvedValue('catalogue/plants/12/imported.jpg');
  });

  describe('create', () => {
    it('stores a trimmed name, its traits and its common names as a catalogue entry', async () => {
      await service.create({
        scientificName: '  Anubias barteri ',
        commonNames: {
          fr: 'Anubias',
          en: '',
        },
        lightRequirement: LightRequirement.LOW,
        placement: PlantPlacement.EPIPHYTE,
      });

      const created: PlantSpecies = em.persistAndFlush.mock.calls[0][0];
      expect(created).toMatchObject({
        scientificName: 'Anubias barteri',
        isSystem: true,
        lightRequirement: LightRequirement.LOW,
        placement: PlantPlacement.EPIPHYTE,
        growthRate: null,
      });
      expect(names(created)).toEqual({ fr: 'Anubias' });
      expect(reader.get).toHaveBeenCalledWith(12);
    });

    it('reports a taken scientific name as a conflict', async () => {
      em.persistAndFlush.mockRejectedValueOnce(new UniqueConstraintViolationException(new Error('duplicate')));

      await expect(service.create({
        scientificName: 'Anubias barteri',
        commonNames: {},
      })).rejects.toBeInstanceOf(ConflictException);
    });

    it('refuses an inverted range before writing anything', async () => {
      await expect(service.create({
        scientificName: 'Anubias barteri',
        commonNames: {},
        minTemperatureC: 30,
        maxTemperatureC: 20,
      })).rejects.toBeInstanceOf(BadRequestException);
      expect(em.persistAndFlush).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('changes what is sent, clears nulls and keeps the rest', async () => {
      const species = stored({
        placement: PlantPlacement.EPIPHYTE,
        minPh: 6,
        maxPh: 7.5,
      });
      reader.get.mockResolvedValue(species);

      await service.update(12, {
        commonNames: {
          fr: 'Anubias nain',
          en: null,
        },
        placement: null,
        maxPh: 8,
      });

      expect(species).toMatchObject({
        scientificName: 'Anubias barteri',
        placement: null,
        minPh: 6,
        maxPh: 8,
      });
      expect(names(species)).toEqual({ fr: 'Anubias nain' });
      expect(em.remove).toHaveBeenCalledWith(expect.objectContaining({ language: Language.EN }));
    });

    it('checks the range against the stored bound when only one side is sent', async () => {
      reader.get.mockResolvedValue(stored({
        minTemperatureC: 22,
        maxTemperatureC: 28,
      }));

      await expect(service.update(12, { maxTemperatureC: 18 })).rejects.toBeInstanceOf(BadRequestException);
      expect(em.persistAndFlush).not.toHaveBeenCalled();
    });
  });

  describe('delete', () => {
    it('removes the species, then its image', async () => {
      reader.get.mockResolvedValue(stored({ imageKey: 'catalogue/plants/12/a.png' }));

      await service.delete(12);

      expect(em.removeAndFlush).toHaveBeenCalled();
      expect(images.delete).toHaveBeenCalledWith('catalogue/plants/12/a.png');
    });

    it('refuses a species a tank refers to and keeps its image', async () => {
      reader.get.mockResolvedValue(stored({ imageKey: 'catalogue/plants/12/a.png' }));
      em.removeAndFlush.mockRejectedValueOnce(new ForeignKeyConstraintViolationException(new Error('fk')));

      await expect(service.delete(12)).rejects.toBeInstanceOf(ConflictException);
      expect(images.delete).not.toHaveBeenCalled();
    });
  });

  describe('images', () => {
    it('signs uploads under the species prefix', async () => {
      await service.prepareImageUpload(12, {
        contentType: 'image/png',
        sizeBytes: 68,
      });

      expect(images.prepareUpload).toHaveBeenCalledWith('catalogue/plants/12/', 'image/png', 68);
    });

    it('sets the image with its credit and deletes the previous file', async () => {
      const species = stored({ imageKey: 'catalogue/plants/12/old.png' });
      reader.get.mockResolvedValue(species);

      await service.setImage(12, {
        storageKey: 'catalogue/plants/12/new.png',
        author: '  Jane Doe ',
        license: '',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:A.png',
      });

      expect(images.confirm).toHaveBeenCalledWith('catalogue/plants/12/', 'catalogue/plants/12/new.png');
      expect(species).toMatchObject({
        imageKey: 'catalogue/plants/12/new.png',
        imageAuthor: 'Jane Doe',
        imageLicense: null,
        imageSourceUrl: 'https://commons.wikimedia.org/wiki/File:A.png',
      });
      expect(images.delete).toHaveBeenCalledWith('catalogue/plants/12/old.png');
    });

    it('does not delete the file when the same key is set again', async () => {
      reader.get.mockResolvedValue(stored({ imageKey: 'catalogue/plants/12/same.png' }));

      await service.setImage(12, { storageKey: 'catalogue/plants/12/same.png' });

      expect(images.delete).not.toHaveBeenCalled();
    });

    it('leaves the species untouched when the upload is not confirmed', async () => {
      const species = stored({ imageKey: 'catalogue/plants/12/old.png' });
      reader.get.mockResolvedValue(species);
      images.confirm.mockRejectedValueOnce(new BadRequestException());

      await expect(service.setImage(12, { storageKey: 'catalogue/plants/13/new.png' }))
        .rejects.toBeInstanceOf(BadRequestException);
      expect(species.imageKey).toBe('catalogue/plants/12/old.png');
      expect(em.flush).not.toHaveBeenCalled();
    });

    it('removes the image, its credit and the file', async () => {
      const species = stored({
        imageKey: 'catalogue/plants/12/old.png',
        imageAuthor: 'Jane Doe',
      });
      reader.get.mockResolvedValue(species);

      await service.removeImage(12);

      expect(species).toMatchObject({
        imageKey: null,
        imageAuthor: null,
        imageLicense: null,
        imageSourceUrl: null,
      });
      expect(images.delete).toHaveBeenCalledWith('catalogue/plants/12/old.png');
    });
  });

  describe('importFromWikidata', () => {
    it('creates the entry from the taxon, then stores its image with the credit', async () => {
      await service.importFromWikidata({ wikidataId: 'Q244012' });

      const created: PlantSpecies = em.persistAndFlush.mock.calls[0][0];
      expect(created).toMatchObject({
        scientificName: 'Anubias barteri var. nana',
        wikidataId: 'Q244012',
        isSystem: true,
        imageKey: 'catalogue/plants/12/imported.jpg',
        imageAuthor: 'Carlos',
        imageLicense: 'CC BY-SA 3.0',
        imageSourceUrl: 'https://commons.wikimedia.org/wiki/File:Anubia_nana.jpg',
      });
      expect(names(created)).toEqual({
        fr: 'Anubias nain',
        en: 'Dwarf anubias',
      });
      expect(images.store).toHaveBeenCalledWith('catalogue/plants/12/', image.body, 'image/jpeg');
      expect(reader.get).toHaveBeenCalledWith(12);
    });

    it('imports without an image when the taxon has none usable', async () => {
      wikidata.image.mockResolvedValueOnce(null);

      await service.importFromWikidata({ wikidataId: 'Q244012' });

      expect(em.persistAndFlush.mock.calls[0][0].imageKey).toBeNull();
      expect(images.store).not.toHaveBeenCalled();
    });

    it('refuses an item already imported, before asking Wikidata', async () => {
      repository.findOne.mockResolvedValueOnce(stored({ wikidataId: 'Q244012' }));

      await expect(service.importFromWikidata({ wikidataId: 'Q244012' })).rejects.toBeInstanceOf(ConflictException);
      expect(wikidata.taxon).not.toHaveBeenCalled();
    });

    it('writes nothing when the image cannot be fetched', async () => {
      wikidata.image.mockRejectedValueOnce(new BadGatewayException());

      await expect(service.importFromWikidata({ wikidataId: 'Q244012' })).rejects.toBeInstanceOf(BadGatewayException);
      expect(em.persistAndFlush).not.toHaveBeenCalled();
    });

    it('removes the new entry when its image cannot be stored', async () => {
      images.store.mockRejectedValueOnce(new Error('bucket down'));

      await expect(service.importFromWikidata({ wikidataId: 'Q244012' })).rejects.toThrow('bucket down');
      expect(em.removeAndFlush).toHaveBeenCalledWith(em.persistAndFlush.mock.calls[0][0]);
    });
  });

  describe('completeFromWikidata', () => {
    it('links the entry and fills only the missing names and the missing image', async () => {
      const species = withNames(Object.assign(new PlantSpecies(), {
        id: 12,
        scientificName: 'Anubias barteri var. nana',
        isSystem: true,
      }), [[Language.FR, 'Anubias nana']]);
      reader.get.mockResolvedValue(species);

      await service.completeFromWikidata(12, { wikidataId: 'Q244012' });

      expect(species.wikidataId).toBe('Q244012');
      expect(names(species)).toEqual({
        fr: 'Anubias nana',
        en: 'Dwarf anubias',
      });
      expect(species.imageKey).toBe('catalogue/plants/12/imported.jpg');
    });

    it('keeps an existing image without downloading another', async () => {
      const species = stored({ imageKey: 'catalogue/plants/12/mine.png' });
      reader.get.mockResolvedValue(species);

      await service.completeFromWikidata(12, { wikidataId: 'Q244012' });

      expect(wikidata.image).not.toHaveBeenCalled();
      expect(species.imageKey).toBe('catalogue/plants/12/mine.png');
      expect(names(species)).toEqual({
        fr: 'Anubias',
        en: 'Anubias',
      });
    });

    it('refuses an item another entry is linked to, but not the entry\'s own', async () => {
      reader.get.mockResolvedValue(stored({ wikidataId: 'Q1' }));
      repository.findOne.mockResolvedValueOnce(stored({
        id: 13,
        wikidataId: 'Q244012',
      }));

      await expect(service.completeFromWikidata(12, { wikidataId: 'Q244012' }))
        .rejects.toBeInstanceOf(ConflictException);

      reader.get.mockResolvedValue(stored({ wikidataId: 'Q244012' }));
      await service.completeFromWikidata(12, { wikidataId: 'Q244012' });
      expect(repository.findOne).toHaveBeenCalledTimes(1);
    });
  });
});
