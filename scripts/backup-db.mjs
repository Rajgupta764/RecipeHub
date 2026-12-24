import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

try {
  if (existsSync('.env')) process.loadEnvFile('.env');
  if (existsSync('apps/api/.env')) process.loadEnvFile('apps/api/.env');
} catch {
  // Environment variables may already be provided by the shell or hosting platform.
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL is required to back up the database.');
  process.exit(1);
}

const outputDir = resolve(process.env.BACKUP_DIR || 'backups');
mkdirSync(outputDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const outputFile = join(outputDir, `recipehub-${stamp}.dump`);

console.log(`Backing up database to ${outputFile}`);
const result = spawnSync(
  'pg_dump',
  ['--format=custom', '--no-owner', '--dbname', databaseUrl, '--file', outputFile],
  { stdio: 'inherit' },
);

if (result.error) {
  console.error(`Could not run pg_dump: ${result.error.message}`);
  process.exit(1);
}
if (result.status !== 0) {
  console.error(`pg_dump exited with status ${result.status}`);
  process.exit(result.status ?? 1);
}
console.log('Backup complete. Store a copy off-site (object storage, encrypted drive).');
