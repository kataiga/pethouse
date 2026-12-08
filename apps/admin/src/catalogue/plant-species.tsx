import { type ReactElement } from 'react';
import {
  Create, CreateButton, Datagrid, Edit, FunctionField, List, NullableBooleanInput, SearchInput, SelectField,
  SelectInput, SimpleForm, TextField, TopToolbar,
} from 'react-admin';
import { Section } from './section';
import {
  growthRateChoices, lightRequirementChoices, type PlantSpecies, placementChoices,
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
  <SelectInput key="placement" source="placement" choices={placementChoices} />,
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
export function PlantSpeciesList (): ReactElement {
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
          <SelectField source="placement" choices={placementChoices} sortable={false} emptyText="—" />
        </Datagrid>
      )}
    </List>
  );
}

function PlantForm ({ editing }: { editing: boolean }): ReactElement {
  return (
    <SimpleForm>
      <Section title="pethouse.sections.identity" />
      <NameInputs />
      <Section title="pethouse.sections.traits" />
      <InputRow>
        <SelectInput source="lightRequirement" choices={lightRequirementChoices} />
        <SelectInput source="growthRate" choices={growthRateChoices} />
        <SelectInput source="placement" choices={placementChoices} />
      </InputRow>
      <NullableBooleanInput source="co2Required" />
      <WaterInputs />
      <Section title="pethouse.sections.image" />
      <ImageSection editing={editing} />
      {editing ? <Section title="pethouse.sections.wikidata" /> : null}
      {editing ? <WikidataSection /> : null}
    </SimpleForm>
  );
}

export function PlantSpeciesCreate (): ReactElement {
  return (
    <Create redirect="edit">
      <PlantForm editing={false} />
    </Create>
  );
}

export function PlantSpeciesEdit (): ReactElement {
  return (
    <Edit<PlantSpecies> mutationMode="pessimistic">
      <PlantForm editing />
    </Edit>
  );
}
