import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

try {
  if (existsSync('.env')) process.loadEnvFile('.env');
  if (existsSync('apps/api/.env')) process.loadEnvFile('apps/api/.env');
} catch {
  // Environment variables may already be provided by the shell or hosting platform.
}

const args = process.argv.slice(2);
const confirmed = args.includes('--yes');
const file = args.find((arg) => !arg.startsWith('--'));
if (!file) {
  console.error('Usage: node scripts/restore-db.mjs <backup.dump> --yes');
  process.exit(1);
}
if (!existsSync(file)) {
  console.error(`Backup file not found: ${file}`);
  process.exit(1);
}
if (!confirmed) {
  console.error('Restore overwrites objects in the target database. Re-run with --yes to confirm.');
  process.exit(1);
}

const targetUrl = process.env.RESTORE_DATABASE_URL || process.env.DATABASE_URL;
if (!targetUrl) {
  console.error('RESTORE_DATABASE_URL or DATABASE_URL is required.');
  process.exit(1);
}

console.log('Restoring database from', file);
const result = spawnSync(
  'pg_restore',
  ['--clean', '--if-exists', '--no-owner', '--dbname', targetUrl, file],
  { stdio: 'inherit' },
);

if (result.error) {
  console.error(`Could not run pg_restore: ${result.error.message}`);
  process.exit(1);
}
if (result.status !== 0) {
  console.error(`pg_restore exited with status ${result.status}`);
  process.exit(result.status ?? 1);
}
console.log('Restore complete.');
