import type { FetchLike } from '@/api/client';

export interface RecordedRequest {
  method: string;
  /** Path and query, e.g. `/api/plant-species?page=1`. */
  url: string;
  headers: Headers;
  body: unknown;
}

type Handler = (request: RecordedRequest) => Response | Promise<Response>;

export function json (body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function readBody (request: Request): Promise<unknown> {
  const text = await request.text();

  if (text === '') {
    return undefined;
  }

  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/**
 * A `fetch` answering from routes keyed `METHOD /path` (query excluded), recording every request.
 * An unrouted request fails the test with a 599 that names it.
 */
export function fakeFetch (routes: Record<string, Handler>): {
  fetch: FetchLike;
  requests: RecordedRequest[];
} {
  const requests: RecordedRequest[] = [];

  const fetch: FetchLike = async (input) => {
    const url = new URL(input.url);
    const recorded: RecordedRequest = {
      method: input.method,
      url: url.host === 'storage.test' ? input.url : `${url.pathname}${url.search}`,
      headers: input.headers,
      body: await readBody(input),
    };
    requests.push(recorded);
    const key = url.host === 'storage.test' ? `${input.method} ${input.url}` : `${input.method} ${url.pathname}`;
    const handler = routes[key];

    return handler ? handler(recorded) : json({ message: `No route for ${key}` }, 599);
  };

  return {
    fetch,
    requests,
  };
}

/** A storage that behaves like `sessionStorage`, for one test. */
export function memoryStorage (): Storage {
  const values = new Map<string, string>();

  return {
    get length () {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => {
      values.delete(key);
    },
    setItem: (key, value) => {
      values.set(key, value);
    },
  };
}
