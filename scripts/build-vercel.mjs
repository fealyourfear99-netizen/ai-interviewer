import fs from 'node:fs';
import { assetDirectories, publicFile } from '../backend/src/publicFiles.js';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

import { validateJwtSecret, validateVaultSecret } from '../backend/src/keys/secrets.js';
// Stop an invalid deployment before it replaces a working release.
if (process.env.VERCEL === '1') {
  validateJwtSecret();
  validateVaultSecret();
}
const root = process.cwd();
execFileSync(process.execPath, [path.join(root, 'scripts', 'build-frontend.mjs')], {
  cwd: root,
  stdio: 'inherit',
});

// Preview gates only use disposable fixture data. Never forward deployment secrets,
// load .env, or apply schema changes to the configured PostgreSQL project.
if (process.env.VERCEL_ENV === 'preview') {
  for (const file of [
    'test_interview_turns.js',
    'test_room_events.mjs',
    'test_tenants.mjs',
    'test_atomic_finish.mjs',
    'test_hosting.mjs',
    'test_security.mjs',
    'test_sign_in_links.mjs',
    'identity_firewall.mjs',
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
const srcDir = path.join(root, 'frontend', 'public');
const outDir = path.join(root, 'public');

if (!fs.existsSync(srcDir)) {
  throw new Error(`Missing frontend static directory: ${srcDir}`);
}

// Inspect the emitted text too. A bundled server import could expose data
// even if all output filenames look valid. Never log the matching value.
const history = JSON.parse(
  fs.readFileSync(path.join(root, 'backend/src/admin/project/history.json'), 'utf8'),
);
const privateMarkers = [
  ...(process.env.EMAIL_TEST_RECIPIENTS || '').split(',').map((s) => s.trim()),
  ...history.map((entry) => entry.evidence),
  ...[
    'JWT_SECRET',
    'DATABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY',
    'ENCRYPTION_MASTER_KEY',
    'ADMIN_EMAIL',
    'SMTP_PASS',
    'RESEND_API_KEY',
    'DEEPGRAM_API_KEY',
    'GEMINI_API_KEY',
    'SARVAM_API_KEY',
    'VERCEL_AUTOMATION_BYPASS_SECRET',
  ].map((key) => process.env[key]),
].filter((value) => typeof value === 'string' && value.length >= 8);

fs.rmSync(outDir, { recursive: true, force: true });
fs.cpSync(srcDir, outDir, {
  recursive: true,
  filter(file) {
    const name = path.basename(file);
    const relative = path.relative(srcDir, file).split(path.sep).join('/');
    // Express owns the admin shell. The old standalone console is unused.
    if (relative === 'js/admin.js') return false;
    const directory = fs.lstatSync(file).isDirectory();
    if (
      relative &&
      relative !== 'admin.html' &&
      !(directory ? assetDirectories.has(relative) : publicFile(relative))
    )
      throw new Error('Unexpected public entry: ' + name);
    if (
      fs.lstatSync(file).isSymbolicLink() ||
      /^\.|(?:^|\.)(?:sql|key|pem|sqlite\d*|db|env|bak|p12|pfx|dump|map|log)(?:\.|$)/i.test(name)
    ) {
      throw new Error('Unexpected private file in public build: ' + name);
    }
    if (!directory && /\.(?:html|js|css|svg)$/i.test(name)) {
      const body = fs.readFileSync(file, 'utf8');
      if (privateMarkers.some((value) => body.includes(value)))
        throw new Error('Private content in public build: ' + name);
    }
    return relative !== 'admin.html';
  },
});
console.log(`Copied static frontend assets from ${srcDir} to ${outDir}`);
