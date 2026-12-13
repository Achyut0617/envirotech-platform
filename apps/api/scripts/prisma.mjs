// Runs the Prisma CLI with the repo-root .env loaded (Prisma only looks next to the schema).
// Existing environment variables always win, so CI / production settings are never overridden.
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

for (const file of ['.env', '../../.env']) if (existsSync(file)) process.loadEnvFile(file);
const bin = createRequire(import.meta.url).resolve('prisma/build/index.js');
const result = spawnSync(process.execPath, [bin, ...process.argv.slice(2)], { stdio: 'inherit' });
process.exit(result.status ?? 1);
