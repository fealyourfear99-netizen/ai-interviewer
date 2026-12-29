import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

import { validateJwtSecret, validateVaultSecret } from '../backend/src/keys/secrets.js';
// Stop an invalid deployment before it replaces a working release.
if (process.env.VERCEL === '1') {
  validateJwtSecret();
  validateVaultSecret();
}
const root = process.cwd();
// Preview gates only use disposable fixture data. Never forward deployment secrets,
// load .env, or apply schema changes to the configured PostgreSQL project.
if (process.env.VERCEL_ENV === 'preview') {
  for (const file of [
    'test_interview_turns.js',
    'test_room_events.mjs',
    'test_tenants.mjs',
    'test_atomic_finish.mjs',
  ]) {
    execFileSync(process.execPath, [path.join(root, 'tests', file)], {
      cwd: root,
      stdio: 'inherit',
      timeout: 60000,
      env: {
        PATH: process.env.PATH,
        NODE_ENV: 'test',
        DOTENV_CONFIG_PATH: '/dev/null',
        SQLITE_TEST_PATH: ':memory:',
      },
    });
    console.log('Preview check passed:', file);
  }
}
execFileSync(process.execPath, [path.join(root, 'scripts', 'build-frontend.mjs')], {
  cwd: root,
  stdio: 'inherit',
});

const srcDir = path.join(root, 'frontend', 'public');
const outDir = path.join(root, 'public');

if (!fs.existsSync(srcDir)) {
  throw new Error(`Missing frontend static directory: ${srcDir}`);
}

fs.rmSync(outDir, { recursive: true, force: true });
fs.cpSync(srcDir, outDir, {
  recursive: true,
  filter(file) {
    const name = path.basename(file);
    if (
      fs.lstatSync(file).isSymbolicLink() ||
      /^\.|(?:^|\.)(?:sql|key|pem|sqlite\d*|db|env|bak|p12|pfx|dump|map|log)(?:\.|$)/i.test(name)
    ) {
      throw new Error('Unexpected private file in public build: ' + name);
    }
    return true;
  },
});
console.log(`Copied static frontend assets from ${srcDir} to ${outDir}`);
