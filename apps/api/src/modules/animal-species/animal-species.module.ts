import { Module } from '@nestjs/common';
import { MikroOrmModule } from '@mikro-orm/nestjs';
import { AdminAnimalSpeciesController } from './controller/admin-animal-species.controller';
import { AnimalSpeciesController } from './controller/animal-species.controller';
import { AnimalSpeciesName } from './entity/animal-species-name.entity';
import { AnimalSpecies } from './entity/animal-species.entity';
import { AdminAnimalSpeciesService } from './service/admin-animal-species.service';
import { AnimalSpeciesService } from './service/animal-species.service';

@Module({
  imports: [MikroOrmModule.forFeature([AnimalSpecies, AnimalSpeciesName])],
  controllers: [AnimalSpeciesController, AdminAnimalSpeciesController],
  providers: [AnimalSpeciesService, AdminAnimalSpeciesService],
  exports: [AnimalSpeciesService],
})
export class AnimalSpeciesModule {}
