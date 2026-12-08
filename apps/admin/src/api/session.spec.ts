/** @jest-environment node */
import { createApiClient } from '@pethouse/api-client';
import {
  LoginError, Session, 
} from './session';
import {
  fakeFetch, json, memoryStorage, type RecordedRequest,
} from '@/testing/fake-fetch';

const BASE = 'http://admin.test';

const NOW = 1_800_000_000_000;

function user (isAdmin: boolean): Record<string, unknown> {
  return {
    id: 7,
    email: 'admin@example.test',
    displayName: 'Admin',
    preferredLanguage: 'fr',
    isAdmin,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

function tokens (suffix: string, expiresIn = 900): Record<string, unknown> {
  return {
    accessToken: `access-${suffix}`,
    accessExpiresInSeconds: expiresIn,
    refreshToken: `refresh-${suffix}`,
  };
}

interface Setup extends ReturnType<typeof fakeFetch> {
  storage: Storage;
  session: Session;
  advance: (ms: number) => void;
}

function setup (routes: Parameters<typeof fakeFetch>[0]): Setup {
  const fake = fakeFetch(routes);
  const storage = memoryStorage();
  let now = NOW;
  const session = new Session(createApiClient({
    baseUrl: BASE,
    fetch: fake.fetch,
  }), storage, () => now);

  return {
    ...fake,
    storage,
    session,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

const bodyOf = (request: RecordedRequest | undefined): unknown => request?.body;

describe('Session', () => {
  it('stores the tokens of an administrator', async () => {
    const { session } = setup({
      'POST /api/auth/login': () => json({
        user: user(true),
        tokens: tokens('1'),
      }),
    });

    await expect(session.login(' admin@example.test ', 'secret')).resolves.toMatchObject({ id: 7 });
    expect(session.hasSession()).toBe(true);
    await expect(session.accessToken()).resolves.toBe('access-1');
  });

  it('turns away an account that is not an administrator and revokes its tokens', async () => {
    const { session, requests } = setup({
      'POST /api/auth/login': () => json({
        user: user(false),
        tokens: tokens('1'),
      }),
      'POST /api/auth/logout': () => new Response(null, { status: 204 }),
    });

    await expect(session.login('member@example.test', 'secret'))
      .rejects.toEqual(new LoginError('pethouse.auth.not_admin'));
    expect(session.hasSession()).toBe(false);
    const logout = requests.find((request) => request.url === '/api/auth/logout');
    expect(bodyOf(logout)).toEqual({ refreshToken: 'refresh-1' });
  });

  it.each([
    [401, 'pethouse.auth.invalid'],
    [500, 'pethouse.errors.unreachable'],
  ])('maps a %i on login to %s', async (status, key) => {
    const { session } = setup({ 'POST /api/auth/login': () => json({ message: 'no' }, status) });

    await expect(session.login('admin@example.test', 'wrong')).rejects.toEqual(new LoginError(key));
  });

  it('renews an access token about to expire once, however many requests wait for it', async () => {
    let renewals = 0;
    const { session, advance } = setup({
      'POST /api/auth/login': () => json({
        user: user(true),
        tokens: tokens('1', 60),
      }),
      'POST /api/auth/refresh': () => {
        renewals += 1;

        return json({ tokens: tokens('2') });
      },
    });
    await session.login('admin@example.test', 'secret');
    advance(40_000);

    const results = await Promise.all([session.accessToken(), session.accessToken(), session.accessToken()]);

    expect(results).toEqual(['access-2', 'access-2', 'access-2']);
    expect(renewals).toBe(1);
  });

  it('ends the session when the API refuses the renewal', async () => {
    const { session, advance } = setup({
      'POST /api/auth/login': () => json({
        user: user(true),
        tokens: tokens('1', 60),
      }),
      'POST /api/auth/refresh': () => json({ message: 'revoked' }, 401),
    });
    await session.login('admin@example.test', 'secret');
    advance(60_000);

    await expect(session.accessToken()).resolves.toBeNull();
    expect(session.hasSession()).toBe(false);
  });

  it('keeps the session when the renewal fails for another reason', async () => {
    const { session, advance } = setup({
      'POST /api/auth/login': () => json({
        user: user(true),
        tokens: tokens('1', 60),
      }),
      'POST /api/auth/refresh': () => json({ message: 'down' }, 503),
    });
    await session.login('admin@example.test', 'secret');
    advance(60_000);

    await expect(session.accessToken()).rejects.toThrow('503');
    expect(session.hasSession()).toBe(true);
  });

  it('signs out locally even when the API cannot be reached', async () => {
    const { session } = setup({
      'POST /api/auth/login': () => json({
        user: user(true),
        tokens: tokens('1'),
      }),
      'POST /api/auth/logout': () => Promise.reject(new TypeError('offline')),
    });
    await session.login('admin@example.test', 'secret');

    await session.logout();

    expect(session.hasSession()).toBe(false);
  });

  it('ignores a stored value it did not write', async () => {
    const { session, storage } = setup({});
    storage.setItem('pethouse.admin.session', '{"accessToken":1}');

    expect(session.hasSession()).toBe(false);
    await expect(session.accessToken()).resolves.toBeNull();
  });
});
