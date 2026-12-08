import CloudDownloadIcon from '@mui/icons-material/CloudDownload';
import {
  Link, Stack, Typography,
} from '@mui/material';
import {
  type ReactElement, useState,
} from 'react';
import {
  Button, useRecordContext, useResourceContext, useTranslate,
} from 'react-admin';
import {
  type Species, type SpeciesResource,
} from './species';
import { WikidataDialog } from './wikidata-dialog';

function useSpeciesResource (): SpeciesResource {
  const resource = useResourceContext();

  if (resource !== 'animal-species' && resource !== 'plant-species') {
    throw new Error(`Not a catalogue resource: ${String(resource)}`);
  }

  return resource;
}

/** List toolbar button: search Wikidata and import a taxon as a new entry. */
export function WikidataImportButton (): ReactElement {
  const resource = useSpeciesResource();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button label="pethouse.wikidata.import" onClick={() => setOpen(true)}>
        <CloudDownloadIcon />
      </Button>
      {open
        ? <WikidataDialog resource={resource} mode={{ type: 'import' }} onClose={() => setOpen(false)} />
        : null}
    </>
  );
}

/** Edit form section: the linked Wikidata item, and completing the entry from one. */
export function WikidataSection (): ReactElement | null {
  const resource = useSpeciesResource();
  const record = useRecordContext<Species>();
  const translate = useTranslate();
  const [open, setOpen] = useState(false);

  if (record === undefined) {
    return null;
  }

  return (
    <Stack direction="row" spacing={2} alignItems="center">
      {record.wikidataId === null
        ? <Typography color="text.secondary">{translate('pethouse.wikidata.not_linked')}</Typography>
        : (
          <Link href={`https://www.wikidata.org/wiki/${record.wikidataId}`} target="_blank" rel="noreferrer">
            {translate('pethouse.wikidata.linked', { id: record.wikidataId })}
          </Link>
        )}
      <Button label="pethouse.wikidata.complete" onClick={() => setOpen(true)}>
        <CloudDownloadIcon />
      </Button>
      {open
        ? (
          <WikidataDialog
            resource={resource}
            mode={{
              type: 'complete',
              id: record.id,
            }}
            initialQuery={record.scientificName}
            onClose={() => setOpen(false)}
          />
        )
        : null}
    </Stack>
  );
}
