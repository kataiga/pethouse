import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@mikro-orm/nestjs';
import { CatalogueImageDto } from '@common/dto/catalogue-image.dto';
import { Language } from '@common/enums/language.enum';
import { Page } from '@common/dto/paginated-response.dto';
import { PaginationQueryDto } from '@common/dto/pagination-query.dto';
import { CatalogueImagesService } from '@core/storage/catalogue-images.service';
import { AnimalSpecies } from '@modules/animal-species/entity/animal-species.entity';
import { AnimalSpeciesRepository } from '@modules/animal-species/repository/animal-species.repository';
import { PlantSpecies } from '@modules/plant-species/entity/plant-species.entity';
import { PlantSpeciesRepository } from '@modules/plant-species/repository/plant-species.repository';
import {
  PhotoCreditDto, SpeciesKind,
} from '../dto/photo-credit.dto';

type Species = AnimalSpecies | PlantSpecies;

interface CreditRow {
  kind: SpeciesKind;
  id: number;
}

function isCreditRow (value: unknown): value is CreditRow {
  return typeof value === 'object' && value !== null
    && 'kind' in value && (value.kind === SpeciesKind.ANIMAL || value.kind === SpeciesKind.PLANT)
    && 'id' in value && typeof value.id === 'number';
}

/** MySQL returns COUNT(*) as a number or, for a BIGINT, a string. */
function totalOf (rows: unknown[]): number {
  const first = rows[0];
  const total = typeof first === 'object' && first !== null && 'total' in first ? Number(first.total) : 0;

  return Number.isFinite(total) ? total : 0;
}

/**
 * Every catalogue photo with its credit, animals and plants together, for the app's credits page:
 * most licences (CC BY, CC BY-SA) require the author and the licence to be reachable from where
 * the photo is shown.
 */
@Injectable()
export class PhotoCreditsService {
  constructor (
    @InjectRepository(AnimalSpecies)
    private readonly animals: AnimalSpeciesRepository,
    @InjectRepository(PlantSpecies)
    private readonly plants: PlantSpeciesRepository,
    private readonly images: CatalogueImagesService,
  ) {}

  async list (query: PaginationQueryDto, language: Language): Promise<Page<PhotoCreditDto>> {
    const knex = this.animals.getEntityManager().getKnex();
    // Both catalogues, ordered as one list: a UNION in SQL, so a page never loads the others.
    const credits = (): ReturnType<typeof knex.select> => knex
      .select(knex.raw('? as kind', [SpeciesKind.ANIMAL]), 'id', 'scientific_name')
      .from('animal_species')
      .whereNotNull('image_key')
      .unionAll(
        knex
          .select(knex.raw('? as kind', [SpeciesKind.PLANT]), 'id', 'scientific_name')
          .from('plant_species')
          .whereNotNull('image_key'),
        true,
      );

    const [rows, counted]: [unknown[], unknown[]] = await Promise.all([
      knex
        .select('kind', 'id')
        .from(credits().as('credits'))
        .orderBy([
          { column: 'scientific_name' },
          { column: 'kind' },
          { column: 'id' },
        ])
        .offset(query.offset)
        .limit(query.limit),
      knex.from(credits().as('credits')).count({ total: '*' }),
    ]);
    const page = rows.filter(isCreditRow);
    const ids = (kind: SpeciesKind): number[] => page.filter((row) => row.kind === kind).map((row) => row.id);
    const [animals, plants] = await Promise.all([
      this.animals.find({ id: { $in: ids(SpeciesKind.ANIMAL) } }, { populate: ['names'] }),
      this.plants.find({ id: { $in: ids(SpeciesKind.PLANT) } }, { populate: ['names'] }),
    ]);
    const byKind = {
      [SpeciesKind.ANIMAL]: new Map<number, Species>(animals.map((species) => [species.id, species])),
      [SpeciesKind.PLANT]: new Map<number, Species>(plants.map((species) => [species.id, species])),
    };
    const publicUrl = (key: string): string => this.images.publicUrl(key);
    const data = page.flatMap((row) => {
      const species = byKind[row.kind].get(row.id);
      const image = species ? CatalogueImageDto.of(species, publicUrl) : null;

      // A photo removed between the two queries simply drops out of this page.
      return species && image
        ? [new PhotoCreditDto({
          kind: row.kind,
          speciesId: species.id,
          scientificName: species.scientificName,
          commonName: species.commonName(language),
          image,
        })]
        : [];
    });

    return {
      data,
      total: totalOf(counted),
      page: query.page,
      limit: query.limit,
    };
  }
}
