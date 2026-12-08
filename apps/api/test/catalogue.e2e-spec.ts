import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { Language } from '../src/common/enums/language.enum';
import {
  bearer, registerAccount,
} from './support/auth';
import {
  createSpecies, CreatedSpecies, registerAdmin, uniqueSuffix,
} from './support/catalogue';
import { createTestApp } from './support/create-test-app';

describe('Catalogue (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('animal species', () => {
    const suffix = uniqueSuffix();
    let betta: CreatedSpecies;
    let shrimp: CreatedSpecies;
    let corydoras: CreatedSpecies;

    beforeAll(async () => {
      const admin = await registerAdmin(app);
      betta = await createSpecies(app, admin, 'animal', {
        scientificName: `Betta ${suffix}`,
        commonNames: {
          fr: `Combattant ${suffix}`,
          en: `Fighting fish ${suffix}`,
        },
        animalGroup: 'FISH',
        temperament: 'SEMI_AGGRESSIVE',
      });
      shrimp = await createSpecies(app, admin, 'animal', {
        scientificName: `Neocaridina ${suffix}`,
        commonNames: { fr: `Crevette ${suffix}` },
        animalGroup: 'INVERTEBRATE',
      });
      corydoras = await createSpecies(app, admin, 'animal', {
        scientificName: `Corydoras ${suffix}`,
        commonNames: { en: `Cory ${suffix}` },
        animalGroup: 'FISH',
      });
    });

    it('is paginated and sorted by scientific name', async () => {
      const session = await registerAccount(app);

      const first = await request(app.getHttpServer())
        .get('/api/animal-species')
        .query({
          search: suffix,
          limit: 2,
        })
        .set(bearer(session.accessToken))
        .expect(200);

      expect(first.body).toMatchObject({
        total: 3,
        page: 1,
        limit: 2,
      });
      expect(first.body.data.map((row: { id: number }) => row.id)).toEqual([betta.id, corydoras.id]);
      expect(first.body.data[0]).toMatchObject({
        commonNames: {
          fr: `Combattant ${suffix}`,
          en: `Fighting fish ${suffix}`,
        },
        animalGroup: 'FISH',
        temperament: 'SEMI_AGGRESSIVE',
        minTemperatureC: null,
        image: null,
        wikidataId: null,
        isSystem: true,
      });

      const last = await request(app.getHttpServer())
        .get('/api/animal-species')
        .query({
          search: suffix,
          limit: 2,
          page: 2,
        })
        .set(bearer(session.accessToken))
        .expect(200);
      expect(last.body.data.map((row: { id: number }) => row.id)).toEqual([shrimp.id]);
    });

    it('searches scientific and common names in either language, with a group filter', async () => {
      const session = await registerAccount(app);

      const byFrench = await request(app.getHttpServer())
        .get('/api/animal-species')
        .query({ search: `combattant ${suffix}` })
        .set(bearer(session.accessToken))
        .expect(200);
      expect(byFrench.body.data.map((row: { id: number }) => row.id)).toEqual([betta.id]);

      const byEnglish = await request(app.getHttpServer())
        .get('/api/animal-species')
        .query({ search: `cory ${suffix}` })
        .set(bearer(session.accessToken))
        .expect(200);
      expect(byEnglish.body.data.map((row: { id: number }) => row.id)).toEqual([corydoras.id]);

      const invertebrates = await request(app.getHttpServer())
        .get('/api/animal-species')
        .query({
          search: suffix,
          animalGroup: 'INVERTEBRATE',
        })
        .set(bearer(session.accessToken))
        .expect(200);
      expect(invertebrates.body.data.map((row: { id: number }) => row.id)).toEqual([shrimp.id]);

      const wildcard = await request(app.getHttpServer())
        .get('/api/animal-species')
        .query({ search: '%' })
        .set(bearer(session.accessToken))
        .expect(200);
      expect(wildcard.body.total).toBe(0);
    });

    it('resolves the common name in the caller language, then English, then the scientific name', async () => {
      const french = await registerAccount(app);
      const english = await registerAccount(app, { preferredLanguage: Language.EN });

      const frenchBetta = await request(app.getHttpServer())
        .get(`/api/animal-species/${betta.id}`)
        .set(bearer(french.accessToken))
        .expect(200);
      const englishBetta = await request(app.getHttpServer())
        .get(`/api/animal-species/${betta.id}`)
        .set(bearer(english.accessToken))
        .expect(200);
      const frenchCory = await request(app.getHttpServer())
        .get(`/api/animal-species/${corydoras.id}`)
        .set(bearer(french.accessToken))
        .expect(200);
      const englishShrimp = await request(app.getHttpServer())
        .get(`/api/animal-species/${shrimp.id}`)
        .set(bearer(english.accessToken))
        .expect(200);

      expect(frenchBetta.body.commonName).toBe(`Combattant ${suffix}`);
      expect(englishBetta.body.commonName).toBe(`Fighting fish ${suffix}`);
      expect(frenchCory.body.commonName).toBe(`Cory ${suffix}`);
      expect(englishShrimp.body.commonName).toBe(`Neocaridina ${suffix}`);
      await request(app.getHttpServer()).get('/api/animal-species/999999').set(bearer(french.accessToken)).expect(404);
    });

    it('validates the query', async () => {
      const session = await registerAccount(app);

      await request(app.getHttpServer())
        .get('/api/animal-species')
        .query({
          limit: 500,
          animalGroup: 'DRAGON',
        })
        .set(bearer(session.accessToken))
        .expect(400);
    });
  });

  describe('plant species', () => {
    it('is searchable and filterable by placement', async () => {
      const suffix = uniqueSuffix();
      const admin = await registerAdmin(app);
      const anubias = await createSpecies(app, admin, 'plant', {
        scientificName: `Anubias ${suffix}`,
        commonNames: { fr: `Anubias nain ${suffix}` },
        lightRequirement: 'LOW',
        growthRate: 'SLOW',
        co2Required: false,
        placement: 'EPIPHYTE',
      });
      const lemna = await createSpecies(app, admin, 'plant', {
        scientificName: `Lemna ${suffix}`,
        commonNames: { en: `Duckweed ${suffix}` },
        placement: 'FLOATING',
      });
      const session = await registerAccount(app);

      const all = await request(app.getHttpServer())
        .get('/api/plant-species')
        .query({ search: suffix })
        .set(bearer(session.accessToken))
        .expect(200);
      expect(all.body.total).toBe(2);
      expect(all.body.data[0]).toMatchObject({
        id: anubias.id,
        lightRequirement: 'LOW',
        growthRate: 'SLOW',
        placement: 'EPIPHYTE',
        co2Required: false,
        image: null,
      });

      const floating = await request(app.getHttpServer())
        .get('/api/plant-species')
        .query({
          search: suffix,
          placement: 'FLOATING',
        })
        .set(bearer(session.accessToken))
        .expect(200);
      expect(floating.body.data.map((row: { id: number }) => row.id)).toEqual([lemna.id]);

      const one = await request(app.getHttpServer())
        .get(`/api/plant-species/${lemna.id}`)
        .set(bearer(session.accessToken))
        .expect(200);
      expect(one.body.commonName).toBe(`Duckweed ${suffix}`);
    });
  });
});
