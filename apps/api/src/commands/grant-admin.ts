/**
 * Makes an existing account a catalogue administrator, or takes the right back:
 *
 *   node dist/commands/grant-admin <email>            (from /app/apps/api, the image's working directory)
 *   node dist/commands/grant-admin <email> --revoke
 *
 * The account must already exist (sign up in the app first). It reads the same DB_* variables as
 * the API and takes effect on the account's next request.
 */

import { MikroORM } from '@mikro-orm/mysql';
import { readDatabaseConfig } from '../config/database.config';
import { buildMikroOrmConfig } from '../config/mikro-orm.config';
import { User } from '../modules/users/entity/user.entity';

interface Request {
  email: string;
  admin: boolean;
}

function parse (args: string[]): Request | null {
  const flags = args.filter((arg) => arg.startsWith('--'));
  const values = args.filter((arg) => !arg.startsWith('--'));
  const unknown = flags.filter((flag) => flag !== '--revoke');

  if (values.length !== 1 || unknown.length > 0) {
    return null;
  }

  return {
    email: values[0].trim().toLowerCase(),
    admin: !flags.includes('--revoke'),
  };
}

async function setAdmin (orm: MikroORM, request: Request): Promise<boolean> {
  const em = orm.em.fork();
  const user = await em.findOne(User, { email: request.email });

  if (!user) {
    return false;
  }

  user.isAdmin = request.admin;
  await em.flush();

  return true;
}

async function main (): Promise<void> {
  const request = parse(process.argv.slice(2));

  if (!request) {
    console.error('Usage: node dist/commands/grant-admin <email> [--revoke]');
    process.exit(2);
  }

  const orm = await MikroORM.init(buildMikroOrmConfig(readDatabaseConfig()));
  const found = await setAdmin(orm, request).finally(() => orm.close(true));

  if (!found) {
    console.error(`No account with the email ${request.email}`);
    process.exit(1);
  }

  console.log(request.admin
    ? `${request.email} is now an administrator`
    : `${request.email} is no longer an administrator`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
