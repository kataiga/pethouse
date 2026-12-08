import { Typography } from '@mui/material';
import type { ReactElement } from 'react';
import { useTranslate } from 'react-admin';

/** A heading between groups of inputs. */
export function Section ({ title }: { title: string }): ReactElement {
  const translate = useTranslate();

  return (
    <Typography variant="h6" sx={{
      mt: 2,
      mb: 1,
    }}>
      {translate(title)}
    </Typography>
  );
}
