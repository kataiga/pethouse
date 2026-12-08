import { type ReactElement } from 'react';
import {
  Create, CreateButton, Datagrid, Edit, FunctionField, List, NumberInput, SearchInput, SelectField,
  SelectInput, SimpleForm, TextField, TopToolbar, required,
} from 'react-admin';
import { Section } from './section';
import {
  type AnimalSpecies, animalGroupChoices, temperamentChoices,
} from './species';
import {
  ImageSection, SpeciesThumbnail,
} from './species-image';
import {
  SpeciesSimpleList, useIsSmall,
} from './species-list';
import {
  InputRow, NameInputs, WaterInputs,
} from './species-inputs';
import {
  WikidataImportButton, WikidataSection,
} from './wikidata-section';

const filters = [
  <SearchInput key="q" source="q" alwaysOn />,
  <SelectInput key="animalGroup" source="animalGroup" choices={animalGroupChoices} />,
];

function ListActions (): ReactElement {
  return (
    <TopToolbar>
      <WikidataImportButton />
      <CreateButton />
    </TopToolbar>
  );
}

// `empty={false}`: on a fresh catalogue the default empty page would hide the Wikidata import.
export function AnimalSpeciesList (): ReactElement {
  const isSmall = useIsSmall();

  return (
    <List filters={filters} actions={<ListActions />} empty={false} perPage={25} sort={{
      field: 'scientificName',
      order: 'ASC',
    }}>
      {isSmall ? <SpeciesSimpleList /> : (
        <Datagrid rowClick="edit" bulkActionButtons={false}>
          <FunctionField source="image" sortable={false} render={() => <SpeciesThumbnail />} />
          <TextField source="scientificName" sortable={false} sx={{ fontStyle: 'italic' }} />
          <TextField source="commonNames.fr" sortable={false} emptyText="—" />
          <TextField source="commonNames.en" sortable={false} emptyText="—" />
          <SelectField source="animalGroup" choices={animalGroupChoices} sortable={false} />
        </Datagrid>
      )}
    </List>
  );
}

function AnimalForm ({ editing }: { editing: boolean }): ReactElement {
  return (
    <SimpleForm>
      <Section title="pethouse.sections.identity" />
      <NameInputs />
      <InputRow>
        <SelectInput source="animalGroup" choices={animalGroupChoices} validate={required()} />
        <SelectInput source="temperament" choices={temperamentChoices} />
      </InputRow>
      <Section title="pethouse.sections.traits" />
      <WaterInputs />
      <InputRow>
        <NumberInput source="adultSizeCm" step={0.5} min={0} />
        <NumberInput source="minTankVolumeL" step={1} min={0} />
      </InputRow>
      <Section title="pethouse.sections.image" />
      <ImageSection editing={editing} />
      {editing ? <Section title="pethouse.sections.wikidata" /> : null}
      {editing ? <WikidataSection /> : null}
    </SimpleForm>
  );
}

export function AnimalSpeciesCreate (): ReactElement {
  return (
    <Create redirect="edit">
      <AnimalForm editing={false} />
    </Create>
  );
}

export function AnimalSpeciesEdit (): ReactElement {
  return (
    <Edit<AnimalSpecies> mutationMode="pessimistic">
      <AnimalForm editing />
    </Edit>
  );
}
