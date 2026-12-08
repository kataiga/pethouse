import ImageNotSupportedIcon from '@mui/icons-material/ImageNotSupported';
import {
  Alert, Avatar, Box, Button as MuiButton, Chip, CircularProgress, Dialog, DialogActions, DialogContent,
  DialogTitle, Link, List, ListItem, ListItemAvatar, ListItemText, MenuItem, Stack, TextField,
} from '@mui/material';
import {
  useMutation, useQuery,
} from '@tanstack/react-query';
import {
  type ReactElement, useEffect, useState,
} from 'react';
import {
  useCreatePath, useDataProvider, useNotify, useRedirect, useRefresh, useTranslate,
} from 'react-admin';
import { Link as RouterLink } from 'react-router-dom';
import type { PethouseDataProvider } from '@/providers/data-provider';
import {
  type AnimalGroup, animalGroupChoices, isAnimalGroup, type Species, type SpeciesResource, type TaxonCandidate,
} from './species';

export type WikidataDialogMode =
  | { type: 'import' }
  /** Link an existing entry to an item and fill what it lacks. */
  | {
    type: 'complete';
    id: number;
  };

interface WikidataDialogProps {
  resource: SpeciesResource;
  mode: WikidataDialogMode;
  initialQuery?: string;
  onClose: () => void;
}

const MIN_QUERY = 2;

const DEBOUNCE_MS = 400;

function useDebounced (value: string): string {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [value]);

  return debounced;
}

/** The catalogue entry of this resource the candidate was already imported as, if any. */
function existingId (candidate: TaxonCandidate, resource: SpeciesResource): number | null {
  return resource === 'animal-species' ? candidate.animalSpeciesId : candidate.plantSpeciesId;
}

/**
 * The data provider's errors carry text already translated. Passed as polyglot's `_` default, it is
 * shown as is rather than looked up as a key.
 */
function errorMessage (error: unknown): {
  message: string;
  messageArgs: { _?: string };
} {
  return error instanceof Error
    ? {
      message: error.message,
      messageArgs: { _: error.message },
    }
    : {
      message: 'pethouse.errors.unreachable',
      messageArgs: {},
    };
}

/**
 * Searches Wikidata, then imports the chosen taxon as a new entry or completes the current one.
 * A taxon already imported is offered as a link to its entry instead.
 */
