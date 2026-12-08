import {
  BadGatewayException, Inject, Injectable, Logger,
} from '@nestjs/common';
import { ConfigType } from '@nestjs/config';
import { Language } from '@common/enums/language.enum';
import { wikimediaConfig } from '@config';
import {
  parseImageInfo, parseSearchIds, parseTaxa,
} from './wikimedia.parsing';
import {
  CommonsImageInfo, DownloadedFile, FileTooLargeError, WikidataTaxon,
} from './wikimedia.types';

export { FileTooLargeError } from './wikimedia.types';

const TIMEOUT_MS = 15_000;

/** Width of the rendition copied into the catalogue: plenty for a phone, far lighter than originals. */
export const IMPORT_IMAGE_WIDTH = 1280;

/** Width of the previews shown next to search results. */
const PREVIEW_WIDTH = 240;

/**
 * Read-only client for Wikidata (taxa) and Wikimedia Commons (their images). Anything that keeps
 * an answer from arriving or being understood — network, timeout, rate limit, unexpected body —
 * surfaces as a 502, since it is the upstream that failed, not the caller.
 */
@Injectable()
export class WikimediaClient {
  private readonly logger = new Logger(WikimediaClient.name);

  constructor (@Inject(wikimediaConfig.KEY) private readonly config: ConfigType<typeof wikimediaConfig>) {}

  /**
   * Taxa whose label or alias matches, searched in every catalogue language so "combattant" and
   * "Siamese fighting fish" both find Betta splendens. Labels come back in `language`.
   */
  async searchTaxa (query: string, language: Language, limit: number): Promise<WikidataTaxon[]> {
    const languages = [language, ...Object.values(Language).filter((other) => other !== language)];
    const hits = await Promise.all(languages.map(async (searchLanguage) => parseSearchIds(await this.getJson(
      this.wikidataApi({
        action: 'wbsearchentities',
        search: query,
        language: searchLanguage,
        uselang: language,
        type: 'item',
        limit: String(limit),
      }),
    ))));
    const ids = [...new Set(hits.flat())];

    if (ids.length === 0) {
      return [];
    }

    return (await this.getTaxa(ids, language)).slice(0, limit);
  }

  /** Null when the item does not exist or is not a taxon. */
  async getTaxon (wikidataId: string): Promise<WikidataTaxon | null> {
    const [taxon] = await this.getTaxa([wikidataId], Language.EN);

    return taxon ?? null;
  }

  /** Null when Commons has no such file. */
  async getImageInfo (file: string): Promise<CommonsImageInfo | null> {
    const url = new URL(`${this.config.commonsUrl}/w/api.php`);
    url.search = new URLSearchParams({
      action: 'query',
      titles: `File:${file}`,
      prop: 'imageinfo',
      iiprop: 'url|mime|extmetadata',
      iiurlwidth: String(IMPORT_IMAGE_WIDTH),
      iiextmetadatafilter: 'Artist|Credit|LicenseShortName',
      format: 'json',
      formatversion: '2',
    }).toString();

    const json = await this.getJson(url);

    return this.parse(() => parseImageInfo(json));
  }

  /** A small rendition of a Commons file, for previews; the browser loads it from Commons. */
  previewUrl (file: string): string {
    return `${this.config.commonsUrl}/wiki/Special:FilePath/${encodeURIComponent(file)}?width=${PREVIEW_WIDTH}`;
  }

  async download (url: string, maxBytes: number): Promise<DownloadedFile> {
    const response = await this.request(url);
    const declared = Number(response.headers.get('content-length') ?? '0');

    if (declared > maxBytes) {
      throw new FileTooLargeError(`${url} is ${declared} bytes`);
    }

    const body = Buffer.from(await response.arrayBuffer());

    if (body.length > maxBytes) {
      throw new FileTooLargeError(`${url} is ${body.length} bytes`);
    }

    return {
      body,
      contentType: (response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase(),
    };
  }

  private async getTaxa (ids: readonly string[], language: Language): Promise<WikidataTaxon[]> {
    const json = await this.getJson(this.wikidataApi({
      action: 'wbgetentities',
      ids: ids.join('|'),
      props: 'labels|descriptions|claims',
      languages: Object.values(Language).join('|'),
    }));

    return this.parse(() => parseTaxa(json, ids, language));
  }

  private wikidataApi (params: Record<string, string>): URL {
    const url = new URL(`${this.config.wikidataUrl}/w/api.php`);
    url.search = new URLSearchParams({
      ...params,
      format: 'json',
    }).toString();

    return url;
  }

  private async getJson (url: URL): Promise<unknown> {
    const response = await this.request(url.toString());

    return this.parse(() => response.json());
  }

  private async request (url: string): Promise<Response> {
    let response: Response;

    try {
      response = await fetch(url, {
        headers: {
          'User-Agent': this.config.userAgent,
          'Accept': 'application/json, image/*',
        },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error: unknown) {
      throw this.unavailable(`${url} failed: ${String(error)}`);
    }

    if (!response.ok) {
      throw this.unavailable(`${url} answered ${response.status}`);
    }

    return response;
  }

  private async parse<T> (read: () => T | Promise<T>): Promise<T> {
    try {
      return await read();
    } catch (error: unknown) {
      if (error instanceof BadGatewayException) {
        throw error;
      }

      throw this.unavailable(`Unexpected answer: ${String(error)}`);
    }
  }

  private unavailable (detail: string): BadGatewayException {
    this.logger.warn(detail);

    return new BadGatewayException('Wikidata could not be reached or gave an unexpected answer; try again later');
  }
}
