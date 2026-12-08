import type { Schemas } from '@pethouse/api-client';
import {
  isAnimalGroup, isGrowthRate, isLightRequirement, isPlacement, isTemperament,
} from '@/catalogue/species';

/**
 * Turns what a React Admin form submits (the record it was loaded with, edited) into API bodies.
 * Read-only fields of the record (`id`, `image`, `commonName`…) are left out by construction;
 * empty inputs become `null`, which the API reads as "clear".
 */

type Values = Record<string, unknown>;

export function isRecord (value: unknown): value is Values {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text (value: unknown): string | null | undefined {
  if (value === undefined) {
    return undefined;
  }

  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

function numberOrNull (value: unknown): number | null | undefined {
  if (value === undefined) {
    return undefined;
  }

  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function booleanOrNull (value: unknown): boolean | null | undefined {
  if (value === undefined) {
    return undefined;
  }

  return typeof value === 'boolean' ? value : null;
}

function enumOrNull<T> (value: unknown, is: (candidate: unknown) => candidate is T): T | null | undefined {
  if (value === undefined) {
    return undefined;
  }

  return is(value) ? value : null;
}

function commonNames (values: Values): Schemas['LocalizedNamesInputDto'] {
  const names = isRecord(values.commonNames) ? values.commonNames : {};

  return {
    fr: text(names.fr) ?? null,
    en: text(names.en) ?? null,
  };
}

/** Every editable field the form carries; undefined ones are left out of the JSON body. */
export function animalBody (values: Values): Schemas['UpdateAnimalSpeciesDto'] {
  return {
    scientificName: text(values.scientificName) ?? undefined,
    commonNames: commonNames(values),
    animalGroup: enumOrNull(values.animalGroup, isAnimalGroup) ?? undefined,
    minTemperatureC: numberOrNull(values.minTemperatureC),
    maxTemperatureC: numberOrNull(values.maxTemperatureC),
    minPh: numberOrNull(values.minPh),
    maxPh: numberOrNull(values.maxPh),
    adultSizeCm: numberOrNull(values.adultSizeCm),
    minTankVolumeL: numberOrNull(values.minTankVolumeL),
    temperament: enumOrNull(values.temperament, isTemperament),
  };
}

/** Null when a required field is missing, which the form's own validation normally prevents. */
export function animalCreateBody (values: Values): Schemas['CreateAnimalSpeciesDto'] | null {
  const body = animalBody(values);
  const { scientificName, animalGroup } = body;

  if (!scientificName || !animalGroup) {
    return null;
  }

  return {
    ...body,
    scientificName,
    animalGroup,
    commonNames: commonNames(values),
  };
}

export function plantBody (values: Values): Schemas['UpdatePlantSpeciesDto'] {
  return {
    scientificName: text(values.scientificName) ?? undefined,
    commonNames: commonNames(values),
    lightRequirement: enumOrNull(values.lightRequirement, isLightRequirement),
    growthRate: enumOrNull(values.growthRate, isGrowthRate),
    co2Required: booleanOrNull(values.co2Required),
    placement: enumOrNull(values.placement, isPlacement),
    minTemperatureC: numberOrNull(values.minTemperatureC),
    maxTemperatureC: numberOrNull(values.maxTemperatureC),
    minPh: numberOrNull(values.minPh),
    maxPh: numberOrNull(values.maxPh),
  };
}

export function plantCreateBody (values: Values): Schemas['CreatePlantSpeciesDto'] | null {
  const body = plantBody(values);
  const { scientificName } = body;

  if (!scientificName) {
    return null;
  }

  return {
    ...body,
    scientificName,
    commonNames: commonNames(values),
  };
}

export interface ImageUpload {
  file: File;
  author?: string;
  license?: string;
  sourceUrl?: string;
}

/** The file picked in the form's image input (`upload.rawFile`), with the credit typed beside it. */
export function imageUpload (values: Values): ImageUpload | null {
  const upload = values.upload;
  const file = isRecord(upload) ? upload.rawFile : undefined;

  if (!(file instanceof File)) {
    return null;
  }

  const credit = isRecord(values.imageCredit) ? values.imageCredit : {};

  return {
    file,
    author: text(credit.author) ?? undefined,
    license: text(credit.license) ?? undefined,
    sourceUrl: text(credit.sourceUrl) ?? undefined,
  };
}
