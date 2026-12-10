import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { Language } from '../src/common/enums/language.enum';
import {
  bearer, registerAccount, TestSession,
} from './support/auth';
import {
  attachImage, createSpecies, registerAdmin, uniqueSuffix,
} from './support/catalogue';
import { createTestApp } from './support/create-test-app';

interface Credit {
  kind: string;
  speciesId: number;
  scientificName: string;
  commonName: string;
  image: {
    url: string;
    author: string | null;
    license: string | null;
    sourceUrl: string | null;
  };
}

describe('Photo credits (e2e)', () => {
  const suffix = uniqueSuffix();
  const ids = {
    fish: 0,
    plant: 0,
    bare: 0,
  };
  let app: INestApplication;
  let reader: TestSession;

  beforeAll(async () => {
    app = await createTestApp();
    const admin = await registerAdmin(app);
    reader = await registerAccount(app, { preferredLanguage: Language.EN });

    // "Aaa…" sorts before "Bbb…" whatever else the shared database holds.
    ids.fish = (await createSpecies(app, admin, 'animal', {
      scientificName: `Aaa credited ${suffix}`,
      commonNames: {
        fr: 'Poisson crédité',
        en: 'Credited fish',
      },
      animalGroup: 'FISH',
    })).id;
    ids.plant = (await createSpecies(app, admin, 'plant', {
      scientificName: `Bbb credited ${suffix}`,
      commonNames: { fr: 'Plante créditée' },
    })).id;
    ids.bare = (await createSpecies(app, admin, 'animal', {
      scientificName: `Aab bare ${suffix}`,
      commonNames: {},
      animalGroup: 'FISH',
    })).id;
    await attachImage(app, 'animal', ids.fish, {
      key: `catalogue/animals/${ids.fish}/photo.jpg`,
      author: 'Jane Doe',
      license: 'CC BY 4.0',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Fish.jpg',
    });
    await attachImage(app, 'plant', ids.plant, { key: `catalogue/plants/${ids.plant}/photo.jpg` });
  });

  afterAll(async () => {
    await app.close();
  });

  /** Every page of credits; the database is shared with the other suites. */
  async function allCredits (): Promise<{ credits: Credit[];
    total: number }> {
    const credits: Credit[] = [];
    let total = 0;

    for (let page = 1; ; page += 1) {
      const response = await request(app.getHttpServer())
        .get('/api/photo-credits')
        .query({
          page,
          limit: 100,
        })
        .set(bearer(reader.accessToken))
        .expect(200);
      credits.push(...response.body.data);
      total = response.body.total;

      if (response.body.data.length < 100) {
        return {
          credits,
          total,
        };
      }
    }
  }

  it('lists the photos of both catalogues with their credit, in the reader\'s language', async () => {
    const { credits, total } = await allCredits();
    const mine = credits.filter((credit) => credit.scientificName.endsWith(suffix));

    expect(total).toBe(credits.length);
    expect(mine).toEqual([
      {
        kind: 'ANIMAL',
        speciesId: ids.fish,
        scientificName: `Aaa credited ${suffix}`,
        commonName: 'Credited fish',
        image: {
          url: expect.stringContaining(`/catalogue/animals/${ids.fish}/photo.jpg`),
          author: 'Jane Doe',
          license: 'CC BY 4.0',
          sourceUrl: 'https://commons.wikimedia.org/wiki/File:Fish.jpg',
        },
      },
      {
        kind: 'PLANT',
        speciesId: ids.plant,
        scientificName: `Bbb credited ${suffix}`,
        // No English name: the common name falls back to the scientific one.
        commonName: `Bbb credited ${suffix}`,
        image: {
          url: expect.stringContaining(`/catalogue/plants/${ids.plant}/photo.jpg`),
          author: null,
          license: null,
          sourceUrl: null,
        },
      },
    ]);
  });

  it('pages through the credits', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/photo-credits')
      .query({
        page: 1,
        limit: 1,
      })
      .set(bearer(reader.accessToken))
      .expect(200);

    expect(response.body).toMatchObject({
      page: 1,
      limit: 1,
    });
    expect(response.body.data).toHaveLength(1);
    expect(response.body.total).toBeGreaterThanOrEqual(2);
  });

  it('requires a signed-in account', async () => {
    await request(app.getHttpServer()).get('/api/photo-credits').expect(401);
  });

  it('shows the species photo on a tank\'s inhabitants', async () => {
    const households = await request(app.getHttpServer())
      .get('/api/households')
      .set(bearer(reader.accessToken))
      .expect(200);
    const tank = await request(app.getHttpServer())
      .post(`/api/households/${households.body[0].id}/tanks`)
      .set(bearer(reader.accessToken))
      .send({
        name: 'Credits',
        tankType: 'AQUARIUM',
      })
      .expect(201);

    const added = await request(app.getHttpServer())
      .post(`/api/tanks/${tank.body.id}/animals`)
      .set(bearer(reader.accessToken))
      .send({
        animalSpeciesId: ids.fish,
        quantity: 3,
      })
      .expect(201);
    const bare = await request(app.getHttpServer())
      .post(`/api/tanks/${tank.body.id}/animals`)
      .set(bearer(reader.accessToken))
      .send({
        animalSpeciesId: ids.bare,
        quantity: 1,
      })
      .expect(201);
    const plant = await request(app.getHttpServer())
      .post(`/api/tanks/${tank.body.id}/plants`)
      .set(bearer(reader.accessToken))
      .send({
        plantSpeciesId: ids.plant,
        quantity: 1,
      })
      .expect(201);
    const listed = await request(app.getHttpServer())
      .get(`/api/tanks/${tank.body.id}/animals`)
      .set(bearer(reader.accessToken))
      .expect(200);

    expect(added.body.species.image).toMatchObject({
      author: 'Jane Doe',
      license: 'CC BY 4.0',
    });
    expect(listed.body.find((entry: { id: number }) => entry.id === added.body.id).species.image.url)
      .toBe(added.body.species.image.url);
    expect(bare.body.species.image).toBeNull();
    expect(plant.body.species.image).toMatchObject({ author: null });
  });
});
