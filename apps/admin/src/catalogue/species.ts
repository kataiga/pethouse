import type { Schemas } from '@pethouse/api-client';

export type AnimalSpecies = Schemas['AnimalSpeciesResponseDto'];

export type PlantSpecies = Schemas['PlantSpeciesResponseDto'];

export type Species = AnimalSpecies | PlantSpecies;

export type SpeciesResource = 'animal-species' | 'plant-species';

export type TaxonCandidate = Schemas['WikidataTaxonCandidateDto'];

export type AnimalGroup = AnimalSpecies['animalGroup'];

export type Temperament = NonNullable<AnimalSpecies['temperament']>;

export type LightRequirement = NonNullable<PlantSpecies['lightRequirement']>;

export type GrowthRate = NonNullable<PlantSpecies['growthRate']>;

export type Placement = NonNullable<PlantSpecies['placement']>;

// A Record over each union: adding a value to an API enum fails to compile until it is listed here
// (and, through the catalogues' type, translated).
const ANIMAL_GROUPS: Record<AnimalGroup, true> = {
  FISH: true,
  INVERTEBRATE: true,
  REPTILE: true,
  AMPHIBIAN: true,
  ARTHROPOD: true,
};

const TEMPERAMENTS: Record<Temperament, true> = {
  PEACEFUL: true,
  SEMI_AGGRESSIVE: true,
  AGGRESSIVE: true,
};

const LIGHT_REQUIREMENTS: Record<LightRequirement, true> = {
  LOW: true,
  MEDIUM: true,
  HIGH: true,
};

const GROWTH_RATES: Record<GrowthRate, true> = {
  SLOW: true,
  MEDIUM: true,
  FAST: true,
};

const PLACEMENTS: Record<Placement, true> = {
  FOREGROUND: true,
  MIDGROUND: true,
  BACKGROUND: true,
  FLOATING: true,
  EPIPHYTE: true,
};

function guard<T extends string> (values: Record<T, true>): (value: unknown) => value is T {
  return (value: unknown): value is T => typeof value === 'string' && Object.hasOwn(values, value);
}

export const isAnimalGroup = guard(ANIMAL_GROUPS);

export const isTemperament = guard(TEMPERAMENTS);

export const isLightRequirement = guard(LIGHT_REQUIREMENTS);

export const isGrowthRate = guard(GROWTH_RATES);

export const isPlacement = guard(PLACEMENTS);

export interface Choice {
  id: string;
  name: string;
}

/** Select options whose labels are translation keys, which React Admin translates. */
function choices<T extends string> (values: Record<T, true>, enumName: string): Choice[] {
  return Object.keys(values).map((id) => ({
    id,
    name: `pethouse.enums.${enumName}.${id}`,
  }));
}

export const animalGroupChoices = choices(ANIMAL_GROUPS, 'animalGroup');

export const temperamentChoices = choices(TEMPERAMENTS, 'temperament');

export const lightRequirementChoices = choices(LIGHT_REQUIREMENTS, 'lightRequirement');

export const growthRateChoices = choices(GROWTH_RATES, 'growthRate');

export const placementChoices = choices(PLACEMENTS, 'placement');

export type CatalogueImageType = Schemas['RequestCatalogueImageUploadDto']['contentType'];

const IMAGE_TYPES: Record<CatalogueImageType, true> = {
  'image/jpeg': true,
  'image/png': true,
  'image/webp': true,
};

export const isCatalogueImageType = guard(IMAGE_TYPES);

/** For the file picker's `accept`. */
export const CATALOGUE_IMAGE_ACCEPT = Object.keys(IMAGE_TYPES).join(',');

export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
