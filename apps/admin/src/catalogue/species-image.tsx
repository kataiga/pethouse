import DeleteIcon from '@mui/icons-material/Delete';
import {
  Box, Stack, Typography,
} from '@mui/material';
import {
  type ReactElement, useState,
} from 'react';
import {
  Button, ImageField, ImageInput, TextInput, useDataProvider, useNotify, useRecordContext, useRefresh,
  useResourceContext, useTranslate,
} from 'react-admin';
import type { PethouseDataProvider } from '@/providers/data-provider';
import {
  CATALOGUE_IMAGE_ACCEPT, MAX_IMAGE_BYTES, type Species, type SpeciesResource,
} from './species';
import { InputRow } from './species-inputs';

/** Shown in place of a missing value; not a word, so not translated. */
export const NO_VALUE = '—';

/** The photo in a list row, small; a dash when there is none. */
export function SpeciesThumbnail (): ReactElement {
  const record = useRecordContext<Species>();
  const url = record?.image?.url;

  return url
    ? (
      <Box component="img" src={url} alt="" loading="lazy" sx={{
        width: 48,
        height: 48,
        objectFit: 'cover',
        borderRadius: 1,
      }} />
    )
    : <Typography color="text.disabled">{NO_VALUE}</Typography>;
}

function CurrentImage (): ReactElement | null {
  const record = useRecordContext<Species>();
  const resource = useResourceContext();
  const dataProvider = useDataProvider<PethouseDataProvider>();
  const notify = useNotify();
  const refresh = useRefresh();
  const translate = useTranslate();
  const [removing, setRemoving] = useState(false);

  if (!record) {
    return null;
  }

  const image = record.image;

  if (!image) {
    return <Typography color="text.secondary">{translate('pethouse.image.none')}</Typography>;
  }

  const remove = async (): Promise<void> => {
    if (resource !== 'animal-species' && resource !== 'plant-species') {
      return;
    }

    setRemoving(true);

    try {
      await dataProvider.removeImage(resource satisfies SpeciesResource, record.id);
      notify('pethouse.image.removed', { type: 'info' });
      refresh();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'pethouse.errors.unreachable', { type: 'error' });
    } finally {
      setRemoving(false);
    }
  };

  return (
    <Stack direction={{
      xs: 'column',
      sm: 'row',
    }} spacing={2} alignItems="flex-start">
      <Box component="img" src={image.url} alt={record.scientificName} sx={{
        maxWidth: 240,
        maxHeight: 240,
        borderRadius: 1,
      }} />
      <Stack spacing={1} sx={{ minWidth: 0 }}>
        {image.author || image.license
          ? (
            <Typography variant="body2" color="text.secondary">
              {translate('pethouse.image.credit', {
                author: image.author ?? '?',
                license: image.license ?? '?',
              })}
            </Typography>
          )
          : null}
        {image.sourceUrl
          ? <Typography variant="body2" component="a" href={image.sourceUrl} target="_blank" rel="noreferrer" sx={{
            overflowWrap: 'anywhere',
          }}>
            {image.sourceUrl}
          </Typography>
          : null}
        <Box>
          <Button label="pethouse.image.remove" onClick={() => void remove()} disabled={removing} color="error">
            <DeleteIcon />
          </Button>
        </Box>
      </Stack>
    </Stack>
  );
}

/**
 * The photo block of the forms: the current photo (edit only), a picker for a new one and its
 * credit. The data provider uploads the file to storage once the entry itself is saved.
 */
export function ImageSection ({ editing }: { editing: boolean }): ReactElement {
  const translate = useTranslate();

  return (
    <Stack spacing={1} sx={{ width: '100%' }}>
      {editing ? <CurrentImage /> : null}
      <ImageInput
        source="upload"
        accept={Object.fromEntries(CATALOGUE_IMAGE_ACCEPT.split(',').map((type) => [type, []]))}
        maxSize={MAX_IMAGE_BYTES}
        multiple={false}
        helperText={translate('pethouse.image.replace_hint')}
      >
        <ImageField source="src" title="title" />
      </ImageInput>
      <InputRow>
        <TextInput source="imageCredit.author" />
        <TextInput source="imageCredit.license" />
        <TextInput source="imageCredit.sourceUrl" type="url" />
      </InputRow>
    </Stack>
  );
}
