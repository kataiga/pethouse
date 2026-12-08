import type { ApiClient } from '@pethouse/api-client';
import type { AuthProvider } from 'ra-core';
import type { Session } from '@/api/session';
import { isRecord } from './form-values';

function status (error: unknown): number | null {
  return isRecord(error) && typeof error.status === 'number' ? error.status : null;
}

/**
 * Only administrators get in: `Session.login` turns other accounts away. A 401 or 403 later (the
 * session ended, the role was revoked) sends back to the login page.
 */
export function createAuthProvider (session: Session, api: ApiClient): AuthProvider {
  return {
    async login (params: unknown) {
      const credentials = isRecord(params) ? params : {};
      const email = typeof credentials.username === 'string' ? credentials.username : '';
      const password = typeof credentials.password === 'string' ? credentials.password : '';

      await session.login(email, password);
    },

    logout: () => session.logout(),

    async checkAuth () {
      if (!session.hasSession()) {
        throw new Error('pethouse.auth.signed_out');
      }
    },

    async checkError (error: unknown) {
      const code = status(error);

      if (code === 401 || code === 403) {
        await session.logout();
        throw new Error('pethouse.errors.forbidden');
      }
    },

    async getIdentity () {
      const { data } = await api.GET('/api/users/me');

      if (!data) {
        throw new Error('pethouse.errors.unreachable');
      }

      return {
        id: data.id,
        fullName: data.displayName,
      };
    },
  };
}
