import {
  assertSchemaUpToDate, PendingMigrationsError, PendingMigrationSource,
} from './schema-check';

describe('assertSchemaUpToDate', () => {
  const migrator = (names: string[]): PendingMigrationSource => ({
    getPendingMigrations: () => Promise.resolve(names.map((name) => ({ name }))),
  });

  it('lets the API start when no migration is pending', async () => {
    await expect(assertSchemaUpToDate(migrator([]))).resolves.toBeUndefined();
  });

  it('refuses to start and names every pending migration and the fix', async () => {
    const check = assertSchemaUpToDate(migrator(['Migration20261208134745', 'Migration20261213085651']));

    await expect(check).rejects.toBeInstanceOf(PendingMigrationsError);
    await expect(check).rejects.toMatchObject({
      migrations: ['Migration20261208134745', 'Migration20261213085651'],
      message: expect.stringContaining('2 pending migration(s) (Migration20261208134745, Migration20261213085651)'),
    });
    await expect(check).rejects.toThrow('node dist/commands/migrate');
  });

  it('lets a failure to read the migrations table through', async () => {
    const failing = { getPendingMigrations: () => Promise.reject(new Error('connect ECONNREFUSED')) };

    await expect(assertSchemaUpToDate(failing)).rejects.toThrow('connect ECONNREFUSED');
  });
});
