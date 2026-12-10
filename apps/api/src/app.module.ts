import {
  DynamicModule, Module,
} from '@nestjs/common';
import {
  ConfigModule, ConfigType,
} from '@nestjs/config';
import { MySqlDriver } from '@mikro-orm/mysql';
import { MikroOrmModule } from '@mikro-orm/nestjs';
import { LoggerModule } from '@core/logger/logger.module';
import { StorageModule } from '@core/storage/storage.module';
import { QueueModule } from '@core/queue/queue.module';
import { AnimalSpeciesModule } from '@modules/animal-species/animal-species.module';
import { PlantSpeciesModule } from '@modules/plant-species/plant-species.module';
import { AuthModule } from '@modules/auth/auth.module';
import { HealthModule } from '@modules/health/health.module';
import { HouseholdsModule } from '@modules/households/households.module';
import { NotificationsModule } from '@modules/notifications/notifications.module';
import { ParametersModule } from '@modules/parameters/parameters.module';
import { PhotoCreditsModule } from '@modules/photo-credits/photo-credits.module';
import { RoutinesModule } from '@modules/routines/routines.module';
import { SchedulerModule } from '@modules/scheduler/scheduler.module';
import { TanksModule } from '@modules/tanks/tanks.module';
import { UsersModule } from '@modules/users/users.module';
import { buildMikroOrmConfig } from '@config/mikro-orm.config';
import { validateEnvironment } from '@config/environment';
import configs, {
  appConfig, databaseConfig,
} from '@config';

export interface AppModuleOptions {
  /**
   * Whether the backing services are contacted at boot: MikroORM opens its connection pool and
   * the storage module ensures the photo bucket. Disabled only by tooling that needs the module
   * graph without infrastructure, such as the OpenAPI dump. Defaults to true.
   */
  connectServices?: boolean;
  /**
   * Env files to load, first match wins; real environment variables always take precedence.
   * Defaults to `.env.test` then `.env` under NODE_ENV=test, `.env` alone otherwise.
   */
  envFiles?: string[];
}

function defaultEnvFiles (): string[] {
  return process.env.NODE_ENV === 'test' ? ['.env.test', '.env'] : ['.env'];
}

@Module({})
export class AppModule {
  static forRoot (options: AppModuleOptions = {}): DynamicModule {
    const connectServices = options.connectServices ?? true;

    return {
      module: AppModule,
      imports: [
        ConfigModule.forRoot({
          load: configs,
          validate: validateEnvironment,
          isGlobal: true,
          envFilePath: options.envFiles ?? defaultEnvFiles(),
        }),
        MikroOrmModule.forRootAsync({
          // Declared here as well as in the config: the Nest module reads it before the factory runs.
          driver: MySqlDriver,
          inject: [databaseConfig.KEY, appConfig.KEY],
          useFactory: (
            database: ConfigType<typeof databaseConfig>,
            app: ConfigType<typeof appConfig>,
          ) => buildMikroOrmConfig(database, {
            connect: connectServices,
            debug: app.env === 'development',
          }),
        }),
        LoggerModule,
        StorageModule.forRoot({ ensureBucket: connectServices }),
        QueueModule.forRoot({ connect: connectServices }),
        HealthModule,
        UsersModule,
        HouseholdsModule,
        AnimalSpeciesModule,
        PlantSpeciesModule,
        PhotoCreditsModule,
        TanksModule,
        ParametersModule,
        RoutinesModule,
        NotificationsModule,
        SchedulerModule.forRoot({ connect: connectServices }),
        AuthModule,
      ],
    };
  }
}
