/** @jest-environment node */
import type { AuthProvider } from 'ra-core';
import { createApi } from '@/api/client';
import {
  fakeFetch, json, memoryStorage,
} from '@/testing/fake-fetch';
import { createAuthProvider } from './auth-provider';

const KEY = 'pethouse.admin.session';

interface Setup extends ReturnType<typeof fakeFetch> {
  storage: Storage;
  auth: AuthProvider;
}

function setup (routes: Parameters<typeof fakeFetch>[0], signedIn = true): Setup {
  const fake = fakeFetch(routes);
  const storage = memoryStorage();

  if (signedIn) {
    storage.setItem(KEY, JSON.stringify({
      accessToken: 'token-1',
      accessExpiresAt: Date.now() + 600_000,
      refreshToken: 'refresh-1',
    }));
  }

  const api = createApi('http://admin.test', storage, fake.fetch);

  return {
    ...fake,
    storage,
    auth: createAuthProvider(api.session, api.client),
  };
}

describe('createAuthProvider', () => {
  it('signs in with the e-mail React Admin calls username', async () => {
    const { auth, requests, storage } = setup({
      'POST /api/auth/login': () => json({
        user: {
          id: 1,
          isAdmin: true,
        },
        tokens: {
          accessToken: 'a',
          accessExpiresInSeconds: 900,
          refreshToken: 'r',
        },
      }),
    }, false);

    await auth.login({
      username: 'admin@example.test',
      password: 'secret',
    });

    expect(requests[0]?.body).toEqual({
      email: 'admin@example.test',
      password: 'secret',
    });
    expect(storage.getItem(KEY)).not.toBeNull();
  });

  it('lets a signed-in tab through and sends the others to the login page', async () => {
    await expect(setup({}).auth.checkAuth({})).resolves.toBeUndefined();
    await expect(setup({}, false).auth.checkAuth({})).rejects.toThrow('pethouse.auth.signed_out');
  });

  it.each([401, 403])('ends the session on a %i', async (status) => {
    const { auth, storage } = setup({ 'POST /api/auth/logout': () => new Response(null, { status: 204 }) });

    await expect(auth.checkError({ status })).rejects.toThrow();
    expect(storage.getItem(KEY)).toBeNull();
  });

  it('keeps the session on any other error', async () => {
    const { auth, storage } = setup({});

    await expect(auth.checkError({ status: 409 })).resolves.toBeUndefined();
    await expect(auth.checkError(new Error('offline'))).resolves.toBeUndefined();
    expect(storage.getItem(KEY)).not.toBeNull();
  });

  it('names the signed-in administrator', async () => {
    const { auth } = setup({
      'GET /api/users/me': () => json({
        id: 1,
        displayName: 'Alex',
      }),
    });

    await expect(auth.getIdentity?.()).resolves.toEqual({
      id: 1,
      fullName: 'Alex',
    });
  });
});
