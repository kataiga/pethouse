import type {
  ApiClient, Schemas,
} from '@pethouse/api-client';

export type SessionUser = Schemas['UserResponseDto'];

type TokensResponse = Schemas['AuthTokensResponseDto'];

interface StoredTokens {
  accessToken: string;
  /** Epoch milliseconds. */
  accessExpiresAt: number;
  refreshToken: string;
}

/** Renew a little before expiry so a request never leaves with a token about to lapse. */
const RENEW_MARGIN_MS = 30_000;

const STORAGE_KEY = 'pethouse.admin.session';

/** Thrown by `login`; the message is a translation key. */
export class LoginError extends Error {}

/**
 * Owns the tokens, in `sessionStorage`: they live as long as the tab, so closing the back-office
 * signs out and nothing outlives the browser session. Renewals are single-flight: the refresh
 * token is single use and the API revokes the whole family when one is replayed.
 */
export class Session {
  private renewal: Promise<string | null> | null = null;

  constructor (
    /** A client without the auth middleware: it only calls `/api/auth/*`. */
    private readonly authApi: ApiClient,
    private readonly storage: Storage,
    private readonly now: () => number = Date.now,
  ) {}

  /** Opens a session for an administrator; any other account is turned away and signed out. */
  async login (email: string, password: string): Promise<SessionUser> {
    const { data, response } = await this.authApi.POST('/api/auth/login', {
      body: {
        email: email.trim(),
        password,
      },
    });

    if (!data) {
      throw new LoginError(response.status === 401 ? 'pethouse.auth.invalid' : 'pethouse.errors.unreachable');
    }

    if (!data.user.isAdmin) {
      await this.authApi
        .POST('/api/auth/logout', { body: { refreshToken: data.tokens.refreshToken } })
        .catch(() => undefined);
      throw new LoginError('pethouse.auth.not_admin');
    }

    this.store(data.tokens);

    return data.user;
  }

  async logout (): Promise<void> {
    const tokens = this.read();
    this.clear();

    if (tokens) {
      // Best effort: the tokens are gone from this tab whatever the API says.
      await this.authApi
        .POST('/api/auth/logout', { body: { refreshToken: tokens.refreshToken } })
        .catch(() => undefined);
    }
  }

  hasSession (): boolean {
    return this.read() !== null;
  }

  /**
   * A valid access token, renewed when about to expire, or null when there is no session or the
   * API refused the renewal (which ends the session). A network failure throws and keeps it.
   */
  async accessToken (): Promise<string | null> {
    const tokens = this.read();

    if (!tokens) {
      return null;
    }

    if (tokens.accessExpiresAt - RENEW_MARGIN_MS > this.now()) {
      return tokens.accessToken;
    }

    this.renewal ??= this.renew(tokens.refreshToken).finally(() => {
      this.renewal = null;
    });

    return this.renewal;
  }

  private async renew (refreshToken: string): Promise<string | null> {
    const { data, response } = await this.authApi.POST('/api/auth/refresh', { body: { refreshToken } });

    if (data) {
      this.store(data.tokens);

      return data.tokens.accessToken;
    }

    if (response.status === 401) {
      this.clear();

      return null;
    }

    throw new Error(`Session renewal failed with ${response.status}`);
  }

  private store (tokens: TokensResponse): void {
    const stored: StoredTokens = {
      accessToken: tokens.accessToken,
      accessExpiresAt: this.now() + tokens.accessExpiresInSeconds * 1000,
      refreshToken: tokens.refreshToken,
    };
    this.storage.setItem(STORAGE_KEY, JSON.stringify(stored));
  }

  private read (): StoredTokens | null {
    const raw = this.storage.getItem(STORAGE_KEY);

    if (!raw) {
      return null;
    }

    try {
      const parsed: unknown = JSON.parse(raw);

      return isStoredTokens(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  private clear (): void {
    this.storage.removeItem(STORAGE_KEY);
  }
}

function isStoredTokens (value: unknown): value is StoredTokens {
  return typeof value === 'object' && value !== null
    && 'accessToken' in value && typeof value.accessToken === 'string'
    && 'accessExpiresAt' in value && typeof value.accessExpiresAt === 'number'
    && 'refreshToken' in value && typeof value.refreshToken === 'string';
}
