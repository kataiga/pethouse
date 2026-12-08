import { Module } from '@nestjs/common';
import { MikroOrmModule } from '@mikro-orm/nestjs';
import { WikidataModule } from '@modules/wikidata/wikidata.module';
import { AdminPlantSpeciesController } from './controller/admin-plant-species.controller';
import { PlantSpeciesController } from './controller/plant-species.controller';
import { PlantSpeciesName } from './entity/plant-species-name.entity';
import { PlantSpecies } from './entity/plant-species.entity';
import { AdminPlantSpeciesService } from './service/admin-plant-species.service';
import { PlantSpeciesService } from './service/plant-species.service';

@Module({
  imports: [MikroOrmModule.forFeature([PlantSpecies, PlantSpeciesName]), WikidataModule],
  controllers: [PlantSpeciesController, AdminPlantSpeciesController],
  providers: [PlantSpeciesService, AdminPlantSpeciesService],
  exports: [PlantSpeciesService],
})
export class PlantSpeciesModule {}
