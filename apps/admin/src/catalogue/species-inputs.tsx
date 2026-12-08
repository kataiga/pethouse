import { Box } from '@mui/material';
import { type ReactElement } from 'react';
import {
  NumberInput, required, TextInput,
} from 'react-admin';

// Inputs are full width by default: a grid gives each an equal column, one per line on a phone.
const row = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
  columnGap: 2,
  width: '100%',
} as const;

/** Scientific and common names, shared by both catalogues. */
export function NameInputs (): ReactElement {
  return (
    <>
      <TextInput source="scientificName" validate={required()} fullWidth />
      <TextInput source="commonNames.fr" fullWidth />
      <TextInput source="commonNames.en" fullWidth />
    </>
  );
}

/** Water parameter ranges, shared by both catalogues. */
export function WaterInputs (): ReactElement {
  return (
    <>
      <InputRow>
        <NumberInput source="minTemperatureC" step={0.5} />
        <NumberInput source="maxTemperatureC" step={0.5} />
      </InputRow>
      <InputRow>
        <NumberInput source="minPh" step={0.1} min={0} max={14} />
        <NumberInput source="maxPh" step={0.1} min={0} max={14} />
      </InputRow>
    </>
  );
}

/** Lays inputs out side by side, wrapping on narrow screens. */
export function InputRow ({ children }: { children: ReactElement | ReactElement[] }): ReactElement {
  return <Box sx={row}>{children}</Box>;
}
