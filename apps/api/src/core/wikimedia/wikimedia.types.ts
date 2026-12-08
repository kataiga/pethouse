import { Language } from '@common/enums/language.enum';

/** A Wikidata item that names a taxon (it carries a P225 "taxon name"). */
export interface WikidataTaxon {
  /** `Q…` identifier. */
  wikidataId: string;
  scientificName: string;
  /** Label and description in the requested language, English when it has none. */
  label: string | null;
  description: string | null;
  /** Vernacular names, capitalised; a language with no name other than the scientific one is absent. */
  commonNames: Partial<Record<Language, string>>;
  /** Commons file of the main image (P18), without the `File:` prefix. */
  imageFile: string | null;
}

/** What Commons says about a file, with the credit its licence requires. */
export interface CommonsImageInfo {
  /** A resized rendition when Commons offers one, the original otherwise. */
  downloadUrl: string;
  author: string | null;
  license: string | null;
  /** The file's description page, where the full licence terms live. */
  sourceUrl: string;
}

export interface DownloadedFile {
  body: Buffer;
  contentType: string;
}

/** Over the image budget: the import goes on without the image. */
export class FileTooLargeError extends Error {}
