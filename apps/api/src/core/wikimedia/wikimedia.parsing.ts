import { Language } from '@common/enums/language.enum';
import type {
  CommonsImageInfo, WikidataTaxon,
} from './wikimedia.types';

/** Wikimedia answered, but not with something this client understands. */
export class WikimediaProtocolError extends Error {}

/** Column sizes of the catalogue; longer values are dropped or shortened rather than refused. */
const MAX_NAME = 120;

const MAX_AUTHOR = 255;

const MAX_LICENSE = 64;

const MAX_URL = 512;

type Json = Record<string, unknown>;

function isRecord (value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString (value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

/** Wikimedia reports failures in a 200 body; turn them into errors. */
function assertNoError (json: unknown): Json {
  if (!isRecord(json)) {
    throw new WikimediaProtocolError('Expected a JSON object');
  }

  if (isRecord(json.error)) {
    throw new WikimediaProtocolError(`Wikimedia error ${String(json.error.code)}: ${String(json.error.info)}`);
  }

  return json;
}

function shorten (value: string, max: number): string {
  return value.length <= max ? value : `${value.slice(0, max - 1).trimEnd()}…`;
}

function capitalise (value: string, language: Language): string {
  return value.charAt(0).toLocaleUpperCase(language) + value.slice(1);
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: '\'',
  nbsp: ' ',
};

/** Commons metadata is HTML (`<a href=…>Jane Doe</a>`); keep the text only. */
export function plainText (html: string): string {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (entity: string, code: string) => {
      if (code.startsWith('#x') || code.startsWith('#X')) {
        return String.fromCodePoint(Number.parseInt(code.slice(2), 16));
      }

      if (code.startsWith('#')) {
        return String.fromCodePoint(Number.parseInt(code.slice(1), 10));
      }

      return ENTITIES[code.toLowerCase()] ?? entity;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

/** `wbsearchentities` → the matching item ids, in ranking order. */
export function parseSearchIds (json: unknown): string[] {
  const body = assertNoError(json);

  if (!Array.isArray(body.search)) {
    throw new WikimediaProtocolError('Search answer without a `search` list');
  }

  return body.search
    .map((hit: unknown) => (isRecord(hit) ? asString(hit.id) : null))
    .filter((id): id is string => id !== null);
}

interface Statement {
  value: unknown;
  preferred: boolean;
}

/** Non-deprecated values of a property, preferred-rank statements first. */
function statements (claims: Json, property: string): unknown[] {
  const list = claims[property];

  if (!Array.isArray(list)) {
    return [];
  }

  const kept: Statement[] = [];

  for (const claim of list) {
    if (!isRecord(claim) || claim.rank === 'deprecated' || !isRecord(claim.mainsnak)) {
      continue;
    }

    const datavalue = claim.mainsnak.datavalue;

    if (claim.mainsnak.snaktype === 'value' && isRecord(datavalue)) {
      kept.push({
        value: datavalue.value,
        preferred: claim.rank === 'preferred',
      });
    }
  }

  return [...kept.filter((item) => item.preferred), ...kept.filter((item) => !item.preferred)]
    .map((item) => item.value);
}

function termIn (terms: unknown, language: string): string | null {
  if (!isRecord(terms)) {
    return null;
  }

  const term = terms[language];

  return isRecord(term) ? asString(term.value) : null;
}

/**
 * The common name in a language: a vernacular name (P1843) first, the label otherwise, as long as
 * it is not just the scientific name again.
 */
function commonName (entity: Json, claims: Json, language: Language, scientificName: string): string | null {
  const vernacular = statements(claims, 'P1843')
    .filter(isRecord)
    .filter((text) => text.language === language)
    .map((text) => asString(text.text))
    .find((text): text is string => text !== null);
  const candidate = vernacular ?? termIn(entity.labels, language);

  if (!candidate || candidate.length > MAX_NAME || candidate.toLowerCase() === scientificName.toLowerCase()) {
    return null;
  }

  return capitalise(candidate, language);
}

function parseTaxon (entity: Json, language: Language): WikidataTaxon | null {
  const id = asString(entity.id);
  const claims = isRecord(entity.claims) ? entity.claims : {};
  const scientificName = statements(claims, 'P225').map(asString).find((name) => name !== null);

  if (!id || !scientificName || scientificName.length > MAX_NAME) {
    return null;
  }

  const commonNames: Partial<Record<Language, string>> = {};

  for (const candidate of Object.values(Language)) {
    const name = commonName(entity, claims, candidate, scientificName);

    if (name) {
      commonNames[candidate] = name;
    }
  }

  return {
    wikidataId: id,
    scientificName,
    label: termIn(entity.labels, language) ?? termIn(entity.labels, Language.EN),
    description: termIn(entity.descriptions, language) ?? termIn(entity.descriptions, Language.EN),
    commonNames,
    imageFile: statements(claims, 'P18').map(asString).find((file) => file !== null) ?? null,
  };
}

/**
 * `wbgetentities` → the taxa among the requested ids, in the order given. Items that are not
 * taxa (a search for "combattant" also finds the film) and missing items are left out.
 */
export function parseTaxa (json: unknown, ids: readonly string[], language: Language): WikidataTaxon[] {
  const body = assertNoError(json);

  if (!isRecord(body.entities)) {
    throw new WikimediaProtocolError('Entities answer without `entities`');
  }

  const entities = body.entities;

  return ids
    .map((id) => entities[id])
    .filter(isRecord)
    .map((entity) => parseTaxon(entity, language))
    .filter((taxon): taxon is WikidataTaxon => taxon !== null);
}

/** `prop=imageinfo` (formatversion 2) → the file's rendition and credit, or null if it does not exist. */
export function parseImageInfo (json: unknown): CommonsImageInfo | null {
  const body = assertNoError(json);
  const pages = isRecord(body.query) ? body.query.pages : undefined;

  if (!Array.isArray(pages)) {
    throw new WikimediaProtocolError('Image info answer without `query.pages`');
  }

  const page: unknown = pages[0];
  const info: unknown = isRecord(page) && Array.isArray(page.imageinfo) ? page.imageinfo[0] : undefined;

  if (!isRecord(info)) {
    return null;
  }

  const downloadUrl = asString(info.thumburl) ?? asString(info.url);
  const sourceUrl = [asString(info.descriptionurl), asString(info.descriptionshorturl)]
    .find((url): url is string => url !== null && url.length <= MAX_URL);

  if (!downloadUrl || !sourceUrl) {
    return null;
  }

  const metadata = isRecord(info.extmetadata) ? info.extmetadata : {};
  const field = (name: string): string | null => {
    const entry = metadata[name];
    const raw = isRecord(entry) ? asString(entry.value) : null;
    const text = raw === null ? '' : plainText(raw);

    return text === '' ? null : text;
  };
  const author = field('Artist') ?? field('Credit');
  const license = field('LicenseShortName');

  return {
    downloadUrl,
    author: author === null ? null : shorten(author, MAX_AUTHOR),
    license: license === null ? null : shorten(license, MAX_LICENSE),
    sourceUrl,
  };
}
