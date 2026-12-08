import type { ApiClient } from '@pethouse/api-client';
import {
  type DataProvider, HttpError, type RaRecord, type TranslateFunction,
} from 'ra-core';
import type { FetchLike } from '@/api/client';
import {
  type AnimalGroup, isAnimalGroup, isCatalogueImageType, isPlacement, MAX_IMAGE_BYTES, type Species,
  type SpeciesResource, type TaxonCandidate,
} from '@/catalogue/species';
import {
  animalBody, animalCreateBody, imageUpload, type ImageUpload, isRecord, plantBody, plantCreateBody,
} from './form-values';

/** The API caps a page at 100 entries. */
const MAX_PAGE_SIZE = 100;

export interface WikidataImport {
  wikidataId: string;
  /** Required for animals: Wikidata does not say which of the app's groups one belongs to. */
  animalGroup?: AnimalGroup;
}

/** React Admin's data provider, plus the catalogue's own operations. */
export interface PethouseDataProvider extends DataProvider {
  searchWikidata: (query: string) => Promise<TaxonCandidate[]>;
  importFromWikidata: (resource: SpeciesResource, input: WikidataImport) => Promise<Species>;
  completeFromWikidata: (resource: SpeciesResource, id: number, wikidataId: string) => Promise<Species>;
  removeImage: (resource: SpeciesResource, id: number) => Promise<Species>;
}

type Outcome<T> = {
  data?: T;
  error?: unknown;
  response: Response;
};

function asResource (resource: string): SpeciesResource {
  if (resource === 'animal-species' || resource === 'plant-species') {
    return resource;
  }

  throw new Error(`Unknown resource ${resource}`);
}

function asId (id: unknown): number {
  const value = typeof id === 'number' ? id : Number(id);

  if (!Number.isInteger(value)) {
    throw new Error(`Invalid id ${String(id)}`);
  }

  return value;
}

/**
 * React Admin types its methods over any record shape; ours return the API's DTOs. This is the
 * one place where the two meet.
 */
function records<R extends RaRecord> (rows: readonly RaRecord[]): R[] {
  return rows as R[];
}

function record<R extends RaRecord> (row: RaRecord): R {
  return row as R;
}

