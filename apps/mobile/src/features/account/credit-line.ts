import type { Schemas } from '@pethouse/api-client';

/** "© author · licence", with whichever half is known; null when neither is. */
export function creditLine (image: Schemas['CatalogueImageDto']): string | null {
  const parts = [image.author === null ? null : `© ${image.author}`, image.license].filter((part) => part !== null);

  return parts.length === 0 ? null : parts.join(' · ');
}
