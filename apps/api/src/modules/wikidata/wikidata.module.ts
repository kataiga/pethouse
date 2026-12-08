import { Module } from '@nestjs/common';
import { MikroOrmModule } from '@mikro-orm/nestjs';
import { WikimediaClient } from '@core/wikimedia/wikimedia.client';
import { AnimalSpecies } from '@modules/animal-species/entity/animal-species.entity';
import { PlantSpecies } from '@modules/plant-species/entity/plant-species.entity';
import { AdminWikidataController } from './controller/admin-wikidata.controller';
import { WikidataService } from './service/wikidata.service';

/**
 * Wikidata lookups for the catalogue. It reads the species tables (to flag what is already
 * imported) but depends on no species module; the species modules import this one.
 */
@Module({
  imports: [MikroOrmModule.forFeature([AnimalSpecies, PlantSpecies])],
  controllers: [AdminWikidataController],
  providers: [WikimediaClient, WikidataService],
  exports: [WikidataService],
})
export class WikidataModule {}