export function createDataProvider (
  api: ApiClient,
  translate: TranslateFunction,
  fetchImpl: FetchLike = (input) => fetch(input),
): PethouseDataProvider {
  function describe (body: unknown): string {
    if (!isRecord(body)) {
      return '';
    }

    if (Array.isArray(body.details) && body.details.length > 0) {
      return body.details.filter((detail) => typeof detail === 'string').join(' · ');
    }

    return typeof body.message === 'string' ? body.message : '';
  }

  /** An error whose message is already in the interface language, for React Admin to show. */
  function httpError (status: number, body: unknown): HttpError {
    const detail = describe(body);
    const messages: Record<number, string> = {
      400: translate('pethouse.errors.validation', { detail }),
      403: translate('pethouse.errors.forbidden'),
      404: translate('pethouse.errors.not_found'),
      409: translate('pethouse.errors.conflict', { detail }),
      502: translate('pethouse.errors.wikidata_unreachable'),
    };

    return new HttpError(messages[status] ?? translate('pethouse.errors.unexpected', { status }), status, body);
  }

  async function settle<T> (request: Promise<Outcome<T>>): Promise<Outcome<T>> {
    try {
      return await request;
    } catch {
      throw new HttpError(translate('pethouse.errors.unreachable'), 0);
    }
  }

  async function unwrap<T> (request: Promise<Outcome<T>>): Promise<T> {
    const { data, error, response } = await settle(request);

    if (!response.ok || data === undefined) {
      throw httpError(response.status, error);
    }

    return data;
  }

  async function expectOk (request: Promise<Outcome<unknown>>): Promise<void> {
    const { error, response } = await settle(request);

    if (!response.ok) {
      throw httpError(response.status, error);
    }
  }

  function validationError (detail: string): HttpError {
    return new HttpError(translate('pethouse.errors.validation', { detail }), 400);
  }

  async function getOne (resource: SpeciesResource, id: number): Promise<Species> {
    const path = { params: { path: { id } } };

    return resource === 'animal-species'
      ? unwrap(api.GET('/api/animal-species/{id}', path))
      : unwrap(api.GET('/api/plant-species/{id}', path));
  }

  /** Direct PUT of the file to storage on a pre-signed URL, then registration with its credit. */
  async function attachImage (resource: SpeciesResource, id: number, upload: ImageUpload): Promise<Species> {
    const contentType = upload.file.type;

    if (!isCatalogueImageType(contentType)) {
      throw validationError(contentType || upload.file.name);
    }

    if (upload.file.size > MAX_IMAGE_BYTES) {
      throw new HttpError(translate('pethouse.image.too_large'), 400);
    }

    const path = { params: { path: { id } } };
    const request = {
      contentType,
      sizeBytes: upload.file.size,
    };
    const target = await unwrap(resource === 'animal-species'
      ? api.POST('/api/admin/animal-species/{id}/image-upload', {
        ...path,
        body: request,
      })
      : api.POST('/api/admin/plant-species/{id}/image-upload', {
        ...path,
        body: request,
      }));

    const stored = await fetchImpl(new Request(target.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': contentType },
      body: upload.file,
    })).catch(() => null);

    if (!stored?.ok) {
      throw new HttpError(translate('pethouse.image.upload_failed'), stored?.status ?? 0);
    }

    const body = {
      storageKey: target.storageKey,
      author: upload.author,
      license: upload.license,
      sourceUrl: upload.sourceUrl,
    };

    return resource === 'animal-species'
      ? unwrap(api.PUT('/api/admin/animal-species/{id}/image', {
        ...path,
        body,
      }))
      : unwrap(api.PUT('/api/admin/plant-species/{id}/image', {
        ...path,
        body,
      }));
  }

  async function remove (resource: SpeciesResource, id: number): Promise<void> {
    const path = { params: { path: { id } } };

    await expectOk(resource === 'animal-species'
      ? api.DELETE('/api/admin/animal-species/{id}', path)
      : api.DELETE('/api/admin/plant-species/{id}', path));
  }

  const provider: PethouseDataProvider = {
    async getList (resource, params) {
      const kind = asResource(resource);
      const filter: unknown = params.filter;
      const filters = isRecord(filter) ? filter : {};
      const query = {
        page: params.pagination?.page ?? 1,
        limit: Math.min(params.pagination?.perPage ?? 25, MAX_PAGE_SIZE),
        search: typeof filters.q === 'string' && filters.q.trim() !== '' ? filters.q.trim() : undefined,
      };
      // The API sorts by scientific name; the lists offer no other order.
      const page = kind === 'animal-species'
        ? await unwrap(api.GET('/api/animal-species', {
          params: {
            query: {
              ...query,
              animalGroup: isAnimalGroup(filters.animalGroup) ? filters.animalGroup : undefined,
            },
          },
        }))
        : await unwrap(api.GET('/api/plant-species', {
          params: {
            query: {
              ...query,
              placement: isPlacement(filters.placement) ? filters.placement : undefined,
            },
          },
        }));

      return {
        data: records(page.data),
        total: page.total,
      };
    },

    async getOne (resource, params) {
      return { data: record(await getOne(asResource(resource), asId(params.id))) };
    },

    async getMany (resource, params) {
      const kind = asResource(resource);
      const rows = await Promise.all(params.ids.map((id) => getOne(kind, asId(id))));

      return { data: records(rows) };
    },

    async getManyReference () {
      throw new Error('No resource of the back-office refers to another');
    },

    async create (resource, params) {
      const kind = asResource(resource);
      const values: unknown = params.data;
      const form = isRecord(values) ? values : {};
      let created: Species;

      if (kind === 'animal-species') {
        const body = animalCreateBody(form);

        if (!body) {
          throw validationError('scientificName, animalGroup');
        }

        created = await unwrap(api.POST('/api/admin/animal-species', { body }));
      } else {
        const body = plantCreateBody(form);

        if (!body) {
          throw validationError('scientificName');
        }

        created = await unwrap(api.POST('/api/admin/plant-species', { body }));
      }

      const upload = imageUpload(form);

      return { data: record(upload ? await attachImage(kind, created.id, upload) : created) };
    },

    async update (resource, params) {
      const kind = asResource(resource);
      const id = asId(params.id);
      const values: unknown = params.data;
      const form = isRecord(values) ? values : {};
      const path = { params: { path: { id } } };
      const updated = kind === 'animal-species'
        ? await unwrap(api.PATCH('/api/admin/animal-species/{id}', {
          ...path,
          body: animalBody(form),
        }))
        : await unwrap(api.PATCH('/api/admin/plant-species/{id}', {
          ...path,
          body: plantBody(form),
        }));
      const upload = imageUpload(form);

      return { data: record(upload ? await attachImage(kind, id, upload) : updated) };
    },

    async updateMany () {
      throw new Error('The back-office edits one entry at a time');
    },

    async delete (resource, params) {
      const kind = asResource(resource);
      const id = asId(params.id);
      const previous = params.previousData ?? await getOne(kind, id);
      await remove(kind, id);

      return { data: record(previous) };
    },

    async deleteMany (resource, params) {
      const kind = asResource(resource);

      for (const id of params.ids) {
        await remove(kind, asId(id));
      }

      return { data: params.ids };
    },

    async searchWikidata (query) {
      return unwrap(api.GET('/api/admin/wikidata/search', { params: { query: { query } } }));
    },

    async importFromWikidata (resource, input) {
      if (resource === 'plant-species') {
        return unwrap(api.POST('/api/admin/plant-species/import', { body: { wikidataId: input.wikidataId } }));
      }

      if (!input.animalGroup) {
        throw validationError('animalGroup');
      }

      return unwrap(api.POST('/api/admin/animal-species/import', {
        body: {
          wikidataId: input.wikidataId,
          animalGroup: input.animalGroup,
        },
      }));
    },

    async completeFromWikidata (resource, id, wikidataId) {
      const request = {
        params: { path: { id } },
        body: { wikidataId },
      };

      return resource === 'animal-species'
        ? unwrap(api.POST('/api/admin/animal-species/{id}/wikidata', request))
        : unwrap(api.POST('/api/admin/plant-species/{id}/wikidata', request));
    },

    async removeImage (resource, id) {
      const path = { params: { path: { id } } };

      return resource === 'animal-species'
        ? unwrap(api.DELETE('/api/admin/animal-species/{id}/image', path))
        : unwrap(api.DELETE('/api/admin/plant-species/{id}/image', path));
    },
  };

  return provider;
}
