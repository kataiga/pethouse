import { PartialType } from '@nestjs/swagger';
import { CreatePlantSpeciesDto } from './create-plant-species.dto';

/** Omitted fields are left alone; `null` clears a trait. */
export class UpdatePlantSpeciesDto extends PartialType(CreatePlantSpeciesDto) {}
