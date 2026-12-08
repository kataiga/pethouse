import {
  type Theme, useMediaQuery,
} from '@mui/material';
import { type ReactElement } from 'react';
import { SimpleList } from 'react-admin';
import { type Species } from './species';
import { NO_VALUE } from './species-image';

/** Below the `sm` breakpoint a table does not fit: the lists switch to a simple list. */
export function useIsSmall (): boolean {
  return useMediaQuery((theme: Theme) => theme.breakpoints.down('sm'));
}

/** The phone layout of both catalogue lists: photo, scientific name, common names. */
export function SpeciesSimpleList (): ReactElement {
  return (
    <SimpleList<Species>
      linkType="edit"
      leftAvatar={(record) => (record.image ? <img src={record.image.url} alt="" width={40} height={40} /> : NO_VALUE)}
      primaryText={(record) => record.scientificName}
      secondaryText={(record) => [record.commonNames.fr, record.commonNames.en].filter(Boolean).join(' · ')}
    />
  );
}
