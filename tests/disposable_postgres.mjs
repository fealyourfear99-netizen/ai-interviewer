import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';

// Run in a dedicated test process before importing any database modules.
export async function withDisposablePostgres(run) {
  const dir = mkdtempSync('/tmp/fh-parity-');
  const data = join(dir, 'cluster');
  const source = join(dir, 'fixture.db');
  const bin = process.env.PG_BIN;
  const command = (name, ...args) =>
    execFileSync(bin ? join(bin, name) : name, args, { timeout: 60000 });
  for (const key of Object.keys(process.env)) {
    if (key.startsWith('PG') || key.startsWith('SUPABASE') || key.startsWith('SMTP_'))
      delete process.env[key];
  }
  Object.assign(process.env, {
    NODE_ENV: 'test',
    SQLITE_TEST_PATH: source,
    DOTENV_CONFIG_PATH: join(dir, 'no-env'),
    DATABASE_URL: 'postgresql://postgres@localhost:5432/postgres?host=' + encodeURIComponent(dir),
    ENCRYPTION_MASTER_KEY: randomBytes(32).toString('hex'),
  });
  let started = false;
  try {
    command(
      'initdb',
      '-D',
      data,
      '--locale=C',
      '--encoding=UTF8',
      '-U',
      'postgres',
      '--auth-local=trust',
      '--auth-host=reject',
    );
    command(
      'pg_ctl',
      '-D',
      data,
      '-l',
      join(dir, 'log'),
      '-o',
      `-k ${dir} -c listen_addresses='' `,
      '-w',
      'start',
    );
    started = true;
    await run({ dir, data, source });
  } finally {
    if (started) command('pg_ctl', '-D', data, '-m', 'fast', '-w', 'stop');
    rmSync(dir, { recursive: true, force: true });
  }
}