export function WikidataDialog ({
  resource, mode, initialQuery = '', onClose,
}: WikidataDialogProps): ReactElement {
  const translate = useTranslate();
  const dataProvider = useDataProvider<PethouseDataProvider>();
  const notify = useNotify();
  const redirect = useRedirect();
  const refresh = useRefresh();
  const createPath = useCreatePath();
  const [query, setQuery] = useState(initialQuery);
  const [group, setGroup] = useState<AnimalGroup | ''>('');
  const search = useDebounced(query.trim());
  const needsGroup = resource === 'animal-species' && mode.type === 'import';

  const results = useQuery({
    queryKey: ['wikidata-search', search],
    queryFn: () => dataProvider.searchWikidata(search),
    enabled: search.length >= MIN_QUERY,
    retry: false,
    staleTime: 60_000,
  });

  const apply = useMutation({
    mutationFn: (candidate: TaxonCandidate): Promise<Species> => (mode.type === 'import'
      ? dataProvider.importFromWikidata(resource, {
        wikidataId: candidate.wikidataId,
        animalGroup: group === '' ? undefined : group,
      })
      : dataProvider.completeFromWikidata(resource, mode.id, candidate.wikidataId)),
    onSuccess: (species) => {
      onClose();

      if (mode.type === 'import') {
        notify('pethouse.wikidata.imported', {
          type: 'success',
          messageArgs: { name: species.scientificName },
        });
        redirect('edit', resource, species.id);
      } else {
        notify('pethouse.wikidata.completed', { type: 'success' });
        refresh();
      }
    },
    onError: (error) => {
      const { message, messageArgs } = errorMessage(error);
      notify(message, {
        type: 'error',
        messageArgs,
      });
    },
  });

  const action = (candidate: TaxonCandidate): ReactElement => {
    const existing = existingId(candidate, resource);

    if (existing !== null && !(mode.type === 'complete' && existing === mode.id)) {
      return (
        <MuiButton
          component={RouterLink}
          to={createPath({
            resource,
            type: 'edit',
            id: existing,
          })}
          onClick={onClose}
          size="small"
        >
          {translate('pethouse.wikidata.open')}
        </MuiButton>
      );
    }

    return (
      <MuiButton
        variant="contained"
        size="small"
        disabled={apply.isPending || (needsGroup && group === '')}
        onClick={() => apply.mutate(candidate)}
      >
        {translate(mode.type === 'import' ? 'pethouse.wikidata.confirm_import' : 'pethouse.wikidata.confirm_complete')}
      </MuiButton>
    );
  };

  const candidates = results.data ?? [];
  const failure = results.isError ? errorMessage(results.error) : null;

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>
        {translate(mode.type === 'import' ? 'pethouse.wikidata.import' : 'pethouse.wikidata.complete')}
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {mode.type === 'complete'
            ? <Alert severity="info">{translate('pethouse.wikidata.complete_hint')}</Alert>
            : null}
          <TextField
            autoFocus
            label={translate('pethouse.wikidata.search')}
            helperText={translate('pethouse.wikidata.search_hint')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {needsGroup
            ? (
              <TextField
                select
                label={translate('pethouse.wikidata.group')}
                value={group}
                onChange={(event) => setGroup(isAnimalGroup(event.target.value) ? event.target.value : '')}
              >
                {animalGroupChoices.map((choice) => (
                  <MenuItem key={choice.id} value={choice.id}>{translate(choice.name)}</MenuItem>
                ))}
              </TextField>
            )
            : null}
          {results.isFetching
            ? (
              <Stack direction="row" spacing={1} alignItems="center">
                <CircularProgress size={20} />
                <span>{translate('pethouse.wikidata.searching')}</span>
              </Stack>
            )
            : null}
          {failure ? <Alert severity="error">{translate(failure.message, failure.messageArgs)}</Alert> : null}
          {results.isSuccess && candidates.length === 0
            ? <Alert severity="info">{translate('pethouse.wikidata.no_results')}</Alert>
            : null}
          <List>
            {candidates.map((candidate) => (
              <ListItem key={candidate.wikidataId} divider secondaryAction={action(candidate)}>
                <ListItemAvatar>
                  <Avatar variant="rounded" src={candidate.previewUrl ?? undefined} alt="" sx={{
                    width: 56,
                    height: 56,
                    mr: 2,
                  }}>
                    <ImageNotSupportedIcon />
                  </Avatar>
                </ListItemAvatar>
                <ListItemText
                  sx={{ pr: 16 }}
                  primary={(
                    <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                      <Box component="em">{candidate.scientificName}</Box>
                      <Link href={`https://www.wikidata.org/wiki/${candidate.wikidataId}`} target="_blank" rel="noreferrer">
                        {candidate.wikidataId}
                      </Link>
                      {candidate.animalSpeciesId !== null
                        ? <Chip size="small" label={translate('pethouse.wikidata.already_animal')} />
                        : null}
                      {candidate.plantSpeciesId !== null
                        ? <Chip size="small" label={translate('pethouse.wikidata.already_plant')} />
                        : null}
                    </Stack>
                  )}
                  secondary={[
                    candidate.description,
                    [candidate.commonNames.fr, candidate.commonNames.en].filter(Boolean).join(' · '),
                  ].filter(Boolean).join(' — ')}
                />
              </ListItem>
            ))}
          </List>
        </Stack>
      </DialogContent>
      <DialogActions>
        <MuiButton onClick={onClose}>{translate('ra.action.close')}</MuiButton>
      </DialogActions>
    </Dialog>
  );
}
