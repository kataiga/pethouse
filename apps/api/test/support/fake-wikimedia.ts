import {
  createServer, IncomingMessage, Server, ServerResponse,
} from 'http';
import { AddressInfo } from 'net';

/** A 1×1 PNG, small enough to compare byte for byte once copied into the bucket. */
export const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

export interface FakeImage {
  file: string;
  contentType: string;
  body: Buffer;
  author: string;
  license: string;
}

export interface FakeItem {
  id: string;
  /** Leave out for an item that is not a taxon. */
  scientificName?: string;
  labels: Partial<Record<'fr' | 'en', string>>;
  description?: string;
  vernacular?: {
    language: string;
    text: string;
  }[];
  image?: FakeImage;
}

/**
 * Stands in for Wikidata and Commons on one port: the action API under `/w/api.php` and the
 * renditions under `/thumb/`. `unavailable` makes every call answer 429, as a throttled client sees.
 */
export class FakeWikimedia {
  unavailable = false;

  private readonly items = new Map<string, FakeItem>();

  private server: Server | null = null;

  private baseUrl = '';

  async start (): Promise<string> {
    this.server = createServer((request, response) => this.handle(request, response));
    await new Promise<void>((resolve) => {
      this.server?.listen(0, '127.0.0.1', resolve);
    });
    const { port } = this.server.address() as AddressInfo;
    this.baseUrl = `http://127.0.0.1:${port}`;

    return this.baseUrl;
  }

  async stop (): Promise<void> {
    await new Promise<void>((resolve) => {
      this.server?.close(() => resolve());
    });
  }

  add (item: FakeItem): void {
    this.items.set(item.id, item);
  }

  private handle (request: IncomingMessage, response: ServerResponse): void {
    const url = new URL(request.url ?? '/', this.baseUrl);

    if (this.unavailable) {
      response.writeHead(429, { 'Content-Type': 'text/plain' });
      response.end('You are making too many requests');

      return;
    }

    if (url.pathname.startsWith('/thumb/')) {
      const file = decodeURIComponent(url.pathname.slice('/thumb/'.length));
      const image = [...this.items.values()].find((item) => item.image?.file === file)?.image;

      if (!image) {
        response.writeHead(404);
        response.end();

        return;
      }

      response.writeHead(200, {
        'Content-Type': image.contentType,
        'Content-Length': image.body.length,
      });
      response.end(image.body);

      return;
    }

    response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify(this.answer(url.searchParams)));
  }

  private answer (params: URLSearchParams): unknown {
    switch (params.get('action')) {
      case 'wbsearchentities':
        return { search: this.search(params.get('search') ?? '').map((id) => ({ id })) };
      case 'wbgetentities':
        return {
          entities: Object.fromEntries((params.get('ids') ?? '').split('|').map((id) => [id, this.entity(id)])),
        };
      case 'query':
        return { query: { pages: [this.imageInfo((params.get('titles') ?? '').replace(/^File:/, ''))] } };
      default:
        return {
          error: {
            code: 'badvalue',
            info: 'Unknown action',
          },
        };
    }
  }

  private search (term: string): string[] {
    const needle = term.toLowerCase();

    return [...this.items.values()]
      .filter((item) => [item.scientificName, ...Object.values(item.labels)]
        .some((text) => text?.toLowerCase().includes(needle)))
      .map((item) => item.id);
  }

  private entity (id: string): unknown {
    const item = this.items.get(id);

    if (!item) {
      return {
        id,
        missing: '',
      };
    }

    const claim = (value: unknown): unknown => ({
      rank: 'normal',
      mainsnak: {
        snaktype: 'value',
        datavalue: { value },
      },
    });
    const terms = (values: Record<string, string | undefined>): unknown => Object.fromEntries(Object.entries(values)
      .filter((entry): entry is [string, string] => entry[1] !== undefined)
      .map(([language, value]) => [language, {
        language,
        value,
      }]));

    return {
      id,
      labels: terms(item.labels),
      descriptions: terms({ en: item.description }),
      claims: {
        ...(item.scientificName ? { P225: [claim(item.scientificName)] } : {}),
        ...(item.image ? { P18: [claim(item.image.file)] } : {}),
        P1843: (item.vernacular ?? []).map(claim),
      },
    };
  }

  private imageInfo (file: string): unknown {
    const image = [...this.items.values()].find((item) => item.image?.file === file)?.image;

    if (!image) {
      return {
        title: `File:${file}`,
        missing: true,
      };
    }

    return {
      title: `File:${file}`,
      imageinfo: [{
        url: `${this.baseUrl}/thumb/${encodeURIComponent(file)}`,
        thumburl: `${this.baseUrl}/thumb/${encodeURIComponent(file)}`,
        descriptionurl: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file)}`,
        extmetadata: {
          Artist: { value: `<a href="//commons.wikimedia.org/wiki/User:${image.author}">${image.author}</a>` },
          LicenseShortName: { value: image.license },
        },
      }],
    };
  }
}
