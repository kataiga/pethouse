import { Module } from '@nestjs/common';
import { MikroOrmModule } from '@mikro-orm/nestjs';
import { AnimalSpecies } from '@modules/animal-species/entity/animal-species.entity';
import { PlantSpecies } from '@modules/plant-species/entity/plant-species.entity';
import { PhotoCreditsController } from './controller/photo-credits.controller';
import { PhotoCreditsService } from './service/photo-credits.service';

@Module({
  imports: [MikroOrmModule.forFeature([AnimalSpecies, PlantSpecies])],
  controllers: [PhotoCreditsController],
  providers: [PhotoCreditsService],
})
export class PhotoCreditsModule {}
