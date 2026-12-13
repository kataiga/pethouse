/** The one part of MikroORM's migrator the check needs, so it can be tested without a database. */
export interface PendingMigrationSource {
  getPendingMigrations (): Promise<{ name: string }[]>;
}

export class PendingMigrationsError extends Error {
  constructor (readonly migrations: string[]) {
    super(`The database schema is behind this build: ${migrations.length} pending migration(s) `
      + `(${migrations.join(', ')}). Run \`node dist/commands/migrate\` against this database `
      + '(`npm run mikro:up` in development), then start the API again.');
    this.name = 'PendingMigrationsError';
  }
}

/**
 * Refuses to serve traffic on a schema older than the code: every query touching a new column
 * would fail with a 500, while the health check stays green. Failing the boot makes the rollout
 * stop on the old pods instead.
 */
export function assertSchemaUpToDate (migrator: PendingMigrationSource): Promise<void> {
  return migrator.getPendingMigrations().then((pending) => {
    if (pending.length === 0) {
      return;
    }

    throw new PendingMigrationsError(pending.map((migration) => migration.name));
  });
}
