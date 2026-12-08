import { registerAs } from '@nestjs/config';
import { envWithDefault } from './env';
import { WikimediaConfig } from './types';

/** Without a contact, Wikimedia throttles a client much sooner; operators set their own. */
export const DEFAULT_WIKIMEDIA_USER_AGENT = 'PethouseCatalogue/1.0 (self-hosted Pethouse instance)';

export default registerAs('wikimedia', (): WikimediaConfig => ({
  userAgent: envWithDefault('WIKIMEDIA_USER_AGENT', DEFAULT_WIKIMEDIA_USER_AGENT),
  wikidataUrl: envWithDefault('WIKIDATA_URL', 'https://www.wikidata.org').replace(/\/+$/, ''),
  commonsUrl: envWithDefault('COMMONS_URL', 'https://commons.wikimedia.org').replace(/\/+$/, ''),
}));
