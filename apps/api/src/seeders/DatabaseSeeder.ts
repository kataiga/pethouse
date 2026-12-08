import type { EntityManager } from '@mikro-orm/core';
import { Seeder } from '@mikro-orm/seeder';
import { ParameterDefinitionSeeder } from './ParameterDefinitionSeeder';
import { RoutineTemplateSeeder } from './RoutineTemplateSeeder';
import { TankSubtypeSeeder } from './TankSubtypeSeeder';

/**
 * Entry point of `npm run mikro:seed`: every system list, in dependency order. Re-runnable.
 * The species catalogue is not seeded: administrators curate it through `/api/admin`.
 */
export class DatabaseSeeder extends Seeder {
  run (em: EntityManager): Promise<void> {
    return this.call(em, [
      TankSubtypeSeeder,
      ParameterDefinitionSeeder,
      RoutineTemplateSeeder,
    ]);
  }
}
