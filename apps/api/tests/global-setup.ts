import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { TEST_DATABASE_URL } from './env.js';

// Prepares the throwaway test database once per run:
//   1) apply migrations (non-destructive, creates the database if missing)
//   2) empty every table so each run starts clean
// Guard: refuses to touch any database whose name does not end in "_test".
export default async function setup() {
  const dbName = new URL(TEST_DATABASE_URL).pathname.slice(1);
  if (!dbName.endsWith('_test')) {
    throw new Error(`Refusing to run tests against "${dbName}": the test database name must end in "_test".`);
  }

  const prismaCli = createRequire(import.meta.url).resolve('prisma/build/index.js');
  const env = { ...process.env, DATABASE_URL: TEST_DATABASE_URL, DIRECT_URL: TEST_DATABASE_URL };
  const migrate = spawnSync(process.execPath, [prismaCli, 'migrate', 'deploy'], { env, encoding: 'utf8' });
  if (migrate.status !== 0) {
    throw new Error(`Could not prepare the test database (${dbName}).\n${migrate.stdout}\n${migrate.stderr}`);
  }

  process.env.DATABASE_URL = TEST_DATABASE_URL;
  const { PrismaClient } = await import('@prisma/client');
  const db = new PrismaClient({ datasourceUrl: TEST_DATABASE_URL });
  const tables = await db.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length) {
    await db.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(', ')} CASCADE`);
  }
  await db.$disconnect();
}
