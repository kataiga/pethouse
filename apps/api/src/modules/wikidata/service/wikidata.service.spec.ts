import {
  BadGatewayException, NotFoundException,
} from '@nestjs/common';
import { Language } from '@common/enums/language.enum';
import {
  FileTooLargeError, WikimediaClient,
} from '@core/wikimedia/wikimedia.client';
import type { WikidataTaxon } from '@core/wikimedia/wikimedia.types';
import { AnimalSpeciesRepository } from '@modules/animal-species/repository/animal-species.repository';
import { PlantSpeciesRepository } from '@modules/plant-species/repository/plant-species.repository';
import { WikidataService } from './wikidata.service';

function taxon (overrides: Partial<WikidataTaxon> = {}): WikidataTaxon {
  return {
    wikidataId: 'Q549',
    scientificName: 'Betta splendens',
    label: 'combattant',
    description: 'espèce de poissons',
    commonNames: { fr: 'Combattant' },
    imageFile: 'Bojownik syjamski.jpg',
    ...overrides,
  };
}

describe('WikidataService', () => {
  const client = {
    searchTaxa: jest.fn(),
    getTaxon: jest.fn(),
    getImageInfo: jest.fn(),
    download: jest.fn(),
    previewUrl: jest.fn((file: string) => `https://commons.example/preview/${file}`),
  };
  const animals = { find: jest.fn() };
  const plants = { find: jest.fn() };
  let service: WikidataService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new WikidataService(
      client as unknown as WikimediaClient,
      animals as unknown as AnimalSpeciesRepository,
      plants as unknown as PlantSpeciesRepository,
    );
    client.getImageInfo.mockResolvedValue({
      downloadUrl: 'https://upload.example/1280px-Bojownik.jpg',
      author: 'Henryk',
      license: 'CC BY 4.0',
      sourceUrl: 'https://commons.example/wiki/File:Bojownik.jpg',
    });
    client.download.mockResolvedValue({
      body: Buffer.from('jpeg'),
      contentType: 'image/jpeg',
    });
  });

  describe('search', () => {
    it('flags what the catalogue already holds and adds previews', async () => {
      client.searchTaxa.mockResolvedValue([taxon(), taxon({
        wikidataId: 'Q244012',
        imageFile: null,
      })]);
      animals.find.mockResolvedValue([{
        id: 4,
        wikidataId: 'Q549',
      }]);
      plants.find.mockResolvedValue([]);

      const candidates = await service.search('  combattant ', Language.FR, 10);

      expect(client.searchTaxa).toHaveBeenCalledWith('combattant', Language.FR, 10);
      expect(animals.find).toHaveBeenCalledWith({ wikidataId: { $in: ['Q549', 'Q244012'] } });
      expect(candidates.map(({ previewUrl, animalSpeciesId, plantSpeciesId }) => ({
        previewUrl,
        animalSpeciesId,
        plantSpeciesId,
      }))).toEqual([
        {
          previewUrl: 'https://commons.example/preview/Bojownik syjamski.jpg',
          animalSpeciesId: 4,
          plantSpeciesId: null,
        },
        {
          previewUrl: null,
          animalSpeciesId: null,
          plantSpeciesId: null,
        },
      ]);
    });

    it('skips the catalogue lookup when nothing matched', async () => {
      client.searchTaxa.mockResolvedValue([]);

      expect(await service.search('zzz', Language.EN, 5)).toEqual([]);
      expect(animals.find).not.toHaveBeenCalled();
    });
  });

  it('answers 404 for an item that is not a taxon', async () => {
    client.getTaxon.mockResolvedValue(null);

    await expect(service.taxon('Q16864688')).rejects.toBeInstanceOf(NotFoundException);
  });

  describe('image', () => {
    it('downloads the rendition, with the credit', async () => {
      expect(await service.image(taxon())).toEqual({
        body: Buffer.from('jpeg'),
        contentType: 'image/jpeg',
        author: 'Henryk',
        license: 'CC BY 4.0',
        sourceUrl: 'https://commons.example/wiki/File:Bojownik.jpg',
      });
      expect(client.getImageInfo).toHaveBeenCalledWith('Bojownik syjamski.jpg');
      expect(client.download).toHaveBeenCalledWith('https://upload.example/1280px-Bojownik.jpg', 15 * 1024 * 1024);
    });

    it('is null without an image, for a missing file, a format phones cannot show or an oversized file', async () => {
      expect(await service.image(taxon({ imageFile: null }))).toBeNull();

      client.getImageInfo.mockResolvedValueOnce(null);
      expect(await service.image(taxon())).toBeNull();

      client.download.mockResolvedValueOnce({
        body: Buffer.from('<svg/>'),
        contentType: 'image/svg+xml',
      });
      expect(await service.image(taxon())).toBeNull();

      client.download.mockRejectedValueOnce(new FileTooLargeError('too big'));
      expect(await service.image(taxon())).toBeNull();
    });

    it('lets an unreachable Commons fail the import', async () => {
      client.download.mockRejectedValueOnce(new BadGatewayException());

      await expect(service.image(taxon())).rejects.toBeInstanceOf(BadGatewayException);
    });
  });
});
