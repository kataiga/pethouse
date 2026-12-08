import { ConflictException } from '@nestjs/common';
import { UniqueConstraintViolationException } from '@mikro-orm/core';
import { CatalogueImagesService } from '@core/storage/catalogue-images.service';
import { WikidataService } from '@modules/wikidata/service/wikidata.service';
import {
  AnimalGroup, Temperament,
} from '../entity/animal-group.enum';
import { AnimalSpeciesName } from '../entity/animal-species-name.entity';
import { AnimalSpecies } from '../entity/animal-species.entity';
import { AnimalSpeciesRepository } from '../repository/animal-species.repository';
import { AdminAnimalSpeciesService } from './admin-animal-species.service';
import { AnimalSpeciesService } from './animal-species.service';

/** A names collection without the ORM's metadata, as in the plant twin. */
function withNames (species: AnimalSpecies): AnimalSpecies {
  const items: AnimalSpeciesName[] = [];

  Object.defineProperty(species, 'names', {
    value: {
      isInitialized: () => true,
      getItems: () => [...items],
      add: (name: AnimalSpeciesName) => items.push(name),
      remove: (name: AnimalSpeciesName) => items.splice(items.indexOf(name), 1),
    },
  });

  return species;
}

/** The plant twin covers the shared mechanics in depth; this checks the animal-specific parts. */
describe('AdminAnimalSpeciesService', () => {
  const em = {
    persistAndFlush: jest.fn(),
    flush: jest.fn(),
    create: jest.fn((_entity: unknown, data: Partial<AnimalSpeciesName>) => Object.assign(
      new AnimalSpeciesName(),
      data,
    )),
  };
  const repository = {
    create: jest.fn((data: Partial<AnimalSpecies>) => withNames(Object.assign(new AnimalSpecies(), { id: 7 }, data))),
    findOne: jest.fn(),
    getEntityManager: () => em,
  };
  const reader = { get: jest.fn() };
  const images = { prepareUpload: jest.fn() };
  const wikidata = {
    taxon: jest.fn(),
    image: jest.fn(),
  };
  let service: AdminAnimalSpeciesService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AdminAnimalSpeciesService(
      repository as unknown as AnimalSpeciesRepository,
      reader as unknown as AnimalSpeciesService,
      images as unknown as CatalogueImagesService,
      wikidata as unknown as WikidataService,
    );
  });

  it('creates the animal with its group and traits', async () => {
    await service.create({
      scientificName: 'Betta splendens',
      commonNames: { fr: 'Combattant' },
      animalGroup: AnimalGroup.FISH,
      adultSizeCm: 6,
      temperament: Temperament.SEMI_AGGRESSIVE,
    });

    expect(em.persistAndFlush.mock.calls[0][0]).toMatchObject({
      scientificName: 'Betta splendens',
      animalGroup: AnimalGroup.FISH,
      adultSizeCm: 6,
      minTankVolumeL: null,
      temperament: Temperament.SEMI_AGGRESSIVE,
      isSystem: true,
    });
  });

  it('moves an animal to another group and clears a trait', async () => {
    const species = withNames(Object.assign(new AnimalSpecies(), {
      id: 7,
      animalGroup: AnimalGroup.FISH,
      adultSizeCm: 6,
    }));
    reader.get.mockResolvedValue(species);

    await service.update(7, {
      animalGroup: AnimalGroup.INVERTEBRATE,
      adultSizeCm: null,
    });

    expect(species).toMatchObject({
      animalGroup: AnimalGroup.INVERTEBRATE,
      adultSizeCm: null,
    });
  });

  it('reports a taken scientific name as a conflict', async () => {
    em.persistAndFlush.mockRejectedValueOnce(new UniqueConstraintViolationException(new Error('duplicate')));

    await expect(service.create({
      scientificName: 'Betta splendens',
      commonNames: {},
      animalGroup: AnimalGroup.FISH,
    })).rejects.toBeInstanceOf(ConflictException);
  });

  it('signs uploads under the animal prefix', async () => {
    reader.get.mockResolvedValue(Object.assign(new AnimalSpecies(), { id: 7 }));

    await service.prepareImageUpload(7, {
      contentType: 'image/jpeg',
      sizeBytes: 100,
    });

    expect(images.prepareUpload).toHaveBeenCalledWith('catalogue/animals/7/', 'image/jpeg', 100);
  });

  it('imports an animal into the group the administrator chose', async () => {
    repository.findOne.mockResolvedValue(null);
    wikidata.taxon.mockResolvedValue({
      wikidataId: 'Q549',
      scientificName: 'Betta splendens',
      label: 'Siamese fighting fish',
      description: null,
      commonNames: { fr: 'Combattant' },
      imageFile: null,
    });
    wikidata.image.mockResolvedValue(null);

    await service.importFromWikidata({
      wikidataId: 'Q549',
      animalGroup: AnimalGroup.FISH,
    });

    expect(em.persistAndFlush.mock.calls[0][0]).toMatchObject({
      scientificName: 'Betta splendens',
      wikidataId: 'Q549',
      animalGroup: AnimalGroup.FISH,
    });
  });
});
