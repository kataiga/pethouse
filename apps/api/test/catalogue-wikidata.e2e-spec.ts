import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { Language } from '../src/common/enums/language.enum';
import {
  bearer, registerAccount, TestSession,
} from './support/auth';
import {
  createSpecies, registerAdmin, uniqueSuffix,
} from './support/catalogue';
import { createTestApp } from './support/create-test-app';
import {
  FakeWikimedia, TINY_PNG,
} from './support/fake-wikimedia';

/**
 * Search, import and completion from Wikidata, against real MySQL and MinIO, with Wikidata and
 * Commons replaced by a local fake. The imported image is read back from the bucket.
 */
describe('Catalogue import from Wikidata (e2e)', () => {
  const wikimedia = new FakeWikimedia();
  const previous = {
    wikidata: process.env.WIKIDATA_URL,
    commons: process.env.COMMONS_URL,
  };
  const suffix = uniqueSuffix();
  // Item ids are unique in the catalogue; keep them apart from any other run's leftovers.
  const base = 9_000_000 + Math.floor(Math.random() * 900_000);
  const ids = {
    betta: `Q${base}1`,
    anubias: `Q${base}2`,
    film: `Q${base}3`,
    vector: `Q${base}4`,
    cory: `Q${base}5`,
  };
  let app: INestApplication;
  let admin: TestSession;

  beforeAll(async () => {
    const url = await wikimedia.start();
    process.env.WIKIDATA_URL = url;
    process.env.COMMONS_URL = url;
    app = await createTestApp();
    admin = await registerAdmin(app);

    wikimedia.add({
      id: ids.betta,
      scientificName: `Betta ${suffix}`,
      labels: {
        fr: `combattant ${suffix}`,
        en: `Siamese fighting fish ${suffix}`,
      },
      description: 'species of fish',
      vernacular: [{
        language: 'en',
        text: `Betta fish ${suffix}`,
      }],
      image: {
        file: `Betta ${suffix}.png`,
        contentType: 'image/png',
        body: TINY_PNG,
        author: 'Jane Doe',
        license: 'CC BY-SA 4.0',
      },
    });
    wikimedia.add({
      id: ids.anubias,
      scientificName: `Anubias ${suffix}`,
      labels: {
        fr: `Anubias ${suffix}`,
        en: `Anubias ${suffix}`,
      },
      image: {
        file: `Anubias ${suffix}.jpg`,
        contentType: 'image/jpeg',
        body: TINY_PNG,
        author: 'Carlos',
        license: 'CC BY 3.0',
      },
    });
    wikimedia.add({
      id: ids.film,
      labels: { fr: `Les combattants ${suffix}` },
    });
    wikimedia.add({
      id: ids.vector,
      scientificName: `Vectoria ${suffix}`,
      labels: { en: `Vector plant ${suffix}` },
      image: {
        file: `Vectoria ${suffix}.svg`,
        contentType: 'image/svg+xml',
        body: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
        author: 'Someone',
        license: 'CC0',
      },
    });
    wikimedia.add({
      id: ids.cory,
      scientificName: `Corydoras ${suffix}`,
      labels: {
        fr: `corydoras ${suffix}`,
        en: `Bronze cory ${suffix}`,
      },
      image: {
        file: `Corydoras ${suffix}.png`,
        contentType: 'image/png',
        body: TINY_PNG,
        author: 'Ana',
        license: 'CC BY 4.0',
      },
    });
  });

  afterAll(async () => {
    await app.close();
    await wikimedia.stop();
    process.env.WIKIDATA_URL = previous.wikidata;
    process.env.COMMONS_URL = previous.commons;
  });

  it('keeps search and import to administrators', async () => {
    const member = await registerAccount(app);

    await request(app.getHttpServer())
      .get('/api/admin/wikidata/search')
      .query({ query: suffix })
      .set(bearer(member.accessToken))
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/admin/plant-species/import')
      .set(bearer(member.accessToken))
      .send({ wikidataId: ids.anubias })
      .expect(403);
  });

  it('finds taxa only, labelled in the administrator\'s language', async () => {
    const english = await registerAdmin(app, { preferredLanguage: Language.EN });

    const french = await request(app.getHttpServer())
      .get('/api/admin/wikidata/search')
      .query({ query: `combattant ${suffix}` })
      .set(bearer(admin.accessToken))
      .expect(200);
    expect(french.body).toEqual([{
      wikidataId: ids.betta,
      scientificName: `Betta ${suffix}`,
      label: `combattant ${suffix}`,
      description: 'species of fish',
      commonNames: {
        fr: `Combattant ${suffix}`,
        en: `Betta fish ${suffix}`,
      },
      previewUrl: expect.stringContaining(`/wiki/Special:FilePath/Betta%20${suffix}.png?width=`),
      animalSpeciesId: null,
      plantSpeciesId: null,
    }]);

    const inEnglish = await request(app.getHttpServer())
      .get('/api/admin/wikidata/search')
      .query({
        query: `betta ${suffix}`,
        limit: 5,
      })
      .set(bearer(english.accessToken))
      .expect(200);
    expect(inEnglish.body[0].label).toBe(`Siamese fighting fish ${suffix}`);

    await request(app.getHttpServer())
      .get('/api/admin/wikidata/search')
      .query({ query: 'a' })
      .set(bearer(admin.accessToken))
      .expect(400);
  });

  it('imports a plant with its names and a copy of its image, credited', async () => {
    const imported = await request(app.getHttpServer())
      .post('/api/admin/plant-species/import')
      .set(bearer(admin.accessToken))
      .send({ wikidataId: ids.anubias })
      .expect(201);

    expect(imported.body).toMatchObject({
      scientificName: `Anubias ${suffix}`,
      wikidataId: ids.anubias,
      commonNames: {},
      image: {
        url: expect.stringMatching(new RegExp(`/catalogue/plants/${imported.body.id}/[0-9a-f-]{36}\\.jpg$`)),
        author: 'Carlos',
        license: 'CC BY 3.0',
        sourceUrl: `https://commons.wikimedia.org/wiki/File:Anubias%20${suffix}.jpg`,
      },
    });
    const copy = await fetch(imported.body.image.url);
    expect(copy.status).toBe(200);
    expect(Buffer.from(await copy.arrayBuffer()).equals(TINY_PNG)).toBe(true);

    const found = await request(app.getHttpServer())
      .get('/api/admin/wikidata/search')
      .query({ query: `anubias ${suffix}` })
      .set(bearer(admin.accessToken))
      .expect(200);
    expect(found.body[0]).toMatchObject({
      plantSpeciesId: imported.body.id,
      animalSpeciesId: null,
    });

    const again = await request(app.getHttpServer())
      .post('/api/admin/plant-species/import')
      .set(bearer(admin.accessToken))
      .send({ wikidataId: ids.anubias })
      .expect(409);
    expect(again.body.message).toContain(`Anubias ${suffix}`);
  });

  it('imports an animal into the group given, and refuses what is not a taxon', async () => {
    await request(app.getHttpServer())
      .post('/api/admin/animal-species/import')
      .set(bearer(admin.accessToken))
      .send({ wikidataId: ids.betta })
      .expect(400);
    await request(app.getHttpServer())
      .post('/api/admin/animal-species/import')
      .set(bearer(admin.accessToken))
      .send({
        wikidataId: 'betta',
        animalGroup: 'FISH',
      })
      .expect(400);
    await request(app.getHttpServer())
      .post('/api/admin/animal-species/import')
      .set(bearer(admin.accessToken))
      .send({
        wikidataId: ids.film,
        animalGroup: 'FISH',
      })
      .expect(404);

    const imported = await request(app.getHttpServer())
      .post('/api/admin/animal-species/import')
      .set(bearer(admin.accessToken))
      .send({
        wikidataId: ids.betta,
        animalGroup: 'FISH',
      })
      .expect(201);
    expect(imported.body).toMatchObject({
      scientificName: `Betta ${suffix}`,
      animalGroup: 'FISH',
      commonName: `Combattant ${suffix}`,
      commonNames: {
        fr: `Combattant ${suffix}`,
        en: `Betta fish ${suffix}`,
      },
      image: {
        author: 'Jane Doe',
        license: 'CC BY-SA 4.0',
      },
    });
  });

  it('imports without the image when phones could not show it', async () => {
    const imported = await request(app.getHttpServer())
      .post('/api/admin/plant-species/import')
      .set(bearer(admin.accessToken))
      .send({ wikidataId: ids.vector })
      .expect(201);

    expect(imported.body).toMatchObject({
      scientificName: `Vectoria ${suffix}`,
      commonNames: { en: `Vector plant ${suffix}` },
      image: null,
    });
  });

  it('completes an existing entry without overwriting it', async () => {
    const cory = await createSpecies(app, admin, 'animal', {
      scientificName: `Corydoras ${suffix}`,
      commonNames: { fr: `Corydoras bronze ${suffix}` },
      animalGroup: 'FISH',
    });
    const other = await createSpecies(app, admin, 'animal', {
      scientificName: `Corydoras aeneus ${suffix}`,
      commonNames: {},
      animalGroup: 'FISH',
    });

    const completed = await request(app.getHttpServer())
      .post(`/api/admin/animal-species/${cory.id}/wikidata`)
      .set(bearer(admin.accessToken))
      .send({ wikidataId: ids.cory })
      .expect(200);
    expect(completed.body).toMatchObject({
      scientificName: `Corydoras ${suffix}`,
      wikidataId: ids.cory,
      commonNames: {
        fr: `Corydoras bronze ${suffix}`,
        en: `Bronze cory ${suffix}`,
      },
      image: {
        url: expect.stringContaining(`/catalogue/animals/${cory.id}/`),
        author: 'Ana',
      },
    });

    await request(app.getHttpServer())
      .post(`/api/admin/animal-species/${cory.id}/wikidata`)
      .set(bearer(admin.accessToken))
      .send({ wikidataId: ids.cory })
      .expect(200);
    await request(app.getHttpServer())
      .post(`/api/admin/animal-species/${other.id}/wikidata`)
      .set(bearer(admin.accessToken))
      .send({ wikidataId: ids.cory })
      .expect(409);
    await request(app.getHttpServer())
      .post('/api/admin/animal-species/999999/wikidata')
      .set(bearer(admin.accessToken))
      .send({ wikidataId: ids.cory })
      .expect(404);
  });

  it('answers 502 and writes nothing while Wikimedia is unreachable', async () => {
    wikimedia.add({
      id: `Q${base}6`,
      scientificName: `Lemna ${suffix}`,
      labels: { en: `Duckweed ${suffix}` },
    });
    wikimedia.unavailable = true;

    try {
      await request(app.getHttpServer())
        .get('/api/admin/wikidata/search')
        .query({ query: suffix })
        .set(bearer(admin.accessToken))
        .expect(502);
      await request(app.getHttpServer())
        .post('/api/admin/plant-species/import')
        .set(bearer(admin.accessToken))
        .send({ wikidataId: `Q${base}6` })
        .expect(502);
    } finally {
      wikimedia.unavailable = false;
    }

    const listed = await request(app.getHttpServer())
      .get('/api/plant-species')
      .query({ search: `Lemna ${suffix}` })
      .set(bearer(admin.accessToken))
      .expect(200);
    expect(listed.body.total).toBe(0);
  });
});
