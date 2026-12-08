import GrassIcon from '@mui/icons-material/Grass';
import PetsIcon from '@mui/icons-material/Pets';
import { type ReactElement } from 'react';
import {
  Admin, Resource,
} from 'react-admin';
import { type Api } from './api/client';
import {
  AnimalSpeciesCreate, AnimalSpeciesEdit, AnimalSpeciesList,
} from './catalogue/animal-species';
import {
  PlantSpeciesCreate, PlantSpeciesEdit, PlantSpeciesList,
} from './catalogue/plant-species';
import { createI18nProvider } from './i18n/i18n-provider';
import { createAuthProvider } from './providers/auth-provider';
import { createDataProvider } from './providers/data-provider';

export function App ({ api }: { api: Api }): ReactElement {
  const i18nProvider = createI18nProvider();
  const dataProvider = createDataProvider(api.client, i18nProvider.translate);
  const authProvider = createAuthProvider(api.session, api.client);

  return (
    <Admin
      title="Pethouse"
      dataProvider={dataProvider}
      authProvider={authProvider}
      i18nProvider={i18nProvider}
      requireAuth
      disableTelemetry
    >
      <Resource
        name="animal-species"
        icon={PetsIcon}
        recordRepresentation="scientificName"
        list={AnimalSpeciesList}
        create={AnimalSpeciesCreate}
        edit={AnimalSpeciesEdit}
      />
      <Resource
        name="plant-species"
        icon={GrassIcon}
        recordRepresentation="scientificName"
        list={PlantSpeciesList}
        create={PlantSpeciesCreate}
        edit={PlantSpeciesEdit}
      />
    </Admin>
  );
}
