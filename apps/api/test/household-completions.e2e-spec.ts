import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import {
  bearer, registerAccount, TestSession,
} from './support/auth';
import { createTestApp } from './support/create-test-app';

interface CompletionRow {
  status: string;
  completedAt: string;
  completedBy: { displayName: string } | null;
  routine: { id: number;
    name: string };
  tank: { id: number;
    name: string };
}

const DAY_MS = 24 * 60 * 60 * 1000;

describe('Household completions (e2e)', () => {
  let app: INestApplication;
  let owner: TestSession;
  let householdId: number;
  let tankId: number;

  beforeAll(async () => {
    app = await createTestApp();
    owner = await registerAccount(app, { displayName: 'Camille' });

    const households = await request(app.getHttpServer())
      .get('/api/households')
      .set(bearer(owner.accessToken))
      .expect(200);
    householdId = households.body[0].id;

    const tank = await request(app.getHttpServer())
      .post(`/api/households/${householdId}/tanks`)
      .set(bearer(owner.accessToken))
      .send({
        name: 'Living room',
        tankType: 'AQUARIUM',
      })
      .expect(201);
    tankId = tank.body.id;
  });

  afterAll(async () => {
    await app.close();
  });

  async function createRoutine (name: string, extra: Record<string, unknown> = {}): Promise<{ id: number;
    showInCalendar: boolean }> {
    const response = await request(app.getHttpServer())
      .post(`/api/tanks/${tankId}/routines`)
      .set(bearer(owner.accessToken))
      .send({
        name,
        rrule: 'FREQ=DAILY;BYHOUR=9;BYMINUTE=0',
        dtstart: '2026-01-01T09:00',
        ...extra,
      })
      .expect(201);

    return response.body;
  }

  /** Acts on the routine's first planned occurrence. */
  async function act (routineId: number, action: 'complete' | 'skip'): Promise<void> {
    const occurrences = await request(app.getHttpServer())
      .get(`/api/tanks/${tankId}/routines/${routineId}/occurrences`)
      .set(bearer(owner.accessToken))
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/routine-occurrences/${occurrences.body[0].id}/${action}`)
      .set(bearer(owner.accessToken))
      .expect(200);
  }

  async function completions (from: Date, to: Date): Promise<CompletionRow[]> {
    const response = await request(app.getHttpServer())
      .get(`/api/households/${householdId}/completions`)
      .query({
        from: from.toISOString(),
        to: to.toISOString(),
      })
      .set(bearer(owner.accessToken))
      .expect(200);

    return response.body;
  }

  it('lists what was done on calendar routines, and follows the flag both ways', async () => {
    const waterChange = await createRoutine('Water change');
    const feeding = await createRoutine('Feeding', { showInCalendar: false });
    const fertiliser = await createRoutine('Fertiliser');
    expect(waterChange.showInCalendar).toBe(true);
    expect(feeding.showInCalendar).toBe(false);

    const before = new Date(Date.now() - 1000);
    await act(waterChange.id, 'complete');
    await act(feeding.id, 'complete');
    await act(fertiliser.id, 'skip');
    const after = new Date(Date.now() + 1000);

    const rows = await completions(new Date(before.getTime() - DAY_MS), new Date(after.getTime() + DAY_MS));
    expect(rows).toEqual([
      expect.objectContaining({
        status: 'DONE',
        routine: expect.objectContaining({ name: 'Water change' }),
        tank: expect.objectContaining({
          id: tankId,
          name: 'Living room',
        }),
        completedBy: expect.objectContaining({ displayName: 'Camille' }),
      }),
    ]);
    const [done] = rows;
    expect(new Date(done?.completedAt ?? 0).getTime()).toBeGreaterThanOrEqual(before.getTime());
    expect(new Date(done?.completedAt ?? 0).getTime()).toBeLessThanOrEqual(after.getTime());

    // The range is on the completion instant, and its end is excluded.
    expect(await completions(new Date(before.getTime() - DAY_MS), before)).toEqual([]);

    // Flipping the flag shows the past completions of the routine; pausing a routine keeps them.
    const shown = await request(app.getHttpServer())
      .patch(`/api/tanks/${tankId}/routines/${feeding.id}`)
      .set(bearer(owner.accessToken))
      .send({ showInCalendar: true })
      .expect(200);
    expect(shown.body.showInCalendar).toBe(true);
    await request(app.getHttpServer())
      .patch(`/api/tanks/${tankId}/routines/${waterChange.id}`)
      .set(bearer(owner.accessToken))
      .send({ isActive: false })
      .expect(200);

    const names = (await completions(new Date(before.getTime() - DAY_MS), new Date(after.getTime() + DAY_MS)))
      .map((row) => row.routine.name);
    expect(names).toEqual(['Water change', 'Feeding']);
  });

  it('needs a valid range of at most 92 days, and a member of the household', async () => {
    const now = Date.now();
    const stranger = await registerAccount(app);

    await request(app.getHttpServer())
      .get(`/api/households/${householdId}/completions`)
      .set(bearer(owner.accessToken))
      .expect(400);
    await request(app.getHttpServer())
      .get(`/api/households/${householdId}/completions`)
      .query({
        from: new Date(now).toISOString(),
        to: new Date(now - DAY_MS).toISOString(),
      })
      .set(bearer(owner.accessToken))
      .expect(400);
    await request(app.getHttpServer())
      .get(`/api/households/${householdId}/completions`)
      .query({
        from: new Date(now - 100 * DAY_MS).toISOString(),
        to: new Date(now).toISOString(),
      })
      .set(bearer(owner.accessToken))
      .expect(400);
    await request(app.getHttpServer())
      .get(`/api/households/${householdId}/completions`)
      .query({
        from: new Date(now - DAY_MS).toISOString(),
        to: new Date(now).toISOString(),
      })
      .set(bearer(stranger.accessToken))
      .expect(404);
    await request(app.getHttpServer())
      .get(`/api/households/${householdId}/completions`)
      .expect(401);
  });
});
