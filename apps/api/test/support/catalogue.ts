import { randomUUID } from 'crypto';
import { INestApplication } from '@nestjs/common';
import { MikroORM } from '@mikro-orm/mysql';
import * as request from 'supertest';
import { AnimalSpecies } from '../../src/modules/animal-species/entity/animal-species.entity';
import { PlantSpecies } from '../../src/modules/plant-species/entity/plant-species.entity';
import { User } from '../../src/modules/users/entity/user.entity';
import {
  bearer, registerAccount, TestAccount, TestSession,
} from './auth';

/** Registers an account through the API, then grants it the admin flag as grant-admin would. */
export async function registerAdmin (
  app: INestApplication,
  overrides: Partial<TestAccount> = {},
): Promise<TestSession> {
  const session = await registerAccount(app, overrides);
  await app.get(MikroORM).em.fork().nativeUpdate(User, { id: session.userId }, { isAdmin: true });

  return session;
}

/**
 * Letters only, so it can sit inside a scientific name. Suites run in parallel against one
 * database: each one names its species with its own suffix and searches by it.
 */
export function uniqueSuffix (): string {
  return randomUUID().replace(/[^a-f]/g, '').slice(0, 8).padEnd(8, 'x');
}

export interface CreatedSpecies {
  id: number;
  scientificName: string;
}

export async function createSpecies (
  app: INestApplication,
  admin: TestSession,
  kind: 'animal' | 'plant',
  body: Record<string, unknown>,
): Promise<CreatedSpecies> {
  const response = await request(app.getHttpServer())
    .post(`/api/admin/${kind}-species`)
    .set(bearer(admin.accessToken))
    .send(body)
    .expect(201);

  return {
    id: response.body.id,
    scientificName: response.body.scientificName,
  };
}

export interface ImageCredit {
  key: string;
  author?: string;
  license?: string;
  sourceUrl?: string;
}

/**
 * Gives a species a photo straight in the database, as the image routes would once the upload is
 * done. For suites that read photos without testing the upload itself.
 */
export async function attachImage (
  app: INestApplication,
  kind: 'animal' | 'plant',
  id: number,
  credit: ImageCredit,
): Promise<void> {
  const values = {
    imageKey: credit.key,
    imageAuthor: credit.author ?? null,
    imageLicense: credit.license ?? null,
    imageSourceUrl: credit.sourceUrl ?? null,
  };
  const em = app.get(MikroORM).em.fork();

  if (kind === 'animal') {
    await em.nativeUpdate(AnimalSpecies, { id }, values);
  } else {
    await em.nativeUpdate(PlantSpecies, { id }, values);
  }
}
