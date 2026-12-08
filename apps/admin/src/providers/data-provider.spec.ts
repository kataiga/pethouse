/** @jest-environment node */
import {
  HttpError, type TranslateFunction, 
} from 'ra-core';
import { createApi } from '@/api/client';
import {
  fakeFetch, json, memoryStorage,
} from '@/testing/fake-fetch';
import {
  createDataProvider, type PethouseDataProvider, 
} from './data-provider';

const BASE = 'http://admin.test';

const UPLOAD_URL = 'http://storage.test/bucket/catalogue/key?signature=x';

/** Returns the key and its arguments, so the tests read which message was chosen. */
const translate: TranslateFunction = (key, options) => (options ? `${key} ${JSON.stringify(options)}` : key);

const plant = {
  id: 3,
  scientificName: 'Anubias barteri',
  commonName: 'Anubias',
  commonNames: {
    fr: 'Anubias',
    en: null,
  },
  lightRequirement: 'LOW',
  growthRate: null,
  co2Required: false,
  placement: 'EPIPHYTE',
  minTemperatureC: 22,
  maxTemperatureC: 28,
  minPh: null,
  maxPh: null,
  image: null,
  wikidataId: null,
  isSystem: true,
};

const animal = {
  id: 5,
  scientificName: 'Betta splendens',
  commonName: 'Combattant',
  commonNames: {
    fr: 'Combattant',
    en: 'Siamese fighting fish',
  },
  animalGroup: 'FISH',
  minTemperatureC: null,
  maxTemperatureC: null,
  minPh: null,
  maxPh: null,
  adultSizeCm: null,
  minTankVolumeL: null,
  temperament: null,
  image: null,
  wikidataId: null,
  isSystem: true,
};

interface Setup extends ReturnType<typeof fakeFetch> {
  provider: PethouseDataProvider;
}

function setup (routes: Parameters<typeof fakeFetch>[0]): Setup {
  const fake = fakeFetch(routes);
  const storage = memoryStorage();
  storage.setItem('pethouse.admin.session', JSON.stringify({
    accessToken: 'token-1',
    accessExpiresAt: Date.now() + 600_000,
    refreshToken: 'refresh-1',
  }));
  const api = createApi(BASE, storage, fake.fetch);

  return {
    ...fake,
    provider: createDataProvider(api.client, translate, fake.fetch),
  };
}

function png (bytes = 10): File {
  return new File([new Uint8Array(bytes)], 'photo.png', { type: 'image/png' });
}

