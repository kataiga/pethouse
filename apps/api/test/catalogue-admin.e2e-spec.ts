import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import {
  bearer, registerAccount, TestSession,
} from './support/auth';
import {
  createSpecies, registerAdmin, uniqueSuffix,
} from './support/catalogue';
import { createTestApp } from './support/create-test-app';

/** A valid 1x1 PNG, enough for MinIO to store and serve. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

describe('Catalogue administration (e2e)', () => {
  let app: INestApplication;
  let admin: TestSession;

  beforeAll(async () => {
    app = await createTestApp();
    admin = await registerAdmin(app);
  });

  afterAll(async () => {
    await app.close();
  });

  async function uploadImage (kind: 'animal' | 'plant', id: number): Promise<string> {
    const prepared = await request(app.getHttpServer())
      .post(`/api/admin/${kind}-species/${id}/image-upload`)
      .set(bearer(admin.accessToken))
      .send({
        contentType: 'image/png',
        sizeBytes: PNG.length,
      })
      .expect(201);
    expect(prepared.body.method).toBe('PUT');
    expect(prepared.body.storageKey.startsWith(`catalogue/${kind}s/${id}/`)).toBe(true);

    const put = await fetch(prepared.body.uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': 'image/png',
        'Content-Length': String(PNG.length),
      },
      body: PNG,
    });
    expect(put.status).toBe(200);

    return prepared.body.storageKey;
  }

  it('reserves every write to administrators and reports the flag on the profile', async () => {
    const member = await registerAccount(app);
    const suffix = uniqueSuffix();
    const plant = await createSpecies(app, admin, 'plant', {
      scientificName: `Protected ${suffix}`,
      commonNames: {},
    });

    await request(app.getHttpServer())
      .post('/api/admin/plant-species')
      .set(bearer(member.accessToken))
      .send({
        scientificName: `Intruder ${suffix}`,
        commonNames: {},
      })
      .expect(403);
    await request(app.getHttpServer())
      .patch(`/api/admin/plant-species/${plant.id}`)
      .set(bearer(member.accessToken))
      .send({ placement: 'FLOATING' })
      .expect(403);
    await request(app.getHttpServer())
      .delete(`/api/admin/animal-species/${plant.id}`)
      .set(bearer(member.accessToken))
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/admin/plant-species')
      .send({
        scientificName: `Anonymous ${suffix}`,
        commonNames: {},
      })
      .expect(401);

    const memberProfile = await request(app.getHttpServer())
      .get('/api/users/me')
      .set(bearer(member.accessToken))
      .expect(200);
    const adminProfile = await request(app.getHttpServer())
      .get('/api/users/me')
      .set(bearer(admin.accessToken))
      .expect(200);
    expect(memberProfile.body.isAdmin).toBe(false);
    expect(adminProfile.body.isAdmin).toBe(true);
  });

  it('creates a plant and refuses duplicates, blank names, unknown fields and inverted ranges', async () => {
    const suffix = uniqueSuffix();

    const created = await request(app.getHttpServer())
      .post('/api/admin/plant-species')
      .set(bearer(admin.accessToken))
      .send({
        scientificName: `  Cryptocoryne ${suffix}  `,
        commonNames: {
          fr: 'Cryptocoryne de Wendt',
          en: ' Wendt\'s water trumpet ',
        },
        lightRequirement: 'LOW',
        growthRate: 'SLOW',
        co2Required: false,
        placement: 'MIDGROUND',
        minTemperatureC: 20,
        maxTemperatureC: 28,
        minPh: 6,
        maxPh: 8,
      })
      .expect(201);
    expect(created.body).toMatchObject({
      id: expect.any(Number),
      scientificName: `Cryptocoryne ${suffix}`,
      commonName: 'Cryptocoryne de Wendt',
      commonNames: {
        fr: 'Cryptocoryne de Wendt',
        en: 'Wendt\'s water trumpet',
      },
      placement: 'MIDGROUND',
      minTemperatureC: 20,
      maxPh: 8,
      image: null,
      wikidataId: null,
      isSystem: true,
    });

    await request(app.getHttpServer())
      .post('/api/admin/plant-species')
      .set(bearer(admin.accessToken))
      .send({
        scientificName: `Cryptocoryne ${suffix}`,
        commonNames: {},
      })
      .expect(409);
    await request(app.getHttpServer())
      .post('/api/admin/plant-species')
      .set(bearer(admin.accessToken))
      .send({
        scientificName: '   ',
        commonNames: {},
      })
      .expect(400);
    await request(app.getHttpServer())
      .post('/api/admin/plant-species')
      .set(bearer(admin.accessToken))
      .send({
        scientificName: `Other ${suffix}`,
        commonNames: {},
        isSystem: false,
      })
      .expect(400);
    await request(app.getHttpServer())
      .post('/api/admin/plant-species')
      .set(bearer(admin.accessToken))
      .send({
        scientificName: `Inverted ${suffix}`,
        commonNames: {},
        minPh: 8,
        maxPh: 6,
      })
      .expect(400);
  });

  it('edits traits and names: omitted fields stay, null clears', async () => {
    const suffix = uniqueSuffix();
    const plant = await createSpecies(app, admin, 'plant', {
      scientificName: `Hygrophila ${suffix}`,
      commonNames: {
        fr: 'Hygrophile',
        en: 'Hygro',
      },
      placement: 'BACKGROUND',
      growthRate: 'FAST',
      minTemperatureC: 22,
      maxTemperatureC: 28,
    });
    await createSpecies(app, admin, 'plant', {
      scientificName: `Taken ${suffix}`,
      commonNames: {},
    });

    const updated = await request(app.getHttpServer())
      .patch(`/api/admin/plant-species/${plant.id}`)
      .set(bearer(admin.accessToken))
      .send({
        commonNames: {
          fr: 'Hygrophile de l\'Inde',
          en: null,
        },
        growthRate: null,
        lightRequirement: 'MEDIUM',
      })
      .expect(200);
    expect(updated.body).toMatchObject({
      scientificName: `Hygrophila ${suffix}`,
      commonNames: { fr: 'Hygrophile de l\'Inde' },
      placement: 'BACKGROUND',
      growthRate: null,
      lightRequirement: 'MEDIUM',
      minTemperatureC: 22,
    });
    expect(updated.body.commonNames.en).toBeUndefined();

    const read = await request(app.getHttpServer())
      .get(`/api/plant-species/${plant.id}`)
      .set(bearer(admin.accessToken))
      .expect(200);
    expect(read.body).toEqual(updated.body);

    await request(app.getHttpServer())
      .patch(`/api/admin/plant-species/${plant.id}`)
      .set(bearer(admin.accessToken))
      .send({ maxTemperatureC: 18 })
      .expect(400);
    await request(app.getHttpServer())
      .patch(`/api/admin/plant-species/${plant.id}`)
      .set(bearer(admin.accessToken))
      .send({ scientificName: `Taken ${suffix}` })
      .expect(409);
    await request(app.getHttpServer())
      .patch('/api/admin/plant-species/999999')
      .set(bearer(admin.accessToken))
      .send({ placement: 'FLOATING' })
      .expect(404);
  });

  it('deletes an unused species and refuses one a tank refers to', async () => {
    const suffix = uniqueSuffix();
    const unused = await createSpecies(app, admin, 'plant', {
      scientificName: `Unused ${suffix}`,
      commonNames: {},
    });
    const planted = await createSpecies(app, admin, 'plant', {
      scientificName: `Planted ${suffix}`,
      commonNames: {},
    });
    const households = await request(app.getHttpServer())
      .get('/api/households')
      .set(bearer(admin.accessToken))
      .expect(200);
    const tank = await request(app.getHttpServer())
      .post(`/api/households/${households.body[0].id}/tanks`)
      .set(bearer(admin.accessToken))
      .send({
        name: 'Planted tank',
        tankType: 'AQUARIUM',
      })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/api/tanks/${tank.body.id}/plants`)
      .set(bearer(admin.accessToken))
      .send({
        plantSpeciesId: planted.id,
        quantity: 2,
      })
      .expect(201);

    await request(app.getHttpServer())
      .delete(`/api/admin/plant-species/${unused.id}`)
      .set(bearer(admin.accessToken))
      .expect(204);
    await request(app.getHttpServer())
      .get(`/api/plant-species/${unused.id}`)
      .set(bearer(admin.accessToken))
      .expect(404);

    await request(app.getHttpServer())
      .delete(`/api/admin/plant-species/${planted.id}`)
      .set(bearer(admin.accessToken))
      .expect(409);
    await request(app.getHttpServer())
      .get(`/api/plant-species/${planted.id}`)
      .set(bearer(admin.accessToken))
      .expect(200);
  });

  it('uploads, replaces and removes an image with its credit', async () => {
    const suffix = uniqueSuffix();
    const plant = await createSpecies(app, admin, 'plant', {
      scientificName: `Pictured ${suffix}`,
      commonNames: {},
    });
    const other = await createSpecies(app, admin, 'plant', {
      scientificName: `Elsewhere ${suffix}`,
      commonNames: {},
    });

    const first = await uploadImage('plant', plant.id);
    const withImage = await request(app.getHttpServer())
      .put(`/api/admin/plant-species/${plant.id}/image`)
      .set(bearer(admin.accessToken))
      .send({
        storageKey: first,
        author: 'Jane Doe',
        license: 'CC BY-SA 4.0',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Example.png',
      })
      .expect(200);
    expect(withImage.body.image).toEqual({
      url: expect.stringContaining(first),
      author: 'Jane Doe',
      license: 'CC BY-SA 4.0',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Example.png',
    });
    expect((await fetch(withImage.body.image.url)).status).toBe(200);

    const second = await uploadImage('plant', plant.id);
    const replaced = await request(app.getHttpServer())
      .put(`/api/admin/plant-species/${plant.id}/image`)
      .set(bearer(admin.accessToken))
      .send({ storageKey: second })
      .expect(200);
    expect(replaced.body.image).toEqual({
      url: expect.stringContaining(second),
      author: null,
      license: null,
      sourceUrl: null,
    });
    expect((await fetch(withImage.body.image.url)).status).toBe(404);

    const foreign = await uploadImage('plant', other.id);
    await request(app.getHttpServer())
      .put(`/api/admin/plant-species/${plant.id}/image`)
      .set(bearer(admin.accessToken))
      .send({ storageKey: foreign })
      .expect(400);
    await request(app.getHttpServer())
      .put(`/api/admin/plant-species/${plant.id}/image`)
      .set(bearer(admin.accessToken))
      .send({ storageKey: `catalogue/plants/${plant.id}/00000000-0000-0000-0000-000000000000.png` })
      .expect(404);
    await request(app.getHttpServer())
      .put(`/api/admin/plant-species/${plant.id}/image`)
      .set(bearer(admin.accessToken))
      .send({ storageKey: 'tanks/1/whatever.png' })
      .expect(400);

    const removed = await request(app.getHttpServer())
      .delete(`/api/admin/plant-species/${plant.id}/image`)
      .set(bearer(admin.accessToken))
      .expect(200);
    expect(removed.body.image).toBeNull();
    expect((await fetch(replaced.body.image.url)).status).toBe(404);
  });

  it('manages animals through their own routes, the group being required', async () => {
    const suffix = uniqueSuffix();

    await request(app.getHttpServer())
      .post('/api/admin/animal-species')
      .set(bearer(admin.accessToken))
      .send({
        scientificName: `Groupless ${suffix}`,
        commonNames: {},
      })
      .expect(400);

    const animal = await createSpecies(app, admin, 'animal', {
      scientificName: `Paracheirodon ${suffix}`,
      commonNames: { fr: 'Néon' },
      animalGroup: 'FISH',
      adultSizeCm: 3.5,
      minTankVolumeL: 54,
      temperament: 'PEACEFUL',
    });

    const updated = await request(app.getHttpServer())
      .patch(`/api/admin/animal-species/${animal.id}`)
      .set(bearer(admin.accessToken))
      .send({
        animalGroup: 'INVERTEBRATE',
        adultSizeCm: null,
      })
      .expect(200);
    expect(updated.body).toMatchObject({
      animalGroup: 'INVERTEBRATE',
      adultSizeCm: null,
      minTankVolumeL: 54,
      temperament: 'PEACEFUL',
      commonNames: { fr: 'Néon' },
    });

    const key = await uploadImage('animal', animal.id);
    const pictured = await request(app.getHttpServer())
      .put(`/api/admin/animal-species/${animal.id}/image`)
      .set(bearer(admin.accessToken))
      .send({ storageKey: key })
      .expect(200);
    expect(pictured.body.image.url).toContain(key);

    await request(app.getHttpServer())
      .delete(`/api/admin/animal-species/${animal.id}`)
      .set(bearer(admin.accessToken))
      .expect(204);
    expect((await fetch(pictured.body.image.url)).status).toBe(404);
  });
});
