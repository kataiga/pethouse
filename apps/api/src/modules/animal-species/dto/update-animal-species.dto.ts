import { PartialType } from '@nestjs/swagger';
import { CreateAnimalSpeciesDto } from './create-animal-species.dto';

/** Omitted fields are left alone; `null` clears a trait. */
export class UpdateAnimalSpeciesDto extends PartialType(CreateAnimalSpeciesDto) {}