describe('createDataProvider', () => {
  it('maps a list query onto the API, with the bearer token', async () => {
    const { provider, requests } = setup({
      'GET /api/plant-species': () => json({
        data: [plant],
        total: 41,
        page: 2,
        limit: 20,
      }),
    });

    const result = await provider.getList('plant-species', {
      pagination: {
        page: 2,
        perPage: 20,
      },
      sort: {
        field: 'scientificName',
        order: 'ASC',
      },
      filter: {
        q: '  anubias ',
        placement: 'EPIPHYTE',
      },
    });

    expect(result).toEqual({
      data: [plant],
      total: 41,
    });
    expect(requests[0]?.url).toBe('/api/plant-species?page=2&limit=20&search=anubias&placement=EPIPHYTE');
    expect(requests[0]?.headers.get('Authorization')).toBe('Bearer token-1');
  });

  it('caps the page size and drops filters the API does not know', async () => {
    const { provider, requests } = setup({
      'GET /api/animal-species': () => json({
        data: [],
        total: 0,
        page: 1,
        limit: 100,
      }),
    });

    await provider.getList('animal-species', {
      pagination: {
        page: 1,
        perPage: 500,
      },
      sort: {
        field: 'id',
        order: 'DESC',
      },
      filter: {
        q: ' ',
        animalGroup: 'DRAGON',
      },
    });

    expect(requests[0]?.url).toBe('/api/animal-species?page=1&limit=100');
  });

  it('sends every editable field on update, blanks as null', async () => {
    const { provider, requests } = setup({ 'PATCH /api/admin/plant-species/3': () => json(plant) });

    await provider.update('plant-species', {
      id: 3,
      data: {
        ...plant,
        commonNames: {
          fr: ' Anubias ',
          en: '',
        },
        growthRate: '',
        maxPh: '',
      },
      previousData: plant,
    });

    expect(requests[0]?.body).toEqual({
      scientificName: 'Anubias barteri',
      commonNames: {
        fr: 'Anubias',
        en: null,
      },
      lightRequirement: 'LOW',
      growthRate: null,
      co2Required: false,
      placement: 'EPIPHYTE',
      minTemperatureC: 22,
      maxTemperatureC: 28,
      minPh: null,
      maxPh: null,
    });
  });

  it('creates the entry, then uploads the photo to storage and registers it with its credit', async () => {
    const withImage = {
      ...animal,
      image: {
        url: 'http://storage.test/photo',
      },
    };
    const { provider, requests } = setup({
      'POST /api/admin/animal-species': () => json(animal, 201),
      'POST /api/admin/animal-species/5/image-upload': () => json({
        uploadUrl: UPLOAD_URL,
        storageKey: 'catalogue/key',
      }, 201),
      [`PUT ${UPLOAD_URL}`]: () => new Response(null, { status: 200 }),
      'PUT /api/admin/animal-species/5/image': () => json(withImage),
    });

    const result = await provider.create('animal-species', {
      data: {
        scientificName: 'Betta splendens',
        animalGroup: 'FISH',
        upload: {
          rawFile: png(),
          src: 'blob:x',
        },
        imageCredit: {
          author: 'Jane',
          license: 'CC BY 4.0',
          sourceUrl: '',
        },
      },
    });

    expect(requests.map((request) => `${request.method} ${request.url}`)).toEqual([
      'POST /api/admin/animal-species',
      'POST /api/admin/animal-species/5/image-upload',
      `PUT ${UPLOAD_URL}`,
      'PUT /api/admin/animal-species/5/image',
    ]);
    expect(requests[1]?.body).toEqual({
      contentType: 'image/png',
      sizeBytes: 10,
    });
    expect(requests[2]?.headers.get('Content-Type')).toBe('image/png');
    expect(requests[2]?.headers.get('Authorization')).toBeNull();
    expect(requests[3]?.body).toEqual({
      storageKey: 'catalogue/key',
      author: 'Jane',
      license: 'CC BY 4.0',
    });
    expect(result.data).toEqual(withImage);
  });

  it('refuses a file type storage would not accept, before any request', async () => {
    const { provider, requests } = setup({ 'PATCH /api/admin/plant-species/3': () => json(plant) });

    await expect(provider.update('plant-species', {
      id: 3,
      data: {
        ...plant,
        upload: { rawFile: new File(['x'], 'photo.gif', { type: 'image/gif' }) },
      },
      previousData: plant,
    })).rejects.toMatchObject({
      status: 400,
      message: 'pethouse.errors.validation {"detail":"image/gif"}',
    });
    expect(requests.map((request) => request.url)).toEqual(['/api/admin/plant-species/3']);
  });

  it('reports a failed upload to storage', async () => {
    const { provider } = setup({
      'PATCH /api/admin/plant-species/3': () => json(plant),
      'POST /api/admin/plant-species/3/image-upload': () => json({
        uploadUrl: UPLOAD_URL,
        storageKey: 'catalogue/key',
      }, 201),
      [`PUT ${UPLOAD_URL}`]: () => new Response('denied', { status: 403 }),
    });

    await expect(provider.update('plant-species', {
      id: 3,
      data: {
        ...plant,
        upload: { rawFile: png() },
      },
      previousData: plant,
    })).rejects.toMatchObject({
      status: 403,
      message: 'pethouse.image.upload_failed',
    });
  });

  it.each([
    [400, { message: ['scientificName must be shorter'] }, 'pethouse.errors.validation {"detail":""}'],
    [409, { message: 'Already in the catalogue' }, 'pethouse.errors.conflict {"detail":"Already in the catalogue"}'],
    [404, { message: 'Not Found' }, 'pethouse.errors.not_found'],
    [502, { message: 'Wikidata down' }, 'pethouse.errors.wikidata_unreachable'],
    [500, { message: 'boom' }, 'pethouse.errors.unexpected {"status":500}'],
  ])('turns a %i into a translated error', async (status, body, message) => {
    const { provider } = setup({ 'POST /api/admin/plant-species/import': () => json(body, status) });

    const failure = provider.importFromWikidata('plant-species', { wikidataId: 'Q112520' });

    await expect(failure).rejects.toBeInstanceOf(HttpError);
    await expect(failure).rejects.toMatchObject({
      status,
      message,
    });
  });

  it('turns a network failure into an "unreachable" error', async () => {
    const { provider } = setup({ 'GET /api/admin/wikidata/search': () => Promise.reject(new TypeError('offline')) });

    await expect(provider.searchWikidata('betta')).rejects.toMatchObject({
      status: 0,
      message: 'pethouse.errors.unreachable',
    });
  });

  it('requires the group to import an animal', async () => {
    const { provider, requests } = setup({});

    await expect(provider.importFromWikidata('animal-species', { wikidataId: 'Q2722947' }))
      .rejects.toMatchObject({ status: 400 });
    expect(requests).toEqual([]);
  });

  it('imports, completes and removes photos on the route of the resource', async () => {
    const { provider, requests } = setup({
      'POST /api/admin/animal-species/import': () => json(animal, 201),
      'POST /api/admin/animal-species/5/wikidata': () => json(animal),
      'DELETE /api/admin/plant-species/3/image': () => json(plant),
    });

    await provider.importFromWikidata('animal-species', {
      wikidataId: 'Q2722947',
      animalGroup: 'FISH',
    });
    await provider.completeFromWikidata('animal-species', 5, 'Q2722947');
    await provider.removeImage('plant-species', 3);

    expect(requests.map((request) => [request.method, request.url, request.body])).toEqual([
      ['POST', '/api/admin/animal-species/import', {
        wikidataId: 'Q2722947',
        animalGroup: 'FISH',
      }],
      ['POST', '/api/admin/animal-species/5/wikidata', { wikidataId: 'Q2722947' }],
      ['DELETE', '/api/admin/plant-species/3/image', undefined],
    ]);
  });

  it('deletes and answers with the previous record', async () => {
    const { provider } = setup({ 'DELETE /api/admin/plant-species/3': () => new Response(null, { status: 204 }) });

    await expect(provider.delete('plant-species', {
      id: 3,
      previousData: plant,
    })).resolves.toEqual({ data: plant });
  });

  it('rejects a resource the back-office does not manage', async () => {
    const { provider } = setup({});

    await expect(provider.getOne('users', { id: 1 })).rejects.toThrow('Unknown resource users');
  });
});
