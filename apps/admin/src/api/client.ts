import {
  type ApiClient, createApiClient,
} from '@pethouse/api-client';
import type { Middleware } from 'openapi-fetch';
import { Session } from './session';

/** Attaches the access token to every call outside `/api/auth/*`. */
export function authMiddleware (session: Session): Middleware {
  return {
    async onRequest ({ request }) {
      if (new URL(request.url).pathname.startsWith('/api/auth/')) {
        return undefined;
      }

      const token = await session.accessToken();

      if (token) {
        request.headers.set('Authorization', `Bearer ${token}`);
      }

      return request;
    },
  };
}

export interface Api {
  client: ApiClient;
  session: Session;
}

/**
 * The back-office is served from the API's own host, so calls are same-origin. `fetch` is
 * injectable for the tests.
 */
export type FetchLike = (input: Request) => Promise<Response>;

export function createApi (
  baseUrl: string,
  storage: Storage,
  fetchImpl: FetchLike = (input) => fetch(input),
): Api {
  const session = new Session(createApiClient({
    baseUrl,
    fetch: fetchImpl,
  }), storage);
  const client = createApiClient({
    baseUrl,
    fetch: fetchImpl,
  });
  client.use(authMiddleware(session));

  return {
    client,
    session,
  };
}
